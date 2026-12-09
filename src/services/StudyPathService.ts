import { File as ExpoFile, Paths } from "expo-file-system";

const STUDY_PATHS_FILE = `${Paths.document.uri}study_paths.json`;

export async function loadCompletedStudyUids(): Promise<string[]> {
  try {
    const file = new ExpoFile(STUDY_PATHS_FILE);
    if (await file.exists) {
      const parsed = JSON.parse(await file.text());
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.warn("Failed to load study path progress:", e);
  }
  return [];
}

export async function toggleStudyUidCompleted(uid: string): Promise<string[]> {
  const current = await loadCompletedStudyUids();
  const exists = current.includes(uid);
  const next = exists ? current.filter((u) => u !== uid) : [...current, uid];
  const file = new ExpoFile(STUDY_PATHS_FILE);
  await file.write(JSON.stringify(next));
  return next;
}
