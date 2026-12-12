import {
  CONTEMPLATIONS,
  DHAMMA_FRAMEWORKS,
  PALI_GLOSSARY,
  STUDY_PATHS,
} from "@/data/practiceData";
import {
  loadCompletedStudyUids,
  toggleStudyUidCompleted,
} from "@/services/StudyPathService";
import { DpdEntry, lookupDpd } from "@/services/DpdService";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type TabType = "contemplations" | "frameworks" | "glossary" | "paths";

export default function DhammaReferenceScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>("contemplations");
  const [glossaryQuery, setGlossaryQuery] = useState("");
  const [completedUids, setCompletedUids] = useState<string[]>([]);
  const [dpdResults, setDpdResults] = useState<DpdEntry[]>([]);
  const [dpdLoading, setDpdLoading] = useState(false);
  const [dpdSearchedTerm, setDpdSearchedTerm] = useState("");

  const handleDpdSearch = async () => {
    const q = glossaryQuery.trim();
    if (!q) return;
    setDpdLoading(true);
    setDpdSearchedTerm(q);
    try {
      const res = await lookupDpd(q);
      setDpdResults(res.entries);
    } finally {
      setDpdLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    loadCompletedStudyUids().then((uids) => {
      if (isMounted) setCompletedUids(uids);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleToggleStudyUid = async (uid: string) => {
    const next = await toggleStudyUidCompleted(uid);
    setCompletedUids(next);
  };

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
            { key: "contemplations", label: "Reflect" },
            { key: "frameworks", label: "Dhamma" },
            { key: "paths", label: "Study Paths" },
            { key: "glossary", label: "Glossary" },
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
              <Pressable
                onPress={() => {
                  setGlossaryQuery("");
                  setDpdResults([]);
                  setDpdSearchedTerm("");
                }}
              >
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </Pressable>
            )}
          </View>
          {glossaryQuery.trim().length > 0 && (
            <Pressable
              onPress={handleDpdSearch}
              disabled={dpdLoading}
              style={({ pressed }) => [
                styles.dpdSearchBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              {dpdLoading ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Ionicons name="book-outline" size={16} color={colors.textInverse} />
              )}
              <Text style={[styles.dpdSearchBtnText, { color: colors.textInverse }]}>
                {dpdLoading ? "Searching DPD…" : `Search Digital Pāli Dictionary for "${glossaryQuery.trim()}"`}
              </Text>
            </Pressable>
          )}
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

        {activeTab === "paths" &&
          STUDY_PATHS.map((path) => {
            const doneCount = path.suttas.filter((s) => completedUids.includes(s.uid)).length;
            return (
              <View
                key={path.id}
                style={[
                  styles.card,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                      {path.title}
                    </Text>
                  </View>
                  <View style={[styles.suttaChip, { backgroundColor: colors.primary + "15" }]}>
                    <Text style={[styles.suttaChipText, { color: colors.primary }]}>
                      {doneCount}/{path.suttas.length} Read
                    </Text>
                  </View>
                </View>
                <Text style={[styles.introText, { color: colors.textSecondary }]}>
                  {path.description}
                </Text>
                {path.suttas.map((s, idx) => {
                  const isDone = completedUids.includes(s.uid);
                  return (
                    <View
                      key={s.uid}
                      style={[
                        styles.promptBox,
                        {
                          flexDirection: "row",
                          alignItems: "center",
                          gap: spacing.sm,
                          borderTopWidth: idx === 0 ? 0 : 1,
                          borderTopColor: colors.divider,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => handleToggleStudyUid(s.uid)}
                        hitSlop={8}
                      >
                        <Ionicons
                          name={isDone ? "checkbox" : "square-outline"}
                          size={22}
                          color={isDone ? colors.primary : colors.textTertiary}
                        />
                      </Pressable>
                      <Pressable
                        style={{ flex: 1 }}
                        onPress={() => openSutta(s.uid, s.title)}
                      >
                        <Text
                          style={[
                            styles.promptHeading,
                            {
                              color: colors.textPrimary,
                              textDecorationLine: isDone ? "line-through" : "none",
                              opacity: isDone ? 0.65 : 1,
                            },
                          ]}
                        >
                          {s.ref} — {s.title}
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => openSutta(s.uid, s.title)} hitSlop={8}>
                        <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            );
          })}

        {activeTab === "glossary" && (
          <>
            {dpdSearchedTerm.length > 0 && !dpdLoading && (
              <View style={{ marginBottom: spacing.md }}>
                <Text style={[styles.dpdSectionLabel, { color: colors.textSecondary }]}>
                  DIGITAL PĀLI DICTIONARY ({dpdResults.length} MATCHES)
                </Text>
                {dpdResults.length === 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
                    <Text style={[styles.promptText, { color: colors.textSecondary }]}>
                      No DPD entries found for &quot;{dpdSearchedTerm}&quot; (or offline without cache/DB).
                    </Text>
                  </View>
                ) : (
                  dpdResults.map((entry, idx) => (
                    <View
                      key={`${entry.headword}-${idx}`}
                      style={[
                        styles.card,
                        { backgroundColor: colors.card, borderColor: colors.cardBorder },
                      ]}
                    >
                      <View style={styles.cardHeaderRow}>
                        <Text style={[styles.cardTitle, { color: colors.textPali, flex: 1 }]}>
                          {entry.headword}{" "}
                          {entry.pos ? (
                            <Text style={{ fontSize: 13, color: colors.textTertiary, fontWeight: "500" }}>
                              ({entry.pos})
                            </Text>
                          ) : null}
                        </Text>
                        <View style={[styles.suttaChip, { backgroundColor: colors.surfaceVariant }]}>
                          <Text style={[styles.suttaChipText, { color: colors.textSecondary }]}>
                            {entry.source === "offline-db" ? "Offline DB" : entry.source === "cache" ? "Cached" : "DPD API"}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.glossaryMeaning, { color: colors.textPrimary, marginTop: 4 }]}>
                        {entry.meaning}
                      </Text>
                      {entry.detail && (
                        <Text style={[styles.promptText, { color: colors.textSecondary, marginTop: 4 }]}>
                          {entry.detail}
                        </Text>
                      )}
                    </View>
                  ))
                )}
                <Text style={{ fontSize: 11, color: colors.textTertiary, marginBottom: spacing.sm }}>
                  Source: Digital Pāḷi Dictionary (CC BY-NC-SA 4.0)
                </Text>
              </View>
            )}
            {filteredGlossary.map((entry) => (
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
          </>
        )}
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
  dpdSearchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  dpdSearchBtnText: { fontSize: 13, fontWeight: "600" },
  dpdSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
  },
});
