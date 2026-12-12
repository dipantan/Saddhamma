import { Directory, File as ExpoFile, Paths } from "expo-file-system";
import * as SQLite from "expo-sqlite";
import { unzip } from "react-native-zip-archive";
import { getSqliteDirUri } from "@/services/DataService";

const DPD_API_URL = "https://www.dpdict.net/search_json";
const DPD_RELEASE_API = "https://api.github.com/repos/digitalpalidictionary/dpd-db/releases/latest";
const DPD_ZIP_URL = "https://github.com/digitalpalidictionary/dpd-db/releases/latest/download/dpd-mobile-db.zip";

const DPD_CACHE_DB_NAME = "dpd_cache.sqlite";
const DPD_OFFLINE_DB_NAME = "dpd_mobile.sqlite";
const DPD_VERSION_PATH = `${Paths.document.uri}dpd_version.json`;
const DPD_CACHE_ZIP_PATH = `${Paths.cache.uri}dpd-mobile-db.zip`;
const DPD_STAGING_DIR = `${Paths.cache.uri}dpd_staging/`;

export interface DpdEntry {
  headword: string;
  pos: string;
  meaning: string;
  detail?: string;
  source: "offline-db" | "cache" | "api";
}

export interface OfflineDpdStatus {
  installed: boolean;
  tag?: string;
  sizeMB?: number;
}

let cacheDbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let offlineDbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>?/gm, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeFuzzyPali(word: string): string {
  return word
    .toLowerCase()
    .trim()
    .replace(/[ā]/g, "a")
    .replace(/[ī]/g, "i")
    .replace(/[ū]/g, "u")
    .replace(/[ṃṁ]/g, "m")
    .replace(/[ṅñṇ]/g, "n")
    .replace(/[ṭ]/g, "t")
    .replace(/[ḍ]/g, "d")
    .replace(/[ḷ]/g, "l")
    .replace(/[^a-z]/g, "");
}

async function getCacheDb(): Promise<SQLite.SQLiteDatabase> {
  if (!cacheDbPromise) {
    cacheDbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DPD_CACHE_DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS dpd_cache (
          query TEXT PRIMARY KEY,
          entries_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      return db;
    })();
  }
  return cacheDbPromise;
}

async function getOfflineDb(): Promise<SQLite.SQLiteDatabase | null> {
  const dbFile = new ExpoFile(`${getSqliteDirUri()}${DPD_OFFLINE_DB_NAME}`);
  if (!(await dbFile.exists)) return null;

  if (!offlineDbPromise) {
    offlineDbPromise = SQLite.openDatabaseAsync(DPD_OFFLINE_DB_NAME);
  }
  return offlineDbPromise;
}

export async function closeOfflineDpdDb(): Promise<void> {
  const pending = offlineDbPromise;
  offlineDbPromise = null;
  if (pending) {
    try {
      const db = await pending;
      await db.closeAsync();
    } catch (e) {
      console.warn("[DPD] Error closing offline DB:", e);
    }
  }
}

