import { Directory, File as ExpoFile, Paths } from 'expo-file-system';
import { unzip } from 'react-native-zip-archive';
import * as Notifications from 'expo-notifications';
import { Alert, Platform } from 'react-native';
import { closeDb, getDb, getSqliteDirUri, isDataReady } from '@/services/DataService';

const CDN_BASE = "https://cdn.saddhamma.online";
const R2_BASE = "https://pub-7e9ebf6b1f8d4236bb2c4e860621387d.r2.dev";
const GITHUB_RELEASE_BASE = "https://github.com/dipantan/suttacentral-api-server/releases/latest/download";
const RELEASE_BASES = [CDN_BASE, R2_BASE, GITHUB_RELEASE_BASE];

const CACHE_ZIP_PATH = `${Paths.cache.uri}sutta_db.zip`;
const PENDING_ZIP_PATH = `${Paths.cache.uri}sutta_db_pending.zip`;
const PENDING_VERSION_PATH = `${Paths.cache.uri}sutta_db_pending_version.json`;
const STAGING_DIR_URI = `${Paths.cache.uri}sqlite_staging/`;
const DATA_DIR_URI = `${Paths.document.uri}sutta_data/`;
const VERSION_PATH = `${DATA_DIR_URI}version.json`;

const SYNC_NOTIF_ID = "sutta-library-sync-status";

let isSyncActive = false;
let isSilentSyncActive = false;
let isApplyingPendingUpdate = false;
let activeNotificationPromise: Promise<void> | null = null;

export function isSyncInProgress(): boolean {
  return isSyncActive || isApplyingPendingUpdate;
}

export async function hasPendingDatabaseUpdate(): Promise<boolean> {
  try {
    const pendingZip = new ExpoFile(PENDING_ZIP_PATH);
    const pendingVer = new ExpoFile(PENDING_VERSION_PATH);
    return (await pendingZip.exists) && (await pendingVer.exists);
  } catch {
    return false;
  }
}

async function setupSyncNotificationChannel() {
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('sync-channel', {
        name: 'Library Sync Progress',
        importance: Notifications.AndroidImportance.LOW,
        vibrationPattern: [0],
        enableVibrate: false,
      });
    } catch {}
  }
}

async function updateSyncNotification(title: string, body: string) {
  if (!isSyncActive) return;
  const notifTask = (async () => {
    try {
      await setupSyncNotificationChannel();
      if (!isSyncActive) return;
      await Notifications.scheduleNotificationAsync({
        identifier: SYNC_NOTIF_ID,
        content: {
          title,
          body,
          sound: false,
          priority: Notifications.AndroidNotificationPriority.LOW,
        },
        trigger: null,
      });
    } catch (e) {
      console.log("Failed to update sync notification:", e);
    }
  })();
  activeNotificationPromise = notifTask;
  await notifTask;
}

async function completeSyncNotification() {
  try {
    isSyncActive = false;
    if (activeNotificationPromise) {
      try {
        await activeNotificationPromise;
      } catch {}
    }
    await Notifications.dismissNotificationAsync(SYNC_NOTIF_ID);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await Notifications.scheduleNotificationAsync({
      identifier: SYNC_NOTIF_ID,
      content: {
        title: "Sutta Library Ready 🎉",
        body: "All suttas and pre-indexed search are now ready for offline use.",
        sound: true,
        priority: Notifications.AndroidNotificationPriority.DEFAULT,
      },
      trigger: null,
    });
  } catch (e) {
    console.log("Failed to complete sync notification:", e);
  }
}

export interface VersionInfo {
  commit: string;
  timestamp?: string;
  date?: string;
  updated_at?: string;
  sqlite_bundle?: string;
  sqlite_db?: string;
}

export async function getLocalVersion(): Promise<VersionInfo | null> {
  try {
    const versionFile = new ExpoFile(VERSION_PATH);
    if (await versionFile.exists) {
      const content = await versionFile.text();
      return JSON.parse(content);
    }
    return null;
  } catch (error) {
    console.error("Error reading local version:", error);
    return null;
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
  });

  const response = await Promise.race([fetch(url), timeoutPromise]);
  if (!response || !response.ok) {
    throw new Error(`HTTP error ${response?.status ?? "unknown"}`);
  }
  return (await response.json()) as T;
}

