import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import {
  PIPER_VOICE_PACKS,
  type OfflineVoicePack,
} from "@/features/tts/constants/tts.config";
import { loadSettings, saveSettings } from "@/services/DataService";
import {
  TTSModelManager,
  type ModelDownloadProgress,
} from "@/features/tts/services/TTSModelManager";
import { ttsManager } from "@/features/tts/services/TTSManager";

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

/**
 * Clean, jargon-free Settings card letting users download or remove
 * individual offline English reading voices (Alan, Cori, Lessac).
 */
export function ModelDownloadScreen() {
  const { colors } = useTheme();
  const [installedMap, setInstalledMap] = useState<Record<string, boolean>>({});
  const [selectedVoiceId, setSelectedVoiceId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ModelDownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const managers = useMemo(() => {
    const map: Record<string, TTSModelManager> = {};
    for (const pack of PIPER_VOICE_PACKS) {
      map[pack.id] = new TTSModelManager(
        pack.modelDirUri,
        pack.stagingDirUri,
        pack.manifestUrl
      );
    }
    return map;
  }, []);

  const refreshInstalled = useCallback(async () => {
    const next: Record<string, boolean> = {};
    for (const pack of PIPER_VOICE_PACKS) {
      next[pack.id] = await managers[pack.id].isModelInstalled();
    }
    setInstalledMap(next);
    const saved = await loadSettings();
    const savedId = saved?.offlineVoiceId as string | undefined;
    if (savedId && next[savedId]) {
      setSelectedVoiceId(savedId);
    } else {
      const firstInstalled = PIPER_VOICE_PACKS.find((p) => next[p.id]);
      setSelectedVoiceId(firstInstalled?.id ?? null);
    }
  }, [managers]);

  useEffect(() => {
    refreshInstalled();
  }, [refreshInstalled]);

  const handleSelectDefault = async (pack: OfflineVoicePack) => {
    setSelectedVoiceId(pack.id);
    const current = (await loadSettings()) || {};
    await saveSettings({ ...current, offlineVoiceId: pack.id });
    await ttsManager.switchOfflineModelDir(pack.modelDirUri);
  };

  const handleDownload = async (pack: OfflineVoicePack) => {
    if (downloadingId) return;
    setError(null);
    setDownloadingId(pack.id);
    setProgress({
      percent: 0,
      currentFile: "Preparing…",
      bytesDownloaded: 0,
      totalBytes: 0,
    });
    try {
      await managers[pack.id].installModel((p) => setProgress(p));
      await refreshInstalled();
      await handleSelectDefault(pack);
    } catch (err: any) {
      setError(err?.message || `Could not download ${pack.label}.`);
    } finally {
      setDownloadingId(null);
      setProgress(null);
    }
  };

  const handleCancel = () => {
    if (downloadingId) {
      managers[downloadingId].cancelDownload();
    }
  };

  const handleDelete = (pack: OfflineVoicePack) => {
    Alert.alert(
      `Remove ${pack.label}`,
      `Delete the ${pack.label} voice to free up storage?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            await ttsManager.release();
            await managers[pack.id].deleteModel();
            await refreshInstalled();
            await ttsManager.initialize();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={styles.headerRow}>
        <Ionicons name="mic-outline" size={22} color={colors.primary} style={{ marginRight: spacing.sm }} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Offline Reading Voices
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Download any voice below to listen to suttas and chanting without internet.
          </Text>
        </View>
      </View>

      <View style={styles.packList}>
        {PIPER_VOICE_PACKS.map((pack, idx) => {
          const isInstalled = Boolean(installedMap[pack.id]);
          const isSelected = isInstalled && selectedVoiceId === pack.id;
          const isThisDownloading = downloadingId === pack.id;
          const isBusy = Boolean(downloadingId && !isThisDownloading);

          return (
            <Pressable
              key={pack.id}
              disabled={!isInstalled || isThisDownloading}
              onPress={() => isInstalled && handleSelectDefault(pack)}
              style={[
                styles.packRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.divider },
              ]}
            >
              <Text style={styles.flag}>{pack.flag}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.packTitle, { color: colors.textPrimary }]}>
                  {pack.label}
                </Text>
                <Text style={[styles.packDesc, { color: isSelected ? colors.primary : colors.textSecondary }]}>
                  {isThisDownloading && progress
                    ? `${Math.round(progress.percent * 100)}%` +
                      (progress.totalBytes > 0
                        ? ` • ${formatMB(progress.bytesDownloaded)} / ${formatMB(progress.totalBytes)}`
                        : "")
                    : isSelected
                      ? `${pack.description} • Default voice`
                      : isInstalled
                        ? `${pack.description} • Tap to set default`
                        : `${pack.description} • ${pack.sizeLabel}`}
                </Text>
                {isThisDownloading && progress && (
                  <View style={[styles.progressTrack, { backgroundColor: colors.divider }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          backgroundColor: colors.primary,
                          width: `${Math.round(progress.percent * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>

              {isThisDownloading ? (
                <Pressable
                  onPress={handleCancel}
                  style={[styles.actionBtn, { backgroundColor: colors.surfaceVariant }]}
                >
                  <Text style={[styles.actionText, { color: colors.textPrimary }]}>Cancel</Text>
                </Pressable>
              ) : isInstalled ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  )}
                  <Pressable
                    onPress={() => handleDelete(pack)}
                    hitSlop={8}
                    style={[styles.iconBtn, { backgroundColor: colors.surfaceVariant }]}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.error} />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  disabled={isBusy}
                  onPress={() => handleDownload(pack)}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: colors.primary,
                      opacity: isBusy ? 0.45 : 1,
                    },
                  ]}
                >
                  <Ionicons name="download-outline" size={14} color={colors.textInverse} style={{ marginRight: 4 }} />
                  <Text style={[styles.actionText, { color: colors.textInverse }]}>Get</Text>
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </View>

      {error && (
        <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  packList: {
    marginTop: 2,
  },
  packRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  flag: {
    fontSize: 20,
  },
  packTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  packDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    marginTop: 6,
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  actionText: {
    fontSize: 12,
    fontWeight: "600",
  },
  iconBtn: {
    padding: 8,
    borderRadius: radius.full,
  },
  errorText: {
    fontSize: 12,
  },
});
