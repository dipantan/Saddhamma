import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Alert,
  AppState,
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Vibration,
  TextInput,
  Modal,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  Switch,
} from "react-native";
import { useRouter, Stack } from "expo-router";
import { useTheme } from "@/theme";
import { spacing, radius } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { useAudioPlayer, setAudioModeAsync } from "expo-audio";
import { addMeditationLog } from "@/services/DataService";

const MEDITATION_BELL_SOURCE = require("../../../assets/sounds/meditatiion.mp3");

const SERIF_FONT = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
});

const PRESETS = [5, 10, 15, 20, 30, 45, 60];

const MEDITATION_THEMES = [
  { id: "anapanasati", label: "Ānāpānasati", prompt: "Mindfulness of in-and-out breathing (MN 118)" },
  { id: "metta", label: "Mettā", prompt: "Boundless goodwill toward all beings (Snp 1.8)" },
  { id: "kayagatasati", label: "Kāyagatāsati", prompt: "Steady awareness of body and posture (MN 119)" },
  { id: "anicca", label: "Anicca", prompt: "Observing arising and passing away (SN 22.59)" },
  { id: "upekkha", label: "Upekkhā", prompt: "Balanced, non-reactive equanimity" },
] as const;

export default function MeditationTimerScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  // Timer states
  const [selectedMinutes, setSelectedMinutes] = useState(15);
  const [timeLeft, setTimeLeft] = useState(15 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Log Modal states
  const [showLogModal, setShowLogModal] = useState(false);
  const [sessionNotes, setSessionNotes] = useState("");
  const [actualDurationMinutes, setActualDurationMinutes] = useState(0);

  // Bell states
  const [soundBellEnabled, setSoundBellEnabled] = useState(false);
  const [halfwayBell, setHalfwayBell] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(0);
  const [settleDelayEnabled, setSettleDelayEnabled] = useState(false);
  const [settleRemaining, setSettleRemaining] = useState(0);
  const [selectedThemeId, setSelectedThemeId] = useState<string>("anapanasati");
  const activeTheme =
    MEDITATION_THEMES.find((t) => t.id === selectedThemeId) || MEDITATION_THEMES[0];

  // Audio bell player (respects silent / DND mode on both iOS & Android)
  const bellPlayer = useAudioPlayer(MEDITATION_BELL_SOURCE);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: "mixWithOthers",
    }).catch((err) => {
      console.warn("Could not configure audio mode:", err);
    });
  }, []);

  const playBellSound = useCallback(
    (forcePlay = false) => {
      if (!forcePlay && !soundBellEnabled) return;
      try {
        bellPlayer.seekTo(0);
        bellPlayer.play();
      } catch (err) {
        console.warn("Failed to play meditation bell:", err);
      }
    },
    [bellPlayer, soundBellEnabled]
  );

  const stopBellSound = useCallback(() => {
    try {
      bellPlayer.pause();
    } catch {}
  }, [bellPlayer]);

  // References
  const timerRef = useRef<any>(null);
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const pulseAnim = useRef<Animated.CompositeAnimation | null>(null);

  // Format MM:SS (supports negative values for overtime)
  const formatTime = (seconds: number) => {
    const isOvertime = seconds < 0;
    const absSeconds = Math.abs(seconds);
    const mins = Math.floor(absSeconds / 60);
    const secs = absSeconds % 60;
    const timeStr = `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    return isOvertime ? `+${timeStr}` : timeStr;
  };

  // Breathing animation loop
  const startBreathingAnimation = useCallback(() => {
    scaleAnim.setValue(1);
    pulseAnim.current = Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.2,
          duration: 4000,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1.0,
          duration: 4000,
          useNativeDriver: true,
        }),
      ])
    );
    pulseAnim.current.start();
  }, [scaleAnim]);

  const stopBreathingAnimation = useCallback(() => {
    if (pulseAnim.current) {
      pulseAnim.current.stop();
      pulseAnim.current = null;
    }
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [scaleAnim]);

  // Wall-clock time tracking references
  const startTimeRef = useRef<number | null>(null);
  const accumulatedElapsedRef = useRef<number>(0);
  const lastElapsedSecRef = useRef<number>(0);

  const getElapsedSeconds = useCallback(() => {
    const currentSegmentMs = startTimeRef.current ? Date.now() - startTimeRef.current : 0;
    const totalMs = accumulatedElapsedRef.current + currentSegmentMs;
    return Math.floor(totalMs / 1000);
  }, []);

  // Start Timer
  const handleStart = () => {
    accumulatedElapsedRef.current = 0;
    lastElapsedSecRef.current = 0;
    setIsRunning(true);
    setIsPaused(false);
    if (settleDelayEnabled) {
      startTimeRef.current = null;
      setSettleRemaining(10);
    } else {
      startTimeRef.current = Date.now();
      setSettleRemaining(0);
      Vibration.vibrate(250);
      playBellSound();
      startBreathingAnimation();
    }
  };

  // Pause Timer
  const handlePause = () => {
    if (startTimeRef.current) {
      accumulatedElapsedRef.current += Date.now() - startTimeRef.current;
      startTimeRef.current = null;
    }
    setIsPaused(true);
    stopBreathingAnimation();
  };

  // Resume Timer
  const handleResume = () => {
    startTimeRef.current = Date.now();
    setIsPaused(false);
    startBreathingAnimation();
  };

  // Cancel/Reset Timer
  const handleCancel = () => {
    const elapsedSec = getElapsedSeconds();
    const elapsedMinutes = Math.round(elapsedSec / 60);

    startTimeRef.current = null;
    accumulatedElapsedRef.current = 0;
    lastElapsedSecRef.current = 0;
    Vibration.cancel();
    stopBellSound();

    setIsRunning(false);
    setIsPaused(false);
    setSettleRemaining(0);
    setTimeLeft(selectedMinutes * 60);
    stopBreathingAnimation();

    if (elapsedMinutes >= 1) {
      setActualDurationMinutes(elapsedMinutes);
      setShowLogModal(true);
    }
  };

  // Finish Timer (Overtime Completion)
  const handleFinish = () => {
    const elapsedSec = getElapsedSeconds();
    const elapsedMinutes = Math.max(1, Math.round(elapsedSec / 60));

    startTimeRef.current = null;
    accumulatedElapsedRef.current = 0;
    lastElapsedSecRef.current = 0;
    Vibration.cancel();
    stopBellSound();

    setIsRunning(false);
    setIsPaused(false);
    setSettleRemaining(0);
    setTimeLeft(selectedMinutes * 60);
    stopBreathingAnimation();
    setActualDurationMinutes(elapsedMinutes);
    setShowLogModal(true);
  };

  // 10s Posture Settle Delay countdown
  useEffect(() => {
    if (!isRunning || isPaused || settleRemaining <= 0) return;

    const id = setTimeout(() => {
      const next = settleRemaining - 1;
      setSettleRemaining(next);
      if (next === 0) {
        Vibration.vibrate(250);
        playBellSound();
        startTimeRef.current = Date.now();
        startBreathingAnimation();
      }
    }, 1000);

    return () => clearTimeout(id);
  }, [isRunning, isPaused, settleRemaining, startBreathingAnimation, playBellSound]);

  // Timer Tick Effect (Wall-clock accurate across screen lock & app backgrounding)
  useEffect(() => {
    if (isRunning && !isPaused && settleRemaining === 0) {
      const updateTick = () => {
        const elapsedSec = getElapsedSeconds();
        const prevElapsedSec = lastElapsedSecRef.current;
        lastElapsedSecRef.current = elapsedSec;

        const totalTargetSec = selectedMinutes * 60;
        const newTimeLeft = totalTargetSec - elapsedSec;
        setTimeLeft(newTimeLeft);

        // Completion vibration & bell when passing from positive to <= 0
        if (prevElapsedSec < totalTargetSec && elapsedSec >= totalTargetSec) {
          Vibration.vibrate([0, 500, 250, 500, 250, 500]);
          playBellSound();
        }

        // Halfway Bell
        if (halfwayBell) {
          const halfSec = Math.floor(totalTargetSec / 2);
          if (prevElapsedSec < halfSec && elapsedSec >= halfSec) {
            Vibration.vibrate([0, 250, 150, 250]);
            playBellSound();
          }
        }

        // Interval Bell
        if (intervalMinutes > 0) {
          const intervalSec = intervalMinutes * 60;
          const prevIntervals = Math.floor(prevElapsedSec / intervalSec);
          const currentIntervals = Math.floor(elapsedSec / intervalSec);
          if (currentIntervals > prevIntervals && elapsedSec < totalTargetSec) {
            Vibration.vibrate([0, 150, 100, 150]);
            playBellSound();
          }
        }
      };

      updateTick();
      timerRef.current = setInterval(updateTick, 1000);

      const subscription = AppState.addEventListener("change", (nextState) => {
        if (nextState === "active") {
          updateTick();
        }
      });

      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
        subscription.remove();
      };
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  }, [isRunning, isPaused, settleRemaining, selectedMinutes, halfwayBell, intervalMinutes, getElapsedSeconds, playBellSound]);

  // Clean up animation, vibrations, and audio on unmount
  useEffect(() => {
    return () => {
      if (pulseAnim.current) {
        pulseAnim.current.stop();
      }
      Vibration.cancel();
      stopBellSound();
    };
  }, [stopBellSound]);

  const handleSaveLog = async () => {
    try {
      await addMeditationLog(actualDurationMinutes, sessionNotes.trim());
      setShowLogModal(false);
      setSessionNotes("");
      Alert.alert(
        "Session Logged",
        "Your meditation session has been saved.",
        [{ text: "OK", onPress: () => router.back() }],
        { cancelable: true }
      );
    } catch (error) {
      console.error(error);
      Alert.alert(
        "Error",
        "Failed to save meditation log.",
        [{ text: "OK" }],
        { cancelable: true }
      );
    }
  };

  // Determine breathing instruction text based on elapsed seconds
  // Scale goes up from 0s to 4s (Inhale), goes down from 4s to 8s (Exhale)
  const isOvertime = timeLeft <= 0;
  const elapsedForBreath = Math.max(0, selectedMinutes * 60 - timeLeft);
  const isExhaling = (elapsedForBreath % 8) >= 4;
  const instructionText =
    isRunning && !isPaused
      ? settleRemaining > 0
        ? `Settle posture… ${settleRemaining}s`
        : isOvertime
          ? `Overtime • ${isExhaling ? "Exhale gently…" : "Inhale deeply…"}`
          : isExhaling
            ? "Exhale gently…"
            : "Inhale deeply…"
      : "Be still and mindfully aware";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "Meditation Timer" }} />
      
      {!isRunning ? (
        // Settings Mode
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.configContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.configHeader}>
            <Ionicons name="sunny-outline" size={48} color={colors.primary} />
            <Text style={[styles.configTitle, { color: colors.textPrimary }]}>
              Mindful Meditation
            </Text>
            <Text style={[styles.configSubtitle, { color: colors.textSecondary }]}>
              Set your session length and settle into stillness.
            </Text>
          </View>

          {/* Preset Buttons */}
          <View style={styles.presetsGrid}>
            {PRESETS.map((mins) => (
              <Pressable
                key={mins}
                style={({ pressed }) => [
                  styles.presetChip,
                  {
                    backgroundColor: selectedMinutes === mins ? colors.primary : colors.card,
                    borderColor: selectedMinutes === mins ? colors.primary : colors.cardBorder,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
                onPress={() => {
                  setSelectedMinutes(mins);
                  setTimeLeft(mins * 60);
                }}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    { color: selectedMinutes === mins ? colors.textInverse : colors.textPrimary },
                  ]}
                >
                  {mins} min
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Adjust controls */}
          <View style={styles.adjustRow}>
            <Pressable
              style={({ pressed }) => [
                styles.adjustBtn,
                { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 },
              ]}
              onPress={() => {
                const next = Math.max(1, selectedMinutes - 1);
                setSelectedMinutes(next);
                setTimeLeft(next * 60);
              }}
            >
              <Ionicons name="remove" size={24} color={colors.textPrimary} />
            </Pressable>
            <Text style={[styles.adjustValue, { color: colors.textPrimary }]}>
              {selectedMinutes} <Text style={{ fontSize: 18, fontWeight: "normal" }}>mins</Text>
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.adjustBtn,
                { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 },
              ]}
              onPress={() => {
                const next = Math.min(180, selectedMinutes + 1);
                setSelectedMinutes(next);
                setTimeLeft(next * 60);
              }}
            >
              <Ionicons name="add" size={24} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Bell Settings */}
          <View style={[styles.bellConfigCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.bellConfigHeader}>
              <Ionicons name="notifications-outline" size={20} color={colors.primary} style={{ marginRight: spacing.sm }} />
              <Text style={[styles.bellConfigTitle, { color: colors.textPrimary }]}>Bells &amp; Sound</Text>
            </View>

            {/* Bell Sound Toggle (opt-in each session, respects silent/DND) */}
            <View style={[styles.bellSettingRow, { borderBottomWidth: 1, borderBottomColor: colors.divider, marginBottom: spacing.sm, paddingBottom: spacing.sm }]}>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={[styles.bellSettingLabel, { color: colors.textPrimary }]}>Bell Sound</Text>
                <Text style={[styles.bellSettingDesc, { color: colors.textSecondary }]}>
                  Start, halfway &amp; end chime (respects silent/DND)
                </Text>
              </View>
              <Pressable
                onPress={() => playBellSound(true)}
                hitSlop={8}
                style={({ pressed }) => ({
                  marginRight: spacing.sm,
                  padding: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.surfaceVariant,
                  opacity: pressed ? 0.6 : 1,
                })}
                accessibilityLabel="Preview meditation bell sound"
              >
                <Ionicons name="volume-high-outline" size={16} color={colors.primary} />
              </Pressable>
              <Switch
                value={soundBellEnabled}
                onValueChange={setSoundBellEnabled}
                trackColor={{ false: colors.divider, true: colors.primary + "80" }}
                thumbColor={soundBellEnabled ? colors.primary : colors.outline}
              />
            </View>

            {/* 10s Settle Delay Toggle */}
            <View style={[styles.bellSettingRow, { borderBottomWidth: 1, borderBottomColor: colors.divider, marginBottom: spacing.sm, paddingBottom: spacing.sm }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bellSettingLabel, { color: colors.textPrimary }]}>10s Settle Delay</Text>
                <Text style={[styles.bellSettingDesc, { color: colors.textSecondary }]}>Pause 10s to settle posture before starting</Text>
              </View>
              <Switch
                value={settleDelayEnabled}
                onValueChange={setSettleDelayEnabled}
                trackColor={{ false: colors.divider, true: colors.primary + "80" }}
                thumbColor={settleDelayEnabled ? colors.primary : colors.outline}
              />
            </View>

            {/* Halfway Toggle */}
            <View style={styles.bellSettingRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bellSettingLabel, { color: colors.textPrimary }]}>Halfway Marker</Text>
                <Text style={[styles.bellSettingDesc, { color: colors.textSecondary }]}>Vibrate once at the halfway point</Text>
              </View>
              <Switch
                value={halfwayBell}
                onValueChange={setHalfwayBell}
                trackColor={{ false: colors.divider, true: colors.primary + "80" }}
                thumbColor={halfwayBell ? colors.primary : colors.outline}
              />
            </View>

            {/* Interval Selector */}
            <View style={[styles.bellSettingRow, { borderTopWidth: 1, borderTopColor: colors.divider, marginTop: spacing.sm, paddingTop: spacing.sm }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bellSettingLabel, { color: colors.textPrimary }]}>Interval Reminder</Text>
                <Text style={[styles.bellSettingDesc, { color: colors.textSecondary }]}>Vibrate periodically during session</Text>
              </View>
              <View style={styles.intervalOptions}>
                {[0, 1, 5, 10].map((mins) => (
                  <Pressable
                    key={mins}
                    style={({ pressed }) => [
                      styles.intervalChip,
                      {
                        backgroundColor: intervalMinutes === mins ? colors.primary : colors.surfaceVariant,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                    onPress={() => setIntervalMinutes(mins)}
                  >
                    <Text
                      style={[
                        styles.intervalChipText,
                        { color: intervalMinutes === mins ? colors.textInverse : colors.textSecondary },
                      ]}
                    >
                      {mins === 0 ? "Off" : `${mins}m`}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          {/* Meditation Theme Selector */}
          <View style={{ width: "100%", marginBottom: spacing.md }}>
            <Text style={[styles.bellSettingDesc, { color: colors.textSecondary, marginBottom: spacing.xs, textAlign: "center" }]}>
              {activeTheme.prompt}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.xs }}>
              {MEDITATION_THEMES.map((theme) => {
                const active = selectedThemeId === theme.id;
                return (
                  <Pressable
                    key={theme.id}
                    onPress={() => setSelectedThemeId(theme.id)}
                    style={[
                      styles.intervalChip,
                      {
                        paddingHorizontal: spacing.md,
                        backgroundColor: active ? colors.primary + "22" : colors.surfaceVariant,
                        borderWidth: active ? 1 : 0,
                        borderColor: colors.primary,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: active ? colors.primary : colors.textSecondary,
                      }}
                    >
                      {theme.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Start Button */}
          <Pressable
            style={({ pressed }) => [
              styles.startBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}
            onPress={handleStart}
          >
            <Text style={[styles.startBtnText, { color: colors.textInverse }]}>
              Start Session
            </Text>
          </Pressable>
        </ScrollView>
      ) : (
        // Active Timer Mode
        <View style={styles.activeContainer}>
          <View style={{ alignItems: "center", marginBottom: spacing.md }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: colors.primary, letterSpacing: 0.6 }}>
              {activeTheme.label.toUpperCase()}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
              {activeTheme.prompt}
            </Text>
          </View>
          {/* Animated pulsing breathing guide */}
          <View style={styles.animationWrapper}>
            <Animated.View
              style={[
                styles.breathingOrb,
                {
                  transform: [{ scale: scaleAnim }],
                  backgroundColor: colors.primary + "12",
                  borderColor: colors.primary + "30",
                },
              ]}
            >
              <Animated.View
                style={[
                  styles.innerOrb,
                  {
                    transform: [{ scale: Animated.multiply(scaleAnim, 0.85) }],
                    backgroundColor: colors.primary + "20",
                  },
                ]}
              />
            </Animated.View>

            {/* Centered Timer Countdown */}
            <View style={styles.timeOverlay}>
              <Text style={[styles.timeText, { color: colors.textPrimary }]}>
                {formatTime(timeLeft)}
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                {instructionText}
              </Text>
            </View>
          </View>

          {/* Controls Bar */}
          <View style={styles.controlsRow}>
            {isPaused ? (
              <>
                <Pressable
                  style={({ pressed }) => [
                    styles.controlCircle,
                    { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 },
                  ]}
                  onPress={handleCancel}
                >
                  <Ionicons name="stop" size={24} color={colors.error} />
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.controlCircle,
                    { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
                  ]}
                  onPress={handleResume}
                >
                  <Ionicons name="play" size={24} color={colors.textInverse} />
                </Pressable>
              </>
            ) : (
              <>
                {timeLeft <= 0 && (
                  <Pressable
                    style={({ pressed }) => [
                      styles.controlCircle,
                      { backgroundColor: colors.primary, marginRight: spacing.md, opacity: pressed ? 0.8 : 1 },
                    ]}
                    onPress={handleFinish}
                  >
                    <Ionicons name="checkmark" size={24} color={colors.textInverse} />
                  </Pressable>
                )}
                <Pressable
                  style={({ pressed }) => [
                    styles.controlCircle,
                    { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 },
                  ]}
                  onPress={handlePause}
                >
                  <Ionicons name="pause" size={24} color={colors.textPrimary} />
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}

      {/* Manual logging / save modal */}
      <Modal
        visible={showLogModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLogModal(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Meditation Completed
              </Text>
              <Text style={[styles.modalText, { color: colors.textSecondary }]}>
                You meditated for <Text style={{ fontWeight: "700", color: colors.primary }}>{actualDurationMinutes} minutes</Text>. Would you like to log this session?
              </Text>
              
              <TextInput
                style={[
                  styles.notesInput,
                  {
                    color: colors.textPrimary,
                    borderColor: colors.divider,
                    backgroundColor: colors.background,
                  },
                ]}
                multiline
                numberOfLines={4}
                placeholder="How was your meditation? Add reflections or notes..."
                placeholderTextColor={colors.textTertiary}
                value={sessionNotes}
                onChangeText={setSessionNotes}
              />

              <View style={styles.modalButtons}>
                <Pressable
                  style={[styles.modalBtn, { backgroundColor: colors.surfaceVariant }]}
                  onPress={() => {
                    setShowLogModal(false);
                    router.back();
                  }}
                >
                  <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Discard</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                  onPress={handleSaveLog}
                >
                  <Text style={[styles.modalBtnText, { color: colors.textInverse }]}>Save Log</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.xl,
    justifyContent: "center",
  },
  configContainer: {
    flexGrow: 1,
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xl,
  },
  configHeader: {
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  configTitle: {
    fontSize: 26,
    fontWeight: "700",
    marginTop: spacing.md,
    fontFamily: SERIF_FONT,
    textAlign: "center",
  },
  configSubtitle: {
    fontSize: 15,
    textAlign: "center",
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    lineHeight: 22,
  },
  presetsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.md,
    marginVertical: spacing.xl,
    maxWidth: 320,
  },
  presetChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    minWidth: 80,
    alignItems: "center",
  },
  presetChipText: {
    fontSize: 14,
    fontWeight: "600",
  },
  adjustRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xxl,
    marginVertical: spacing.xl,
  },
  adjustBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  adjustValue: {
    fontSize: 32,
    fontWeight: "700",
    minWidth: 110,
    textAlign: "center",
  },
  startBtn: {
    width: "100%",
    maxWidth: 300,
    paddingVertical: spacing.lg,
    borderRadius: radius.xl,
    alignItems: "center",
    marginTop: spacing.xl,
  },
  startBtnText: {
    fontSize: 18,
    fontWeight: "700",
  },
  activeContainer: {
    flex: 1,
    justifyContent: "space-around",
    alignItems: "center",
  },
  animationWrapper: {
    width: 300,
    height: 300,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  breathingOrb: {
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  innerOrb: {
    width: 220,
    height: 220,
    borderRadius: 110,
    position: "absolute",
  },
  timeOverlay: {
    alignItems: "center",
    justifyContent: "center",
  },
  timeText: {
    fontSize: 48,
    fontWeight: "700",
    letterSpacing: 2,
    fontFamily: SERIF_FONT,
  },
  instructionText: {
    fontSize: 14,
    fontWeight: "500",
    marginTop: spacing.md,
    textAlign: "center",
    paddingHorizontal: spacing.md,
  },
  controlsRow: {
    flexDirection: "row",
    gap: spacing.xxl,
    justifyContent: "center",
    alignItems: "center",
    marginTop: spacing.huge,
  },
  controlCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: spacing.sm,
    fontFamily: SERIF_FONT,
  },
  modalText: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  notesInput: {
    minHeight: 80,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    textAlignVertical: "top",
    fontSize: 15,
    marginBottom: spacing.xl,
  },
  modalButtons: {
    flexDirection: "row",
    gap: spacing.md,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBtnText: {
    fontSize: 16,
    fontWeight: "600",
  },
  bellConfigCard: {
    width: "100%",
    maxWidth: 300,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    marginVertical: spacing.md,
  },
  bellConfigHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  bellConfigTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  bellSettingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bellSettingLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  bellSettingDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  intervalOptions: {
    flexDirection: "row",
    gap: 6,
  },
  intervalChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  intervalChipText: {
    fontSize: 11,
    fontWeight: "600",
  },
});