async function fetchVersionWithFallback(timeoutMs: number): Promise<VersionInfo> {
  let lastError: unknown;
  for (const base of RELEASE_BASES) {
    try {
      return await fetchJsonWithTimeout<VersionInfo>(`${base}/data.json`, timeoutMs);
    } catch (error) {
      lastError = error;
      console.warn(`Version fetch failed from ${base}, trying next mirror...`, error);
    }
  }
  throw lastError ?? new Error("All release mirrors failed");
}

export async function checkForUpdates(
  onUpdateAction?: () => void,
  showNotification: boolean = true
): Promise<VersionInfo | false> {
  try {
    const latest = await fetchVersionWithFallback(12000);

    const versionFile = new ExpoFile(VERSION_PATH);
    if (await versionFile.exists) {
      const localContent = await versionFile.text();
      const local: VersionInfo = JSON.parse(localContent);
      const dbReady = await isDataReady();
      if (
        dbReady &&
        local.commit === latest.commit &&
        Boolean(local.sqlite_bundle) === Boolean(latest.sqlite_bundle)
      ) {
        console.log("Data is already up to date.");
        return false;
      }
    }

    // Notify user that an update is available
    if (showNotification) {
      Alert.alert(
        "New Sutta Data Available",
        "A new pre-indexed version of the canonical texts and translations is available. Would you like to update now?",
        [
          { text: "Later", style: "cancel" },
          {
            text: "Update",
            onPress: () => {
              console.log("User requested update via Alert");
              if (onUpdateAction) {
                onUpdateAction();
              }
            },
          },
        ],
        { cancelable: true }
      );
    }

    return latest;
  } catch (error) {
    console.log("Offline or network unreachable during update check:", error);
    return false;
  }
}

export type SyncStage =
  | 'checking'
  | 'downloading'
  | 'extracting'
  | 'optimizing'
  | 'indexing_db'
  | 'search_indexing'
  | 'complete'
  | 'failed';

export interface SyncProgress {
  percent: number | null;
  message: string;
  stage?: SyncStage;
}

