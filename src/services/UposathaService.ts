import { File as ExpoFile, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const UPOSATHA_SETTINGS_PATH = `${Paths.document.uri}uposatha_settings.json`;
const SYNODIC_MONTH_DAYS = 29.530588861;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const UPOSATHA_CHANNEL_ID = "uposatha-reminders";

export type UposathaPhaseType = "New Moon" | "First Quarter" | "Full Moon" | "Last Quarter";
export type UposathaConvention = "theravada" | "astronomical";

export interface UposathaDay {
  date: Date;
  dateKey: string;
  phase: UposathaPhaseType;
  paliName: string;
  lunarDayLabel: string;
  isMajor: boolean;
}

export interface UposathaSettings {
  reminderEnabled: boolean;
  hour: number;
  minute: number;
  convention: UposathaConvention;
}

const DEFAULT_UPOSATHA_SETTINGS: UposathaSettings = {
  reminderEnabled: false,
  hour: 7,
  minute: 0,
  convention: "theravada",
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const DEG_TO_RAD = Math.PI / 180;

/**
 * Computes the UTC timestamp (ms) of an astronomical Moon phase using
 * Jean Meeus's Astronomical Algorithms (Ch. 49) with solar/lunar anomaly corrections.
 * `k`: lunation index + phase fraction (0 = New, 0.25 = First Quarter, 0.5 = Full, 0.75 = Last Quarter).
 */
export function getAstronomicalPhaseUtcMs(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;

  let JDE =
    2451550.09766 +
    29.530588861 * k +
    0.00015437 * T2 -
    0.00000015 * T3 +
    0.00000000073 * T4;

  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T2 - 0.00000011 * T3) * DEG_TO_RAD;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * DEG_TO_RAD;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * DEG_TO_RAD;
  const Omega = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * DEG_TO_RAD;

  const frac = ((k % 1) + 1) % 1;
  const isNew = Math.abs(frac) < 0.05;
  const isFull = Math.abs(frac - 0.5) < 0.05;

  if (isNew) {
    JDE +=
      -0.4072 * Math.sin(Mp) +
      0.17241 * E * Math.sin(M) +
      0.01608 * Math.sin(2 * Mp) +
      0.01039 * Math.sin(2 * F) +
      0.00739 * E * Math.sin(Mp - M) -
      0.00514 * E * Math.sin(Mp + M) +
      0.00208 * E * E * Math.sin(2 * M) -
      0.00111 * Math.sin(Mp - 2 * F) -
      0.00057 * Math.sin(Mp + 2 * F) +
      0.00056 * E * Math.sin(2 * Mp + M) -
      0.00042 * Math.sin(3 * Mp) +
      0.00042 * E * Math.sin(M + 2 * F) +
      0.00038 * E * Math.sin(M - 2 * F) -
      0.00024 * E * Math.sin(2 * Mp - M) -
      0.00017 * Math.sin(Omega);
  } else if (isFull) {
    JDE +=
      -0.40614 * Math.sin(Mp) +
      0.17302 * E * Math.sin(M) +
      0.01614 * Math.sin(2 * Mp) +
      0.01043 * Math.sin(2 * F) +
      0.00734 * E * Math.sin(Mp - M) -
      0.00515 * E * Math.sin(Mp + M) +
      0.00209 * E * E * Math.sin(2 * M) -
      0.00111 * Math.sin(Mp - 2 * F) -
      0.00057 * Math.sin(Mp + 2 * F) +
      0.00056 * E * Math.sin(2 * Mp + M) -
      0.00042 * Math.sin(3 * Mp) +
      0.00042 * E * Math.sin(M + 2 * F) +
      0.00038 * E * Math.sin(M - 2 * F) -
      0.00024 * E * Math.sin(2 * Mp - M) -
      0.00017 * Math.sin(Omega);
  } else {
    // First Quarter (0.25) or Last Quarter (0.75)
    JDE +=
      -0.62801 * Math.sin(Mp) +
      0.17172 * E * Math.sin(M) -
      0.01183 * E * Math.sin(Mp + M) +
      0.00862 * Math.sin(2 * Mp) +
      0.00804 * Math.sin(2 * F) +
      0.00454 * E * Math.sin(Mp - M) +
      0.00204 * E * E * Math.sin(2 * M) -
      0.0018 * Math.sin(Mp - 2 * F) -
      0.0007 * Math.sin(Mp + 2 * F) -
      0.0004 * Math.sin(3 * Mp) -
      0.00034 * E * Math.sin(2 * Mp - M) +
      0.00032 * E * Math.sin(M + 2 * F) +
      0.00032 * E * Math.sin(M - 2 * F) -
      0.00028 * E * E * Math.sin(Mp + 2 * M) +
      0.00027 * E * Math.sin(2 * Mp + M) -
      0.00017 * Math.sin(Omega);

    const W =
      0.00306 -
      0.00038 * E * Math.cos(M) +
      0.00026 * Math.cos(Mp) -
      0.00002 * Math.cos(Mp - M) +
      0.00002 * Math.cos(Mp + M) +
      0.00002 * Math.cos(2 * F);
    JDE += Math.abs(frac - 0.25) < 0.05 ? W : -W;
  }

  return (JDE - 2440587.5) * 86400000;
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

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Computes upcoming Uposatha observance days in the user's local timezone:
 * - "astronomical": exact Meeus astronomical phase dates in local time
 * - "theravada": traditional pakkha (fortnight) reckoning anchored to each lunar cycle
 *   (8th lunar day Aṭṭhamī, 15th Full Moon Pañcadasī, and 14th/15th New Moon Cātuddasī/Amāvāsā)
 */
export function getUpcomingUposathaDays(
  count: number = 8,
  fromDate: Date = new Date(),
  convention: UposathaConvention = "theravada"
): UposathaDay[] {
  const startDay = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const approxK = Math.floor((startDay.getTime() - NEW_MOON_EPOCH_MS) / (SYNODIC_MONTH_DAYS * 86400000)) - 1;

  const results: UposathaDay[] = [];

  if (convention === "astronomical") {
    const phases: { frac: number; phase: UposathaPhaseType; paliName: string; lunarDayLabel: string; isMajor: boolean }[] = [
      { frac: 0, phase: "New Moon", paliName: "Amāvāsā (Astronomical)", lunarDayLabel: "New Moon", isMajor: true },
      { frac: 0.25, phase: "First Quarter", paliName: "First Quarter", lunarDayLabel: "Quarter Moon", isMajor: false },
      { frac: 0.5, phase: "Full Moon", paliName: "Pūrṇimā (Astronomical)", lunarDayLabel: "Full Moon", isMajor: true },
      { frac: 0.75, phase: "Last Quarter", paliName: "Last Quarter", lunarDayLabel: "Quarter Moon", isMajor: false },
    ];

    for (let k = approxK; results.length < count && k < approxK + 8; k++) {
      for (const p of phases) {
        const dt = new Date(getAstronomicalPhaseUtcMs(k + p.frac));
        const localDay = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
        if (localDay.getTime() >= startDay.getTime()) {
          results.push({
            date: localDay,
            dateKey: toDateKey(localDay),
            phase: p.phase,
            paliName: p.paliName,
            lunarDayLabel: p.lunarDayLabel,
            isMajor: p.isMajor,
          });
          if (results.length >= count) break;
        }
      }
    }
    return results;
  }

  // Traditional Theravāda Pakkha reckoning:
  // Waxing fortnight (Sukla Pakkha) = 15 days from New Moon -> Aṭṭhamī (day 8), Full Moon (day 15).
  // Waning fortnight (Kāḷa Pakkha) = 14 or 15 days from Full Moon to next New Moon -> Aṭṭhamī (+7/+8), Cātuddasī/Pañcadasī (New Moon).
  for (let k = approxK; results.length < count && k < approxK + 8; k++) {
    const newMoonDt = new Date(getAstronomicalPhaseUtcMs(k));
    const fullMoonDt = new Date(getAstronomicalPhaseUtcMs(k + 0.5));
    const nextNewMoonDt = new Date(getAstronomicalPhaseUtcMs(k + 1));

    const newDay = new Date(newMoonDt.getFullYear(), newMoonDt.getMonth(), newMoonDt.getDate());
    const fullDay = new Date(fullMoonDt.getFullYear(), fullMoonDt.getMonth(), fullMoonDt.getDate());
    const nextNewDay = new Date(nextNewMoonDt.getFullYear(), nextNewMoonDt.getMonth(), nextNewMoonDt.getDate());

    const waxingAtthami = addDays(newDay, 7);
    const waningDays = Math.round((nextNewDay.getTime() - fullDay.getTime()) / 86400000);
    const waningAtthami = addDays(fullDay, 7);
    const isCatuddasi = waningDays <= 14;

    const candidates: UposathaDay[] = [
      {
        date: waxingAtthami,
        dateKey: toDateKey(waxingAtthami),
        phase: "First Quarter",
        paliName: "Sukla Pakkha Aṭṭhamī",
        lunarDayLabel: "8th Waxing Day",
        isMajor: false,
      },
      {
        date: fullDay,
        dateKey: toDateKey(fullDay),
        phase: "Full Moon",
        paliName: "Pūrṇimā • Pañcadasī",
        lunarDayLabel: "15th Waxing Day (Major)",
        isMajor: true,
      },
      {
        date: waningAtthami,
        dateKey: toDateKey(waningAtthami),
        phase: "Last Quarter",
        paliName: "Kāḷa Pakkha Aṭṭhamī",
        lunarDayLabel: "8th Waning Day",
        isMajor: false,
      },
      {
        date: nextNewDay,
        dateKey: toDateKey(nextNewDay),
        phase: "New Moon",
        paliName: isCatuddasi ? "Amāvāsā • Cātuddasī" : "Amāvāsā • Pañcadasī",
        lunarDayLabel: isCatuddasi ? "14th Waning Day (Major)" : "15th Waning Day (Major)",
        isMajor: true,
      },
    ];

    for (const c of candidates) {
      if (c.date.getTime() >= startDay.getTime()) {
        results.push(c);
        if (results.length >= count) break;
      }
    }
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

    const upcoming = getUpcomingUposathaDays(8, new Date(), settings.convention);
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
          body: `${day.paliName} (${day.lunarDayLabel}). A day for Dhamma reflection, sutta study, and mindful precept observance.`,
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
