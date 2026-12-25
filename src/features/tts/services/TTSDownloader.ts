import { File as ExpoFile } from "expo-file-system";

export interface DownloadFileOptions {
  url: string;
  destinationUri: string;
  maxRetries?: number;
  onProgress?: (bytesWritten: number, totalBytes: number) => void;
  isCancelled?: () => boolean;
}

/**
 * Downloads a single file with throttled progress callbacks and retry support.
 */
export async function downloadFileWithRetry({
  url,
  destinationUri,
  maxRetries = 3,
  onProgress,
  isCancelled,
}: DownloadFileOptions): Promise<ExpoFile> {
  const destFile = new ExpoFile(destinationUri);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (isCancelled?.()) {
      throw new Error("Download cancelled");
    }

    try {
      if (await destFile.exists) {
        try {
          await destFile.delete();
        } catch {}
      }

      let lastEmit = 0;
      const task = ExpoFile.createDownloadTask(url, destFile, {
        onProgress: (progress) => {
          const now = Date.now();
          const done =
            progress.totalBytes > 0 &&
            progress.bytesWritten >= progress.totalBytes;
          if (done || now - lastEmit >= 120) {
            lastEmit = now;
            onProgress?.(progress.bytesWritten, progress.totalBytes);
          }
        },
      });

      const result = await task.downloadAsync();
      if (!result) {
        throw new Error(`Empty download result for ${url}`);
      }
      if (isCancelled?.()) {
        try {
          await destFile.delete();
        } catch {}
        throw new Error("Download cancelled");
      }
      return destFile;
    } catch (error) {
      lastError = error;
      if (isCancelled?.()) throw error;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
      }
    }
  }

  throw lastError ?? new Error(`Failed to download ${url}`);
}
