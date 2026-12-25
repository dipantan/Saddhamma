import { File as ExpoFile, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const MINDFULNESS_BELL_PATH = `${Paths.document.uri}mindfulness_bell.json`;
const BELL_CHANNEL_ID = "mindfulness-bell-v2";
const BELL_SOUND_FILE = "meditatiion.mp3";

export interface MindfulnessBellSettings {
  enabled: boolean;
  intervalHours: 1 | 2 | 3;
  startHour: number;
  endHour: number;
}

const DEFAULT_BELL_SETTINGS: MindfulnessBellSettings = {
  enabled: false,
  intervalHours: 2,
  startHour: 8,
  endHour: 20,
};

export async function loadMindfulnessBellSettings(): Promise<MindfulnessBellSettings> {
  try {
    const file = new ExpoFile(MINDFULNESS_BELL_PATH);
    if (await file.exists) {
      const parsed = JSON.parse(await file.text());
      return { ...DEFAULT_BELL_SETTINGS, ...parsed };
    }
  } catch (e) {
    console.warn("Failed to load Mindfulness Bell settings:", e);
  }
  return { ...DEFAULT_BELL_SETTINGS };
}

export async function saveMindfulnessBellSettings(settings: MindfulnessBellSettings): Promise<boolean> {
  const file = new ExpoFile(MINDFULNESS_BELL_PATH);
  await file.write(JSON.stringify(settings, null, 2));
  return await syncMindfulnessBellSchedule(settings);
}

export async function syncMindfulnessBellSchedule(settings: MindfulnessBellSettings): Promise<boolean> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item.identifier.startsWith("mindfulness-bell-")) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    if (!settings.enabled) return true;

    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return false;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(BELL_CHANNEL_ID, {
        name: "Mindfulness Bell",
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: BELL_SOUND_FILE,
      });
    }

    for (let hour = settings.startHour; hour <= settings.endHour; hour += settings.intervalHours) {
      await Notifications.scheduleNotificationAsync({
        identifier: `mindfulness-bell-${hour}`,
        content: {
          title: "Mindfulness Bell",
          body: "Pause for three conscious breaths. Notice posture, body, and heart.",
          sound: BELL_SOUND_FILE,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute: 0,
          channelId: Platform.OS === "android" ? BELL_CHANNEL_ID : undefined,
        },
      });
    }

    return true;
  } catch (e) {
    console.warn("Failed to schedule Mindfulness Bell:", e);
    return false;
  }
}
