import { Directory, File as ExpoFile } from "expo-file-system";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import {
  createTTS,
  saveAudioToFile,
  type TtsEngine,
} from "react-native-sherpa-onnx/tts";
import {
  ACTIVE_OFFLINE_MODEL_TYPE,
  DEFAULT_KOKORO_VOICE,
  SHERPA_DEFAULT_NUM_THREADS,
  TTS_MODEL_DIR_URI,
  TTS_TEMP_AUDIO_DIR_URI,
} from "@/features/tts/constants/tts.config";
import type {
  TTSManager,
  TTSSpeakOptions,
} from "@/features/tts/types/tts.types";

function stripFileScheme(uri: string): string {
  return uri.replace(/^file:\/\//, "");
}

/**
 * Sherpa-ONNX adapter implementing the engine-agnostic TTSManager interface
 * for Kokoro-82M English offline synthesis.
 */
export class SherpaTTSAdapter implements TTSManager {
  readonly engineType = "kokoro" as const;

  private engine: TtsEngine | null = null;
  private player: AudioPlayer | null = null;
  private modelDirUri: string;
  private tempWavPath: string | null = null;
  private prefetchedMap = new Map<string, string>();
  private inflightPrefetch = new Map<string, Promise<string | null>>();
  private synthLock: Promise<void> = Promise.resolve();
  private isPaused = false;
  private activeRunId = 0;

  private buildCacheKey(text: string, options?: TTSSpeakOptions): string {
    const sid = options?.speakerId ?? DEFAULT_KOKORO_VOICE.speakerId ?? 7;
    const speed = options?.speed ?? 1.0;
    return `${sid}|${speed}|${text}`;
  }

  private runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const next = this.synthLock.then(task, task);
    this.synthLock = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private async synthesizeToFile(
    text: string,
    options: TTSSpeakOptions | undefined,
    wavUri: string
  ): Promise<void> {
    if (!this.engine) {
      await this.loadModel();
    }
    const engine = this.engine;
    if (!engine) throw new Error("Kokoro engine not loaded");

    const audio = await engine.generateSpeech(text, {
      sid: options?.speakerId ?? DEFAULT_KOKORO_VOICE.speakerId ?? 7,
      speed: options?.speed ?? 1.0,
      silenceScale: 0.1,
    });
    await saveAudioToFile(audio, stripFileScheme(wavUri));
  }

  /**
   * Generates a single segment WAV directly to a persistent destination URI.
   */
  async synthesizeToPath(
    text: string,
    destinationUri: string,
    options?: TTSSpeakOptions
  ): Promise<void> {
    await this.runSerialized(async () => {
      await this.synthesizeToFile(text, options, destinationUri);
    });
  }

  /**
   * Plays a pre-generated persistent WAV file immediately with zero synthesis overhead.
   */
  async playCachedFile(wavUri: string, options?: TTSSpeakOptions): Promise<void> {
    await this.stop();
    const runId = ++this.activeRunId;
    this.isPaused = false;

    try {
      const player = createAudioPlayer(wavUri);
      this.player = player;

      const subscription = player.addListener("playbackStatusUpdate", (status) => {
        if (runId !== this.activeRunId) {
          subscription.remove();
          return;
        }
        if (status.didJustFinish) {
          subscription.remove();
          options?.onDone?.();
        }
      });

      player.play();
      options?.onStart?.();
    } catch (error) {
      if (runId === this.activeRunId) {
        options?.onError?.(error);
      }
      throw error;
    }
  }

  /**
   * Pre-synthesizes a passage into a cached WAV file in the background.
   * Deduplicates in-flight work so speak() can await and reuse the exact same file.
   */
  async prefetch(text: string, options?: TTSSpeakOptions): Promise<void> {
    const key = this.buildCacheKey(text, options);
    if (this.prefetchedMap.has(key) || this.inflightPrefetch.has(key)) return;
    if (!this.engine) return;

    const prefetchUri = `${TTS_TEMP_AUDIO_DIR_URI}prefetch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.wav`;

    const work = this.runSerialized(async () => {
      try {
        await this.synthesizeToFile(text, options, prefetchUri);
        // Keep cache bounded to at most 4 pre-synthesized segments
        if (this.prefetchedMap.size >= 4) {
          const oldestKey = this.prefetchedMap.keys().next().value;
          if (oldestKey) {
            const oldestUri = this.prefetchedMap.get(oldestKey);
            this.prefetchedMap.delete(oldestKey);
            if (oldestUri) await this.cleanupTempWav(oldestUri);
          }
        }
        this.prefetchedMap.set(key, prefetchUri);
        return prefetchUri;
      } catch {
        await this.cleanupTempWav(prefetchUri);
        return null;
      } finally {
        this.inflightPrefetch.delete(key);
      }
    });

    this.inflightPrefetch.set(key, work);
    await work;
  }

  constructor(modelDirUri: string = TTS_MODEL_DIR_URI) {
    this.modelDirUri = modelDirUri;
  }

  async setModelDirUri(modelDirUri: string): Promise<void> {
    if (this.modelDirUri === modelDirUri) return;
    await this.release();
    this.modelDirUri = modelDirUri;
  }

  async initialize(): Promise<void> {
    const tempDir = new Directory(TTS_TEMP_AUDIO_DIR_URI);
    if (!(await tempDir.exists)) {
      await tempDir.create({ intermediates: true });
    }
  }

  async isModelInstalled(): Promise<boolean> {
    try {
      const modelFile = new ExpoFile(`${this.modelDirUri}model.onnx`);
      const tokensFile = new ExpoFile(`${this.modelDirUri}tokens.txt`);
      const espeakDir = new Directory(`${this.modelDirUri}espeak-ng-data/`);
      const hasCore =
        (await modelFile.exists) &&
        (await tokensFile.exists) &&
        (await espeakDir.exists);
      if (!hasCore) return false;
      if (ACTIVE_OFFLINE_MODEL_TYPE === "kokoro") {
        const voicesFile = new ExpoFile(`${this.modelDirUri}voices.bin`);
        return await voicesFile.exists;
      }
      return true;
    } catch {
      return false;
    }
  }

  async downloadModel(_onProgress: (progress: number) => void): Promise<void> {
    // Implemented in Phase 2 (TTSModelManager + R2 manifest verification).
    throw new Error("Model downloading is not yet implemented (Phase 2).");
  }

  async loadModel(): Promise<void> {
    if (this.engine) return;
    const installed = await this.isModelInstalled();
    if (!installed) {
      throw new Error(
        `Offline TTS model files not found in ${this.modelDirUri}`
      );
    }

    this.engine = await createTTS({
      modelPath: {
        type: "file",
        path: stripFileScheme(this.modelDirUri).replace(/\/$/, ""),
      },
      modelType: ACTIVE_OFFLINE_MODEL_TYPE,
      provider: "cpu",
      numThreads: SHERPA_DEFAULT_NUM_THREADS,
      debug: __DEV__,
    });
  }

  async speak(text: string, options?: TTSSpeakOptions): Promise<void> {
    await this.stop();
    if (!this.engine) {
      await this.loadModel();
    }
    if (!this.engine) return;

    const runId = ++this.activeRunId;
    this.isPaused = false;
    const cacheKey = this.buildCacheKey(text, options);

    try {
      let wavUri: string | null = null;
      const cachedUri = this.prefetchedMap.get(cacheKey);
      if (cachedUri) {
        this.prefetchedMap.delete(cacheKey);
        wavUri = cachedUri;
      } else {
        const inflight = this.inflightPrefetch.get(cacheKey);
        if (inflight) {
          // Await the already-running prefetch instead of duplicating synthesis!
          wavUri = await inflight;
          if (wavUri) {
            this.prefetchedMap.delete(cacheKey);
          }
        }
      }

      if (!wavUri) {
        wavUri = `${TTS_TEMP_AUDIO_DIR_URI}segment_${runId}.wav`;
        const targetUri = wavUri;
        await this.runSerialized(async () => {
          if (runId !== this.activeRunId) return;
          await this.synthesizeToFile(text, options, targetUri);
        });
      }

      if (runId !== this.activeRunId) {
        await this.cleanupTempWav(wavUri);
        return;
      }

      this.tempWavPath = wavUri;
      const player = createAudioPlayer(wavUri);
      this.player = player;

      const subscription = player.addListener("playbackStatusUpdate", (status) => {
        if (runId !== this.activeRunId) {
          subscription.remove();
          return;
        }
        if (status.didJustFinish) {
          subscription.remove();
          this.cleanupTempWav(wavUri);
          options?.onDone?.();
        }
      });

      player.play();
      // Notify caller after playback begins so next-segment prefetch runs during playback
      options?.onStart?.();
    } catch (error) {
      if (runId === this.activeRunId) {
        options?.onError?.(error);
      }
      throw error;
    }
  }

  async pause(): Promise<void> {
    if (this.player && !this.isPaused) {
      try {
        this.player.pause();
        this.isPaused = true;
      } catch {}
    }
  }

  async resume(): Promise<void> {
    if (this.player && this.isPaused) {
      try {
        this.player.play();
        this.isPaused = false;
      } catch {}
    }
  }

  async stop(): Promise<void> {
    this.activeRunId += 1;
    this.isPaused = false;

    if (this.player) {
      try {
        this.player.pause();
        this.player.remove();
      } catch {}
      this.player = null;
    }

    if (this.tempWavPath) {
      const path = this.tempWavPath;
      this.tempWavPath = null;
      await this.cleanupTempWav(path);
    }
  }

  async release(): Promise<void> {
    await this.stop();
    this.inflightPrefetch.clear();
    for (const uri of this.prefetchedMap.values()) {
      await this.cleanupTempWav(uri);
    }
    this.prefetchedMap.clear();
    if (this.engine) {
      try {
        await this.engine.destroy();
      } catch {}
      this.engine = null;
    }
  }

  private async cleanupTempWav(uri: string): Promise<void> {
    try {
      const file = new ExpoFile(uri);
      if (await file.exists) {
        await file.delete();
      }
    } catch {}
  }
}
