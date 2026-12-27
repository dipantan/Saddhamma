import { ExpoSpeechAdapter } from "@/features/tts/native/ExpoSpeechAdapter";
import { SherpaTTSAdapter } from "@/features/tts/native/SherpaTTSAdapter";
import { prepareTextForTTS } from "@/features/tts/services/TTSTextProcessor";
import type {
  TTSEngineType,
  TTSManager,
  TTSSpeakOptions,
} from "@/features/tts/types/tts.types";

/**
 * Central TTS orchestrator.
 * Automatically uses Kokoro-82M (Sherpa-ONNX) when the offline model is installed
 * and healthy, and falls back seamlessly to built-in Expo Speech otherwise.
 */
class TTSManagerService implements TTSManager {
  private sherpaAdapter = new SherpaTTSAdapter();
  private systemAdapter = new ExpoSpeechAdapter();
  private activeAdapter: TTSManager = this.systemAdapter;
  private preferredEngine: TTSEngineType = "kokoro";

  get engineType(): TTSEngineType {
    return this.activeAdapter.engineType;
  }

  async setPreferredEngine(engine: TTSEngineType): Promise<void> {
    this.preferredEngine = engine;
    await this.initialize();
  }

  async switchOfflineModelDir(modelDirUri: string): Promise<void> {
    await this.sherpaAdapter.setModelDirUri(modelDirUri);
    await this.initialize();
  }

  async initialize(): Promise<void> {
    await this.systemAdapter.initialize();
    await this.sherpaAdapter.initialize();

    if (
      this.preferredEngine === "kokoro" &&
      (await this.sherpaAdapter.isModelInstalled())
    ) {
      this.activeAdapter = this.sherpaAdapter;
    } else {
      this.activeAdapter = this.systemAdapter;
    }
  }

  async isModelInstalled(): Promise<boolean> {
    return this.sherpaAdapter.isModelInstalled();
  }

  async downloadModel(onProgress: (progress: number) => void): Promise<void> {
    await this.sherpaAdapter.downloadModel(onProgress);
  }

  async loadModel(): Promise<void> {
    if (this.activeAdapter.engineType === "kokoro") {
      try {
        await this.sherpaAdapter.loadModel();
      } catch (err) {
        console.warn("[TTS] Failed to load Kokoro model, falling back to system TTS:", err);
        this.activeAdapter = this.systemAdapter;
      }
    }
  }

  async speak(text: string, options?: TTSSpeakOptions): Promise<void> {
    const processedText =
      this.activeAdapter.engineType === "kokoro"
        ? prepareTextForTTS(text)
        : text;

    if (!processedText.trim()) {
      options?.onDone?.();
      return;
    }

    try {
      await this.activeAdapter.speak(processedText, options);
    } catch (err) {
      if (this.activeAdapter.engineType === "kokoro") {
        console.warn("[TTS] Kokoro synthesis failed, falling back to system TTS:", err);
        this.activeAdapter = this.systemAdapter;
        await this.systemAdapter.speak(text, options);
      } else {
        throw err;
      }
    }
  }

  /**
   * Pre-synthesizes the next passage in the background when Kokoro is active.
   */
  prefetch(text: string, options?: TTSSpeakOptions): void {
    if (this.activeAdapter.engineType !== "kokoro") return;
    const processedText = prepareTextForTTS(text);
    if (!processedText.trim()) return;
    this.sherpaAdapter.prefetch(processedText, options).catch(() => {});
  }

  /**
   * Synthesizes a single segment directly to a persistent cache file (Kokoro only).
   */
  async synthesizeToPath(
    text: string,
    destinationUri: string,
    options?: TTSSpeakOptions
  ): Promise<void> {
    const processedText = prepareTextForTTS(text);
    if (!processedText.trim()) return;
    await this.sherpaAdapter.synthesizeToPath(processedText, destinationUri, options);
  }

  /**
   * Plays a pre-cached persistent WAV file with zero synthesis overhead.
   */
  async playCachedFile(wavUri: string, options?: TTSSpeakOptions): Promise<void> {
    await this.sherpaAdapter.playCachedFile(wavUri, options);
  }

  async pause(): Promise<void> {
    await this.activeAdapter.pause();
  }

  async resume(): Promise<void> {
    await this.activeAdapter.resume();
  }

  async stop(): Promise<void> {
    await this.sherpaAdapter.stop();
    await this.systemAdapter.stop();
  }

  async release(): Promise<void> {
    await this.sherpaAdapter.release();
    await this.systemAdapter.release();
    this.activeAdapter = this.systemAdapter;
  }
}

export const ttsManager = new TTSManagerService();
