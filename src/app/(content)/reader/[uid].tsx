import { ColorPickerModal, LoadingState } from "@/components";
import {
  addReadingLog,
  checkBookmark,
  deleteSegmentAnnotation,
  getSuttaContent,
  getUserAnnotations,
  getUserNotes,
  loadSettings,
  saveSegmentAnnotation,
  saveSettings,
  saveUserNote,
  SegmentAnnotation,
  stripHtml,
  toggleBookmark,
} from "@/services/DataService";
import { findMatchingPaliTerms } from "@/data/practiceData";
import { DpdEntry, lookupDpd } from "@/services/DpdService";
import { radius, spacing, useTheme } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Speech from "expo-speech";
import {
  DEFAULT_KOKORO_VOICE,
  KOKORO_ENGLISH_VOICES,
  PIPER_VOICE_PACKS,
  TTSModelManager,
  buildSuttaCacheKey,
  ensureSuttaCacheDir,
  getCachedSegmentUri,
  isCachedSegmentReady,
  markSuttaAudioCached,
  ttsManager,
  type TTSVoiceOption,
} from "@/features/tts";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
export { CustomErrorBoundary as ErrorBoundary } from "@/components";

const SERIF_FONT = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
});

const isDuplicateText = (str1?: string, str2?: string): boolean => {
  if (!str1 || !str2) return false;
  // Normalize string by trimming, removing spaces, periods, brackets, parentheses,
  // and converting all varieties of dashes to a standard hyphen.
  const clean = (s: string) => {
    return s.trim()
      .toLowerCase()
      .replace(/[\s.\[\]\(\)]/g, "")
      .replace(/[\u2013\u2014-]/g, "-");
  };
  const s1 = clean(str1);
  const s2 = clean(str2);
  if (s1 === s2) return true;

  // Match range numbers (e.g. 1-10) or single numbers (e.g. 5)
  const isNumericOrRange = (s: string) => /^\d+(-\d+)*$/.test(s);
  if (isNumericOrRange(s1) && isNumericOrRange(s2)) {
    return true;
  }
  return false;
};

const getLanguageName = (langCode: string): string => {
  if (!langCode) return "Root";
  const code = langCode.toLowerCase().trim();
  switch (code) {
    case "pli":
      return "Pāli";
    case "lzh":
    case "zh":
      return "Chinese";
    case "san":
    case "sa":
      return "Sanskrit";
    case "en":
      return "English";
    case "bn":
      return "Bengali (বাংলা)";
    case "hi":
      return "Hindi (हिन्दी)";
    case "si":
      return "Sinhala (සිංහල)";
    case "my":
      return "Burmese (မြန်မာ)";
    case "th":
      return "Thai (ไทย)";
    default:
      return code.charAt(0).toUpperCase() + code.slice(1);
  }
};

const formatAuthorName = (uid?: string): string => {
  if (!uid) return "";
  const code = uid.toLowerCase().trim();
  switch (code) {
    case "sujato":
      return "Bhikkhu Sujato";
    case "bodhi":
      return "Bhikkhu Bodhi";
    case "brahmali":
      return "Bhikkhu Brahmali";
    case "thanissaro":
      return "Thanissaro Bhikkhu";
    case "anandajoti":
      return "Bhikkhu Ānandajoti";
    case "soma":
      return "Soma Thera";
    case "nanamoli":
      return "Bhikkhu Ñāṇamoli";
    case "nyanaponika":
      return "Nyanaponika Thera";
    case "shilalankar":
      return "Ven. Shilalankar Mahathero";
    case "sankrityayan":
      return "Rahula Sankrityayan";
    default:
      return code.charAt(0).toUpperCase() + code.slice(1);
  }
};

