export { SherpaTTSAdapter } from "./native/SherpaTTSAdapter";
export { ExpoSpeechAdapter } from "./native/ExpoSpeechAdapter";
export { ttsManager } from "./services/TTSManager";
export { ttsModelManager, TTSModelManager } from "./services/TTSModelManager";
export { downloadFileWithRetry } from "./services/TTSDownloader";
export {
  DEFAULT_PALI_PRONUNCIATION_DICT,
  cleanForSpeech,
  prepareTextForTTS,
} from "./services/TTSTextProcessor";
export {
  TTS_AUDIO_CACHE_ROOT_URI,
  buildSuttaCacheKey,
  getSuttaCacheDirUri,
  getCachedSegmentUri,
  isCachedSegmentReady,
  isSuttaAudioCached,
  markSuttaAudioCached,
  ensureSuttaCacheDir,
  clearAllCachedSuttaAudio,
} from "./services/TTSAudioCache";
export { useTTSModel } from "./hooks/useTTSModel";
export { ModelDownloadScreen } from "./components/ModelDownloadScreen";
export {
  KOKORO_MODEL_ID,
  KOKORO_MODEL_VERSION,
  TTS_CDN_BASE_URL,
  TTS_MODEL_DIR_URI,
  TTS_STAGING_DIR_URI,
  TTS_TEMP_AUDIO_DIR_URI,
  SHERPA_DEFAULT_NUM_THREADS,
  TTS_SPEED_PRESETS,
  PIPER_VOICE_PACKS,
  PIPER_ENGLISH_VOICES,
  KOKORO_ENGLISH_VOICES,
  DEFAULT_KOKORO_VOICE,
} from "./constants/tts.config";
export type { OfflineVoicePack } from "./constants/tts.config";
export type {
  TTSEngineType,
  TTSVoiceOption,
  TTSSpeakOptions,
  TTSModelManifest,
  TTSModelManifestFile,
  TTSManager,
} from "./types/tts.types";
