import { EmptyState } from "@/components";
import {
  Bookmark,
  deleteSegmentAnnotation,
  getBookmarks,
  getUserAnnotations,
  getUserNotes,
  saveUserNote,
  SegmentAnnotation,
  toggleBookmark,
} from "@/services/DataService";
import { radius, spacing, useTheme } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type SavedTab = "bookmarks" | "highlights" | "notes";
type HighlightColorFilter = "all" | "yellow" | "green" | "blue" | "purple" | "custom";

const HIGHLIGHT_HEX: Record<string, string> = {
  yellow: "#FFB300",
  green: "#4CAF50",
  blue: "#2196F3",
  purple: "#9C27B0",
};

function resolveHighlightHex(color: string): string {
  if (color.startsWith("#")) return color;
  return HIGHLIGHT_HEX[color] || "#FFB300";
}

export default function BookmarksScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SavedTab>("bookmarks");
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [annotations, setAnnotations] = useState<SegmentAnnotation[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [colorFilter, setColorFilter] = useState<HighlightColorFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const loadAllSaved = useCallback(async () => {
    const [bms, anns, notes] = await Promise.all([
      getBookmarks(),
      getUserAnnotations(),
      getUserNotes(),
    ]);
    setBookmarks(bms);
    setAnnotations(
      Object.values(anns).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    );
    setNotesMap(notes);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      loadAllSaved();
    }, [loadAllSaved])
  );

  const handleRemoveBookmark = (item: Bookmark) => {
    Alert.alert(
      "Remove Bookmark",
      "Are you sure you want to remove this sutta from your bookmarks?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            await toggleBookmark(item.uid, item.translated_name, item.root_name);
            loadAllSaved();
          },
        },
      ]
    );
  };

  const handleDeleteAnnotation = (segId: string) => {
    Alert.alert("Remove Highlight", "Delete this highlight and its segment note?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteSegmentAnnotation(segId);
          loadAllSaved();
        },
      },
    ]);
  };

  const handleDeleteSuttaNote = (key: string) => {
    Alert.alert("Delete Note", "Delete this reflection note?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await saveUserNote(key, "");
          loadAllSaved();
        },
      },
    ]);
  };

  const getSuttaUidFromKey = (key: string) => key.split(":")[0];

  const filteredHighlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return annotations.filter((a) => {
      if (colorFilter === "custom") {
        if (!a.color.startsWith("#")) return false;
      } else if (colorFilter !== "all" && a.color !== colorFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.segId.toLowerCase().includes(q) ||
        (a.note || "").toLowerCase().includes(q)
      );
    });
  }, [annotations, colorFilter, searchQuery]);

  const noteEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: { key: string; uid: string; text: string; isSegment: boolean }[] = [];

    for (const [key, text] of Object.entries(notesMap)) {
      if (!text || !text.trim()) continue;
      list.push({
        key,
        uid: getSuttaUidFromKey(key),
        text,
        isSegment: key.includes(":"),
      });
    }

    for (const ann of annotations) {
      if (ann.note && ann.note.trim() && !notesMap[ann.segId]) {
        list.push({
          key: ann.segId,
          uid: getSuttaUidFromKey(ann.segId),
          text: ann.note,
          isSegment: true,
        });
      }
    }

    if (!q) return list;
    return list.filter(
      (item) =>
        item.key.toLowerCase().includes(q) || item.text.toLowerCase().includes(q)
    );
  }, [notesMap, annotations, searchQuery]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "Saved & Notebook" }} />

      {/* Top Segmented Tabs */}
      <View style={[styles.tabBar, { backgroundColor: colors.surfaceVariant }]}>
        {(
          [
            { key: "bookmarks", label: `Bookmarks (${bookmarks.length})` },
            { key: "highlights", label: `Highlights (${annotations.length})` },
            { key: "notes", label: `Notes (${noteEntries.length})` },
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
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab !== "bookmarks" && (
        <View style={styles.filterSection}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.cardBorder },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.textTertiary} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder={
                activeTab === "highlights"
                  ? "Search highlights or UID…"
                  : "Search notes or UID…"
              }
              placeholderTextColor={colors.textTertiary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery("")}>
                <Ionicons name="close-circle" size={16} color={colors.textTertiary} />
              </Pressable>
            )}
          </View>

          {activeTab === "highlights" && (
            <View style={styles.colorFilterRow}>
              {(["all", "yellow", "green", "blue", "purple", "custom"] as const).map((c) => {
                const active = colorFilter === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setColorFilter(c)}
                    style={[
                      styles.colorFilterChip,
                      {
                        backgroundColor: active ? colors.primary : colors.surfaceVariant,
                      },
                    ]}
                  >
                    {c !== "all" && c !== "custom" && (
                      <View
                        style={[
                          styles.colorDot,
                          { backgroundColor: resolveHighlightHex(c) },
                        ]}
                      />
                    )}
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: active ? colors.textInverse : colors.textSecondary,
                      }}
                    >
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {activeTab === "bookmarks" &&
        (bookmarks.length === 0 ? (
          <EmptyState
            icon="🔖"
            title="Your Bookmarks"
            subtitle="Saved suttas will appear here for quick offline access."
          />
        ) : (
          <FlatList
            showsVerticalScrollIndicator={false}
            data={bookmarks}
            keyExtractor={(item) => item.uid}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorder,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
                onPress={() => router.push(`/reader/${item.uid}`)}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeader}>
                    <Text
                      style={[styles.cardTitle, { color: colors.textPrimary }]}
                      numberOfLines={2}
                    >
                      {item.translated_name}
                    </Text>
                    {item.root_name && (
                      <Text
                        style={[styles.cardRootTitle, { color: colors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {item.root_name}
                      </Text>
                    )}
                  </View>
                  <Pressable
                    onPress={() => handleRemoveBookmark(item)}
                    hitSlop={10}
                    style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 4 })}
                  >
                    <Ionicons name="trash-outline" size={20} color={colors.error} />
                  </Pressable>
                </View>
                <View style={styles.cardFooter}>
                  <Text
                    style={[
                      styles.uidBadge,
                      { color: colors.textTertiary, backgroundColor: colors.surfaceVariant },
                    ]}
                  >
                    {item.uid.toUpperCase()}
                  </Text>
                </View>
              </Pressable>
            )}
          />
        ))}

      {activeTab === "highlights" &&
        (filteredHighlights.length === 0 ? (
          <EmptyState
            icon="🖍️"
            title="No Highlights Yet"
            subtitle="Tap any segment while reading a sutta to highlight it."
          />
        ) : (
          <FlatList
            showsVerticalScrollIndicator={false}
            data={filteredHighlights}
            keyExtractor={(item) => item.segId}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const suttaUid = getSuttaUidFromKey(item.segId);
              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.card,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.cardBorder,
                      borderLeftWidth: 4,
                      borderLeftColor: resolveHighlightHex(item.color),
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                  onPress={() => router.push(`/reader/${suttaUid}`)}
                >
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardHeader}>
                      <Text
                        style={[
                          styles.uidBadge,
                          {
                            color: colors.textPrimary,
                            backgroundColor: colors.surfaceVariant,
                            alignSelf: "flex-start",
                          },
                        ]}
                      >
                        {item.segId.toUpperCase()}
                      </Text>
                      {item.note ? (
                        <Text
                          style={[
                            styles.noteBody,
                            { color: colors.textPrimary, marginTop: spacing.sm },
                          ]}
                        >
                          {item.note}
                        </Text>
                      ) : (
                        <Text
                          style={[
                            styles.noteBody,
                            { color: colors.textSecondary, marginTop: spacing.sm },
                          ]}
                        >
                          Tap to open {suttaUid.toUpperCase()} in Reader
                        </Text>
                      )}
                    </View>
                    <Pressable
                      onPress={() => handleDeleteAnnotation(item.segId)}
                      hitSlop={10}
                      style={{ padding: 4 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.error} />
                    </Pressable>
                  </View>
                </Pressable>
              );
            }}
          />
        ))}

      {activeTab === "notes" &&
        (noteEntries.length === 0 ? (
          <EmptyState
            icon="📝"
            title="No Study Notes Yet"
            subtitle="Add sutta reflection notes or segment notes while reading."
          />
        ) : (
          <FlatList
            showsVerticalScrollIndicator={false}
            data={noteEntries}
            keyExtractor={(item) => item.key}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorder,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
                onPress={() => router.push(`/reader/${item.uid}`)}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeader}>
                    <Text
                      style={[
                        styles.uidBadge,
                        {
                          color: colors.primary,
                          backgroundColor: colors.primary + "15",
                          alignSelf: "flex-start",
                        },
                      ]}
                    >
                      {item.isSegment
                        ? item.key.toUpperCase()
                        : `${item.uid.toUpperCase()} • SUTTA NOTE`}
                    </Text>
                    <Text
                      style={[
                        styles.noteBody,
                        { color: colors.textPrimary, marginTop: spacing.sm },
                      ]}
                    >
                      {item.text}
                    </Text>
                  </View>
                  {notesMap[item.key] !== undefined && (
                    <Pressable
                      onPress={() => handleDeleteSuttaNote(item.key)}
                      hitSlop={10}
                      style={{ padding: 4 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.error} />
                    </Pressable>
                  )}
                </View>
              </Pressable>
            )}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    marginHorizontal: spacing.md,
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
  filterSection: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 40,
    gap: spacing.sm,
  },
  searchInput: { flex: 1, fontSize: 14 },
  colorFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  colorFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  listContent: { padding: spacing.md },
  card: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cardHeader: {
    flex: 1,
    marginRight: spacing.sm,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 24,
  },
  cardRootTitle: {
    fontSize: 14,
    fontStyle: "italic",
    marginTop: spacing.xs,
  },
  noteBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.md,
  },
  uidBadge: {
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    overflow: "hidden",
  },
});
