import { File as ExpoFile, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const UPOSATHA_SETTINGS_PATH = `${Paths.document.uri}uposatha_settings.json`;
const SYNODIC_MONTH_DAYS = 29.53058867;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const UPOSATHA_CHANNEL_ID = "uposatha-reminders";

export type UposathaPhaseType = "New Moon" | "First Quarter" | "Full Moon" | "Last Quarter";

export interface UposathaDay {
  date: Date;
  dateKey: string;
  phase: UposathaPhaseType;
  paliName: string;
  isMajor: boolean;
}

export interface UposathaSettings {
  reminderEnabled: boolean;
  hour: number;
  minute: number;
}

const DEFAULT_UPOSATHA_SETTINGS: UposathaSettings = {
  reminderEnabled: false,
  hour: 7,
  minute: 0,
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLunarAgeDays(date: Date = new Date()): number {
  const diffDays = (date.getTime() - NEW_MOON_EPOCH_MS) / (1000 * 60 * 60 * 24);
  const mod = diffDays % SYNODIC_MONTH_DAYS;
  return mod < 0 ? mod + SYNODIC_MONTH_DAYS : mod;
}

export function getLunarPhaseInfo(date: Date = new Date()): {
  ageDays: number;
  illuminationPercent: number;
  label: string;
} {
  const ageDays = getLunarAgeDays(date);
  const fraction = ageDays / SYNODIC_MONTH_DAYS;
  const illuminationPercent = Math.round(((1 - Math.cos(2 * Math.PI * fraction)) / 2) * 100);

  let label = "Waxing Crescent";
  if (ageDays < 1.2 || ageDays > SYNODIC_MONTH_DAYS - 1.2) {
    label = "New Moon";
  } else if (ageDays < 6.4) {
    label = "Waxing Crescent";
  } else if (ageDays < 8.4) {
    label = "First Quarter";
  } else if (ageDays < 13.7) {
    label = "Waxing Gibbous";
  } else if (ageDays < 15.8) {
    label = "Full Moon";
  } else if (ageDays < 21.1) {
    label = "Waning Gibbous";
  } else if (ageDays < 23.1) {
    label = "Last Quarter";
  } else {
    label = "Waning Crescent";
  }

  return { ageDays, illuminationPercent, label };
}

/**
 * Computes upcoming Uposatha observance days (New, First Quarter, Full, Last Quarter)
 * using mean synodic lunation dates starting from `fromDate`.
 */
export function getUpcomingUposathaDays(count: number = 8, fromDate: Date = new Date()): UposathaDay[] {
  const startDay = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const startAge = getLunarAgeDays(startDay);
  const cycleStartMs = startDay.getTime() - startAge * 24 * 60 * 60 * 1000;

  const quarterOffsets: { fraction: number; phase: UposathaPhaseType; paliName: string; isMajor: boolean }[] = [
    { fraction: 0, phase: "New Moon", paliName: "Amāvāsyā", isMajor: true },
    { fraction: 0.25, phase: "First Quarter", paliName: "Sukla Pakkha Aṭṭhamī", isMajor: false },
    { fraction: 0.5, phase: "Full Moon", paliName: "Pūrṇimā", isMajor: true },
    { fraction: 0.75, phase: "Last Quarter", paliName: "Kāḷa Pakkha Aṭṭhamī", isMajor: false },
  ];

  const results: UposathaDay[] = [];
  let cycle = 0;

  while (results.length < count && cycle < 6) {
    for (const q of quarterOffsets) {
      const eventMs = cycleStartMs + (cycle + q.fraction) * SYNODIC_MONTH_DAYS * 24 * 60 * 60 * 1000;
      const eventDate = new Date(eventMs);
      const localDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());

      if (localDay.getTime() >= startDay.getTime()) {
        results.push({
          date: localDay,
          dateKey: toDateKey(localDay),
          phase: q.phase,
          paliName: q.paliName,
          isMajor: q.isMajor,
        });
        if (results.length >= count) break;
      }
    }
    cycle++;
  }

  return results;
}

export async function loadUposathaSettings(): Promise<UposathaSettings> {
  try {
    const file = new ExpoFile(UPOSATHA_SETTINGS_PATH);
    if (await file.exists) {
      const parsed = JSON.parse(await file.text());
      return { ...DEFAULT_UPOSATHA_SETTINGS, ...parsed };
    }
  } catch (e) {
    console.warn("Failed to load Uposatha settings:", e);
  }
  return { ...DEFAULT_UPOSATHA_SETTINGS };
}

export async function saveUposathaSettings(settings: UposathaSettings): Promise<boolean> {
  const file = new ExpoFile(UPOSATHA_SETTINGS_PATH);
  await file.write(JSON.stringify(settings, null, 2));
  return await syncUposathaReminders(settings);
}

export async function syncUposathaReminders(settings: UposathaSettings): Promise<boolean> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item.identifier.startsWith("uposatha-")) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    if (!settings.reminderEnabled) return true;

    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return false;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(UPOSATHA_CHANNEL_ID, {
        name: "Uposatha Observance Reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const upcoming = getUpcomingUposathaDays(8);
    const now = Date.now();

    for (const day of upcoming) {
      const triggerDate = new Date(
        day.date.getFullYear(),
        day.date.getMonth(),
        day.date.getDate(),
        settings.hour,
        settings.minute,
        0
      );
      if (triggerDate.getTime() <= now) continue;

      await Notifications.scheduleNotificationAsync({
        identifier: `uposatha-${day.dateKey}`,
        content: {
          title: `Uposatha Day — ${day.phase}`,
          body: `${day.paliName}. A day for Dhamma reflection, sutta study, and mindful precept observance.`,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          channelId: Platform.OS === "android" ? UPOSATHA_CHANNEL_ID : undefined,
        },
      });
    }
    return true;
  } catch (e) {
    console.warn("Failed to schedule Uposatha reminders:", e);
    return false;
  }
}