export async function syncData(
  onProgress: (progress: SyncProgress) => void,
): Promise<boolean> {
  try {
    isSyncActive = true;
    onProgress({ percent: 0, message: "Checking for updates...", stage: 'checking' });
    updateSyncNotification("Sutta Library Sync", "Checking for database updates...");

    const ready = await isDataReady();
    const updateInfo = await checkForUpdates(undefined, false);

    // If data is ready and no updates are available, skip.
    if (ready && !updateInfo) {
      console.log("Data is ready and no updates found. Skipping sync.");
      isSyncActive = false;
      onProgress({ percent: 1, message: "Data is up to date", stage: 'complete' });
      await Notifications.dismissNotificationAsync(SYNC_NOTIF_ID);
      return true;
    }

    // If updateInfo is false but we are not ready, retrieve version info
    let finalUpdateInfo = updateInfo;
    if (!finalUpdateInfo) {
      try {
        finalUpdateInfo = await fetchVersionWithFallback(15000);
      } catch (e) {
        console.warn("Version metadata fetch failed in syncData, using fallback:", e);
        if (!ready) {
          finalUpdateInfo = {
            commit: "initial",
            updated_at: new Date().toISOString(),
          };
        }
      }
    }

    if (!finalUpdateInfo) {
      throw new Error("Could not retrieve version information for sync.");
    }

    console.log("Starting database bundle download...");
    onProgress({ percent: 0, message: "Connecting to server...", stage: 'downloading' });
    updateSyncNotification("Sutta Library Sync", "Connecting to server...");

    // Note: Keep the existing DB connection intact during the network download
    // to avoid SQLite close/SSL native races (SADDHAMMA-6 / SADDHAMMA-36).
    // The DB is closed right before extracting and swapping the file.

    const cacheZipFile = new ExpoFile(CACHE_ZIP_PATH);
    if (await cacheZipFile.exists) {
      try { await cacheZipFile.delete(); } catch {}
    }

    let lastNotifTime = 0;
    let lastUiUpdateTime = 0;
    let lastReportedPercent: number | null = -1;

    let result: { uri: string } | null = null;
    let lastDownloadError: unknown;

    for (const base of RELEASE_BASES) {
      if (await cacheZipFile.exists) {
        try { await cacheZipFile.delete(); } catch {}
      }

      const zipUrl = `${base}/sutta_db.zip`;
      console.log(`Downloading database bundle from ${zipUrl}...`);

      try {
        const downloadTask = ExpoFile.createDownloadTask(zipUrl, cacheZipFile, {
          onProgress: (progress) => {
            const hasTotal = typeof progress.totalBytes === "number" && progress.totalBytes > 0;
            const percent = hasTotal
              ? Math.min(100, Math.max(0, Math.round((progress.bytesWritten / progress.totalBytes) * 100)))
              : null;

            const now = Date.now();
            // Throttle React UI progress updates to avoid flooding the JS bridge
            if (
              percent === 100 ||
              (percent !== lastReportedPercent && now - lastUiUpdateTime >= 150) ||
              (percent === null && now - lastUiUpdateTime >= 250)
            ) {
              lastUiUpdateTime = now;
              lastReportedPercent = percent;
              onProgress({
                percent: percent !== null ? percent / 100 : null,
                message: "Downloading pre-indexed database...",
                stage: 'downloading',
              });
            }

            // Throttle system notification updates to every 1.5s
            if (now - lastNotifTime > 1500 || percent === 100) {
              lastNotifTime = now;
              updateSyncNotification(
                "Sutta Library Sync",
                percent !== null
                  ? `Downloading pre-indexed database... ${percent}%`
                  : "Downloading pre-indexed database..."
              );
            }
          }
        });

        const downloaded = await downloadTask.downloadAsync();
        if (downloaded) {
          result = downloaded;
          break;
        }
        throw new Error(`Download returned empty result from ${zipUrl}`);
      } catch (err) {
        lastDownloadError = err;
        console.warn(`Download failed from ${base}, trying next mirror...`, err);
      }
    }

    if (!result) throw lastDownloadError ?? new Error("Download failed from all mirrors");

    onProgress({ percent: null, message: "Installing database...", stage: 'extracting' });
    updateSyncNotification("Sutta Library Sync", "Installing database...");

    // Ensure SQLite locks are released before extraction/replacement
    await closeDb();

    // 2. Prepare staging directory
    const stagingDir = new Directory(STAGING_DIR_URI);
    if (await stagingDir.exists) {
      try { await stagingDir.delete(); } catch {}
    }
    await stagingDir.create({ intermediates: true });

    // 3. Unzip the single sqlite database file from archive into staging
    await unzip(result.uri, stagingDir.uri);

    // 4. Locate extracted sqlite file
    const stagedDbFile = new ExpoFile(stagingDir, "sutta_db.sqlite");
    if (!(await stagedDbFile.exists)) {
      throw new Error("Extracted archive did not contain sutta_db.sqlite");
    }

    // 5. Ensure target SQLite directory exists
    const sqliteDirUri = getSqliteDirUri();
    const sqliteDir = new Directory(sqliteDirUri);
    if (!(await sqliteDir.exists)) {
      await sqliteDir.create({ intermediates: true });
    }

    // 6. Delete old WAL / SHM / journal files to prevent corruption with replaced DB
    for (const sidecarName of ["sutta_db.sqlite-wal", "sutta_db.sqlite-shm", "sutta_db.sqlite-journal"]) {
      try {
        const sidecarFile = new ExpoFile(sqliteDir, sidecarName);
        if (await sidecarFile.exists) await sidecarFile.delete();
      } catch (e) {
        console.warn(`Could not remove old ${sidecarName}:`, e);
      }
    }

    // 7. Replace the database file with the newly extracted pre-indexed database
    const targetDbFile = new ExpoFile(sqliteDir, "sutta_db.sqlite");
    if (await targetDbFile.exists) {
      try { await targetDbFile.delete(); } catch {}
    }
    await stagedDbFile.move(targetDbFile);

    // 8. Clean up staging directory and downloaded zip
    try {
      await stagingDir.delete();
      if (await cacheZipFile.exists) await cacheZipFile.delete();
    } catch {}

    // 9. Reopen database connection to verify ready state before recording version
    console.log("Verifying new database instance...");
    const db = await getDb();
    const countCheck = await db.getFirstAsync<{ count: number }>("SELECT count(*) as count FROM sutta_index");
    const menuCheck = await db.getFirstAsync<{ count: number }>("SELECT count(*) as count FROM menus");
    if ((countCheck?.count || 0) === 0 || (menuCheck?.count || 0) === 0) {
      throw new Error("Installed database is empty or missing menu data.");
    }
    console.log(`Database ready with ${countCheck?.count || 0} suttas and ${menuCheck?.count || 0} menus.`);

    // 10. Save version info after verification succeeds
    const dataDir = new Directory(DATA_DIR_URI);
    if (!(await dataDir.exists)) {
      await dataDir.create({ intermediates: true });
    }
    const versionFile = new ExpoFile(VERSION_PATH);
    await versionFile.write(JSON.stringify(finalUpdateInfo));

    console.log("Sync complete!");
    onProgress({ percent: 1, message: "Sync complete!", stage: 'complete' });
    await completeSyncNotification();

    Alert.alert(
      "Sync Complete",
      "Sutta library and pre-indexed search have been successfully installed and are ready for offline use.",
      [{ text: "OK" }],
      { cancelable: true }
    );
    return true;
  } catch (error) {
    console.error("Sync error:", error);
    isSyncActive = false;
    if (activeNotificationPromise) {
      try { await activeNotificationPromise; } catch {}
    }
    onProgress({ percent: null, message: "Sync failed!", stage: 'failed' });
    try { await Notifications.dismissNotificationAsync(SYNC_NOTIF_ID); } catch {}
    Alert.alert(
      "Sync Failed",
      "An error occurred while synchronizing the Sutta library. Please check your internet connection.",
      [{ text: "OK" }],
      { cancelable: true }
    );
    return false;
  }
}

