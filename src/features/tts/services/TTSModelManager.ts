import { Directory, File as ExpoFile } from "expo-file-system";
import { unzip } from "react-native-zip-archive";
import {
  ACTIVE_MODEL_ID,
  ACTIVE_MODEL_VERSION,
  ACTIVE_OFFLINE_MODEL_TYPE,
  TTS_CDN_BASE_URL,
  TTS_MODEL_DIR_URI,
  TTS_STAGING_DIR_URI,
} from "@/features/tts/constants/tts.config";
import { downloadFileWithRetry } from "@/features/tts/services/TTSDownloader";
import type { TTSModelManifest } from "@/features/tts/types/tts.types";

const MANIFEST_URL = `${TTS_CDN_BASE_URL}/${ACTIVE_MODEL_ID}/manifest.json`;
const INSTALL_RECORD_NAME = "installation.json";

export interface InstalledModelRecord {
  modelId: string;
  version: string;
  installedAt: string;
  totalBytes: number;
}

export interface ModelDownloadProgress {
  percent: number;
  currentFile: string;
  bytesDownloaded: number;
  totalBytes: number;
}

/**
 * Manages downloading, validating, atomically installing, and deleting
 * the offline Kokoro-82M voice model inside app-private storage.
 */
export class TTSModelManager {
  private modelDirUri: string;
  private stagingDirUri: string;
  private manifestUrl: string;
  private cancelled = false;

  constructor(
    modelDirUri: string = TTS_MODEL_DIR_URI,
    stagingDirUri: string = TTS_STAGING_DIR_URI,
    manifestUrl: string = MANIFEST_URL
  ) {
    this.modelDirUri = modelDirUri;
    this.stagingDirUri = stagingDirUri;
    this.manifestUrl = manifestUrl;
  }

  cancelDownload(): void {
    this.cancelled = true;
  }

  async isModelInstalled(): Promise<boolean> {
    try {
      const record = new ExpoFile(`${this.modelDirUri}${INSTALL_RECORD_NAME}`);
      const model = new ExpoFile(`${this.modelDirUri}model.onnx`);
      const tokens = new ExpoFile(`${this.modelDirUri}tokens.txt`);
      const espeak = new Directory(`${this.modelDirUri}espeak-ng-data/`);
      const hasCore =
        (await record.exists) &&
        (await model.exists) &&
        (await tokens.exists) &&
        (await espeak.exists);
      if (!hasCore) return false;
      if (ACTIVE_OFFLINE_MODEL_TYPE === "kokoro") {
        const voices = new ExpoFile(`${this.modelDirUri}voices.bin`);
        return await voices.exists;
      }
      return true;
    } catch {
      return false;
    }
  }

  async getInstalledRecord(): Promise<InstalledModelRecord | null> {
    try {
      const file = new ExpoFile(`${this.modelDirUri}${INSTALL_RECORD_NAME}`);
      if (!(await file.exists)) return null;
      return JSON.parse(await file.text()) as InstalledModelRecord;
    } catch {
      return null;
    }
  }

  async fetchManifest(): Promise<TTSModelManifest> {
    const response = await fetch(this.manifestUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch TTS manifest (${response.status})`);
    }
    const manifest = (await response.json()) as TTSModelManifest;
    if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
      throw new Error("Invalid TTS manifest format");
    }
    return manifest;
  }

  async installModel(
    onProgress?: (progress: ModelDownloadProgress) => void
  ): Promise<InstalledModelRecord> {
    this.cancelled = false;
    const manifest = await this.fetchManifest();

    const stagingDir = new Directory(this.stagingDirUri);
    if (await stagingDir.exists) {
      try {
        await stagingDir.delete();
      } catch {}
    }
    await stagingDir.create({ intermediates: true });

    const totalBytes = manifest.files.reduce((sum, f) => sum + (f.size || 0), 0);
    let completedBytes = 0;

    try {
      for (const fileEntry of manifest.files) {
        if (this.cancelled) throw new Error("Download cancelled");

        const destUri = `${this.stagingDirUri}${fileEntry.path}`;
        const lastSlash = destUri.lastIndexOf("/");
        if (lastSlash > 0) {
          const parentDir = new Directory(destUri.slice(0, lastSlash + 1));
          if (!(await parentDir.exists)) {
            await parentDir.create({ intermediates: true });
          }
        }

        const downloadedFile = await downloadFileWithRetry({
          url: fileEntry.url,
          destinationUri: destUri,
          isCancelled: () => this.cancelled,
          onProgress: (written) => {
            const currentTotal = completedBytes + written;
            const percent =
              totalBytes > 0 ? Math.min(1, currentTotal / totalBytes) : 0;
            onProgress?.({
              percent,
              currentFile: fileEntry.path,
              bytesDownloaded: currentTotal,
              totalBytes,
            });
          },
        });

        // Basic size integrity check (SHA-256 verification plugs in cleanly once expo-crypto is added)
        if (fileEntry.size > 0 && downloadedFile.size !== fileEntry.size) {
          throw new Error(
            `Size mismatch for ${fileEntry.path}: expected ${fileEntry.size}, got ${downloadedFile.size}`
          );
        }

        completedBytes += fileEntry.size || downloadedFile.size || 0;

        // Extract zipped directory bundles (e.g. espeak-ng-data.zip) into staging
        if (fileEntry.path.endsWith(".zip")) {
          onProgress?.({
            percent: totalBytes > 0 ? Math.min(1, completedBytes / totalBytes) : 0,
            currentFile: `Extracting ${fileEntry.path}…`,
            bytesDownloaded: completedBytes,
            totalBytes,
          });
          await unzip(downloadedFile.uri, this.stagingDirUri);
          try {
            await downloadedFile.delete();
          } catch {}
        }
      }

      const record: InstalledModelRecord = {
        modelId: manifest.modelId || ACTIVE_MODEL_ID,
        version: manifest.version || ACTIVE_MODEL_VERSION,
        installedAt: new Date().toISOString(),
        totalBytes: completedBytes,
      };

      const recordFile = new ExpoFile(`${this.stagingDirUri}${INSTALL_RECORD_NAME}`);
      await recordFile.write(JSON.stringify(record));

      // Ensure parent directory (e.g. models/) exists before moving staged folder into place
      const trimmedActive = this.modelDirUri.replace(/\/$/, "");
      const parentSlash = trimmedActive.lastIndexOf("/");
      if (parentSlash > 0) {
        const modelsParentDir = new Directory(trimmedActive.slice(0, parentSlash + 1));
        if (!(await modelsParentDir.exists)) {
          await modelsParentDir.create({ intermediates: true });
        }
      }

      // Atomic swap: replace active directory only after all files are validated
      const activeDir = new Directory(this.modelDirUri);
      if (await activeDir.exists) {
        await activeDir.delete();
      }
      await stagingDir.move(activeDir);

      onProgress?.({
        percent: 1,
        currentFile: "Complete",
        bytesDownloaded: completedBytes,
        totalBytes: completedBytes,
      });

      return record;
    } catch (error) {
      // Clean up partial staging files on failure or cancel
      try {
        if (await stagingDir.exists) await stagingDir.delete();
      } catch {}
      throw error;
    }
  }

  async deleteModel(): Promise<void> {
    const activeDir = new Directory(this.modelDirUri);
    if (await activeDir.exists) {
      await activeDir.delete();
    }
  }
}

export const ttsModelManager = new TTSModelManager();