function parseDpdSummaryHtml(summaryHtml: string): DpdEntry[] {
  if (!summaryHtml) return [];
  const entries: DpdEntry[] = [];
  const pRegex = /<p\s+class=["']summary["'][^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(summaryHtml)) !== null) {
    const inner = match[1];
    const headMatch = inner.match(/<a[^>]*class=["']summary-link["'][^>]*>([\s\S]*?)<\/a>/i);
    const meaningMatch = inner.match(/<b>([\s\S]*?)<\/b>/i);

    const headword = headMatch ? stripHtmlTags(headMatch[1]) : "";
    const meaning = meaningMatch ? stripHtmlTags(meaningMatch[1]) : "";

    // Extract POS between </a> and <b>
    let pos = "";
    if (headMatch && meaningMatch) {
      const afterHead = inner.slice(inner.indexOf("</a>") + 4, inner.indexOf("<b>"));
      pos = stripHtmlTags(afterHead);
    }

    const fullText = stripHtmlTags(inner).replace(/►/g, "").trim();
    if (headword || fullText) {
      entries.push({
        headword: headword || fullText.split(" ")[0],
        pos,
        meaning: meaning || fullText,
        detail: fullText,
        source: "api",
      });
    }
  }

  return entries;
}

async function lookupInOfflineDb(query: string): Promise<DpdEntry[]> {
  const db = await getOfflineDb();
  if (!db) return [];

  const clean = query.toLowerCase().trim();
  const fuzzy = normalizeFuzzyPali(clean);

  try {
    let row = await db.getFirstAsync<{ headwords: string }>(
      "SELECT headwords FROM lookup WHERE lookup_key = ? LIMIT 1",
      [clean]
    );
    if (!row && fuzzy) {
      row = await db.getFirstAsync<{ headwords: string }>(
        "SELECT headwords FROM lookup WHERE fuzzy_key = ? LIMIT 1",
        [fuzzy]
      );
    }

    if (!row?.headwords) return [];

    let ids: number[] = [];
    try {
      const parsed = JSON.parse(row.headwords);
      if (Array.isArray(parsed)) {
        ids = parsed.filter((id) => typeof id === "number").slice(0, 15);
      }
    } catch {
      return [];
    }

    if (ids.length === 0) return [];

    const placeholders = ids.map(() => "?").join(",");
    const headwordRows = await db.getAllAsync<any>(
      `SELECT lemma_1, pos, grammar, meaning_1, meaning_2, meaning_lit, construction, root_key, sanskrit
       FROM dpd_headwords
       WHERE id IN (${placeholders})`,
      ids
    );

    return headwordRows.map((r) => {
      const meaningParts = [r.meaning_1, r.meaning_2].filter(Boolean);
      const detailParts: string[] = [];
      if (r.grammar) detailParts.push(r.grammar);
      if (r.construction) detailParts.push(`[${r.construction}]`);
      if (r.root_key) detailParts.push(`√${r.root_key}`);
      if (r.meaning_lit) detailParts.push(`lit. ${r.meaning_lit}`);
      if (r.sanskrit) detailParts.push(`Skt: ${r.sanskrit}`);

      return {
        headword: r.lemma_1 || clean,
        pos: r.pos || "",
        meaning: meaningParts.join("; ") || "(no gloss)",
        detail: detailParts.join(" • ") || undefined,
        source: "offline-db" as const,
      };
    });
  } catch (e) {
    console.warn("[DPD] Offline lookup error:", e);
    return [];
  }
}

/**
 * Looks up a Pāli word or English term in DPD:
 * 1. Full offline DPD SQLite DB (if downloaded)
 * 2. Local SQLite cache of previous DPD API lookups
 * 3. Online dpdict.net/search_json API (and caches result offline)
 */
export async function lookupDpd(query: string): Promise<{
  entries: DpdEntry[];
  fromOfflineDb: boolean;
  offlineFallbackOnly: boolean;
}> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return { entries: [], fromOfflineDb: false, offlineFallbackOnly: false };
  }

  // 1. Check full offline DPD DB if installed
  const offlineEntries = await lookupInOfflineDb(normalized);
  if (offlineEntries.length > 0) {
    return { entries: offlineEntries, fromOfflineDb: true, offlineFallbackOnly: false };
  }

  // 2. Check local SQLite cache
  try {
    const cacheDb = await getCacheDb();
    const cached = await cacheDb.getFirstAsync<{ entries_json: string }>(
      "SELECT entries_json FROM dpd_cache WHERE query = ? LIMIT 1",
      [normalized]
    );
    if (cached?.entries_json) {
      const parsed = JSON.parse(cached.entries_json) as DpdEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {
          entries: parsed.map((e) => ({ ...e, source: "cache" })),
          fromOfflineDb: false,
          offlineFallbackOnly: false,
        };
      }
    }
  } catch (e) {
    console.warn("[DPD] Cache read error:", e);
  }

  // 3. Fetch from dpdict.net/search_json
  try {
    const url = `${DPD_API_URL}?q=${encodeURIComponent(normalized)}`;
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("DPD lookup timed out")), 10000)
    );
    const res = await Promise.race([fetch(url), timeoutPromise]);
    if (!res || !res.ok) {
      throw new Error(`DPD API HTTP ${res?.status ?? "error"}`);
    }

    const json = await res.json();
    const entries = parseDpdSummaryHtml(json?.summary_html || "");

    if (entries.length > 0) {
      try {
        const cacheDb = await getCacheDb();
        await cacheDb.runAsync(
          "INSERT OR REPLACE INTO dpd_cache (query, entries_json, updated_at) VALUES (?, ?, ?)",
          [normalized, JSON.stringify(entries), Date.now()]
        );
      } catch (cacheErr) {
        console.warn("[DPD] Failed to cache result:", cacheErr);
      }
    }

    return { entries, fromOfflineDb: false, offlineFallbackOnly: false };
  } catch (err) {
    console.warn("[DPD] Online lookup failed:", err);
    return { entries: [], fromOfflineDb: false, offlineFallbackOnly: true };
  }
}

