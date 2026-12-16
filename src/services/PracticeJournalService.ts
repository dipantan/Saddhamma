import { File as ExpoFile, Paths } from "expo-file-system";

const PACCAVEKKHANA_PATH = `${Paths.document.uri}paccavekkhana_logs.json`;
const RETREAT_MODE_PATH = `${Paths.document.uri}retreat_mode.json`;

export type ActionReviewStatus = "unharmful" | "needs_care";

export interface PaccavekkhanaEntry {
  id: string;
  dateKey: string;
  timestamp: number;
  bodyReview: ActionReviewStatus;
  speechReview: ActionReviewStatus;
  mindReview: ActionReviewStatus;
  reflection: string;
  resolve: string;
}

export async function loadPaccavekkhanaLogs(): Promise<PaccavekkhanaEntry[]> {
  try {
    const file = new ExpoFile(PACCAVEKKHANA_PATH);
    if (await file.exists) {
      const parsed = JSON.parse(await file.text());
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.warn("Failed to load Paccavekkhana logs:", e);
  }
  return [];
}

export async function savePaccavekkhanaEntry(
  entry: Omit<PaccavekkhanaEntry, "id" | "timestamp" | "dateKey">
): Promise<PaccavekkhanaEntry[]> {
  const logs = await loadPaccavekkhanaLogs();
  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const nextEntry: PaccavekkhanaEntry = {
    id: `${Date.now()}`,
    dateKey,
    timestamp: now.getTime(),
    ...entry,
  };

  const updated = [nextEntry, ...logs].slice(0, 180);
  const file = new ExpoFile(PACCAVEKKHANA_PATH);
  await file.write(JSON.stringify(updated, null, 2));
  return updated;
}

export async function deletePaccavekkhanaEntry(id: string): Promise<PaccavekkhanaEntry[]> {
  const logs = await loadPaccavekkhanaLogs();
  const updated = logs.filter((item) => item.id !== id);
  const file = new ExpoFile(PACCAVEKKHANA_PATH);
  await file.write(JSON.stringify(updated, null, 2));
  return updated;
}

export async function loadRetreatMode(): Promise<boolean> {
  try {
    const file = new ExpoFile(RETREAT_MODE_PATH);
    if (await file.exists) {
      const parsed = JSON.parse(await file.text());
      return Boolean(parsed?.enabled);
    }
  } catch (e) {
    console.warn("Failed to load Retreat Mode:", e);
  }
  return false;
}

export async function saveRetreatMode(enabled: boolean): Promise<void> {
  const file = new ExpoFile(RETREAT_MODE_PATH);
  await file.write(JSON.stringify({ enabled, updatedAt: Date.now() }));
}
