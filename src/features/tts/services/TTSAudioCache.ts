import { Directory, File as ExpoFile, Paths } from "expo-file-system";

export const TTS_AUDIO_CACHE_ROOT_URI = `${Paths.document.uri}tts_cache/`;

function sanitizeCacheKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function buildSuttaCacheKey(
  uid: string,
  voiceId: string,
  speed: number
): string {
  const speedTag = speed.toFixed(2).replace(".", "p");
  return sanitizeCacheKey(`${uid}_${voiceId}_${speedTag}`);
}

export function getSuttaCacheDirUri(cacheKey: string): string {
  return `${TTS_AUDIO_CACHE_ROOT_URI}${cacheKey}/`;
}

export function getCachedSegmentUri(cacheKey: string, index: number): string {
  return `${getSuttaCacheDirUri(cacheKey)}seg_${index}.wav`;
}

export async function isSuttaAudioCached(
  cacheKey: string,
  segmentCount: number
): Promise<boolean> {
  if (segmentCount <= 0) return false;
  try {
    const metaFile = new ExpoFile(`${getSuttaCacheDirUri(cacheKey)}meta.json`);
    if (!(await metaFile.exists)) return false;
    const meta = JSON.parse(await metaFile.text()) as { segmentCount?: number };
    return meta.segmentCount === segmentCount;
  } catch {
    return false;
  }
}

export async function markSuttaAudioCached(
  cacheKey: string,
  segmentCount: number
): Promise<void> {
  const dir = new Directory(getSuttaCacheDirUri(cacheKey));
  if (!(await dir.exists)) {
    await dir.create({ intermediates: true });
  }
  const metaFile = new ExpoFile(`${getSuttaCacheDirUri(cacheKey)}meta.json`);
  await metaFile.write(
    JSON.stringify({
      segmentCount,
      cachedAt: new Date().toISOString(),
    })
  );
}

export async function ensureSuttaCacheDir(cacheKey: string): Promise<string> {
  const dirUri = getSuttaCacheDirUri(cacheKey);
  const dir = new Directory(dirUri);
  if (!(await dir.exists)) {
    await dir.create({ intermediates: true });
  }
  return dirUri;
}

export async function isCachedSegmentReady(
  cacheKey: string,
  index: number
): Promise<boolean> {
  try {
    const file = new ExpoFile(getCachedSegmentUri(cacheKey, index));
    return (await file.exists) && (file.size ?? 0) > 44; // valid WAV header > 44 bytes
  } catch {
    return false;
  }
}

export async function clearAllCachedSuttaAudio(): Promise<void> {
  try {
    const root = new Directory(TTS_AUDIO_CACHE_ROOT_URI);
    if (await root.exists) {
      await root.delete();
    }
  } catch {}
}
