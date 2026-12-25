import React from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { KOKORO_ENGLISH_VOICES } from "@/features/tts/constants/tts.config";
import { useTTSModel } from "@/features/tts/hooks/useTTSModel";

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Reusable card/screen for downloading, managing, and deleting the
 * offline Kokoro-82M neural English voice pack.
 */
export function ModelDownloadScreen() {
  const { colors } = useTheme();
  const {
    installed,
    record,
    isDownloading,
    progress,
    error,
    download,
    cancel,
    deleteModel,
  } = useTTSModel();

  const handleDelete = () => {
    Alert.alert(
      "Remove Offline Voice",
      "Delete the downloaded Kokoro neural voice pack to free device storage? The reader will fall back to your device's built-in voice.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => deleteModel() },
      ]
    );
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={styles.headerRow}>
        <Ionicons name="mic-outline" size={22} color={colors.primary} style={{ marginRight: spacing.sm }} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Offline Neural Voice (Kokoro-82M)
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Natural on-device English recitation via Sherpa-ONNX. Zero cloud calls or fees.
          </Text>
        </View>
      </View>

      <View style={styles.voiceList}>
        {KOKORO_ENGLISH_VOICES.map((voice) => (
          <View
            key={voice.id}
            style={[styles.voiceChip, { backgroundColor: colors.surfaceVariant }]}
          >
            <Text style={[styles.voiceChipText, { color: colors.textPrimary }]}>
              {voice.label}
            </Text>
          </View>
        ))}
      </View>

      {isDownloading && progress && (
        <View style={styles.progressSection}>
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
          <Text style={[styles.progressText, { color: colors.textSecondary }]}>
            {Math.round(progress.percent * 100)}% • {progress.currentFile}
            {progress.totalBytes > 0
              ? ` (${formatMB(progress.bytesDownloaded)} / ${formatMB(progress.totalBytes)})`
              : ""}
          </Text>
        </View>
      )}

      {error && (
        <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
      )}

      {installed && record && !isDownloading && (
        <Text style={[styles.statusText, { color: colors.primary }]}>
          Installed • v{record.version} ({formatMB(record.totalBytes)})
        </Text>
      )}

      <View style={styles.actionsRow}>
        {isDownloading ? (
          <Pressable
            onPress={cancel}
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: colors.surfaceVariant, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.btnText, { color: colors.textPrimary }]}>Cancel</Text>
          </Pressable>
        ) : installed ? (
          <Pressable
            onPress={handleDelete}
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: colors.surfaceVariant, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Ionicons name="trash-outline" size={16} color={colors.error} style={{ marginRight: 6 }} />
            <Text style={[styles.btnText, { color: colors.error }]}>Delete Voice</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={download}
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="download-outline" size={16} color={colors.textInverse} style={{ marginRight: 6 }} />
            <Text style={[styles.btnText, { color: colors.textInverse }]}>Download Voice Pack</Text>
          </Pressable>
        )}
      </View>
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
  voiceList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  voiceChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  voiceChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  progressSection: {
    gap: 6,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
  },
  errorText: {
    fontSize: 12,
  },
  statusText: {
    fontSize: 13,
    fontWeight: "600",
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  btnText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
