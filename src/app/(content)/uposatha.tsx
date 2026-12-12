import { CHANTS } from "@/data/practiceData";
import {
  getLunarPhaseInfo,
  getUpcomingUposathaDays,
  loadUposathaSettings,
  saveUposathaSettings,
  UposathaDay,
  UposathaSettings,
} from "@/services/UposathaService";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { Stack } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

export default function UposathaScreen() {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<UposathaSettings>({
    reminderEnabled: false,
    hour: 7,
    minute: 0,
    convention: "theravada",
  });
  const [preceptTab, setPreceptTab] = useState<"5" | "8">("5");

  const phaseInfo = useMemo(() => getLunarPhaseInfo(new Date()), []);
  const upcomingDays = useMemo(
    () => getUpcomingUposathaDays(8, new Date(), settings.convention),
    [settings.convention]
  );
  const todayKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const isTodayUposatha = upcomingDays[0]?.dateKey === todayKey;

  useEffect(() => {
    let isMounted = true;
    loadUposathaSettings().then((loaded) => {
      if (isMounted) setSettings(loaded);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleToggleReminder = async (val: boolean) => {
    const next = { ...settings, reminderEnabled: val };
    setSettings(next);
    try {
      const ok = await saveUposathaSettings(next);
      if (!ok && val) {
        setSettings({ ...next, reminderEnabled: false });
        Alert.alert("Permission Required", "Enable notifications to receive Uposatha observance reminders.");
      }
    } catch {
      Alert.alert("Error", "Could not update Uposatha reminder settings.");
    }
  };

  const activePrecepts = useMemo(
    () => CHANTS.find((c) => c.id === (preceptTab === "5" ? "pancasila" : "atthasila")),
    [preceptTab]
  );

  const formatDate = (day: UposathaDay) =>
    day.date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={{ title: "Uposatha & Precepts" }} />

      {/* Current Lunar Phase Card */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={styles.phaseHeader}>
          <View style={[styles.moonIconBg, { backgroundColor: colors.primary + "18" }]}>
            <Ionicons
              name={phaseInfo.label.includes("Full") ? "moon" : "moon-outline"}
              size={28}
              color={colors.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.phaseTitle, { color: colors.textPrimary }]}>
              {phaseInfo.label}
            </Text>
            <Text style={[styles.phaseSub, { color: colors.textSecondary }]}>
              {phaseInfo.illuminationPercent}% illuminated • Day {Math.round(phaseInfo.ageDays)} of lunar cycle
            </Text>
          </View>
        </View>

        {isTodayUposatha && (
          <View style={[styles.todayBadge, { backgroundColor: colors.primary + "15" }]}>
            <Ionicons name="sparkles-outline" size={16} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={[styles.todayBadgeText, { color: colors.primary }]}>
              Today is an Uposatha Observance Day ({upcomingDays[0].paliName})
            </Text>
          </View>
        )}

        <View style={[styles.reminderRow, { borderTopColor: colors.divider }]}>
          <View style={{ flex: 1, paddingRight: spacing.md }}>
            <Text style={[styles.reminderTitle, { color: colors.textPrimary }]}>
              Uposatha Morning Reminder
            </Text>
            <Text style={[styles.reminderSub, { color: colors.textSecondary }]}>
              Notify at 7:00 AM on upcoming lunar observance days
            </Text>
          </View>
          <Switch
            value={settings.reminderEnabled}
            onValueChange={handleToggleReminder}
            trackColor={{ false: colors.divider, true: colors.primary + "60" }}
            thumbColor={settings.reminderEnabled ? colors.primary : colors.textTertiary}
          />
        </View>
      </View>

      {/* Calendar Convention Toggle */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        CALENDAR RECKONING
      </Text>
      <View style={[styles.toggleRow, { backgroundColor: colors.surfaceVariant }]}>
        {(
          [
            { key: "theravada", label: "Theravāda Pakkha" },
            { key: "astronomical", label: "Astronomical Phases" },
          ] as const
        ).map((opt) => {
          const active = settings.convention === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={async () => {
                const next = { ...settings, convention: opt.key };
                setSettings(next);
                await saveUposathaSettings(next);
              }}
              style={[styles.toggleBtn, active && { backgroundColor: colors.surface }]}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: active ? colors.primary : colors.textSecondary },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Upcoming Uposatha Days */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        UPCOMING OBSERVANCE DAYS
      </Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder, paddingVertical: spacing.xs }]}>
        {upcomingDays.map((day, idx) => (
          <View
            key={`${day.dateKey}-${day.phase}`}
            style={[
              styles.dayRow,
              idx < upcomingDays.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[styles.dayPhase, { color: colors.textPrimary }]}>
                  {day.phase}
                </Text>
                <View
                  style={[
                    styles.majorPill,
                    {
                      backgroundColor: day.isMajor
                        ? colors.primary + "18"
                        : colors.surfaceVariant,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.majorPillText,
                      { color: day.isMajor ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {day.isMajor ? "Major Uposatha" : "Aṭṭhamī / Quarter"}
                  </Text>
                </View>
              </View>
              <Text style={[styles.dayPali, { color: colors.textPali }]}>
                {day.paliName} • {day.lunarDayLabel}
              </Text>
            </View>
            <Text style={[styles.dayDate, { color: colors.textSecondary }]}>
              {formatDate(day)}
            </Text>
          </View>
        ))}
        <Text style={{ fontSize: 11, color: colors.textTertiary, paddingVertical: spacing.sm, lineHeight: 16 }}>
          Major Uposatha days fall on Full Moon (Pañcadasī) and New Moon (Cātuddasī/Pañcadasī). Quarter/Aṭṭhamī dates can differ by 1 day between astronomical timestamps and traditional Theravāda lunar-day reckoning.
        </Text>
      </View>

      {/* Precepts Guide (5 vs 8) */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        PRECEPTS REFLECTION GUIDE
      </Text>
      <View style={[styles.toggleRow, { backgroundColor: colors.surfaceVariant }]}>
        {(["5", "8"] as const).map((tab) => {
          const active = preceptTab === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setPreceptTab(tab)}
              style={[
                styles.toggleBtn,
                active && { backgroundColor: colors.surface },
              ]}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: active ? colors.primary : colors.textSecondary },
                ]}
              >
                {tab === "5" ? "5 Precepts (Daily Lay)" : "8 Precepts (Uposatha)"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activePrecepts && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <Text style={[styles.preceptIntro, { color: colors.textSecondary }]}>
            {activePrecepts.description}
          </Text>
          {activePrecepts.verses.map((v, idx) => (
            <View
              key={idx}
              style={[
                styles.verseBlock,
                idx < activePrecepts.verses.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
              ]}
            >
              <Text style={[styles.versePali, { color: colors.textPali }]}>{v.pali}</Text>
              <Text style={[styles.verseEnglish, { color: colors.textPrimary }]}>{v.english}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  phaseHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  moonIconBg: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  phaseTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  phaseSub: {
    fontSize: 13,
    marginTop: 2,
  },
  todayBadge: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.sm,
    borderRadius: radius.md,
    marginTop: spacing.md,
  },
  todayBadgeText: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  reminderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  reminderTitle: { fontSize: 15, fontWeight: "600" },
  reminderSub: { fontSize: 12, marginTop: 2 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  dayRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
  },
  dayPhase: { fontSize: 15, fontWeight: "600" },
  dayPali: { fontSize: 12, marginTop: 2, fontStyle: "italic" },
  dayDate: { fontSize: 13, fontWeight: "500" },
  majorPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  majorPillText: { fontSize: 11, fontWeight: "700" },
  toggleRow: {
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: "center",
    borderRadius: radius.sm,
  },
  toggleText: { fontSize: 13, fontWeight: "600" },
  preceptIntro: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  verseBlock: {
    paddingVertical: spacing.md,
  },
  versePali: {
    fontSize: 14,
    fontStyle: "italic",
    lineHeight: 20,
    marginBottom: 4,
  },
  verseEnglish: {
    fontSize: 14,
    lineHeight: 20,
  },
});
