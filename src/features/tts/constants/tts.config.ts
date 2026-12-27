import { Paths } from "expo-file-system";
import type { TTSVoiceOption } from "@/features/tts/types/tts.types";

export const KOKORO_MODEL_ID = "kokoro-en-v0_19";
export const KOKORO_MODEL_VERSION = "0.19";

export const PIPER_MODEL_ID = "vits-piper-en_GB-alan-medium";
export const PIPER_MODEL_VERSION = "1.0";

/** Active downloadable neural model preset for fast A/B testing ("piper" | "kokoro"). */
export const ACTIVE_OFFLINE_MODEL_TYPE: "vits" | "kokoro" = "vits";
export const ACTIVE_MODEL_ID =
  ACTIVE_OFFLINE_MODEL_TYPE === "vits" ? PIPER_MODEL_ID : KOKORO_MODEL_ID;
export const ACTIVE_MODEL_VERSION =
  ACTIVE_OFFLINE_MODEL_TYPE === "vits" ? PIPER_MODEL_VERSION : KOKORO_MODEL_VERSION;

/** Cloudflare R2 custom domain CDN prefix for fast edge-cached TTS downloads. */
export const TTS_CDN_BASE_URL = "https://cdn.saddhamma.online/tts";

export const TTS_MODEL_DIR_URI = `${Paths.document.uri}models/${ACTIVE_MODEL_ID}/`;
export const TTS_STAGING_DIR_URI = `${Paths.cache.uri}tts_staging/${ACTIVE_MODEL_ID}/`;
export const TTS_TEMP_AUDIO_DIR_URI = `${Paths.cache.uri}tts_audio/`;

/** Balanced CPU thread count for fast int8/VITS synthesis without starving UI. */
export const SHERPA_DEFAULT_NUM_THREADS = 4;

export const TTS_SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5] as const;

export interface OfflineVoicePack {
  id: string;
  modelId: string;
  label: string;
  description: string;
  flag: string;
  accent: "en-GB" | "en-US";
  modelType: "vits";
  sizeLabel: string;
  manifestUrl: string;
  modelDirUri: string;
  stagingDirUri: string;
}

export const PIPER_VOICE_PACKS: readonly OfflineVoicePack[] = [
  {
    id: "en_GB-alan-medium",
    modelId: "vits-piper-en_GB-alan-medium",
    label: "Alan",
    description: "Calm British male voice",
    flag: "🇬🇧",
    accent: "en-GB",
    modelType: "vits",
    sizeLabel: "~69 MB",
    manifestUrl: `${TTS_CDN_BASE_URL}/vits-piper-en_GB-alan-medium/manifest.json`,
    modelDirUri: `${Paths.document.uri}models/vits-piper-en_GB-alan-medium/`,
    stagingDirUri: `${Paths.cache.uri}tts_staging/vits-piper-en_GB-alan-medium/`,
  },
  {
    id: "en_GB-cori-medium",
    modelId: "vits-piper-en_GB-cori-medium",
    label: "Cori",
    description: "Warm British female voice",
    flag: "🇬🇧",
    accent: "en-GB",
    modelType: "vits",
    sizeLabel: "~69 MB",
    manifestUrl: `${TTS_CDN_BASE_URL}/vits-piper-en_GB-cori-medium/manifest.json`,
    modelDirUri: `${Paths.document.uri}models/vits-piper-en_GB-cori-medium/`,
    stagingDirUri: `${Paths.cache.uri}tts_staging/vits-piper-en_GB-cori-medium/`,
  },
  {
    id: "en_US-lessac-medium",
    modelId: "vits-piper-en_US-lessac-medium",
    label: "Lessac",
    description: "Clear American female voice",
    flag: "🇺🇸",
    accent: "en-US",
    modelType: "vits",
    sizeLabel: "~69 MB",
    manifestUrl: `${TTS_CDN_BASE_URL}/vits-piper-en_US-lessac-medium/manifest.json`,
    modelDirUri: `${Paths.document.uri}models/vits-piper-en_US-lessac-medium/`,
    stagingDirUri: `${Paths.cache.uri}tts_staging/vits-piper-en_US-lessac-medium/`,
  },
] as const;

export const PIPER_ENGLISH_VOICES: readonly TTSVoiceOption[] = PIPER_VOICE_PACKS.map(
  (pack) => ({
    id: pack.id,
    label: `${pack.label} (${pack.accent === "en-GB" ? "British" : "American"})`,
    language: "en",
    accent: pack.accent,
    engine: "kokoro",
    speakerId: 0,
  })
);

export const KOKORO_ENGLISH_VOICES: readonly TTSVoiceOption[] =
  ACTIVE_OFFLINE_MODEL_TYPE === "vits"
    ? PIPER_ENGLISH_VOICES
    : ([
        {
          id: "bf_emma",
          label: "Emma (British)",
          language: "en",
          accent: "en-GB",
          engine: "kokoro",
          speakerId: 7,
        },
        {
          id: "bm_george",
          label: "George (British)",
          language: "en",
          accent: "en-GB",
          engine: "kokoro",
          speakerId: 9,
        },
      ] as const);

export const DEFAULT_KOKORO_VOICE = KOKORO_ENGLISH_VOICES[0];
