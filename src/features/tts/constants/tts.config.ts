import { Paths } from "expo-file-system";
import type { TTSVoiceOption } from "@/features/tts/types/tts.types";

export const KOKORO_MODEL_ID = "kokoro-en-v0_19";
export const KOKORO_MODEL_VERSION = "0.19";

/** Cloudflare R2 CDN prefix for downloadable TTS model files. */
export const TTS_CDN_BASE_URL =
  "https://pub-7e9ebf6b1f8d4236bb2c4e860621387d.r2.dev/tts";

export const TTS_MODEL_DIR_URI = `${Paths.document.uri}models/${KOKORO_MODEL_ID}/`;
export const TTS_STAGING_DIR_URI = `${Paths.cache.uri}tts_staging/${KOKORO_MODEL_ID}/`;
export const TTS_TEMP_AUDIO_DIR_URI = `${Paths.cache.uri}tts_audio/`;

/** Balanced CPU thread count for fast Kokoro int8 synthesis without starving UI. */
export const SHERPA_DEFAULT_NUM_THREADS = 4;

export const TTS_SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5] as const;

export const KOKORO_ENGLISH_VOICES: readonly TTSVoiceOption[] = [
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
] as const;

export const DEFAULT_KOKORO_VOICE = KOKORO_ENGLISH_VOICES[0];
