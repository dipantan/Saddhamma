import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

interface ColorPickerModalProps {
  visible: boolean;
  initialColor?: string;
  onClose: () => void;
  onSelectColor: (hexColor: string) => void;
}

const QUICK_SWATCHES = [
  "#FFB300",
  "#4CAF50",
  "#2196F3",
  "#9C27B0",
  "#E53935",
  "#FB8C00",
  "#00897B",
  "#3949AB",
  "#D81B60",
  "#6D4C41",
];

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) =>
    lNorm - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));

  const toHex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();

  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;

  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function ColorPickerModal({
  visible,
  initialColor = "#FFB300",
  onClose,
  onSelectColor,
}: ColorPickerModalProps) {
  if (!visible) return null;
  return (
    <ColorPickerModalInner
      initialColor={initialColor}
      onClose={onClose}
      onSelectColor={onSelectColor}
    />
  );
}

function ColorPickerModalInner({
  initialColor = "#FFB300",
  onClose,
  onSelectColor,
}: Omit<ColorPickerModalProps, "visible">) {
  const { colors } = useTheme();
  const validInitialHex = /^#[0-9a-fA-F]{6}$/.test(initialColor)
    ? initialColor.toUpperCase()
    : "#FFB300";
  const initialHsl = hexToHsl(validInitialHex) ?? { h: 42, s: 90, l: 50 };

  const [hue, setHue] = useState(initialHsl.h);
  const [saturation, setSaturation] = useState(initialHsl.s);
  const [lightness, setLightness] = useState(initialHsl.l);
  const [hexInput, setHexInput] = useState(validInitialHex);
  const [barWidth, setBarWidth] = useState(260);

  const updateFromHsl = (nextH: number, nextS: number, nextL: number) => {
    setHue(nextH);
    setSaturation(nextS);
    setLightness(nextL);
    setHexInput(hslToHex(nextH, nextS, nextL));
  };

  const handleBarTouch = (
    e: GestureResponderEvent,
    maxVal: number,
    onChange: (val: number) => void
  ) => {
    if (barWidth <= 0) return;
    const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / barWidth));
    onChange(Math.round(ratio * maxVal));
  };

  const onBarLayout = (e: LayoutChangeEvent) => {
    setBarWidth(e.nativeEvent.layout.width);
  };

  const handleHexChange = (text: string) => {
    const formatted = text.startsWith("#") ? text : `#${text}`;
    setHexInput(formatted.toUpperCase());
    const parsed = hexToHsl(formatted);
    if (parsed) {
      setHue(parsed.h);
      setSaturation(parsed.s);
      setLightness(parsed.l);
    }
  };

  const previewHex = /^#[0-9a-fA-F]{6}$/.test(hexInput)
    ? hexInput.toUpperCase()
    : hslToHex(hue, saturation, lightness);

  return (
    <Modal visible={true} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.card, { backgroundColor: colors.surface }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Custom Highlight Color</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Preview + Hex Input */}
          <View style={styles.previewRow}>
            <View
              style={[
                styles.previewSwatch,
                { backgroundColor: previewHex, borderColor: colors.cardBorder },
              ]}
            />
            <TextInput
              value={hexInput}
              onChangeText={handleHexChange}
              maxLength={7}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="#FFB300"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.hexInput,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>

          {/* Hue Bar */}
          <Text style={[styles.sliderLabel, { color: colors.textSecondary }]}>
            Hue ({hue}°)
          </Text>
          <View
            onLayout={onBarLayout}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(e) => handleBarTouch(e, 360, (h) => updateFromHsl(h, saturation, lightness))}
            onResponderMove={(e) => handleBarTouch(e, 360, (h) => updateFromHsl(h, saturation, lightness))}
            style={styles.spectrumBar}
          >
            {Array.from({ length: 24 }).map((_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: "100%",
                  backgroundColor: hslToHex(i * 15, 90, 50),
                }}
              />
            ))}
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                {
                  left: `${(hue / 360) * 100}%`,
                  backgroundColor: hslToHex(hue, 90, 50),
                },
              ]}
            />
          </View>

          {/* Saturation Bar */}
          <Text style={[styles.sliderLabel, { color: colors.textSecondary }]}>
            Saturation ({saturation}%)
          </Text>
          <View
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(e) => handleBarTouch(e, 100, (s) => updateFromHsl(hue, s, lightness))}
            onResponderMove={(e) => handleBarTouch(e, 100, (s) => updateFromHsl(hue, s, lightness))}
            style={styles.spectrumBar}
          >
            {Array.from({ length: 16 }).map((_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: "100%",
                  backgroundColor: hslToHex(hue, Math.round((i / 15) * 100), lightness),
                }}
              />
            ))}
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                {
                  left: `${saturation}%`,
                  backgroundColor: previewHex,
                },
              ]}
            />
          </View>

          {/* Lightness Bar */}
          <Text style={[styles.sliderLabel, { color: colors.textSecondary }]}>
            Brightness ({lightness}%)
          </Text>
          <View
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(e) =>
              handleBarTouch(e, 80, (val) => updateFromHsl(hue, saturation, Math.max(15, Math.min(85, val + 15))))
            }
            onResponderMove={(e) =>
              handleBarTouch(e, 80, (val) => updateFromHsl(hue, saturation, Math.max(15, Math.min(85, val + 15))))
            }
            style={styles.spectrumBar}
          >
            {Array.from({ length: 16 }).map((_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: "100%",
                  backgroundColor: hslToHex(hue, saturation, 15 + Math.round((i / 15) * 70)),
                }}
              />
            ))}
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                {
                  left: `${Math.max(0, Math.min(100, ((lightness - 15) / 70) * 100))}%`,
                  backgroundColor: previewHex,
                },
              ]}
            />
          </View>

          {/* Quick Swatches */}
          <View style={styles.swatchRow}>
            {QUICK_SWATCHES.map((sw) => (
              <Pressable
                key={sw}
                onPress={() => handleHexChange(sw)}
                style={[
                  styles.swatchDot,
                  {
                    backgroundColor: sw,
                    borderWidth: previewHex === sw ? 2 : 0,
                    borderColor: colors.textPrimary,
                  },
                ]}
              />
            ))}
          </View>

          {/* Actions */}
          <View style={styles.btnRow}>
            <Pressable
              onPress={onClose}
              style={[styles.btn, { backgroundColor: colors.surfaceVariant }]}
            >
              <Text style={[styles.btnText, { color: colors.textPrimary }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => onSelectColor(previewHex)}
              style={[styles.btn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.btnText, { color: colors.textInverse }]}>Apply Color</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  title: { fontSize: 17, fontWeight: "700" },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  previewSwatch: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  hexInput: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    fontWeight: "600",
  },
  sliderLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
    marginTop: spacing.xs,
  },
  spectrumBar: {
    flexDirection: "row",
    height: 28,
    borderRadius: radius.md,
    overflow: "hidden",
    marginBottom: spacing.sm,
    position: "relative",
    alignItems: "center",
  },
  thumb: {
    position: "absolute",
    width: 18,
    height: 28,
    marginLeft: -9,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginVertical: spacing.md,
    justifyContent: "center",
  },
  swatchDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  btnRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  btn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
  },
  btnText: { fontSize: 14, fontWeight: "700" },
});
