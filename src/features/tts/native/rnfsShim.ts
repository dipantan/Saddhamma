import { File as ExpoFile } from "expo-file-system";

/**
 * Lightweight shim for @dr.pogodin/react-native-fs used internally by
 * react-native-sherpa-onnx/tts solely for temp file cleanup (`unlink`).
 * Backed by expo-file-system so no extra native dependency is required.
 */
export async function unlink(path: string): Promise<void> {
  const uri = path.startsWith("file://") ? path : `file://${path}`;
  const file = new ExpoFile(uri);
  if (await file.exists) {
    await file.delete();
  }
}

export default { unlink };
