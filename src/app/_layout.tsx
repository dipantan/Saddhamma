import {
  addIndexListener,
  buildFullTextIndex,
  isDataReady,
  isIndexingInProgress,
  syncSuttaReminders,
} from "@/services/DataService";
import { initGlobalErrorHandler } from "@/services/LoggerService";
import {
  applyPendingDatabaseUpdate,
  hasPendingDatabaseUpdate,
  isSyncInProgress,
  silentBackgroundSync,
} from "@/services/SyncService";
import { loadUposathaSettings, syncUposathaReminders } from "@/services/UposathaService";
import { ThemeProvider, useTheme } from "@/theme";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import * as Notifications from "expo-notifications";
import * as Sentry from "@sentry/react-native";
import * as ExpoInAppUpdates from "expo-in-app-updates";
import { useEffect, useState } from "react";
import { Alert, Animated, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export { CustomErrorBoundary as ErrorBoundary } from "@/components";

Sentry.init({
  dsn:
    process.env.EXPO_PUBLIC_SENTRY_DSN ??
    "https://7dc5e7bacc3f52b2e2d8b24af66b3556@o4511019442700288.ingest.de.sentry.io/4512513008533584",
  integrations: [
    Sentry.mobileReplayIntegration(),
    Sentry.feedbackIntegration(),
  ],
  tracesSampleRate: __DEV__ ? 1.0 : 0.1,
  profilesSampleRate: __DEV__ ? 1.0 : 0.1,
  enableLogs: true,
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

initGlobalErrorHandler();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function GlobalProgressBar() {
  const [progress, setProgress] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [visible, setVisible] = useState(() => isIndexingInProgress());
  const [showModal, setShowModal] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [widthAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const unsubscribe = addIndexListener((processed, total) => {
      const active = isIndexingInProgress();
      setVisible(active);
      setProcessedCount(processed);
      setTotalCount(total);

      if (total > 0) {
        const percent = processed / total;
        setProgress(percent);
        
        Animated.timing(widthAnim, {
          toValue: percent,
          duration: 300,
          useNativeDriver: false,
        }).start();
      } else {
        setProgress(0);
        widthAnim.setValue(0);
      }
    });

    return unsubscribe;
  }, [widthAnim]);

  if (!visible || progress >= 1) return null;

  return (
    <>
      <Pressable 
        onPress={() => setShowModal(true)} 
        hitSlop={{ top: 10, bottom: 15, left: 20, right: 20 }}
        style={[styles.progressContainer, { top: insets.top, backgroundColor: colors.divider }]}
      >
        <Animated.View
          style={[
            styles.progressBar,
            {
              backgroundColor: "#FFD54F", // Saffron / ochre accent color
              width: widthAnim.interpolate({
                inputRange: [0, 1],
                outputRange: ["0%", "100%"],
              }),
            },
          ]}
        />
      </Pressable>

      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <Pressable 
          style={styles.modalOverlay}
          onPress={() => setShowModal(false)}
        >
          <Pressable 
            style={[styles.modalContent, { backgroundColor: colors.surface }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Library Search Indexing
            </Text>
            
            <Text style={[styles.modalText, { color: colors.textSecondary }]}>
              {totalCount > 0 ? `Indexed ${processedCount} of ${totalCount} suttas` : "Indexing search library…"}
            </Text>

            <View style={styles.modalProgressWrapper}>
              <View style={[styles.modalProgressBarBase, { backgroundColor: colors.divider }]}>
                <View 
                  style={[
                    styles.modalProgressBarFill, 
                    { backgroundColor: colors.primary, width: `${Math.round(progress * 100)}%` }
                  ]} 
                />
              </View>
              <Text style={[styles.modalProgressPercent, { color: colors.textTertiary }]}>
                {Math.round(progress * 100)}%
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.modalCloseBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }
              ]}
              onPress={() => setShowModal(false)}
            >
              <Text style={[styles.modalCloseBtnText, { color: colors.textInverse }]}>
                Dismiss
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [dbReadyToMount, setDbReadyToMount] = useState(false);
  const [applyingPendingDb, setApplyingPendingDb] = useState(false);
  
  useEffect(() => {
    let isMounted = true;

    // Handle notification that opened the app (cold start)
    Notifications.getLastNotificationResponseAsync().then(response => {
      if (!isMounted) return;
      const url = response?.notification.request.content.data?.url;
      if (url) {
        // Delay slightly to ensure layout and router are fully ready
        setTimeout(() => {
          router.push(url as any);
        }, 500);
      }
    }).catch(err => console.error("Error getting last notification response:", err));

    // Handle Notification Tap Deep Linking while app is running/backgrounded
    const responseSubscription = Notifications.addNotificationResponseReceivedListener(response => {
      const url = response.notification.request.content.data?.url;
      if (url) {
        router.push(url as any);
      }
    });

    // Handle OTA Updates smoothly in the background after app settles
    async function onFetchUpdateAsync() {
      try {
        const update = await Updates.checkForUpdateAsync();
        if (!isMounted || !update.isAvailable) return;

        await Updates.fetchUpdateAsync();
        if (!isMounted) return;

        Alert.alert(
          "App Update Ready",
          "A new version of Saddhamma has downloaded in the background. Restart now to apply?",
          [
            { text: "Later", style: "cancel" },
            {
              text: "Restart Now",
              onPress: async () => {
                try {
                  await Updates.reloadAsync();
                } catch (e) {
                  console.warn("Failed to reload app after update:", e);
                }
              },
            },
          ],
          { cancelable: true }
        );
      } catch (error) {
        console.log(`Error fetching latest Expo update: ${error}`);
      }
    }

    // Google Play Store / App Store In-App Updates (flexible background download)
    let removeDownloadedListener: (() => void) | null = null;
    const promptStoreUpdateInstall = () => {
      if (!isMounted) return;
      Alert.alert(
        "Update Ready to Install",
        "A new version of Saddhamma has been downloaded from Google Play. Restart now to apply?",
        [
          { text: "Later", style: "cancel" },
          {
            text: "Restart Now",
            onPress: async () => {
              try {
                await ExpoInAppUpdates.completeUpdate();
              } catch (e) {
                console.warn("Failed to complete Play Store update:", e);
              }
            },
          },
        ],
        { cancelable: true }
      );
    };

    async function checkStoreUpdateAsync() {
      if (Platform.OS !== "android") return;
      try {
        removeDownloadedListener = ExpoInAppUpdates.addUpdateListener(
          "updateDownloaded",
          () => {
            promptStoreUpdateInstall();
          }
        );

        const info = await ExpoInAppUpdates.checkForUpdate();
        if (!isMounted) return;

        if (info.readyToInstall) {
          promptStoreUpdateInstall();
        } else if (info.updateAvailable && info.flexibleAllowed) {
          await ExpoInAppUpdates.startUpdate(false, { autoComplete: false });
        } else if (info.updateInProgress) {
          await ExpoInAppUpdates.startUpdate(false, { autoComplete: false });
        }
      } catch (error) {
        // Expected on sideloaded APKs, emulators, or when offline
        console.log(`In-app store update check skipped: ${error}`);
      }
    }

    const otaTimer = !__DEV__
      ? setTimeout(() => {
          onFetchUpdateAsync();
          checkStoreUpdateAsync();
        }, 4000)
      : null;

    return () => {
      isMounted = false;
      if (otaTimer) clearTimeout(otaTimer);
      if (removeDownloadedListener) removeDownloadedListener();
      responseSubscription.remove();
    };
  }, [router]);

  useEffect(() => {
    let isMounted = true;

    const startBackgroundTasks = async () => {
      try {
        // Apply any staged Sutta DB update FIRST on cold start BEFORE mounting <Stack />
        // (prevents libexpo-sqlite.so SIGSEGV from Home opening/querying DB during closeDb/swap)
        if (await hasPendingDatabaseUpdate()) {
          if (isMounted) setApplyingPendingDb(true);
          try {
            await applyPendingDatabaseUpdate();
          } finally {
            if (isMounted) setApplyingPendingDb(false);
          }
        }
        if (isMounted) setDbReadyToMount(true);

        // Wait a bit for the app to settle
        await new Promise(resolve => setTimeout(resolve, 3000));
        if (!isMounted) return;

        if (!isSyncInProgress() && await isDataReady()) {
          console.log("[Background] Starting FTS indexing...");
          await buildFullTextIndex();
          console.log("[Background] FTS indexing complete.");

          console.log("[Background] Synchronizing sutta reminders...");
          await syncSuttaReminders();
          await syncUposathaReminders(await loadUposathaSettings());

          // Check & silently download any new Sutta DB update in the background
          if (!isMounted) return;
          const stagedUpdate = await silentBackgroundSync();
          if (stagedUpdate && isMounted) {
            Alert.alert(
              "Sutta Library Update Ready",
              "A newer canonical database was downloaded silently in the background. Restart now to apply it?",
              [
                { text: "Later", style: "cancel" },
                {
                  text: "Restart Now",
                  onPress: async () => {
                    try {
                      if (!__DEV__) {
                        // Restart cleanly; cold start applies the staged DB before opening SQLite
                        await Updates.reloadAsync();
                      } else {
                        setApplyingPendingDb(true);
                        try {
                          await applyPendingDatabaseUpdate();
                        } finally {
                          setApplyingPendingDb(false);
                        }
                      }
                    } catch (e) {
                      console.warn("Failed to reload for staged DB update:", e);
                    }
                  },
                },
              ],
              { cancelable: true }
            );
          }
        }
      } catch (error) {
        console.error("[Background] Task failed:", error);
      }
    };

    startBackgroundTasks();
    return () => {
      isMounted = false;
    };
  }, []);

  if (!dbReadyToMount) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
        }}
      >
        <StatusBar style={isDark ? "light" : "dark"} />
        {applyingPendingDb && (
          <>
            <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>
              Updating Sutta Library…
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14, textAlign: "center" }}>
              Installing your pre-downloaded offline database. This only takes a moment.
            </Text>
          </>
        )}
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <GlobalProgressBar />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          // Using a consistent header style across the root stack to avoid 
          // re-initializing the native color coordinator during transitions.
          headerStyle: { backgroundColor: colors.headerBackground },
          headerTintColor: colors.headerText,
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="(content)/search"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Search",
          }}
        />
        <Stack.Screen
          name="(content)/timer"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Meditation Timer",
          }}
        />
        <Stack.Screen
          name="(content)/logs"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Practice Logs",
          }}
        />
        <Stack.Screen
          name="(content)/uposatha"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Uposatha & Precepts",
          }}
        />
        <Stack.Screen
          name="(content)/chanting"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Chanting & Paritta",
          }}
        />
        <Stack.Screen
          name="(content)/dhamma"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Dhamma & Practice",
          }}
        />
        <Stack.Screen
          name="(content)/review"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Evening Review",
          }}
        />
        <Stack.Screen
          name="(content)/menu/[id]"
          options={{
            presentation: "modal",
            headerShown: true,
            title: "Menu",
          }}
        />
        <Stack.Screen
          name="(content)/reader/[uid]"
          options={{
            presentation: "fullScreenModal",
            headerShown: true,
            title: "Reader",
          }}
        />
      </Stack>
    </>
  );
}

function RootLayout() {
  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}

export default Sentry.wrap(RootLayout);

const styles = StyleSheet.create({
  progressContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 6,
    zIndex: 9999,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  modalText: {
    fontSize: 14,
    marginBottom: 16,
  },
  modalProgressWrapper: {
    width: "100%",
    alignItems: "center",
    marginBottom: 20,
  },
  modalProgressBarBase: {
    width: "100%",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 6,
  },
  modalProgressBarFill: {
    height: "100%",
  },
  modalProgressPercent: {
    fontSize: 12,
    fontWeight: "600",
  },
  modalCloseBtn: {
    width: "100%",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  modalCloseBtnText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
