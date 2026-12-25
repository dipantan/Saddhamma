export type TTSEngineType = "kokoro" | "system";

export interface TTSVoiceOption {
  id: string;
  label: string;
  language: string;
  accent: "en-GB" | "en-US" | "system";
  engine: TTSEngineType;
  /** Speaker ID for multi-speaker neural models such as Kokoro-82M. */
  speakerId?: number;
}

export interface TTSSpeakOptions {
  voiceId?: string;
  speakerId?: number;
  speed?: number;
  pitch?: number;
  onStart?: () => void;
  onDone?: () => void;
  onStopped?: () => void;
  onError?: (error: unknown) => void;
}

export interface TTSModelManifestFile {
  path: string;
  url: string;
  sha256: string;
  size: number;
}

export interface TTSModelManifest {
  modelId: string;
  version: string;
  engine: "sherpa-onnx";
  engineVersion: string;
  language: string;
  files: TTSModelManifestFile[];
}

export interface TTSManager {
  readonly engineType: TTSEngineType;
  initialize(): Promise<void>;
  isModelInstalled(): Promise<boolean>;
  downloadModel(onProgress: (progress: number) => void): Promise<void>;
  loadModel(): Promise<void>;
  speak(text: string, options?: TTSSpeakOptions): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  release(): Promise<void>;
}