/**
 * Applies a previously downloaded pending database bundle safely (called before/during restart).
 * Returns true if an update was applied.
 */
export async function applyPendingDatabaseUpdate(): Promise<boolean> {
  if (isApplyingPendingUpdate) return false;
  try {
    const pendingZip = new ExpoFile(PENDING_ZIP_PATH);
    const pendingVer = new ExpoFile(PENDING_VERSION_PATH);
    if (!(await pendingZip.exists) || !(await pendingVer.exists)) {
      return false;
    }

    isApplyingPendingUpdate = true;
    const versionRaw = await pendingVer.text();
    const versionInfo: VersionInfo = JSON.parse(versionRaw);

    console.log("[SilentSync] Applying staged database update...");
    console.log("[SilentSync] Pending zip:", pendingZip.uri, "size:", pendingZip.size ?? "unknown");
    await closeDb();

    const stagingDir = new Directory(STAGING_DIR_URI);
    if (await stagingDir.exists) {
      console.log("[SilentSync] Cleaning old staging dir...");
      try { await stagingDir.delete(); } catch (e) { console.warn("[SilentSync] stagingDir delete warn:", e); }
    }
    await stagingDir.create({ intermediates: true });

    console.log("[SilentSync] Unzipping staged archive...");
    await unzip(pendingZip.uri, stagingDir.uri);
    console.log("[SilentSync] Unzip complete, locating sutta_db.sqlite...");

    const stagedDbFile = new ExpoFile(stagingDir, "sutta_db.sqlite");
    if (!(await stagedDbFile.exists)) {
      throw new Error("Staged archive did not contain sutta_db.sqlite");
    }

    const sqliteDirUri = getSqliteDirUri();
    const sqliteDir = new Directory(sqliteDirUri);
    if (!(await sqliteDir.exists)) {
      await sqliteDir.create({ intermediates: true });
    }

    for (const sidecarName of ["sutta_db.sqlite-wal", "sutta_db.sqlite-shm", "sutta_db.sqlite-journal"]) {
      try {
        const sidecarFile = new ExpoFile(sqliteDir, sidecarName);
        if (await sidecarFile.exists) await sidecarFile.delete();
      } catch {}
    }

    const targetDbFile = new ExpoFile(sqliteDir, "sutta_db.sqlite");
    if (await targetDbFile.exists) {
      try { await targetDbFile.delete(); } catch {}
    }
    console.log("[SilentSync] Moving extracted DB into place...");
    await stagedDbFile.move(targetDbFile);

    // Clean up staging and pending artifacts
    try { await stagingDir.delete(); } catch {}
    try { await pendingZip.delete(); } catch {}
    try { await pendingVer.delete(); } catch {}

    // Verify reopened database before recording new version
    const db = await getDb();
    const countCheck = await db.getFirstAsync<{ count: number }>("SELECT count(*) as count FROM sutta_index");
    if ((countCheck?.count || 0) === 0) {
      throw new Error("Applied staged database is empty.");
    }

    const dataDir = new Directory(DATA_DIR_URI);
    if (!(await dataDir.exists)) {
      await dataDir.create({ intermediates: true });
    }
    const versionFile = new ExpoFile(VERSION_PATH);
    await versionFile.write(JSON.stringify(versionInfo));

    console.log("[SilentSync] Staged database update applied successfully.");
    return true;
  } catch (error) {
    console.warn("[SilentSync] Failed to apply pending database update:", error);
    // Clean up broken staged artifacts so we don't retry-loop on crash
    try {
      const pendingZip = new ExpoFile(PENDING_ZIP_PATH);
      if (await pendingZip.exists) await pendingZip.delete();
    } catch {}
    try {
      const pendingVer = new ExpoFile(PENDING_VERSION_PATH);
      if (await pendingVer.exists) await pendingVer.delete();
    } catch {}
    return false;
  } finally {
    isApplyingPendingUpdate = false;
  }
}

