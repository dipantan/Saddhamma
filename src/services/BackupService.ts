import { Directory, File as ExpoFile, Paths } from "expo-file-system";
import { Share } from "react-native";
import { syncSuttaReminders } from "@/services/DataService";
import { loadMindfulnessBellSettings, syncMindfulnessBellSchedule } from "@/services/MindfulnessBellService";
import { loadUposathaSettings, syncUposathaReminders } from "@/services/UposathaService";

const USER_DATA_FILES = [
  "reader_settings.json",
  "bookmarks.json",
  "user_notes.json",
  "user_highlights.json",
  "user_annotations.json",
  "meditation_logs.json",
  "gradual_training.json",
  "reading_history.json",
  "uposatha_settings.json",
  "mindfulness_bell.json",
  "study_paths.json",
  "paccavekkhana_logs.json",
  "retreat_mode.json",
] as const;

export interface SaddhammaBackupPayload {
  app: "Saddhamma";
  version: number;
  exportedAt: string;
  files: Record<string, unknown>;
}

export async function createBackupPayload(): Promise<{
  payload: SaddhammaBackupPayload;
  fileCount: number;
}> {
  const files: Record<string, unknown> = {};
  let fileCount = 0;

  for (const fileName of USER_DATA_FILES) {
    const file = new ExpoFile(`${Paths.document.uri}${fileName}`);
    if (await file.exists) {
      try {
        const raw = await file.text();
        files[fileName] = JSON.parse(raw);
        fileCount++;
      } catch (e) {
        console.warn(`[Backup] Skipping unreadable file ${fileName}:`, e);
      }
    }
  }

  return {
    payload: {
      app: "Saddhamma",
      version: 1,
      exportedAt: new Date().toISOString(),
      files,
    },
    fileCount,
  };
}

function getBackupFilename(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `saddhamma-backup-${dateStr}-${hh}${mm}.json`;
}

/**
 * Lets the user pick an external folder (Local Storage, SD Card, Downloads, Google Drive, etc.)
 * via the native document tree picker and saves the JSON backup file there.
 */
export async function exportBackupToPickedDirectory(): Promise<{
  fileName: string;
  fileCount: number;
} | null> {
  const dir = await Directory.pickDirectoryAsync();
  if (!dir) return null;

  const { payload, fileCount } = await createBackupPayload();
  const fileName = getBackupFilename();
  const targetFile = dir.createFile(fileName, "application/json");
  await targetFile.write(JSON.stringify(payload, null, 2));

  return { fileName, fileCount };
}

/**
 * Writes the backup JSON to cache and opens the OS share sheet
 * (so the user can send/save to Google Drive, Files, email, etc.).
 */
export async function shareBackupJson(): Promise<{ fileName: string; fileCount: number }> {
  const { payload, fileCount } = await createBackupPayload();
  const fileName = getBackupFilename();
  const serialized = JSON.stringify(payload, null, 2);

  const cacheFile = new ExpoFile(`${Paths.cache.uri}${fileName}`);
  await cacheFile.write(serialized);

  await Share.share({
    title: fileName,
    message: serialized,
    url: cacheFile.uri,
  });

  return { fileName, fileCount };
}

/**
 * Opens the native file picker for a Saddhamma backup `.json` file
 * (from local storage, SD card, Drive, etc.) and restores all user data files.
 */
export async function restoreBackupFromPickedFile(): Promise<{
  restoredCount: number;
  exportedAt: string;
} | null> {
  const picked = await ExpoFile.pickFileAsync({
    mimeTypes: ["application/json", "*/*"],
    multipleFiles: false,
  });

  const file = Array.isArray(picked) ? picked[0] : picked;
  if (!file) return null;

  const rawText = await file.text();
  const parsed = JSON.parse(rawText) as Partial<SaddhammaBackupPayload>;

  if (parsed?.app !== "Saddhamma" || !parsed.files || typeof parsed.files !== "object") {
    throw new Error("Selected file is not a valid Saddhamma backup.");
  }

  let restoredCount = 0;
  const allowedSet = new Set<string>(USER_DATA_FILES);

  for (const [fileName, content] of Object.entries(parsed.files)) {
    if (!allowedSet.has(fileName) || content === undefined) continue;
    const dest = new ExpoFile(`${Paths.document.uri}${fileName}`);
    await dest.write(JSON.stringify(content, null, 2));
    restoredCount++;
  }

  if (restoredCount === 0) {
    throw new Error("Backup file contained no recognized Saddhamma data.");
  }

  // Re-apply notification schedules from restored settings
  await syncSuttaReminders();
  await syncUposathaReminders(await loadUposathaSettings());
  await syncMindfulnessBellSchedule(await loadMindfulnessBellSettings());

  return {
    restoredCount,
    exportedAt: typeof parsed.exportedAt === "string" && parsed.exportedAt ? parsed.exportedAt : "unknown date",
  };
}
