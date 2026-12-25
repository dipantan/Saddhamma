import { useCallback, useEffect, useState } from "react";
import {
  ttsModelManager,
  type InstalledModelRecord,
  type ModelDownloadProgress,
} from "@/features/tts/services/TTSModelManager";
import { ttsManager } from "@/features/tts/services/TTSManager";

export function useTTSModel() {
  const [installed, setInstalled] = useState(false);
  const [record, setRecord] = useState<InstalledModelRecord | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState<ModelDownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    const ok = await ttsModelManager.isModelInstalled();
    setInstalled(ok);
    setRecord(ok ? await ttsModelManager.getInstalledRecord() : null);
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const download = useCallback(async () => {
    setError(null);
    setIsDownloading(true);
    setProgress({ percent: 0, currentFile: "Preparing…", bytesDownloaded: 0, totalBytes: 0 });
    try {
      const installedRecord = await ttsModelManager.installModel((p) => {
        setProgress(p);
      });
      setInstalled(true);
      setRecord(installedRecord);
      await ttsManager.initialize();
    } catch (err: any) {
      setError(err?.message || "Failed to download offline voice model.");
    } finally {
      setIsDownloading(false);
    }
  }, []);

  const cancel = useCallback(() => {
    ttsModelManager.cancelDownload();
  }, []);

  const deleteModel = useCallback(async () => {
    setError(null);
    await ttsManager.release();
    await ttsModelManager.deleteModel();
    await ttsManager.initialize();
    setInstalled(false);
    setRecord(null);
    setProgress(null);
  }, []);

  return {
    installed,
    record,
    isDownloading,
    progress,
    error,
    download,
    cancel,
    deleteModel,
    refreshStatus,
  };
}