export async function getOfflineDpdStatus(): Promise<OfflineDpdStatus> {
  const dbFile = new ExpoFile(`${getSqliteDirUri()}${DPD_OFFLINE_DB_NAME}`);
  if (!(await dbFile.exists)) {
    return { installed: false };
  }

  let tag: string | undefined;
  try {
    const versionFile = new ExpoFile(DPD_VERSION_PATH);
    if (await versionFile.exists) {
      const parsed = JSON.parse(await versionFile.text());
      tag = parsed?.tag;
    }
  } catch {}

  const sizeMB = typeof dbFile.size === "number" ? Math.round(dbFile.size / (1024 * 1024)) : undefined;
  return { installed: true, tag, sizeMB };
}

export async function downloadOfflineDpd(
  onProgress: (percent: number | null, message: string) => void
): Promise<boolean> {
  try {
    onProgress(0, "Checking latest DPD release...");

    let tag = "latest";
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Release check timeout")), 8000)
      );
      const res = await Promise.race([fetch(DPD_RELEASE_API), timeoutPromise]);
      if (res && res.ok) {
        const json = await res.json();
        if (json?.tag_name) tag = json.tag_name;
      }
    } catch {}

    await closeOfflineDpdDb();

    const cacheZip = new ExpoFile(DPD_CACHE_ZIP_PATH);
    if (await cacheZip.exists) {
      try { await cacheZip.delete(); } catch {}
    }

    let lastUpdate = 0;
    let lastPercent: number | null = -1;

    onProgress(0, "Downloading DPD database (~196 MB)...");
    const task = ExpoFile.createDownloadTask(DPD_ZIP_URL, cacheZip, {
      onProgress: (progress) => {
        const hasTotal = typeof progress.totalBytes === "number" && progress.totalBytes > 0;
        const pct = hasTotal
          ? Math.min(100, Math.max(0, Math.round((progress.bytesWritten / progress.totalBytes) * 100)))
          : null;
        const now = Date.now();
        if (pct === 100 || (pct !== lastPercent && now - lastUpdate >= 250)) {
          lastUpdate = now;
          lastPercent = pct;
          onProgress(pct !== null ? pct / 100 : null, `Downloading DPD database... ${pct ?? ""}%`);
        }
      },
    });

    const result = await task.downloadAsync();
    if (!result) throw new Error("DPD download failed");

    onProgress(null, "Extracting DPD database...");
    const stagingDir = new Directory(DPD_STAGING_DIR);
    if (await stagingDir.exists) {
      try { await stagingDir.delete(); } catch {}
    }
    await stagingDir.create({ intermediates: true });

    await unzip(result.uri, stagingDir.uri);

    // Locate extracted .db or .sqlite file
    const items = stagingDir.list();
    const extractedDb = items.find(
      (item): item is ExpoFile =>
        item instanceof ExpoFile &&
        (item.name.endsWith(".db") || item.name.endsWith(".sqlite"))
    );

    if (!extractedDb) {
      throw new Error("Extracted DPD archive did not contain a SQLite database file.");
    }

    const sqliteDir = new Directory(getSqliteDirUri());
    if (!(await sqliteDir.exists)) {
      await sqliteDir.create({ intermediates: true });
    }

    for (const sidecar of [
      `${DPD_OFFLINE_DB_NAME}-wal`,
      `${DPD_OFFLINE_DB_NAME}-shm`,
      `${DPD_OFFLINE_DB_NAME}-journal`,
    ]) {
      const f = new ExpoFile(sqliteDir, sidecar);
      if (await f.exists) {
        try { await f.delete(); } catch {}
      }
    }

    const targetDb = new ExpoFile(sqliteDir, DPD_OFFLINE_DB_NAME);
    if (await targetDb.exists) {
      try { await targetDb.delete(); } catch {}
    }
    await extractedDb.move(targetDb);

    try { await stagingDir.delete(); } catch {}
    try { if (await cacheZip.exists) await cacheZip.delete(); } catch {}

    const versionFile = new ExpoFile(DPD_VERSION_PATH);
    await versionFile.write(JSON.stringify({ tag, updatedAt: new Date().toISOString() }));

    onProgress(1, "Offline DPD installed!");
    return true;
  } catch (err) {
    console.error("[DPD] Offline download error:", err);
    return false;
  }
}

export async function removeOfflineDpd(): Promise<void> {
  await closeOfflineDpdDb();
  const sqliteDir = new Directory(getSqliteDirUri());
  for (const name of [
    DPD_OFFLINE_DB_NAME,
    `${DPD_OFFLINE_DB_NAME}-wal`,
    `${DPD_OFFLINE_DB_NAME}-shm`,
    `${DPD_OFFLINE_DB_NAME}-journal`,
  ]) {
    const f = new ExpoFile(sqliteDir, name);
    if (await f.exists) {
      try { await f.delete(); } catch {}
    }
  }
  const versionFile = new ExpoFile(DPD_VERSION_PATH);
  if (await versionFile.exists) {
    try { await versionFile.delete(); } catch {}
  }
}
