import {
  ActionReviewStatus,
  deletePaccavekkhanaEntry,
  loadPaccavekkhanaLogs,
  PaccavekkhanaEntry,
  savePaccavekkhanaEntry,
} from "@/services/PracticeJournalService";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function EveningReviewScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const scrollViewRef = useRef<ScrollView>(null);
  const reflectionY = useRef(0);
  const resolveY = useRef(0);

  const [bodyReview, setBodyReview] = useState<ActionReviewStatus>("unharmful");
  const [speechReview, setSpeechReview] = useState<ActionReviewStatus>("unharmful");
  const [mindReview, setMindReview] = useState<ActionReviewStatus>("unharmful");
  const [reflection, setReflection] = useState("");
  const [resolve, setResolve] = useState("");
  const [logs, setLogs] = useState<PaccavekkhanaEntry[]>([]);

  useEffect(() => {
    let isMounted = true;
    loadPaccavekkhanaLogs().then((items) => {
      if (isMounted) setLogs(items);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSave = async () => {
    const updated = await savePaccavekkhanaEntry({
      bodyReview,
      speechReview,
      mindReview,
      reflection: reflection.trim(),
      resolve: resolve.trim(),
    });
    setLogs(updated);
    setReflection("");
    setResolve("");
    Alert.alert("Saved", "Evening review recorded for mindful reflection.");
  };

  const handleDelete = (id: string) => {
    Alert.alert("Delete Entry", "Remove this evening review entry?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const updated = await deletePaccavekkhanaEntry(id);
          setLogs(updated);
        },
      },
    ]);
  };

  const renderDoorRow = (
    label: string,
    pali: string,
    value: ActionReviewStatus,
    onChange: (val: ActionReviewStatus) => void
  ) => (
    <View style={styles.doorBlock}>
      <Text style={[styles.doorTitle, { color: colors.textPrimary }]}>
        {label} <Text style={{ color: colors.textPali, fontStyle: "italic" }}>({pali})</Text>
      </Text>
      <View style={styles.doorOptions}>
        {(
          [
            { key: "unharmful", label: "Non-harming & Clear" },
            { key: "needs_care", label: "Needs Mindful Care" },
          ] as const
        ).map((opt) => {
          const active = value === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => onChange(opt.key)}
              style={[
                styles.doorChip,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: active ? colors.textInverse : colors.textSecondary,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <Stack.Screen options={{ title: "Evening Review" }} />

      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {/* Canonical Anchor Card */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                Paccavekkhaṇa (Self-Reflection)
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                &quot;Did this bodily, verbal, or mental action lead to harm for myself, harm for others, or both?&quot;
              </Text>
            </View>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/reader/[uid]",
                  params: { uid: "mn61", title: "Advice to Rāhula at Ambalaṭṭhikā" },
                } as any)
              }
              style={[styles.suttaChip, { backgroundColor: colors.primary + "15" }]}
            >
              <Text style={[styles.suttaChipText, { color: colors.primary }]}>MN 61 →</Text>
            </Pressable>
          </View>
        </View>

        {/* Action Doors */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          {renderDoorRow("Body Actions", "Kāyakamma", bodyReview, setBodyReview)}
          {renderDoorRow("Speech Actions", "Vacīkamma", speechReview, setSpeechReview)}
          {renderDoorRow("Mental Actions", "Manokamma", mindReview, setMindReview)}

          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            WHAT HAPPENED TODAY? (OPTIONAL)
          </Text>
          <TextInput
            style={[
              styles.textArea,
              {
                backgroundColor: colors.surfaceVariant,
                color: colors.textPrimary,
                borderColor: colors.cardBorder,
              },
            ]}
            placeholder="Reflect gently on moments of heedfulness or unskillfulness…"
            placeholderTextColor={colors.textTertiary}
            multiline
            value={reflection}
            onChangeText={setReflection}
            onLayout={(e) => { reflectionY.current = e.nativeEvent.layout.y; }}
            onFocus={() => {
              setTimeout(() => {
                scrollViewRef.current?.scrollTo({ y: Math.max(0, reflectionY.current - 24), animated: true });
              }, 150);
            }}
          />

          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            GENTLE RESOLVE FOR TOMORROW (OPTIONAL)
          </Text>
          <TextInput
            style={[
              styles.textArea,
              {
                backgroundColor: colors.surfaceVariant,
                color: colors.textPrimary,
                borderColor: colors.cardBorder,
                minHeight: 64,
              },
            ]}
            placeholder="How will I practice restraint or goodwill tomorrow?"
            placeholderTextColor={colors.textTertiary}
            multiline
            value={resolve}
            onChangeText={setResolve}
            onLayout={(e) => { resolveY.current = e.nativeEvent.layout.y; }}
            onFocus={() => {
              setTimeout(() => {
                scrollViewRef.current?.scrollTo({ y: Math.max(0, resolveY.current - 24), animated: true });
              }, 150);
            }}
          />

          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.saveBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={[styles.saveBtnText, { color: colors.textInverse }]}>
              Save Evening Review
            </Text>
          </Pressable>
        </View>

        {/* History */}
        {logs.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
              PAST REFLECTIONS
            </Text>
            {logs.map((item) => (
              <View
                key={item.id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
              >
                <View style={styles.historyHeader}>
                  <Text style={[styles.historyDate, { color: colors.primary }]}>
                    {new Date(item.timestamp).toLocaleDateString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                  </Text>
                  <Pressable onPress={() => handleDelete(item.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={colors.error} />
                  </Pressable>
                </View>

                <Text style={[styles.doorSummary, { color: colors.textSecondary }]}>
                  Body: {item.bodyReview === "unharmful" ? "Clear" : "Needs care"} • Speech:{" "}
                  {item.speechReview === "unharmful" ? "Clear" : "Needs care"} • Mind:{" "}
                  {item.mindReview === "unharmful" ? "Clear" : "Needs care"}
                </Text>

                {item.reflection ? (
                  <Text style={[styles.historyText, { color: colors.textPrimary }]}>
                    {item.reflection}
                  </Text>
                ) : null}
                {item.resolve ? (
                  <Text style={[styles.historyResolve, { color: colors.textPali }]}>
                    Resolve: {item.resolve}
                  </Text>
                ) : null}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  title: { fontSize: 17, fontWeight: "700" },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  suttaChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  suttaChipText: { fontSize: 12, fontWeight: "700" },
  doorBlock: { marginBottom: spacing.md },
  doorTitle: { fontSize: 14, fontWeight: "600", marginBottom: 6 },
  doorOptions: { flexDirection: "row", gap: spacing.sm },
  doorChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: spacing.sm,
    marginBottom: 6,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 14,
    minHeight: 84,
    textAlignVertical: "top",
    marginBottom: spacing.sm,
  },
  saveBtn: {
    marginTop: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
  },
  saveBtnText: { fontSize: 15, fontWeight: "700" },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  historyDate: { fontSize: 13, fontWeight: "700" },
  doorSummary: { fontSize: 12, marginBottom: 6 },
  historyText: { fontSize: 14, lineHeight: 20, marginBottom: 4 },
  historyResolve: { fontSize: 13, fontStyle: "italic" },
});