/**
 * Checks for a newer Sutta DB release and silently downloads it to a staging file
 * without interrupting reading or closing the active database connection.
 * Returns the staged VersionInfo when ready to apply on restart, or null otherwise.
 */
export async function silentBackgroundSync(): Promise<VersionInfo | null> {
  if (isSyncActive || isSilentSyncActive) return null;

  try {
    const ready = await isDataReady();
    if (!ready) return null;

    isSilentSyncActive = true;

    const latest = await fetchVersionWithFallback(10000);
    const local = await getLocalVersion();

    if (
      local &&
      local.commit === latest.commit &&
      Boolean(local.sqlite_bundle) === Boolean(latest.sqlite_bundle)
    ) {
      return null;
    }

    // Check if this exact version is already staged and ready to apply
    const pendingZip = new ExpoFile(PENDING_ZIP_PATH);
    const pendingVer = new ExpoFile(PENDING_VERSION_PATH);
    if ((await pendingZip.exists) && (await pendingVer.exists)) {
      try {
        const staged: VersionInfo = JSON.parse(await pendingVer.text());
        if (staged.commit === latest.commit) {
          return staged;
        }
      } catch {}
    }

    console.log("[SilentSync] New database update found, downloading silently in background...");
    for (const base of RELEASE_BASES) {
      if (await pendingZip.exists) {
        try { await pendingZip.delete(); } catch {}
      }

      try {
        const downloadTask = ExpoFile.createDownloadTask(`${base}/sutta_db.zip`, pendingZip);
        const downloaded = await downloadTask.downloadAsync();
        if (downloaded) {
          await pendingVer.write(JSON.stringify(latest));
          console.log("[SilentSync] Background download complete and staged for restart.");
          return latest;
        }
      } catch (err) {
        console.warn(`[SilentSync] Download failed from ${base}, trying next mirror...`, err);
      }
    }

    // Cleanup incomplete zip if all mirrors failed
    if (await pendingZip.exists) {
      try { await pendingZip.delete(); } catch {}
    }
    return null;
  } catch (error) {
    console.log("[SilentSync] Skipped (offline or error):", error);
    return null;
  } finally {
    isSilentSyncActive = false;
  }
}
