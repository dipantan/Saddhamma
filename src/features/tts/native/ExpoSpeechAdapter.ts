import * as Speech from "expo-speech";
import type {
  TTSManager,
  TTSSpeakOptions,
} from "@/features/tts/types/tts.types";

/**
 * Fallback TTS adapter wrapping Expo's built-in system Speech API.
 * Requires zero model download and guarantees the reader always has audio.
 */
export class ExpoSpeechAdapter implements TTSManager {
  readonly engineType = "system" as const;

  async initialize(): Promise<void> {
    // Built-in OS speech requires no initialization.
  }

  async isModelInstalled(): Promise<boolean> {
    return true;
  }

  async downloadModel(_onProgress: (progress: number) => void): Promise<void> {
    // No download needed for system TTS.
  }

  async loadModel(): Promise<void> {
    // System TTS is always ready.
  }

  async speak(text: string, options?: TTSSpeakOptions): Promise<void> {
    await this.stop();
    Speech.speak(text, {
      language: "en",
      rate: options?.speed ?? 1.0,
      pitch: options?.pitch ?? 1.0,
      voice: options?.voiceId,
      onStart: options?.onStart,
      onDone: options?.onDone,
      onStopped: options?.onStopped,
      onError: options?.onError,
    });
  }

  async pause(): Promise<void> {
    try {
      await Speech.pause();
    } catch {}
  }

  async resume(): Promise<void> {
    try {
      await Speech.resume();
    } catch {}
  }

  async stop(): Promise<void> {
    try {
      await Speech.stop();
    } catch {}
  }

  async release(): Promise<void> {
    await this.stop();
  }
}
