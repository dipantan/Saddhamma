import {
  CONTEMPLATIONS,
  DHAMMA_FRAMEWORKS,
  PALI_GLOSSARY,
} from "@/data/practiceData";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type TabType = "contemplations" | "frameworks" | "glossary";

export default function DhammaReferenceScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>("contemplations");
  const [glossaryQuery, setGlossaryQuery] = useState("");

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return PALI_GLOSSARY;
    return PALI_GLOSSARY.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q)
    );
  }, [glossaryQuery]);

  const openSutta = (uid: string, title: string) => {
    router.push({
      pathname: "/reader/[uid]",
      params: { uid, title },
    } as any);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "Dhamma & Practice" }} />

      {/* Top Segmented Tabs */}
      <View style={[styles.tabBar, { backgroundColor: colors.surfaceVariant }]}>
        {(
          [
            { key: "contemplations", label: "Contemplations" },
            { key: "frameworks", label: "Frameworks" },
            { key: "glossary", label: "Pāli Glossary" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabBtn, active && { backgroundColor: colors.surface }]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: active ? colors.primary : colors.textSecondary },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab === "glossary" && (
        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.cardBorder },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.textTertiary} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder="Search Pāli terms or meanings…"
              placeholderTextColor={colors.textTertiary}
              value={glossaryQuery}
              onChangeText={setGlossaryQuery}
              autoCorrect={false}
            />
            {glossaryQuery.length > 0 && (
              <Pressable onPress={() => setGlossaryQuery("")}>
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {activeTab === "contemplations" &&
          CONTEMPLATIONS.map((item) => (
            <View
              key={item.id}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.cardPali, { color: colors.textPali }]}>
                    {item.paliTitle}
                  </Text>
                </View>
                {item.suttaUid && (
                  <Pressable
                    onPress={() => openSutta(item.suttaUid!, item.title)}
                    style={[styles.suttaChip, { backgroundColor: colors.primary + "15" }]}
                  >
                    <Text style={[styles.suttaChipText, { color: colors.primary }]}>
                      {item.suttaRef}
                    </Text>
                  </Pressable>
                )}
              </View>

              <Text style={[styles.introText, { color: colors.textSecondary }]}>
                {item.intro}
              </Text>

              {item.prompts.map((p, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.promptBox,
                    idx < item.prompts.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.divider,
                    },
                  ]}
                >
                  <Text style={[styles.promptHeading, { color: colors.textPrimary }]}>
                    {p.heading}
                  </Text>
                  {p.pali && (
                    <Text style={[styles.promptPali, { color: colors.textPali }]}>
                      {p.pali}
                    </Text>
                  )}
                  <Text style={[styles.promptText, { color: colors.textSecondary }]}>
                    {p.text}
                  </Text>
                </View>
              ))}
            </View>
          ))}

        {activeTab === "frameworks" &&
          DHAMMA_FRAMEWORKS.map((fw) => (
            <View
              key={fw.id}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                    {fw.title}
                  </Text>
                  <Text style={[styles.cardPali, { color: colors.textPali }]}>
                    {fw.paliTitle}
                  </Text>
                </View>
                <Pressable
                  onPress={() => openSutta(fw.suttaUid, fw.title)}
                  style={[styles.suttaChip, { backgroundColor: colors.primary + "15" }]}
                >
                  <Text style={[styles.suttaChipText, { color: colors.primary }]}>
                    {fw.suttaRef} →
                  </Text>
                </Pressable>
              </View>

              <Text style={[styles.introText, { color: colors.textSecondary }]}>
                {fw.summary}
              </Text>

              {fw.points.map((pt, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.promptBox,
                    idx < fw.points.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.divider,
                    },
                  ]}
                >
                  <Text style={[styles.promptHeading, { color: colors.textPrimary }]}>
                    {pt.label}
                    {pt.pali ? ` (${pt.pali})` : ""}
                  </Text>
                  <Text style={[styles.promptText, { color: colors.textSecondary }]}>
                    {pt.detail}
                  </Text>
                </View>
              ))}
            </View>
          ))}

        {activeTab === "glossary" &&
          filteredGlossary.map((entry) => (
            <View
              key={entry.term}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.textPali }]}>
                    {entry.term}
                  </Text>
                  <Text style={[styles.glossaryMeaning, { color: colors.textPrimary }]}>
                    {entry.meaning}
                  </Text>
                </View>
                {entry.suttaUid && (
                  <Pressable
                    onPress={() => openSutta(entry.suttaUid!, entry.term)}
                    style={[styles.suttaChip, { backgroundColor: colors.primary + "15" }]}
                  >
                    <Text style={[styles.suttaChipText, { color: colors.primary }]}>
                      {entry.suttaRef}
                    </Text>
                  </Pressable>
                )}
              </View>
              <Text style={[styles.promptText, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                {entry.detail}
              </Text>
            </View>
          ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: 4,
    borderRadius: radius.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: "center",
    borderRadius: radius.sm,
  },
  tabText: { fontSize: 12, fontWeight: "700" },
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 42,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitle: { fontSize: 17, fontWeight: "700" },
  cardPali: { fontSize: 13, fontStyle: "italic", marginTop: 2 },
  glossaryMeaning: { fontSize: 14, fontWeight: "600", marginTop: 2 },
  suttaChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  suttaChipText: { fontSize: 12, fontWeight: "700" },
  introText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  promptBox: {
    paddingVertical: spacing.sm,
  },
  promptHeading: { fontSize: 14, fontWeight: "600" },
  promptPali: { fontSize: 13, fontStyle: "italic", marginTop: 2 },
  promptText: { fontSize: 13, lineHeight: 19, marginTop: 2 },
});
