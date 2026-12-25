import { CHANTS, ChantItem } from "@/data/practiceData";
import { ttsManager } from "@/features/tts";
import { useTheme } from "@/theme";
import { radius, spacing } from "@/theme/tokens";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

const CATEGORIES: ("All" | ChantItem["category"])[] = [
  "All",
  "Vandanā",
  "Precepts",
  "Paritta",
  "Dedication",
];

export default function ChantingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<"All" | ChantItem["category"]>("All");
  const [expandedId, setExpandedId] = useState<string | null>("namakkara");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [memorizeMode, setMemorizeMode] = useState(false);
  const [revealedVerses, setRevealedVerses] = useState<Record<string, boolean>>({});

  const toggleRevealVerse = (key: string) => {
    setRevealedVerses((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    ttsManager.initialize().catch(() => {});
    return () => {
      ttsManager.stop().catch(() => {});
    };
  }, []);

  const filteredChants = useMemo(() => {
    if (selectedCategory === "All") return CHANTS;
    return CHANTS.filter((c) => c.category === selectedCategory);
  }, [selectedCategory]);

  const handleToggleRecite = async (chant: ChantItem) => {
    if (playingId === chant.id) {
      await ttsManager.stop();
      setPlayingId(null);
      return;
    }

    await ttsManager.stop();
    setPlayingId(chant.id);

    const textToSpeak = chant.verses
      .map((v) => `${v.pali}\n${v.english}`)
      .join("\n\n");

    await ttsManager.speak(textToSpeak, {
      speed: 0.9,
      onDone: () => setPlayingId((prev) => (prev === chant.id ? null : prev)),
      onStopped: () => setPlayingId((prev) => (prev === chant.id ? null : prev)),
      onError: () => setPlayingId((prev) => (prev === chant.id ? null : prev)),
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "Chanting & Paritta" }} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterContent}
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setSelectedCategory(cat)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: active ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      >
        {filteredChants.map((chant) => {
          const isExpanded = expandedId === chant.id;
          const isPlaying = playingId === chant.id;
          return (
            <View
              key={chant.id}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <Pressable
                onPress={() => setExpandedId(isExpanded ? null : chant.id)}
                style={styles.cardHeader}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                    {chant.title}
                  </Text>
                  <Text style={[styles.cardPali, { color: colors.textPali }]}>
                    {chant.paliTitle} • {chant.category}
                  </Text>
                </View>
                <Ionicons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>

              {isExpanded && (
                <View style={[styles.cardBody, { borderTopColor: colors.divider }]}>
                  <Text style={[styles.description, { color: colors.textSecondary }]}>
                    {chant.description}
                  </Text>

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => handleToggleRecite(chant)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: isPlaying ? colors.accent : colors.primary },
                      ]}
                    >
                      <Ionicons
                        name={isPlaying ? "stop" : "volume-high-outline"}
                        size={16}
                        color={colors.textInverse}
                      />
                      <Text style={[styles.actionBtnText, { color: colors.textInverse }]}>
                        {isPlaying ? "Stop" : "Recite"}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setMemorizeMode((prev) => !prev);
                        setRevealedVerses({});
                      }}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: memorizeMode ? colors.primary + "22" : colors.surfaceVariant },
                      ]}
                    >
                      <Ionicons
                        name={memorizeMode ? "eye-off-outline" : "eye-outline"}
                        size={16}
                        color={memorizeMode ? colors.primary : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: memorizeMode ? colors.primary : colors.textSecondary },
                        ]}
                      >
                        {memorizeMode ? "Exit Memorize" : "Memorize"}
                      </Text>
                    </Pressable>

                    {chant.suttaUid && (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/reader/[uid]",
                            params: { uid: chant.suttaUid, title: chant.title },
                          } as any)
                        }
                        style={[
                          styles.actionBtn,
                          { backgroundColor: colors.surfaceVariant },
                        ]}
                      >
                        <Ionicons name="book-outline" size={16} color={colors.primary} />
                        <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                          Open Full Sutta
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  {chant.verses.map((v, idx) => {
                    const verseKey = `${chant.id}-${idx}`;
                    const isHidden = memorizeMode && !revealedVerses[verseKey];
                    return (
                      <Pressable
                        key={idx}
                        disabled={!memorizeMode}
                        onPress={() => toggleRevealVerse(verseKey)}
                        style={[
                          styles.verseBox,
                          idx < chant.verses.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: colors.divider,
                          },
                        ]}
                      >
                        {isHidden ? (
                          <View
                            style={{
                              paddingVertical: spacing.md,
                              paddingHorizontal: spacing.md,
                              borderRadius: radius.md,
                              backgroundColor: colors.surfaceVariant,
                              alignItems: "center",
                            }}
                          >
                            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>
                              Tap to reveal verse {idx + 1}
                            </Text>
                          </View>
                        ) : (
                          <>
                            <Text style={[styles.versePali, { color: colors.textPali }]}>
                              {v.pali}
                            </Text>
                            <Text style={[styles.verseEnglish, { color: colors.textPrimary }]}>
                              {v.english}
                            </Text>
                          </>
                        )}
                      </Pressable>
                    );
                  })}

                  {chant.source && (
                    <Text style={[styles.sourceText, { color: colors.textTertiary }]}>
                      Source: {chant.source}
                    </Text>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filterBar: { maxHeight: 52 },
  filterContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  filterText: { fontSize: 13, fontWeight: "600" },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.md,
    overflow: "hidden",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.lg,
  },
  cardTitle: { fontSize: 16, fontWeight: "700" },
  cardPali: { fontSize: 13, fontStyle: "italic", marginTop: 2 },
  cardBody: {
    borderTopWidth: 1,
    padding: spacing.lg,
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  actionRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  actionBtnText: { fontSize: 13, fontWeight: "600" },
  verseBox: {
    paddingVertical: spacing.md,
  },
  versePali: {
    fontSize: 15,
    fontStyle: "italic",
    lineHeight: 22,
    marginBottom: 6,
  },
  verseEnglish: {
    fontSize: 15,
    lineHeight: 22,
  },
  sourceText: {
    fontSize: 12,
    marginTop: spacing.sm,
  },
});