export default function ReaderScreen() {
  const { uid, title } = useLocalSearchParams<{ uid: string; title: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedComment, setSelectedComment] = useState<string | null>(null);

  // Reader Settings
  const [displayMode, setDisplayMode] = useState<"en" | "pli" | "bilingual">("en");
  const [showSegments, setShowSegments] = useState(false);
  const [showComments, setShowComments] = useState(true);
  const [fontSize, setFontSize] = useState(15);
  const [menuExpanded, setMenuExpanded] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);

  const showPali = displayMode === "pli" || displayMode === "bilingual";
  const showTranslation = displayMode === "en" || displayMode === "bilingual";

  // User Notes & Annotations
  const [userNotes, setUserNotes] = useState<Record<string, string>>({});
  const [userAnnotations, setUserAnnotations] = useState<Record<string, SegmentAnnotation>>({});
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [editingNoteSegmentId, setEditingNoteSegmentId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [isSuttaNoteExpanded, setIsSuttaNoteExpanded] = useState(false);

  // FlatList Ref
  const flatListRef = useRef<FlatList<any>>(null);

  // Text-To-Speech States
  const [isTtsActive, setIsTtsActive] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTtsIndex, setCurrentTtsIndex] = useState<number>(0);
  const [pitch, setPitch] = useState(1.0);
  const [rate, setRate] = useState(1.0);
  const [voices, setVoices] = useState<Speech.Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<Speech.Voice | null>(null);
  const [isKokoroInstalled, setIsKokoroInstalled] = useState(false);
  const [installedOfflineVoiceIds, setInstalledOfflineVoiceIds] = useState<string[]>([]);
  const [selectedKokoroVoice, setSelectedKokoroVoice] = useState<TTSVoiceOption>(DEFAULT_KOKORO_VOICE);
  const [isCachingAudio, setIsCachingAudio] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const cacheCancelRef = useRef(false);
  const producerActiveRef = useRef(false);
  const producerPriorityIndexRef = useRef(0);
  const isPausedRef = useRef(false);
  const segmentWaitersRef = useRef<Map<number, Array<() => void>>>(new Map());
  const [isVoicesModalVisible, setIsVoicesModalVisible] = useState(false);
  const [isTtsSettingsVisible, setIsTtsSettingsVisible] = useState(false);
  const [isMemorizeMode, setIsMemorizeMode] = useState(false);
  const [revealedSegments, setRevealedSegments] = useState<Record<string, boolean>>({});
  const [customColorTargetSegId, setCustomColorTargetSegId] = useState<string | null>(null);
  const [dpdLookupWord, setDpdLookupWord] = useState<string | null>(null);
  const [dpdEntries, setDpdEntries] = useState<DpdEntry[]>([]);
  const [dpdLoading, setDpdLoading] = useState(false);

  const handleOpenDpdLookup = useCallback(async (word: string) => {
    const clean = word.replace(/[.,;:!?()'"“”‘’—–-]/g, "").trim();
    if (!clean) return;
    setActiveSegmentId(null);
    setDpdLookupWord(clean);
    setDpdLoading(true);
    try {
      const res = await lookupDpd(clean);
      setDpdEntries(res.entries);
    } finally {
      setDpdLoading(false);
    }
  }, []);

  const resolvedRootLang = useMemo(() => {
    if (data?.root_lang) return data.root_lang;
    const lowerUid = uid?.toLowerCase() || "";
    if (/^(t\d|da\d|da-ot|ma\d|ma-ot|sa\d|sa-|ea\d|ea-)/.test(lowerUid)) {
      return "lzh";
    } else if (lowerUid.startsWith("arv")) {
      return "san";
    }
    return "pli";
  }, [data, uid]);

  const isRootScriptAllowed =
    resolvedRootLang === "pli" || resolvedRootLang === "san" || resolvedRootLang === "en";

  // Sort segment keys in natural document order (numeric index for :legacy:, natural sort for Bilara)
  const sortSegmentKeys = useCallback((keys: string[]) => {
    const getLegacyIndex = (key: string): number | null => {
      if (!key.includes(":legacy:")) return null;
      const num = parseInt(key.split(":")[3] ?? "", 10);
      return Number.isFinite(num) ? num : null;
    };

    return [...keys].sort((a, b) => {
      const idxA = getLegacyIndex(a);
      const idxB = getLegacyIndex(b);
      if (idxA !== null && idxB !== null) {
        return idxA - idxB;
      }
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
    });
  }, []);

  // Build aligned or proportionally interleaved bilingual segments
  const displaySegments = useMemo(() => {
    if (!data) return [] as { segId: string; root?: string; trans?: string; comment?: string; html?: string }[];

    const rootMap = isRootScriptAllowed ? data.root_text || {} : {};
    const transMap = data.translation_text || {};
    const commentMap = data.comment_text || {};
    const htmlMap = (data.html_text && typeof data.html_text === "object") ? data.html_text : {};

    const rootKeys = sortSegmentKeys(Object.keys(rootMap));
    const transKeys = sortSegmentKeys(Object.keys(transMap));

    const hasBoth = rootKeys.length > 0 && transKeys.length > 0;
    const hasOverlap = hasBoth && transKeys.some((k) => Object.prototype.hasOwnProperty.call(rootMap, k));

    // Standard aligned Bilara texts (Sutta, Vinaya) or single-language texts
    if (!hasBoth || hasOverlap) {
      const allKeys = sortSegmentKeys(Array.from(new Set([...rootKeys, ...transKeys])));
      return allKeys.map((segId) => ({
        segId,
        root: rootMap[segId],
        trans: transMap[segId],
        comment: commentMap[segId],
        html: htmlMap[segId],
      }));
    }

    // Non-aligned bilingual texts (e.g. Abhidhamma Bilara Pali + Legacy HTML, or downloaded HTML pairs)
    const R = rootKeys.length;
    const T = transKeys.length;
    const items: { segId: string; root?: string; trans?: string; comment?: string; html?: string }[] = [];

    if (R >= T) {
      for (let j = 0; j < T; j++) {
        const start = Math.floor((j * R) / T);
        const end = Math.floor(((j + 1) * R) / T);
        const tKey = transKeys[j];

        for (let i = start; i < end - 1; i++) {
          const rKey = rootKeys[i];
          items.push({
            segId: rKey,
            root: rootMap[rKey],
            comment: commentMap[rKey],
            html: htmlMap[rKey],
          });
        }

        const rLast = rootKeys[end - 1];
        items.push({
          segId: tKey,
          root: rootMap[rLast],
          trans: transMap[tKey],
          comment: commentMap[tKey] ?? commentMap[rLast],
          html: htmlMap[tKey] ?? htmlMap[rLast],
        });
      }
    } else {
      for (let i = 0; i < R; i++) {
        const start = Math.floor((i * T) / R);
        const end = Math.floor(((i + 1) * T) / R);
        const rKey = rootKeys[i];
        const tFirst = transKeys[start];

        items.push({
          segId: tFirst,
          root: rootMap[rKey],
          trans: transMap[tFirst],
          comment: commentMap[tFirst] ?? commentMap[rKey],
          html: htmlMap[tFirst] ?? htmlMap[rKey],
        });

        for (let j = start + 1; j < end; j++) {
          const tKey = transKeys[j];
          items.push({
            segId: tKey,
            trans: transMap[tKey],
            comment: commentMap[tKey],
            html: htmlMap[tKey],
          });
        }
      }
    }

    return items;
  }, [data, isRootScriptAllowed, sortSegmentKeys]);

  // Speakable items selector (English Translation text)
  const speakableItems = useMemo(() => {
    if (!data || !data.translation_text) return [];

    const items: { segId: string; text: string; index: number }[] = [];

    displaySegments.forEach((seg, index) => {
      if (seg.trans && seg.trans.trim()) {
        const cleanText = stripHtml(seg.trans).trim();
        if (cleanText) {
          items.push({
            segId: seg.segId,
            text: cleanText,
            index,
          });
        }
      }
    });

    return items;
  }, [data, displaySegments]);

  const currentPlayingSegId = useMemo(() => {
    if (!isTtsActive || currentTtsIndex < 0 || currentTtsIndex >= speakableItems.length) {
      return null;
    }
    return speakableItems[currentTtsIndex].segId;
  }, [isTtsActive, currentTtsIndex, speakableItems]);

  // Load voices available on device
  useEffect(() => {
    let isMounted = true;
    const fetchVoices = async () => {
      try {
        const availableVoices = await Speech.getAvailableVoicesAsync();
        if (!isMounted) return;
        const englishVoices = availableVoices.filter(
          (v) => v.language.toLowerCase().startsWith("en") || v.language.toLowerCase().includes("en")
        );
        englishVoices.sort((a, b) => a.name.localeCompare(b.name));
        setVoices(englishVoices);

        if (englishVoices.length > 0) {
          const defaultVoice = englishVoices.find((v) => v.quality === "Enhanced") || englishVoices[0];
          setSelectedVoice(defaultVoice);
        }
      } catch (err) {
        console.error("Error loading voices:", err);
      }
    };
    if (isTtsActive || data) {
      fetchVoices();
    }
    return () => {
      isMounted = false;
    };
  }, [isTtsActive, data]);

  const ttsSessionRef = useRef(0);

  useEffect(() => {
    let mounted = true;
    const detectOfflineVoices = async () => {
      try {
        const installedIds: string[] = [];
        for (const pack of PIPER_VOICE_PACKS) {
          const mgr = new TTSModelManager(pack.modelDirUri, pack.stagingDirUri, pack.manifestUrl);
          if (await mgr.isModelInstalled()) {
            installedIds.push(pack.id);
          }
        }
        if (!mounted) return;
        setInstalledOfflineVoiceIds(installedIds);
        if (installedIds.length > 0) {
          const saved = await loadSettings();
          const savedId = saved?.offlineVoiceId as string | undefined;
          const activePack =
            (savedId && installedIds.includes(savedId)
              ? PIPER_VOICE_PACKS.find((p) => p.id === savedId)
              : undefined) ??
            PIPER_VOICE_PACKS.find((p) => p.id === installedIds[0]) ??
            PIPER_VOICE_PACKS[0];
          const voiceOption =
            KOKORO_ENGLISH_VOICES.find((v) => v.id === activePack.id) ?? DEFAULT_KOKORO_VOICE;
          setSelectedKokoroVoice(voiceOption);
          await ttsManager.switchOfflineModelDir(activePack.modelDirUri);
          if (mounted) setIsKokoroInstalled(true);
        } else {
          await ttsManager.initialize();
          if (mounted) setIsKokoroInstalled(await ttsManager.isModelInstalled());
        }
      } catch {}
    };
    detectOfflineVoices();
    const sessionRef = ttsSessionRef;
    return () => {
      mounted = false;
      cacheCancelRef.current = true;
      sessionRef.current++;
      ttsManager.stop().catch(err => console.error("Error stopping TTS on unmount:", err));
    };
  }, []);

  const notifySegmentReady = useCallback((index: number) => {
    const waiters = segmentWaitersRef.current.get(index);
    if (waiters) {
      segmentWaitersRef.current.delete(index);
      waiters.forEach((resolve) => resolve());
    }
  }, []);

  const waitForSegment = useCallback((index: number): Promise<void> => {
    return new Promise((resolve) => {
      const existing = segmentWaitersRef.current.get(index) || [];
      existing.push(resolve);
      segmentWaitersRef.current.set(index, existing);
    });
  }, []);

  const startStreamingProducer = useCallback(
    async (cacheKey: string, startIndex: number) => {
      if (producerActiveRef.current) {
        producerPriorityIndexRef.current = startIndex;
        return;
      }
      producerActiveRef.current = true;
      producerPriorityIndexRef.current = startIndex;
      const total = speakableItems.length;

      try {
        await ensureSuttaCacheDir(cacheKey);
        const completed = new Set<number>();

        while (!cacheCancelRef.current && completed.size < total) {
          // Always pick the next uncached segment at or after the user's current position
          let nextIdx = -1;
          const priority = Math.max(0, Math.min(total - 1, producerPriorityIndexRef.current));
          for (let i = priority; i < total; i++) {
            if (!completed.has(i)) {
              nextIdx = i;
              break;
            }
          }
          if (nextIdx === -1) {
            for (let i = 0; i < priority; i++) {
              if (!completed.has(i)) {
                nextIdx = i;
                break;
              }
            }
          }
          if (nextIdx === -1) break;

          const alreadyReady = await isCachedSegmentReady(cacheKey, nextIdx);
          if (alreadyReady) {
            completed.add(nextIdx);
            setCacheProgress({ done: completed.size, total });
            notifySegmentReady(nextIdx);
            continue;
          }

          const segUri = getCachedSegmentUri(cacheKey, nextIdx);
          await ttsManager.synthesizeToPath(speakableItems[nextIdx].text, segUri, {
            speed: rate,
            speakerId: selectedKokoroVoice.speakerId,
          });
          if (cacheCancelRef.current) break;
          completed.add(nextIdx);
          setCacheProgress({ done: completed.size, total });
          notifySegmentReady(nextIdx);
        }

        if (!cacheCancelRef.current && completed.size === total) {
          await markSuttaAudioCached(cacheKey, total);
        }
      } catch (err) {
        console.warn("Streaming TTS producer error:", err);
      } finally {
        producerActiveRef.current = false;
        // Release any lingering waiters so playback never hangs forever
        for (const [, waiters] of segmentWaitersRef.current) {
          waiters.forEach((resolve) => resolve());
        }
        segmentWaitersRef.current.clear();
      }
    },
    [speakableItems, rate, selectedKokoroVoice, notifySegmentReady]
  );

  // Helper ref to avoid recursion ESLint warnings inside speakCurrentItem
  const speakCurrentItemRef = useRef<(index: number) => void>(() => {});

  const speakCurrentItem = useCallback(async (indexToSpeak: number) => {
    if (indexToSpeak < 0 || indexToSpeak >= speakableItems.length) {
      setIsPlaying(false);
      setIsCachingAudio(false);
      return;
    }

    const sessionId = ++ttsSessionRef.current;
    isPausedRef.current = false;
    const item = speakableItems[indexToSpeak];
    setCurrentTtsIndex(indexToSpeak);

    try {
      flatListRef.current?.scrollToIndex({
        index: item.index,
        animated: true,
        viewPosition: 0.3,
      });
    } catch (err) {
      console.warn("FlatList scrollToIndex failed:", err);
    }

    await ttsManager.stop();
    if (sessionId !== ttsSessionRef.current) return;

    if (isKokoroInstalled) {
      const cacheKey = buildSuttaCacheKey(uid || "sutta", selectedKokoroVoice.id, rate);
      producerPriorityIndexRef.current = indexToSpeak;
      startStreamingProducer(cacheKey, indexToSpeak);

      let ready = await isCachedSegmentReady(cacheKey, indexToSpeak);
      if (!ready && sessionId === ttsSessionRef.current) {
        setIsCachingAudio(true);
        await waitForSegment(indexToSpeak);
        if (sessionId !== ttsSessionRef.current) return;
        setIsCachingAudio(false);
        ready = await isCachedSegmentReady(cacheKey, indexToSpeak);
      }

      if (ready && sessionId === ttsSessionRef.current) {
        const cachedUri = getCachedSegmentUri(cacheKey, indexToSpeak);
        await ttsManager.playCachedFile(cachedUri, {
          onDone: () => {
            if (sessionId === ttsSessionRef.current) {
              speakCurrentItemRef.current(indexToSpeak + 1);
            }
          },
          onError: (err) => {
            console.error("Streaming TTS play error:", err);
            if (sessionId === ttsSessionRef.current) {
              setIsPlaying(false);
            }
          },
        });
        return;
      }
    }

    await ttsManager.speak(item.text, {
      pitch,
      speed: rate,
      voiceId: isKokoroInstalled ? selectedKokoroVoice.id : selectedVoice?.identifier,
      speakerId: isKokoroInstalled ? selectedKokoroVoice.speakerId : undefined,
      onDone: () => {
        if (sessionId === ttsSessionRef.current) {
          speakCurrentItemRef.current(indexToSpeak + 1);
        }
      },
      onStopped: () => {
      },
      onError: (err) => {
        console.error("TTS speak error:", err);
        if (sessionId === ttsSessionRef.current) {
          setIsPlaying(false);
        }
      },
    });
  }, [speakableItems, pitch, rate, selectedVoice, isKokoroInstalled, selectedKokoroVoice, uid, startStreamingProducer, waitForSegment]);

  // Keep ref updated
  useEffect(() => {
    speakCurrentItemRef.current = speakCurrentItem;
  }, [speakCurrentItem]);

  const handlePlayPause = useCallback(async () => {
    if (isPlaying) {
      isPausedRef.current = true;
      if (isKokoroInstalled && !isCachingAudio) {
        // True pause so buffering keeps running silently in background
        await ttsManager.pause();
      } else {
        ttsSessionRef.current++;
        await ttsManager.stop();
        setIsCachingAudio(false);
      }
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      if (isKokoroInstalled && isPausedRef.current) {
        isPausedRef.current = false;
        await ttsManager.resume();
      } else {
        speakCurrentItem(currentTtsIndex);
      }
    }
  }, [isPlaying, isKokoroInstalled, isCachingAudio, currentTtsIndex, speakCurrentItem]);

  const handleNextSegment = useCallback(() => {
    if (currentTtsIndex < speakableItems.length - 1) {
      const nextIndex = currentTtsIndex + 1;
      setCurrentTtsIndex(nextIndex);
      if (isPlaying) {
        speakCurrentItem(nextIndex);
      } else {
        const item = speakableItems[nextIndex];
        try {
          flatListRef.current?.scrollToIndex({
            index: item.index,
            animated: true,
            viewPosition: 0.3,
          });
        } catch (err) {
          console.warn("FlatList scrollToIndex failed:", err);
        }
      }
    }
  }, [currentTtsIndex, speakableItems, isPlaying, speakCurrentItem]);

  const handlePrevSegment = useCallback(() => {
    if (currentTtsIndex > 0) {
      const prevIndex = currentTtsIndex - 1;
      setCurrentTtsIndex(prevIndex);
      if (isPlaying) {
        speakCurrentItem(prevIndex);
      } else {
        const item = speakableItems[prevIndex];
        try {
          flatListRef.current?.scrollToIndex({
            index: item.index,
            animated: true,
            viewPosition: 0.3,
          });
        } catch (err) {
          console.warn("FlatList scrollToIndex failed:", err);
        }
      }
    }
  }, [currentTtsIndex, speakableItems, isPlaying, speakCurrentItem]);

  const handleCloseTts = useCallback(async () => {
    cacheCancelRef.current = true;
    isPausedRef.current = false;
    ttsSessionRef.current++;
    await ttsManager.stop();
    setIsCachingAudio(false);
    setIsPlaying(false);
    setIsTtsActive(false);
  }, []);

  const handleActivateTts = useCallback(() => {
    cacheCancelRef.current = false;
    isPausedRef.current = false;
    setIsTtsActive(true);
    setIsPlaying(true);
    speakCurrentItem(0);
  }, [speakCurrentItem]);

  // Re-run segment speaker if voice settings change on the fly while playing
  const prevVoiceConfigRef = useRef({
    voiceId: selectedVoice?.identifier,
    pitch,
    rate,
  });

  useEffect(() => {
    const prev = prevVoiceConfigRef.current;
    const voiceChanged =
      prev.voiceId !== selectedVoice?.identifier ||
      prev.pitch !== pitch ||
      prev.rate !== rate;

    prevVoiceConfigRef.current = {
      voiceId: selectedVoice?.identifier,
      pitch,
      rate,
    };

    if (voiceChanged && isPlaying && isTtsActive) {
      speakCurrentItemRef.current(currentTtsIndex);
    }
  }, [selectedVoice, pitch, rate, isPlaying, isTtsActive, currentTtsIndex]);

  const initReader = useCallback(async (isMounted: boolean) => {
    setLoading(true);
    setError(null);

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Loading timed out. You may be offline or network connection is slow.")), 7000)
    );

    try {
      const saved = await loadSettings();
      if (!isMounted) return;
      if (saved) {
        if (saved.displayMode !== undefined) {
          setDisplayMode(saved.displayMode);
        } else if (saved.showPali !== undefined) {
          setDisplayMode(saved.showPali ? "bilingual" : "en");
        }
        setShowSegments(prev => saved.showSegments !== undefined ? saved.showSegments : prev);
        setShowComments(prev => saved.showComments !== undefined ? saved.showComments : prev);
        setFontSize(prev => saved.fontSize !== undefined ? saved.fontSize : prev);
      }
      const result = await Promise.race([getSuttaContent(uid), timeoutPromise]) as any;
      if (!isMounted) return;
      if (!result) {
        setError("Sutta content could not be loaded. It might be missing or you may be offline.");
      } else {
        setData(result);
        const bookmarked = await checkBookmark(uid);
        setIsBookmarked(bookmarked);

        // Log to reading history
        const getBestTitle = (textMap: any) => {
          if (!textMap) return "";
          const keys = Object.keys(textMap);
          if (keys.length === 0) return "";
          const suttaNameKey = keys.find((k) => k.endsWith(":0.2"));
          const firstKey = keys[0];
          return textMap[suttaNameKey || firstKey] || "";
        };
        const transTitle = getBestTitle(result?.translation_text) || title || uid;
        addReadingLog(uid, stripHtml(transTitle)).catch(err =>
          console.error("Error logging reading history:", err)
        );

        // Load user notes and annotations
        const notes = await getUserNotes();
        const annotations = await getUserAnnotations();
        if (isMounted) {
          setUserNotes(notes);
          setUserAnnotations(annotations);
        }
      }
    } catch (err: any) {
      console.error("Reader init error:", err);
      if (isMounted) {
        setError(err?.message || "An unexpected error occurred while loading the sutta.");
      }
    } finally {
      if (isMounted) {
        setLoading(false);
      }
    }
  }, [uid, title]);

  useEffect(() => {
    let isMounted = true;
    Promise.resolve().then(() => {
      if (isMounted) {
        initReader(isMounted);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [initReader]);

  useEffect(() => {
    if (!loading) {
      saveSettings({ displayMode, showSegments, showComments, fontSize });
    }
  }, [displayMode, showSegments, showComments, fontSize, loading]);

  useEffect(() => {
    const backAction = () => {
      if (menuExpanded) {
        setMenuExpanded(false);
        return true;
      }
      if (selectedComment) {
        setSelectedComment(null);
        return true;
      }
      if (activeSegmentId) {
        setActiveSegmentId(null);
        return true;
      }
      if (editingNoteSegmentId) {
        setEditingNoteSegmentId(null);
        return true;
      }
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      backAction,
    );

    return () => backHandler.remove();
  }, [menuExpanded, selectedComment, activeSegmentId, editingNoteSegmentId, router]);

  const handleCopyEntireSutta = async () => {
    if (!data) return;
    try {
      let copyText = "";

      const getBestTitle = (textMap: any) => {
        if (!textMap) return "";
        const keys = Object.keys(textMap);
        if (keys.length === 0) return "";
        const suttaNameKey = keys.find((k) => k.endsWith(":0.2"));
        const firstKey = keys[0];
        return textMap[suttaNameKey || firstKey] || "";
      };

      const transTitle = getBestTitle(data?.translation_text);
      const rootTitle = getBestTitle(data?.root_text);
      const acronym = data?.acronym || uid?.toUpperCase();

      if (acronym) copyText += `${acronym}\n`;
      if (transTitle) copyText += `${stripHtml(transTitle)}\n`;
      if (rootTitle) copyText += `${stripHtml(rootTitle)}\n`;
      copyText += "\n";

      displaySegments.forEach(({ segId, root: rootLine, trans: transLine }) => {
        const isHeader = segId.includes(":legacy:")
          ? (segId.split(":")[2] === "division" || segId.split(":")[2] === "h1" || segId.split(":")[2] === "h2" || segId.split(":")[2] === "h3")
          : segId.split(":")[1]?.startsWith("0.");

        if (isHeader) return;

        if (showPali && rootLine) {
          copyText += `${stripHtml(rootLine)}\n`;
        }
        if (transLine) {
          copyText += `${stripHtml(transLine)}\n`;
        }
        if ((showPali && rootLine) || transLine) {
          copyText += "\n";
        }
      });

      await Clipboard.setStringAsync(copyText.trim());
      Alert.alert(
        "Copied",
        "Sutta copied to clipboard.",
        [{ text: "OK" }],
        { cancelable: true }
      );
      setMenuExpanded(false);
    } catch (e) {
      console.error(e);
      Alert.alert(
        "Error",
        "Failed to copy sutta text.",
        [{ text: "OK" }],
        { cancelable: true }
      );
    }
  };

  const handleShareEntireSutta = async () => {
    if (!data) return;
    try {
      let textToShare = "";

      const getBestTitle = (textMap: any) => {
        if (!textMap) return "";
        const keys = Object.keys(textMap);
        if (keys.length === 0) return "";
        const suttaNameKey = keys.find((k) => k.endsWith(":0.2"));
        const firstKey = keys[0];
        return textMap[suttaNameKey || firstKey] || "";
      };

      const transTitle = getBestTitle(data?.translation_text);
      const rootTitle = getBestTitle(data?.root_text);
      const acronym = data?.acronym || uid?.toUpperCase();

      if (acronym) textToShare += `${acronym}\n`;
      if (transTitle) textToShare += `${stripHtml(transTitle)}\n`;
      if (rootTitle) textToShare += `${stripHtml(rootTitle)}\n`;
      textToShare += "\n";

      displaySegments.forEach(({ segId, root: rootLine, trans: transLine }) => {
        const isHeader = segId.includes(":legacy:")
          ? (segId.split(":")[2] === "division" || segId.split(":")[2] === "h1" || segId.split(":")[2] === "h2" || segId.split(":")[2] === "h3")
          : segId.split(":")[1]?.startsWith("0.");

        if (isHeader) return;

        if (showPali && rootLine) {
          textToShare += `${stripHtml(rootLine)}\n`;
        }
        if (transLine) {
          textToShare += `${stripHtml(transLine)}\n`;
        }
        if ((showPali && rootLine) || transLine) {
          textToShare += "\n";
        }
      });

      setMenuExpanded(false);
      await Share.share({
        title: `${acronym || uid}: ${stripHtml(transTitle || "")}`,
        message: textToShare.trim(),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const hasTranslation = useMemo(() => {
    if (!data || !data.translation_text) return false;
    return Object.keys(data.translation_text).length > 0;
  }, [data]);

  const isLegacyTranslation = useMemo(() => {
    if (!data || !data.translation_text) return false;
    return Object.keys(data.translation_text).some(k => k.includes(":legacy"));
  }, [data]);

  const renderSegment = useCallback(
    ({ item }: { item: { segId: string; root?: string; trans?: string; comment?: string; html?: string } }) => (
      <SegmentItem
        segId={item.segId}
        root={item.root}
        trans={item.trans}
        comment={item.comment}
        html={item.html}
        colors={colors}
        fontSize={fontSize}
        showPali={isRootScriptAllowed && (showPali || !hasTranslation)}
        showTranslation={showTranslation}
        showSegments={showSegments}
        showComments={showComments}
        onCommentPress={setSelectedComment}
        annotation={userAnnotations[item.segId]}
        userNote={userNotes[item.segId]}
        onSegmentPress={setActiveSegmentId}
        authorUid={data?.author_uid}
        isPlaying={item.segId === currentPlayingSegId}
        isMasked={isMemorizeMode && !revealedSegments[item.segId]}
        onToggleReveal={() =>
          setRevealedSegments((prev) => ({
            ...prev,
            [item.segId]: !prev[item.segId],
          }))
        }
      />
    ),
    [data, colors, fontSize, showPali, showTranslation, showSegments, showComments, hasTranslation, isRootScriptAllowed, userAnnotations, userNotes, currentPlayingSegId, isMemorizeMode, revealedSegments],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: title || uid?.toUpperCase() || "Reader",
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable
                onPress={async () => {
                  const getBestTitle = (textMap: any) => {
                    if (!textMap) return "";
                    const keys = Object.keys(textMap);
                    if (keys.length === 0) return "";
                    const suttaNameKey = keys.find((k) =>
                      k.endsWith(":0.2"),
                    );
                    const firstKey = keys[0];
                    return textMap[suttaNameKey || firstKey] || "";
                  };

                  const transTitle =
                    getBestTitle(data?.translation_text) || uid;
                  const rootTitle = getBestTitle(data?.root_text) || "";

                  const newState = await toggleBookmark(
                    uid,
                    stripHtml(transTitle),
                    stripHtml(rootTitle),
                  );
                  setIsBookmarked(newState);
                  Alert.alert(
                    "Bookmark",
                    newState ? "Sutta added to bookmarks." : "Bookmark removed.",
                    [{ text: "OK" }],
                    { cancelable: true }
                  );
                }}
                style={styles.iconBtn}
              >
                <Ionicons
                  name={isBookmarked ? "bookmark" : "bookmark-outline"}
                  size={24}
                  color={
                    isBookmarked ? colors.primary : colors.textPrimary
                  }
                />
              </Pressable>

              <Pressable
                onPress={() => setMenuExpanded(true)}
                style={styles.iconBtn}
              >
                <Ionicons
                  name="ellipsis-vertical"
                  size={24}
                  color={colors.textPrimary}
                />
              </Pressable>
            </View>
          ),
        }}
      />

      {loading ? (
        <LoadingState message="Loading Dhamma…" />
      ) : error || !data ? (
        <View
          style={[
            styles.container,
            styles.center,
            { backgroundColor: colors.background },
          ]}
        >
          <Text style={styles.largeEmoji}>{error ? "⚠️" : "📖"}</Text>
          <Text style={[styles.centerText, { color: colors.textSecondary, textAlign: 'center', paddingHorizontal: spacing.xl }]}>
            {error || "Sutta not found."}
          </Text>
          {error && (
            <Pressable
              style={({ pressed }) => [
                styles.retryButton,
                { backgroundColor: colors.primary, opacity: pressed ? 0.7 : 1 }
              ]}
              onPress={() => initReader(true)}
            >
              <Text style={[styles.retryButtonText, { color: colors.textInverse }]}>Retry</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={displaySegments}
          renderItem={renderSegment}
          keyExtractor={(item) => item.segId}
          contentContainerStyle={styles.listContent}
          extraData={currentPlayingSegId}
          initialNumToRender={12}
          maxToRenderPerBatch={6}
          windowSize={5}
          removeClippedSubviews={Platform.OS === "android"}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScrollToIndexFailed={(info) => {
            flatListRef.current?.scrollToOffset({
              offset: info.highestMeasuredFrameIndex * 120,
              animated: false,
            });
            setTimeout(() => {
              try {
                flatListRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.3 });
              } catch (e) {
                console.warn("Failed to retry scrollToIndex:", e);
              }
            }, 100);
          }}
        ListHeaderComponent={
          <View>
            {!hasTranslation && data && (
              <View style={[styles.infoBanner, { backgroundColor: colors.surfaceVariant, borderColor: colors.divider }]}>
                <Ionicons name="information-circle-outline" size={20} color={colors.textSecondary} style={{ marginRight: spacing.sm }} />
                <Text style={[styles.infoBannerText, { color: colors.textSecondary }]}>
                  {isRootScriptAllowed
                    ? `No English translation is available for this text. Showing ${getLanguageName(resolvedRootLang)} root text.`
                    : "No English translation is available for this text."}
                </Text>
              </View>
            )}
            {isLegacyTranslation && (
              <View style={[styles.infoBanner, { backgroundColor: colors.surfaceVariant, borderColor: colors.divider }]}>
                <Ionicons name="information-circle-outline" size={20} color={colors.textSecondary} style={{ marginRight: spacing.sm }} />
                <Text style={[styles.infoBannerText, { color: colors.textSecondary }]}>
                  {isRootScriptAllowed
                    ? `This is a legacy, non-aligned translation by ${data?.author_uid ? data.author_uid.charAt(0).toUpperCase() + data.author_uid.slice(1) : "author"}. ${getLanguageName(resolvedRootLang)} and English texts are interleaved by section.`
                    : `This is a legacy translation by ${data?.author_uid ? data.author_uid.charAt(0).toUpperCase() + data.author_uid.slice(1) : "author"}.`}
                </Text>
              </View>
            )}
            {showComments && userNotes[uid] && (
              <View style={[styles.suttaNoteCard, { backgroundColor: colors.primary + "0A", borderColor: colors.primary + "30" }]}>
                <View style={styles.suttaNoteHeader}>
                  <Pressable
                    onPress={() => setIsSuttaNoteExpanded(!isSuttaNoteExpanded)}
                    style={{ flexDirection: "row", alignItems: "center", flex: 1 }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="journal-outline" size={16} color={colors.primary} style={{ marginRight: 6 }} />
                    <Text style={[styles.suttaNoteHeaderTitle, { color: colors.primary, marginRight: 6 }]}>Sutta Reflection Note</Text>
                    <Ionicons
                      name={isSuttaNoteExpanded ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.primary}
                    />
                  </Pressable>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Pressable
                      onPress={() => {
                        setNoteText(userNotes[uid]);
                        setEditingNoteSegmentId(uid);
                      }}
                      hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, padding: 6 })}
                    >
                      <Ionicons name="create-outline" size={16} color={colors.textSecondary} />
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        await saveUserNote(uid, "");
                        setUserNotes(prev => {
                          const updated = { ...prev };
                          delete updated[uid];
                          return updated;
                        });
                      }}
                      hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, padding: 6 })}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.error} />
                    </Pressable>
                  </View>
                </View>
                {isSuttaNoteExpanded && (
                  <Text style={[styles.suttaNoteText, { color: colors.textPrimary, fontSize: Math.max(13, fontSize - 4), marginTop: spacing.xs }]}>
                    {userNotes[uid]}
                  </Text>
                )}
              </View>
            )}
          </View>
        }
      />
      )}

      <ColorPickerModal
        visible={Boolean(customColorTargetSegId)}
        initialColor={
          customColorTargetSegId && userAnnotations[customColorTargetSegId]?.color?.startsWith("#")
            ? userAnnotations[customColorTargetSegId].color
            : "#FFB300"
        }
        onClose={() => setCustomColorTargetSegId(null)}
        onSelectColor={async (hexColor) => {
          if (!customColorTargetSegId) return;
          try {
            const updated = await saveSegmentAnnotation(
              customColorTargetSegId,
              hexColor,
              userAnnotations[customColorTargetSegId]?.note || userNotes[customColorTargetSegId]
            );
            setUserAnnotations(updated);
          } catch (err) {
            console.error("Error saving custom color annotation:", err);
          } finally {
            setCustomColorTargetSegId(null);
          }
        }}
      />

      {dpdLookupWord && (
        <Modal
          visible={true}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setDpdLookupWord(null)}
        >
          <Pressable style={styles.sheetOverlay} onPress={() => setDpdLookupWord(null)}>
            <Pressable style={[styles.sheetContent, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom + spacing.md, spacing.xl) }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.textPali }]}>
                  DPD: {dpdLookupWord}
                </Text>
                <Pressable onPress={() => setDpdLookupWord(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>
              <ScrollView style={{ maxHeight: 340, marginVertical: spacing.sm }}>
                {dpdLoading ? (
                  <View style={{ paddingVertical: spacing.xl, alignItems: "center" }}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={{ color: colors.textSecondary, marginTop: spacing.sm, fontSize: 13 }}>
                      Looking up in Digital Pāli Dictionary…
                    </Text>
                  </View>
                ) : dpdEntries.length === 0 ? (
                  <Text style={{ color: colors.textSecondary, fontSize: 14, paddingVertical: spacing.md }}>
                    No DPD entry found for &quot;{dpdLookupWord}&quot; (or offline without cached/downloaded DPD).
                  </Text>
                ) : (
                  dpdEntries.map((entry, idx) => (
                    <View
                      key={`${entry.headword}-${idx}`}
                      style={{
                        paddingVertical: spacing.sm,
                        borderBottomWidth: idx < dpdEntries.length - 1 ? 1 : 0,
                        borderBottomColor: colors.divider,
                      }}
                    >
                      <Text style={{ fontSize: 15, fontWeight: "700", color: colors.textPali }}>
                        {entry.headword}{" "}
                        {entry.pos ? (
                          <Text style={{ fontSize: 12, fontWeight: "500", color: colors.textTertiary }}>
                            ({entry.pos})
                          </Text>
                        ) : null}
                      </Text>
                      <Text style={{ fontSize: 14, color: colors.textPrimary, marginTop: 2 }}>
                        {entry.meaning}
                      </Text>
                      {entry.detail && (
                        <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                          {entry.detail}
                        </Text>
                      )}
                    </View>
                  ))
                )}
              </ScrollView>
              <Text style={{ fontSize: 11, color: colors.textTertiary }}>
                Source: Digital Pāḷi Dictionary (CC BY-NC-SA 4.0)
              </Text>
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {selectedComment && (
        <Modal
          visible={true}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setSelectedComment(null)}
        >
          <Pressable style={styles.sheetOverlay} onPress={() => setSelectedComment(null)}>
            <Pressable style={[styles.sheetContent, { backgroundColor: colors.surface }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Note / Commentary</Text>
                <Pressable onPress={() => setSelectedComment(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>
              <ScrollView
                style={{ maxHeight: 360, marginVertical: spacing.md }}
                showsVerticalScrollIndicator={true}
              >
                <Text selectable style={[styles.commentText, { color: colors.textPrimary, fontSize: Math.max(13, fontSize - 1) }]}>
                  {stripHtml(selectedComment)}
                </Text>
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {activeSegmentId && (
        <Modal
          visible={true}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setActiveSegmentId(null)}
        >
          <Pressable style={styles.sheetOverlay} onPress={() => setActiveSegmentId(null)}>
            <Pressable style={[styles.sheetContent, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom + spacing.md, spacing.xl) }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Segment Actions</Text>
                <Pressable onPress={() => setActiveSegmentId(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>

              <Text style={[styles.sheetSubLabel, { color: colors.textSecondary }]}>HIGHLIGHT COLOR</Text>

              <View style={styles.colorPaletteRow}>
                {[
                  { name: "Yellow", color: "#FFB300", textColor: "#000000", id: "yellow" },
                  { name: "Green", color: "#4CAF50", textColor: "#FFFFFF", id: "green" },
                  { name: "Blue", color: "#2196F3", textColor: "#FFFFFF", id: "blue" },
                  { name: "Purple", color: "#9C27B0", textColor: "#FFFFFF", id: "purple" },
                ].map((item) => {
                  const isSelected = userAnnotations[activeSegmentId]?.color === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      style={({ pressed }) => [
                        styles.colorChip,
                        {
                          backgroundColor: item.color,
                          opacity: pressed ? 0.7 : 1,
                          flexDirection: "row",
                          gap: 4,
                          borderWidth: isSelected ? 2 : 0,
                          borderColor: colors.textPrimary,
                        }
                      ]}
                      onPress={async () => {
                        try {
                          const updated = await saveSegmentAnnotation(activeSegmentId, item.id, userAnnotations[activeSegmentId]?.note || userNotes[activeSegmentId]);
                          setUserAnnotations(updated);
                        } catch (err) {
                          console.error("Error saving annotation:", err);
                        } finally {
                          setActiveSegmentId(null);
                        }
                      }}
                    >
                      {isSelected && <Ionicons name="checkmark" size={14} color={item.textColor} />}
                      <Text style={[styles.colorChipText, { color: item.textColor }]}>{item.name}</Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={({ pressed }) => [
                    styles.colorChip,
                    {
                      backgroundColor: colors.surfaceVariant,
                      opacity: pressed ? 0.7 : 1,
                      flexDirection: "row",
                      gap: 4,
                      borderWidth: 1,
                      borderColor: colors.primary,
                    },
                  ]}
                  onPress={() => {
                    const segId = activeSegmentId;
                    setActiveSegmentId(null);
                    setCustomColorTargetSegId(segId);
                  }}
                >
                  <Ionicons name="color-palette-outline" size={14} color={colors.primary} />
                  <Text style={[styles.colorChipText, { color: colors.primary }]}>Custom</Text>
                </Pressable>
              </View>

              <Text style={[styles.sheetSubLabel, { color: colors.textSecondary, marginTop: spacing.sm }]}>ACTIONS</Text>

              {(() => {
                const combinedSegText = `${stripHtml(data?.root_text?.[activeSegmentId] || "")} ${stripHtml(data?.translation_text?.[activeSegmentId] || "")}`;
                const matchedTerms = findMatchingPaliTerms(combinedSegText);
                if (matchedTerms.length === 0) return null;
                return (
                  <View style={{ marginBottom: spacing.md }}>
                    <Text style={[styles.sheetSubLabel, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                      PĀLI GLOSSARY TERMS
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                      {matchedTerms.map((t) => (
                        <Pressable
                          key={t.term}
                          onPress={() => Alert.alert(`${t.term} — ${t.meaning}`, t.detail)}
                          style={{
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            borderRadius: radius.full,
                            backgroundColor: colors.surfaceVariant,
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPali }}>
                            {t.term} · {t.meaning}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                );
              })()}

              {(() => {
                const paliWords = Array.from(
                  new Set(
                    stripHtml(data?.root_text?.[activeSegmentId] || "")
                      .split(/[\s,.;:!?()'"“”‘’—–-]+/)
                      .map((w) => w.trim())
                      .filter((w) => w.length >= 3)
                  )
                ).slice(0, 12);
                if (paliWords.length === 0) return null;
                return (
                  <View style={{ marginBottom: spacing.md }}>
                    <Text style={[styles.sheetSubLabel, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                      TAP WORD FOR DPD DICTIONARY
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
                      {paliWords.map((word) => (
                        <Pressable
                          key={word}
                          onPress={() => handleOpenDpdLookup(word)}
                          style={{
                            paddingHorizontal: spacing.sm,
                            paddingVertical: 5,
                            borderRadius: radius.md,
                            borderWidth: 1,
                            borderColor: colors.cardBorder,
                            backgroundColor: colors.background,
                          }}
                        >
                          <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "600" }}>
                            {word}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                );
              })()}

              <View style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.sheetActionBtn,
                      { backgroundColor: colors.surfaceVariant, opacity: pressed ? 0.8 : 1, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center" }
                    ]}
                    onPress={async () => {
                      try {
                        const rootLine = data?.root_text?.[activeSegmentId] || "";
                        const transLine = data?.translation_text?.[activeSegmentId] || "";
                        let shareVal = "";
                        if (rootLine) shareVal += `${stripHtml(rootLine)}\n`;
                        if (transLine) shareVal += `${stripHtml(transLine)}`;
                        setActiveSegmentId(null);
                        await Share.share({
                          message: shareVal.trim(),
                        });
                      } catch (e) {
                        console.error(e);
                      }
                    }}
                  >
                    <Ionicons name="share-social-outline" size={18} color={colors.textPrimary} />
                    <Text style={[styles.sheetActionBtnText, { color: colors.textPrimary }]}>Share Segment</Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.sheetActionBtn,
                      { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center" }
                    ]}
                    onPress={() => {
                      const currentNote = userAnnotations[activeSegmentId]?.note || userNotes[activeSegmentId] || "";
                      setNoteText(currentNote);
                      setEditingNoteSegmentId(activeSegmentId);
                      setActiveSegmentId(null);
                    }}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.textInverse} />
                    <Text style={[styles.sheetActionBtnText, { color: colors.textInverse }]}>
                      {(userAnnotations[activeSegmentId]?.note || userNotes[activeSegmentId]) ? "Edit Note" : "Add Note"}
                    </Text>
                  </Pressable>
                </View>

                {(Boolean(userAnnotations[activeSegmentId]) || Boolean(userNotes[activeSegmentId])) && (
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    {userAnnotations[activeSegmentId] && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.sheetActionBtn,
                          { backgroundColor: colors.error + "1A", borderWidth: 1, borderColor: colors.error + "40", opacity: pressed ? 0.8 : 1, flex: 1, flexDirection: "row", gap: 6, justifyContent: "center" }
                        ]}
                        onPress={async () => {
                          try {
                            const updated = await deleteSegmentAnnotation(activeSegmentId);
                            setUserAnnotations(updated);
                            Alert.alert(
                              "Highlight Removed",
                              "Segment highlight has been removed.",
                              [{ text: "OK" }],
                              { cancelable: true }
                            );
                          } catch (err) {
                            console.error("Error deleting annotation:", err);
                          } finally {
                            setActiveSegmentId(null);
                          }
                        }}
                      >
                        <Ionicons name="color-wand-outline" size={18} color={colors.error} />
                        <Text style={[styles.sheetActionBtnText, { color: colors.error }]}>Remove Highlight</Text>
                      </Pressable>
                    )}

                    {(userAnnotations[activeSegmentId]?.note || userNotes[activeSegmentId]) && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.sheetActionBtn,
                          { backgroundColor: colors.error + "1A", borderWidth: 1, borderColor: colors.error + "40", opacity: pressed ? 0.8 : 1, flex: 1, flexDirection: "row", gap: 6, justifyContent: "center" }
                        ]}
                        onPress={async () => {
                          try {
                            await saveUserNote(activeSegmentId, "");
                            setUserNotes(prev => {
                              const updated = { ...prev };
                              delete updated[activeSegmentId];
                              return updated;
                            });
                            if (userAnnotations[activeSegmentId]) {
                              const updatedAnno = await saveSegmentAnnotation(
                                activeSegmentId,
                                userAnnotations[activeSegmentId].color,
                                ""
                              );
                              setUserAnnotations(updatedAnno);
                            }
                            Alert.alert(
                              "Note Deleted",
                              "Segment note has been deleted.",
                              [{ text: "OK" }],
                              { cancelable: true }
                            );
                          } catch (err) {
                            console.error("Error deleting note:", err);
                          } finally {
                            setActiveSegmentId(null);
                          }
                        }}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.error} />
                        <Text style={[styles.sheetActionBtnText, { color: colors.error }]}>Delete Note</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {editingNoteSegmentId && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setEditingNoteSegmentId(null)}
        >
          <KeyboardAvoidingView
            behavior="padding"
            style={styles.modalOverlay}
          >
            <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {userNotes[editingNoteSegmentId] ? "Edit Note" : "Add Note"}
              </Text>
              <TextInput
                style={[styles.noteInput, {
                  color: colors.textPrimary,
                  borderColor: colors.divider,
                  backgroundColor: colors.background
                }]}
                multiline
                numberOfLines={4}
                value={noteText}
                onChangeText={setNoteText}
                placeholder="Write your personal Dhamma note here..."
                placeholderTextColor={colors.textTertiary}
                autoFocus
              />
              <View style={[styles.modalButtons, { gap: spacing.xs }]}>
                <Pressable
                  style={[styles.button, { backgroundColor: colors.surfaceVariant, flex: 1 }]}
                  onPress={() => setEditingNoteSegmentId(null)}
                >
                  <Text style={[styles.buttonText, { color: colors.textSecondary }]}>Cancel</Text>
                </Pressable>
                {(userNotes[editingNoteSegmentId] || userAnnotations[editingNoteSegmentId]?.note) && (
                  <Pressable
                    style={[styles.button, { backgroundColor: colors.error, flex: 1 }]}
                    onPress={async () => {
                      await saveUserNote(editingNoteSegmentId, "");
                      setUserNotes(prev => {
                        const updated = { ...prev };
                        delete updated[editingNoteSegmentId];
                        return updated;
                      });
                      if (userAnnotations[editingNoteSegmentId]) {
                        const updatedAnno = await saveSegmentAnnotation(
                          editingNoteSegmentId,
                          userAnnotations[editingNoteSegmentId].color,
                          ""
                        );
                        setUserAnnotations(updatedAnno);
                      }
                      Alert.alert(
                        "Note Deleted",
                        "Segment note has been deleted.",
                        [{ text: "OK" }],
                        { cancelable: true }
                      );
                      setEditingNoteSegmentId(null);
                    }}
                  >
                    <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>Delete</Text>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.button, { backgroundColor: colors.primary, flex: 1 }]}
                  onPress={async () => {
                    await saveUserNote(editingNoteSegmentId, noteText);
                    setUserNotes(prev => {
                      const updated = { ...prev };
                      if (noteText.trim()) {
                        updated[editingNoteSegmentId] = noteText;
                      } else {
                        delete updated[editingNoteSegmentId];
                      }
                      return updated;
                    });
                    if (userAnnotations[editingNoteSegmentId]) {
                      const updatedAnno = await saveSegmentAnnotation(
                        editingNoteSegmentId,
                        userAnnotations[editingNoteSegmentId].color,
                        noteText
                      );
                      setUserAnnotations(updatedAnno);
                    }
                    setEditingNoteSegmentId(null);
                  }}
                >
                  <Text style={[styles.buttonText, { color: colors.textInverse }]}>Save</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {menuExpanded && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setMenuExpanded(false)}
        >
          <Pressable style={styles.sheetOverlay} onPress={() => setMenuExpanded(false)}>
            <Pressable style={[styles.menuModalContent, { backgroundColor: colors.surface }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Reader Options</Text>
                <Pressable onPress={() => setMenuExpanded(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Display Mode options */}
                <Text style={[styles.sheetSubLabel, { color: colors.textSecondary }]}>DISPLAY MODE</Text>
                {(isRootScriptAllowed
                  ? [
                      { label: `Bilingual (EN + ${getLanguageName(resolvedRootLang)})`, mode: "bilingual" },
                      { label: "English Only", mode: "en" },
                      { label: `${getLanguageName(resolvedRootLang)} Only`, mode: "pli" },
                    ]
                  : [{ label: "English Only", mode: "en" }]
                ).map((item) => (
                  <Pressable
                    key={item.mode}
                    style={({ pressed }) => [
                      styles.menuOptionRow,
                      { opacity: pressed ? 0.7 : 1 }
                    ]}
                    onPress={() => setDisplayMode(item.mode as any)}
                  >
                    <Ionicons
                      name={displayMode === item.mode ? "checkmark-circle" : "ellipse-outline"}
                      size={20}
                      color={displayMode === item.mode ? colors.primary : colors.textTertiary}
                      style={{ marginRight: 12 }}
                    />
                    <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>{item.label}</Text>
                  </Pressable>
                ))}

                <View style={[styles.dividerLine, { backgroundColor: colors.divider }]} />

                {/* Toggles */}
                <Text style={[styles.sheetSubLabel, { color: colors.textSecondary }]}>VIEW OPTIONS</Text>
                <Pressable
                  style={({ pressed }) => [styles.menuOptionRow, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => setShowSegments(!showSegments)}
                >
                  <Ionicons
                    name={showSegments ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={showSegments ? colors.primary : colors.textTertiary}
                    style={{ marginRight: 12 }}
                  />
                  <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>Segment Numbers</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.menuOptionRow, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => setShowComments(!showComments)}
                >
                  <Ionicons
                    name={showComments ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={showComments ? colors.primary : colors.textTertiary}
                    style={{ marginRight: 12 }}
                  />
                  <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>Notes & Comments</Text>
                </Pressable>

                <View style={[styles.dividerLine, { backgroundColor: colors.divider }]} />

                {/* Sutta Actions */}
                <Pressable
                  style={({ pressed }) => [styles.menuOptionRow, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={handleCopyEntireSutta}
                >
                  <Ionicons name="copy-outline" size={20} color={colors.textPrimary} style={{ marginRight: 12 }} />
                  <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>Copy Sutta</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.menuOptionRow, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={handleShareEntireSutta}
                >
                  <Ionicons name="share-social-outline" size={20} color={colors.textPrimary} style={{ marginRight: 12 }} />
                  <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>Share Sutta</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.menuOptionRow, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => {
                    setNoteText(userNotes[uid] || "");
                    setEditingNoteSegmentId(uid);
                    setMenuExpanded(false);
                  }}
                >
                  <Ionicons name="journal-outline" size={20} color={colors.textPrimary} style={{ marginRight: 12 }} />
                  <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>
                    {userNotes[uid] ? "Edit Sutta Notes" : "Add Sutta Notes"}
                  </Text>
                </Pressable>

                <View style={[styles.dividerLine, { backgroundColor: colors.divider }]} />

                <Pressable
                  style={({ pressed }) => [
                    styles.menuOptionRow,
                    { opacity: pressed ? 0.7 : 1 },
                  ]}
                  onPress={() => {
                    setIsMemorizeMode((prev) => !prev);
                    setRevealedSegments({});
                  }}
                >
                  <Ionicons
                    name={isMemorizeMode ? "eye-off" : "eye-outline"}
                    size={20}
                    color={isMemorizeMode ? colors.primary : colors.textTertiary}
                    style={{ marginRight: 12 }}
                  />
                  <Text style={[styles.menuOptionText, { color: colors.textPrimary }]}>
                    Memorize Mode (Tap to Reveal)
                  </Text>
                </Pressable>

                {/* Font Size */}
                <Text style={[styles.sheetSubLabel, { color: colors.textSecondary }]}>FONT SIZE</Text>
                <View style={styles.fontSizeControlsRow}>
                  <Pressable
                    style={({ pressed }) => [styles.fontAdjustBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }]}
                    onPress={() => setFontSize(Math.max(12, fontSize - 2))}
                  >
                    <Text style={styles.fontAdjustBtnText}>A-</Text>
                  </Pressable>
                  <Text style={[styles.fontSizeVal, { color: colors.textPrimary }]}>{fontSize}</Text>
                  <Pressable
                    style={({ pressed }) => [styles.fontAdjustBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }]}
                    onPress={() => setFontSize(Math.min(32, fontSize + 2))}
                  >
                    <Text style={styles.fontAdjustBtnText}>A+</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {/* Text-to-Speech FAB Button */}
      {!isTtsActive && !loading && !error && data && speakableItems.length > 0 && (
        <Pressable
          style={({ pressed }) => [
            styles.ttsFab,
            {
              backgroundColor: colors.primary,
              bottom: insets.bottom + spacing.lg,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
          onPress={handleActivateTts}
        >
          <Ionicons name="volume-medium-outline" size={24} color={colors.textInverse} />
        </Pressable>
      )}

      {/* Floating Audio Controller Panel */}
      {isTtsActive && (
        <View
          style={[
            styles.ttsControllerPanel,
            {
              backgroundColor: colors.surface,
              borderColor: colors.divider,
            },
          ]}
        >
          <View style={styles.ttsHeaderRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="headset-outline" size={16} color={colors.primary} />
              <Text style={[styles.ttsProgressText, { color: colors.textSecondary }]}>
                {isCachingAudio
                  ? `Buffering… (${currentTtsIndex + 1}/${speakableItems.length})`
                  : `Segment ${currentTtsIndex + 1} of ${speakableItems.length}`}
              </Text>
              {isKokoroInstalled && cacheProgress.total > 0 && cacheProgress.done < cacheProgress.total && !isCachingAudio && (
                <Text style={{ fontSize: 11, color: colors.textTertiary }}>
                  • {cacheProgress.done}/{cacheProgress.total} buffered
                </Text>
              )}
            </View>
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Pressable onPress={handleCloseTts} hitSlop={10}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>

          {/* Primary Controls Row */}
          <View style={[styles.ttsControlsRow, isTtsSettingsVisible && { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.sm }]}>
            <Pressable
              style={({ pressed }) => [
                styles.ttsControlBtn,
                { opacity: currentTtsIndex === 0 || pressed ? 0.5 : 1 }
              ]}
              disabled={currentTtsIndex === 0}
              onPress={handlePrevSegment}
            >
              <Ionicons name="play-skip-back" size={24} color={colors.textPrimary} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.ttsPlayBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }
              ]}
              onPress={handlePlayPause}
            >
              <Ionicons
                name={isPlaying ? "pause" : "play"}
                size={28}
                color={colors.textInverse}
                style={{ marginLeft: isPlaying ? 0 : 2 }}
              />
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.ttsControlBtn,
                { opacity: currentTtsIndex === speakableItems.length - 1 || pressed ? 0.5 : 1 }
              ]}
              disabled={currentTtsIndex === speakableItems.length - 1}
              onPress={handleNextSegment}
            >
              <Ionicons name="play-skip-forward" size={24} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Voice Selection Modal */}
      {isVoicesModalVisible && (
        <Modal
          visible={true}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setIsVoicesModalVisible(false)}
        >
          <Pressable style={styles.sheetOverlay} onPress={() => setIsVoicesModalVisible(false)}>
            <Pressable style={[styles.menuModalContent, { backgroundColor: colors.surface, maxHeight: "50%" }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                  {isKokoroInstalled ? "Offline Neural Voices (Kokoro)" : "Select English Voice"}
                </Text>
                <Pressable onPress={() => setIsVoicesModalVisible(false)} hitSlop={10}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>

              {isKokoroInstalled ? (
                <View style={{ paddingBottom: spacing.xl }}>
                  {KOKORO_ENGLISH_VOICES.filter((v) =>
                    installedOfflineVoiceIds.length === 0 || installedOfflineVoiceIds.includes(v.id)
                  ).map((voice) => {
                    const isSelected = selectedKokoroVoice.id === voice.id;
                    const pack = PIPER_VOICE_PACKS.find((p) => p.id === voice.id);
                    return (
                      <Pressable
                        key={voice.id}
                        style={({ pressed }) => [
                          styles.menuOptionRow,
                          {
                            opacity: pressed ? 0.7 : 1,
                            backgroundColor: isSelected ? colors.primary + "12" : "transparent",
                            borderRadius: radius.md,
                            paddingHorizontal: spacing.sm,
                            marginVertical: 2,
                          }
                        ]}
                        onPress={async () => {
                          if (voice.id === selectedKokoroVoice.id) {
                            setIsVoicesModalVisible(false);
                            return;
                          }
                          const resumeIndex = currentTtsIndex;
                          const wasPlaying = isPlaying;

                          setIsVoicesModalVisible(false);
                          // Cleanly cancel any active stream & playback for the previous voice
                          cacheCancelRef.current = true;
                          isPausedRef.current = false;
                          ttsSessionRef.current++;
                          setIsCachingAudio(false);
                          await ttsManager.stop();

                          setSelectedKokoroVoice(voice);
                          setCacheProgress({ done: 0, total: 0 });
                          if (pack) {
                            await ttsManager.switchOfflineModelDir(pack.modelDirUri);
                          }

                          if (wasPlaying) {
                            cacheCancelRef.current = false;
                            setIsPlaying(true);
                            // Wait one tick so state (selectedKokoroVoice) updates before restarting
                            setTimeout(() => {
                              speakCurrentItemRef.current(resumeIndex);
                            }, 50);
                          }
                        }}
                      >
                        <Text style={{ fontSize: 20, marginRight: spacing.sm }}>{pack?.flag ?? "🇬🇧"}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.menuOptionText, { color: colors.textPrimary, fontWeight: isSelected ? "700" : "400" }]}>
                            {pack?.label ?? voice.label}
                          </Text>
                          <Text style={{ fontSize: 11, color: colors.textTertiary }}>
                            {pack?.description ?? "Offline reading voice"}
                          </Text>
                        </View>
                        {isSelected && (
                          <Ionicons name="checkmark" size={18} color={colors.primary} />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ) : voices.length === 0 ? (
                <View style={{ paddingVertical: spacing.xl, alignItems: "center" }}>
                  <Text style={{ color: colors.textSecondary }}>No English voices found on device.</Text>
                </View>
              ) : (
                <FlatList
                  data={voices}
                  keyExtractor={(item) => item.identifier}
                  renderItem={({ item }) => {
                    const isSelected = selectedVoice?.identifier === item.identifier;
                    const lang = item.language.toLowerCase();
                    let flag = "🌐";
                    let country = "EN";
                    if (lang.includes("us")) { flag = "🇺🇸"; country = "US"; }
                    else if (lang.includes("gb") || lang.includes("uk")) { flag = "🇬🇧"; country = "UK"; }
                    else if (lang.includes("au")) { flag = "🇦🇺"; country = "AU"; }
                    else if (lang.includes("in")) { flag = "🇮🇳"; country = "IN"; }
                    else if (lang.includes("ca")) { flag = "🇨🇦"; country = "CA"; }
                    else if (lang.includes("ie")) { flag = "🇮🇪"; country = "IE"; }
                    else if (lang.includes("za")) { flag = "🇿🇦"; country = "ZA"; }

                    return (
                      <Pressable
                        style={({ pressed }) => [
                          styles.menuOptionRow,
                          {
                            opacity: pressed ? 0.7 : 1,
                            backgroundColor: isSelected ? colors.primary + "12" : "transparent",
                            borderRadius: radius.md,
                            paddingHorizontal: spacing.sm,
                            marginVertical: 2,
                          }
                        ]}
                        onPress={() => {
                          setSelectedVoice(item);
                          setIsVoicesModalVisible(false);
                        }}
                      >
                        <Text style={{ fontSize: 20, marginRight: spacing.sm }}>{flag}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.menuOptionText, { color: colors.textPrimary, fontWeight: isSelected ? "700" : "400" }]}>
                            {item.name}
                          </Text>
                          <Text style={{ fontSize: 11, color: colors.textTertiary }}>
                            {country} ({item.language}) {item.quality && `• ${item.quality}`}
                          </Text>
                        </View>
                        {isSelected && (
                          <Ionicons name="checkmark" size={18} color={colors.primary} />
                        )}
                      </Pressable>
                    );
                  }}
                  contentContainerStyle={{ paddingBottom: spacing.xl }}
                />
              )}
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

interface SegmentFormat {
  isParagraphStart: boolean;
  isVerseLine: boolean;
  isSpeaker: boolean;
  isEvam: boolean;
  isNamo: boolean;
  isEndSutta: boolean;
  isEndSection: boolean;
  isEndMajor: boolean;
  isUddana: boolean;
  isPe: boolean;
  isRule: boolean;
  isSubRule: boolean;
  isHeading: boolean;
}

function parseSegmentFormat(html?: string): SegmentFormat {
  if (!html) {
    return {
      isParagraphStart: false,
      isVerseLine: false,
      isSpeaker: false,
      isEvam: false,
      isNamo: false,
      isEndSutta: false,
      isEndSection: false,
      isEndMajor: false,
      isUddana: false,
      isPe: false,
      isRule: false,
      isSubRule: false,
      isHeading: false,
    };
  }
  const h = html.toLowerCase();
  return {
    isParagraphStart: /<p[\s>]/.test(h) || /<blockquote[\s>]/.test(h),
    isVerseLine: h.includes("verse-line") || h.includes("gatha"),
    isSpeaker: /class=['"][^'"]*\bspeaker\b/.test(h),
    isEvam: /class=['"][^'"]*\bevam\b/.test(h),
    isNamo: /class=['"][^'"]*\bnamo\b/.test(h),
    isEndSutta: /class=['"][^'"]*\bendsutta\b/.test(h),
    isEndSection: /class=['"][^'"]*\b(endsection|endsubsection|end)\b/.test(h),
    isEndMajor: /class=['"][^'"]*\b(endvagga|endbook|endkanda)\b/.test(h),
    isUddana: /class=['"][^'"]*\buddana/.test(h),
    isPe: /class=['"][^'"]*\b(pe|expansion-instructions)\b/.test(h),
    isRule: /class=['"][^'"]*\brule\b/.test(h),
    isSubRule: /class=['"][^'"]*\b(subrule|kamma)\b/.test(h),
    isHeading: /<h[1-6][\s>]/.test(h),
  };
}

interface SegmentItemProps {
  segId: string;
  root?: string;
  trans?: string;
  comment?: string;
  html?: string;
  colors: any;
  fontSize: number;
  showPali: boolean;
  showTranslation: boolean;
  showSegments: boolean;
  showComments: boolean;
  onCommentPress: (comment: string) => void;
  annotation?: SegmentAnnotation;
  userNote?: string;
  onSegmentPress: (segId: string) => void;
  authorUid?: string;
  isPlaying?: boolean;
  isMasked?: boolean;
  onToggleReveal?: () => void;
}

const SegmentItem = React.memo(
  ({
    segId,
    root,
    trans,
    comment,
    html,
    colors,
    fontSize,
    showPali,
    showTranslation,
    showSegments,
    showComments,
    onCommentPress,
    annotation,
    userNote,
    onSegmentPress,
    authorUid,
    isPlaying = false,
    isMasked = false,
    onToggleReveal,
  }: SegmentItemProps) => {
    const [isNoteExpanded, setIsNoteExpanded] = useState(false);
    const isLegacy = segId.includes(":legacy:");
    let isHeader = false;
    let isCollection = false;
    let isTitle = false;
    let isSubtitle = false;
    let segmentNum = segId.split(":")[1];

    const isDark = colors.background === "#121212" || colors.background === "#000000";

    if (isLegacy) {
      const parts = segId.split(":");
      const tag = parts[2];
      segmentNum = parts[3]; // Numeric index of the legacy paragraph
      if (tag === "division") {
        isHeader = true;
        isCollection = true;
      } else if (tag === "h1") {
        isHeader = true;
        isTitle = true;
      } else if (tag === "h2" || tag === "h3") {
        isHeader = true;
        isSubtitle = true;
      }
    } else {
      isHeader = segmentNum?.startsWith("0.");
      if (isHeader) {
        isCollection = segmentNum === "0.1";
        isTitle = segmentNum === "0.2";
        isSubtitle = !isCollection && !isTitle;
      }
    }

    const displayTrans = showTranslation ? trans : undefined;

    if (!displayTrans && (!showPali || !root)) return null;

    if (!isHeader && isMasked) {
      return (
        <Pressable
          onPress={onToggleReveal}
          style={{
            marginVertical: spacing.xs,
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.md,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceVariant,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>
            {showSegments && segmentNum ? `${segmentNum} • ` : ""}Tap to reveal line
          </Text>
          <Ionicons name="eye-outline" size={16} color={colors.textTertiary} />
        </Pressable>
      );
    }

    if (isHeader) {
      return (
        <View
          style={[
            styles.headerSegment,
            isPlaying && {
              backgroundColor: isDark ? "rgba(32, 138, 239, 0.15)" : "rgba(32, 138, 239, 0.08)",
              borderRadius: radius.md,
              paddingHorizontal: spacing.md,
            }
          ]}
        >
          <Text style={{ textAlign: "center", width: "100%" }}>
            {isCollection && displayTrans && (
              <Text
                style={[
                  styles.collectionTitle,
                  {
                    color: colors.textSecondary,
                    fontSize: Math.max(12, fontSize - 5),
                  },
                ]}
              >
                {displayTrans.toUpperCase()}
                {"\n"}
              </Text>
            )}
            {isTitle && displayTrans && (
              <Text
                style={[
                  styles.mainTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: fontSize + 10,
                    lineHeight: (fontSize + 10) * 1.3,
                  },
                ]}
              >
                {displayTrans}
                {showPali && root ? "\n" : ""}
              </Text>
            )}
            {showPali && root && (
              <Text
                style={[
                  styles.paliText,
                  styles.headerPali,
                  {
                    color: colors.textPali,
                    fontSize: isTitle ? fontSize + 1 : fontSize - 2,
                    lineHeight: isTitle ? (fontSize + 1) * 1.4 : (fontSize - 2) * 1.4,
                  },
                ]}
              >
                {root}
                {isSubtitle && displayTrans ? "\n" : ""}
              </Text>
            )}
            {isSubtitle && displayTrans && (
              <Text
                style={[
                  styles.subtitle,
                  {
                    color: colors.textSecondary,
                    fontSize: fontSize - 1,
                    lineHeight: (fontSize - 1) * 1.4,
                  },
                ]}
              >
                {displayTrans}
              </Text>
            )}
            {isTitle && authorUid && (
              <Text
                style={[
                  styles.translatorText,
                  {
                    color: colors.textSecondary,
                    fontSize: Math.max(12, fontSize - 4),
                  },
                ]}
              >
                {"\n"}
                {`Translation by ${formatAuthorName(authorUid)}`}
              </Text>
            )}
          </Text>
        </View>
      );
    }

    const isDuplicate = isDuplicateText(root, displayTrans);

    const getHighlightBg = (colorName?: string) => {
      if (colorName?.startsWith("#") && /^#[0-9a-fA-F]{6}$/.test(colorName)) {
        return `${colorName}${isDark ? "2B" : "1F"}`;
      }
      switch (colorName) {
        case "green": return isDark ? "#0D3316" : "#E8F5E9";
        case "blue": return isDark ? "#0A243A" : "#E3F2FD";
        case "purple": return isDark ? "#280A33" : "#F3E5F5";
        case "yellow":
        default: return isDark ? "#382705" : "#FFF8E1";
      }
    };

    const getHighlightAccent = (colorName?: string) => {
      if (colorName?.startsWith("#") && /^#[0-9a-fA-F]{6}$/.test(colorName)) {
        return colorName;
      }
      switch (colorName) {
        case "green": return "#4CAF50";
        case "blue": return "#2196F3";
        case "purple": return "#9C27B0";
        case "yellow":
        default: return "#FFB300";
      }
    };

    const highlightBg = annotation ? getHighlightBg(annotation.color) : undefined;
    const activeNoteText = annotation?.note || userNote;
    const cardAccentColor = annotation ? getHighlightAccent(annotation.color) : colors.primary;

    const fmt = parseSegmentFormat(html);
    const isCenteredBlock = fmt.isNamo || fmt.isEndSutta || fmt.isEndSection || fmt.isEndMajor;
    const semanticTextAlign = isCenteredBlock ? "center" : undefined;
    const semanticFontStyle =
      fmt.isNamo || fmt.isSpeaker || fmt.isEndSection || fmt.isPe ? "italic" : undefined;
    const semanticFontWeight = fmt.isEndSutta || fmt.isRule || fmt.isHeading
      ? "700"
      : fmt.isSubRule
        ? "600"
        : undefined;
    const semanticTextTransform = fmt.isEndMajor ? "uppercase" : undefined;
    const semanticLetterSpacing = fmt.isEndMajor ? 1 : fmt.isEvam ? 0.6 : undefined;
    const semanticTextColor =
      fmt.isPe || fmt.isUddana || isCenteredBlock ? colors.textSecondary : undefined;
    const semanticFontSizeOffset = fmt.isUddana ? -2 : fmt.isHeading ? 2 : 0;

    return (
      <Pressable
        onLongPress={() => onSegmentPress(segId)}
        delayLongPress={300}
        style={({ pressed }) => [
          styles.bodySegment,
          {
            marginTop: fmt.isEndSutta
              ? spacing.xl
              : fmt.isParagraphStart
                ? spacing.md
                : fmt.isVerseLine
                  ? 2
                  : 0,
            paddingTop: fmt.isVerseLine ? 2 : undefined,
            paddingBottom: fmt.isVerseLine ? 2 : undefined,
            backgroundColor: isPlaying
              ? (isDark ? "rgba(32, 138, 239, 0.18)" : "rgba(32, 138, 239, 0.1)")
              : (highlightBg ? highlightBg : (pressed ? colors.surfaceVariant : "transparent")),
            borderLeftWidth: isPlaying ? 4 : 0,
            borderLeftColor: colors.primary,
            paddingLeft: isPlaying ? spacing.sm - 4 : spacing.sm,
          }
        ]}
      >
        {showSegments && (
          <View style={styles.segmentLeft}>
            <Text
              style={[styles.segmentNumber, { color: colors.textTertiary }]}
            >
              {segmentNum}
            </Text>
          </View>
        )}
        <View
          style={[
            styles.segmentContent,
            fmt.isVerseLine && !isCenteredBlock && { marginLeft: spacing.lg },
            fmt.isSpeaker && { paddingLeft: spacing.xl },
          ]}
        >
          <Text selectable={false} style={{ width: "100%", textAlign: semanticTextAlign }}>
            {showPali && root && !isDuplicate && (
              <Text
                style={[
                  styles.bodyText,
                  styles.paliText,
                  {
                    color: semanticTextColor ?? colors.textPali,
                    fontSize: Math.max(12, fontSize - 1.5 + semanticFontSizeOffset),
                    lineHeight: Math.max(12, fontSize - 1.5 + semanticFontSizeOffset) * 1.5,
                    fontStyle: semanticFontStyle ?? "italic",
                    fontWeight: semanticFontWeight,
                    textTransform: semanticTextTransform,
                    letterSpacing: semanticLetterSpacing,
                  },
                ]}
              >
                {root}
                {displayTrans ? "\n" : ""}
              </Text>
            )}
            {displayTrans && (
              <Text
                style={[
                  styles.bodyText,
                  {
                    color: semanticTextColor ?? colors.textPrimary,
                    fontSize: Math.max(12, fontSize + semanticFontSizeOffset),
                    lineHeight: Math.max(12, fontSize + semanticFontSizeOffset) * 1.6,
                    fontStyle: semanticFontStyle,
                    fontWeight: semanticFontWeight,
                    textTransform: semanticTextTransform,
                    letterSpacing: semanticLetterSpacing,
                  },
                ]}
              >
                {trans}
              </Text>
            )}
          </Text>

          {showComments && comment && (
            <Pressable
              onPress={() => onCommentPress(comment)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={({ pressed }) => [
                styles.commentIconBtn,
                {
                  backgroundColor: colors.primary + "1A",
                  borderColor: colors.primary + "35",
                  opacity: pressed ? 0.6 : 1,
                },
              ]}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.primary} />
            </Pressable>
          )}

          {showComments && activeNoteText && (
            <View style={[styles.userNoteContainer, { backgroundColor: cardAccentColor + "15", borderColor: cardAccentColor + "40" }]}>
              <Pressable
                onPress={() => setIsNoteExpanded(!isNoteExpanded)}
                style={styles.userNoteHeader}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                  <Ionicons name="create-outline" size={14} color={cardAccentColor} style={{ marginRight: 6 }} />
                  <Text style={[styles.userNoteHeaderText, { color: cardAccentColor }]}>Annotation Note</Text>
                </View>
                <Ionicons
                  name={isNoteExpanded ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={cardAccentColor}
                />
              </Pressable>
              {isNoteExpanded && (
                <Text style={[styles.userNoteText, { color: colors.textPrimary, fontSize: Math.max(12, fontSize - 2), marginTop: 4 }]}>
                  {activeNoteText}
                </Text>
              )}
            </View>
          )}
        </View>
      </Pressable>
    );
  },
);

SegmentItem.displayName = "SegmentItem";

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxxl,
  },
  centerText: {
    fontSize: 18,
    marginTop: spacing.lg,
  },
  largeEmoji: {
    fontSize: 48,
  },
  listContent: {
    paddingBottom: spacing.huge * 3,
    paddingHorizontal: spacing.xl,
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginVertical: spacing.md,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  headerSegment: {
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxxl,
    alignItems: "center",
    marginBottom: spacing.xl,
    width: "100%",
  },
  collectionTitle: {
    fontFamily: SERIF_FONT,
    fontWeight: "600",
    letterSpacing: 2.0,
    opacity: 0.7,
    marginBottom: spacing.sm,
    textAlign: "center",
  },
  mainTitle: {
    fontFamily: SERIF_FONT,
    fontWeight: "400",
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontFamily: SERIF_FONT,
    fontStyle: "italic",
    opacity: 0.8,
    marginTop: spacing.sm,
    textAlign: "center",
  },
  headerPali: {
    fontStyle: "italic",
    marginTop: spacing.xs,
    opacity: 0.95,
    textAlign: "center",
  },
  bodySegment: {
    flexDirection: "row",
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
  },
  segmentLeft: {
    width: 44,
    alignItems: "flex-start",
    paddingRight: spacing.sm,
    paddingTop: 4,
  },
  segmentNumber: {
    fontSize: 10,
    fontWeight: "400",
    opacity: 0.35,
  },
  segmentContent: {
    flex: 1,
  },
  bodyText: {
    fontFamily: SERIF_FONT,
  },
  paliText: {
    fontFamily: SERIF_FONT,
    fontStyle: "italic",
  },
  commentAsterisk: {
    fontWeight: "bold",
    paddingLeft: 2,
    lineHeight: 0,
  },
  iconBtn: {
    padding: spacing.sm,
  },
  retryButton: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  retryButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  userNoteContainer: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  userNoteHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  userNoteHeaderText: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  userNoteText: {
    lineHeight: 18,
  },
  commentIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  modalContent: {
    width: "100%",
    borderRadius: radius.xl,
    padding: spacing.xl,
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: spacing.md,
  },
  noteInput: {
    minHeight: 100,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    textAlignVertical: "top",
    fontSize: 15,
  },
  modalButtons: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  button: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
  translatorText: {
    fontFamily: SERIF_FONT,
    fontStyle: "italic",
    opacity: 0.8,
    textAlign: "center",
  },
  suttaNoteCard: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginVertical: spacing.md,
  },
  suttaNoteHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  suttaNoteHeaderTitle: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  suttaNoteText: {
    lineHeight: 19,
    fontStyle: "italic",
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheetContent: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  sheetSubLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  commentText: {
    lineHeight: 22,
  },
  colorPaletteRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  colorChip: {
    minWidth: "28%",
    flexGrow: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  colorChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  sheetActionRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  sheetActionBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetActionBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  menuModalContent: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    maxHeight: "80%",
  },
  menuOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
  },
  menuOptionText: {
    fontSize: 15,
    fontWeight: "500",
  },
  dividerLine: {
    height: 1,
    marginVertical: spacing.md,
  },
  fontSizeControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xl,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  fontAdjustBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  fontAdjustBtnText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  fontSizeVal: {
    fontSize: 18,
    fontWeight: "700",
    minWidth: 40,
    textAlign: "center",
  },
  ttsFab: {
    position: "absolute",
    right: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 4.65,
    zIndex: 99,
  },
  ttsControllerPanel: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    borderRadius: radius.xl,
    padding: spacing.md,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    borderWidth: 1,
    zIndex: 99,
  },
  ttsHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  ttsProgressText: {
    fontSize: 12,
    fontWeight: "600",
  },
  ttsSettingsPanel: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  ttsSettingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  ttsSettingLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  ttsValueAdjuster: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  ttsStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  ttsStepBtnText: {
    fontSize: 16,
    fontWeight: "600",
  },
  ttsValueText: {
    fontSize: 13,
    fontWeight: "600",
    minWidth: 36,
    textAlign: "center",
  },
  ttsVoiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    minWidth: 140,
    maxWidth: 200,
  },
  ttsVoiceBtnText: {
    fontSize: 12,
    fontWeight: "500",
    marginRight: 4,
    flex: 1,
  },
  ttsControlsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.xxl,
    marginVertical: spacing.xs,
  },
  ttsControlBtn: {
    padding: spacing.sm,
  },
  ttsPlayBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
});

