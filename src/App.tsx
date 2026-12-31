import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SquarePen } from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdhanView } from './components/AdhanView';
import { AdhkarView } from './components/AdhkarView';
import { AppShell } from './components/AppShell';
import { AsmaUlHusnaView } from './components/AsmaUlHusnaView';
import { AudioView } from './components/AudioView';
import { DailyChallengeView } from './components/DailyChallengeView';
import { DhikrBubble } from './components/DhikrBubble';
import { DuasView } from './components/DuasView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FatwasView } from './components/FatwasView';
import { FridaySunnahView } from './components/FridaySunnahView';
import { HadithView } from './components/HadithView';
import { HifzView } from './components/HifzView';
import { HomeView } from './components/HomeView';
import { InstantQAView } from './components/InstantQAView';
import { IslamicQAView } from './components/IslamicQAView';
import { LandingView } from './components/LandingView';
import { MoreView } from './components/MoreView';
import { MushafView } from './components/MushafView';
import { PrayerTimesView } from './components/PrayerTimesView';
import { QiblaView } from './components/QiblaView';
import { RadioView } from './components/RadioView';
import { RamadanView } from './components/RamadanView';
import { RuqyahView } from './components/RuqyahView';
import { SettingsView } from './components/SettingsView';
import { StoriesView } from './components/StoriesView';
import { TafsirView } from './components/TafsirView';
import { TajweedView } from './components/TajweedView';
import { TasbihView } from './components/TasbihView';
import { TrackerView } from './components/TrackerView';
import { TuhfatAlAtfalView } from './components/TuhfatAlAtfalView';
import islamicStoriesRaw from './data/islamicStories.json';
import prophetsStoriesRaw from './data/prophetsStories.json';
import {
  DEFAULT_ADHAN_STORAGE_KEY,
  playDefaultAdhanAudioWithTone,
  primeEmbeddedAdhanAudio,
} from './lib/adhanAudio';
import { AudioPlayerProvider, useAudioPlayer } from './lib/audioContext';
import { AuthSyncProvider, useAuthSync } from './lib/authContext';
import { CLOUD_APPLIED_EVENT } from './lib/cloudSync';
import { normalizeReciterId } from './lib/quranApi';
import { syncMushafDownloadState } from './lib/offlinePrefetch';
import {
  isNativeAndroid,
  requestPlatformNotificationPermission,
  scheduleAndroidReminders,
  showPlatformNotification,
} from './lib/platformNotifications';
import { fetchPrayerTimes } from './lib/prayer';
import { useKeepScreenOn } from './lib/wakeLock';
import {
  isInsideQuietHours,
  SALAWAT_PHRASE,
  SHORT_REMINDER_ADHKAR,
  speakAdhanTakbeer,
  speakSalawat,
} from './lib/speech';
import {
  AppHistoryState,
  getCurrentNavDepth,
  getNavHistoryState,
} from './lib/navHistory';
import {
  DEFAULT_SETTINGS,
  getTodayKey,
  readStorage,
  STORAGE_CHANGED_EVENT,
  STORAGE_KEYS,
  writeStorage,
} from './lib/storage';
import { AppRoute, AppSettings, StoryItem } from './types';

const islamicStories = islamicStoriesRaw as StoryItem[];
const prophetsStories = prophetsStoriesRaw as StoryItem[];

const ROUTE_TITLES: Record<AppRoute, string> = {
  landing: 'أذكار المسلم',
  home: 'أذكار المسلم',
  mushaf: 'المصحف الشريف',
  adhkar: 'أذكار المسلم',
  duas: 'الأدعية الجاهزة',
  tasbih: 'السبحة الإلكترونية',
  more: 'المزيد',
  ruqyah: 'الرقية الشرعية',
  tafsir: 'التفسير الميسر',
  tajweed: 'أحكام التجويد',
  hifz: 'إخفاء الآيات للحفظ',
  audio: 'الصوتيات والقرّاء',
  radio: 'إذاعة القرآن الكريم',
  prayer: 'مواقيت الصلاة',
  adhan: 'الأذان',
  qibla: 'بوصلة القبلة',
  friday: 'سنن الجمعة',
  tracker: 'التتبع اليومي',
  ramadan: 'رمضان والبرنامج اليومي',
  tuhfah: 'تحفة الأطفال',
  hadith: 'حديث اليوم والأربعون',
  asma: 'أسماء الله الحسنى',
  prophetsStories: 'قصص الأنبياء',
  islamicStories: 'قصص إسلامية',
  fatwas: 'الفتاوى الدينية',
  qa: 'الأسئلة الدينية',
  instantQa: 'سؤال وجواب فوري',
  challenge: 'التحدي اليومي',
  account: 'حسابي',
  settings: 'الإعدادات والإشعارات',
};

function isInstalledOrNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) return true;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const isIOSStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(standalone || isIOSStandalone);
}

function parseHashRoute(): AppRoute {
  const params = new URLSearchParams(window.location.search);
  const openParam = params.get('open') as AppRoute | null;
  if (openParam && openParam in ROUTE_TITLES) return openParam;
  const hash = window.location.hash.replace('#', '') as AppRoute;
  if (hash in ROUTE_TITLES) return hash;
  return isInstalledOrNativeApp() ? 'home' : 'landing';
}

function buildRouteUrl(targetRoute: AppRoute): string {
  const base = `${window.location.pathname}${window.location.search}`;
  return targetRoute === 'home' || targetRoute === 'landing' ? base : `${base}#${targetRoute}`;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthSyncProvider>
        <AppContent />
      </AuthSyncProvider>
    </ErrorBoundary>
  );
}

function readMergedSettings(): AppSettings {
  const raw = readStorage<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
  const safe = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const safeNotifs =
    safe.notifications && typeof safe.notifications === 'object' && !Array.isArray(safe.notifications)
      ? safe.notifications
      : {};
  return {
    ...DEFAULT_SETTINGS,
    ...safe,
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      ...safeNotifs,
    },
  };
}

function AppContent() {
  const { syncVersion } = useAuthSync();
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [settings, setSettings] = useState<AppSettings>(() => readMergedSettings());
  const [lastPage, setLastPage] = useState<number>(() => {
    const rawPage = Number(readStorage<number>(STORAGE_KEYS.lastPage, 1));
    return Number.isFinite(rawPage) ? Math.min(604, Math.max(1, rawPage)) : 1;
  });
  const [adhkarCatId, setAdhkarCatId] = useState<number | null>(null);
  const [tafsirSurah, setTafsirSurah] = useState<number>(1);
  const [qaResetSignal, setQaResetSignal] = useState<number>(0);
  const sentNotifRef = useRef<Set<string>>(new Set());

  // Refresh in-memory App state immediately when cloud sync restores data
  useEffect(() => {
    const onCloudApplied = () => {
      setSettings(readMergedSettings());
      const rawPage = Number(readStorage<number>(STORAGE_KEYS.lastPage, 1));
      if (Number.isFinite(rawPage)) {
        setLastPage(Math.min(604, Math.max(1, Math.round(rawPage))));
      }
    };
    window.addEventListener(CLOUD_APPLIED_EVENT, onCloudApplied);
    return () => window.removeEventListener(CLOUD_APPLIED_EVENT, onCloudApplied);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Seed initial history entry so Home is always the bottom entry (depth 0),
  // and listen to popstate for Android hardware/gesture back button navigation.
  useEffect(() => {
    const existing = getNavHistoryState();
    if (!existing) {
      const initialRoute = parseHashRoute();
      if (initialRoute === 'home' || initialRoute === 'landing') {
        const rootState: AppHistoryState = {
          __majedNav: true,
          route: initialRoute,
          depth: 0,
          adhkarCatId: null,
        };
        window.history.replaceState(rootState, '', buildRouteUrl(initialRoute));
      } else {
        // Launched via deep-link / PWA shortcut: put Home at root (depth 0) and current route at depth 1
        const homeState: AppHistoryState = {
          __majedNav: true,
          route: 'home',
          depth: 0,
          adhkarCatId: null,
        };
        window.history.replaceState(homeState, '', buildRouteUrl('home'));
        const deepState: AppHistoryState = {
          __majedNav: true,
          route: initialRoute,
          depth: 1,
          adhkarCatId: null,
        };
        window.history.pushState(deepState, '', buildRouteUrl(initialRoute));
      }
    }

    const onPopState = (event: PopStateEvent) => {
      const state = (event.state as Partial<AppHistoryState> | null) || null;
      if (state && state.__majedNav && state.route && state.route in ROUTE_TITLES) {
        setRoute(state.route);
        if (state.route === 'adhkar') {
          setAdhkarCatId(state.adhkarCatId ?? null);
        } else {
          setAdhkarCatId(null);
        }
        if (typeof state.tafsirSurah === 'number') {
          setTafsirSurah(state.tafsirSurah);
        }
        return;
      }

      const fallbackRoute = parseHashRoute();
      setRoute(fallbackRoute);
      if (fallbackRoute !== 'adhkar') setAdhkarCatId(null);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync offline Mushaf download progress on mount without auto-prefetching audio/images (#62)
  useEffect(() => {
    void syncMushafDownloadState(settings.mushafQuality);
  }, [settings.mushafQuality]);

  useEffect(() => {
    const prime = () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
      primeEmbeddedAdhanAudio();
    };
    window.addEventListener('pointerdown', prime, { once: true });
    window.addEventListener('keydown', prime, { once: true });
    return () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
  }, []);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    const schedule = () => {
      void scheduleAndroidReminders(settings).catch((error) => {
        console.error('Could not schedule Android reminders.', error);
      });
    };
    const onVisibilityChange = () => {
      if (!document.hidden) schedule();
    };
    const onFocus = () => schedule();
    const onStorageChanged = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key === DEFAULT_ADHAN_STORAGE_KEY) schedule();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
    window.addEventListener(CLOUD_APPLIED_EVENT, schedule);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
      window.removeEventListener(CLOUD_APPLIED_EVENT, schedule);
    };
  }, [settings]);

  // Real Web Notification + Periodic Short Dhikr + Fasting + Salawat Voice Scheduler
  useEffect(() => {
    const canNotify =
      !isNativeAndroid() &&
      settings.notifications.enabled &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted';
    const canAdhan = settings.notifications.adhanEnabled && !isNativeAndroid();
    const canSpeakSeparately =
      settings.notifications.salawatVoiceEnabled &&
      settings.notifications.salawatMode === 'separate';

    if (!canNotify && !canSpeakSeparately && !canAdhan) return;

    const sendNotification = (title: string, body: string) => {
      if (!canNotify) return;
      void showPlatformNotification(title, body).catch((error) => {
        console.error('Could not show web notification.', error);
      });
    };

    const notifyOnceDaily = (id: string, title: string, body: string) => {
      const key = `${getTodayKey()}|${id}`;
      if (sentNotifRef.current.has(key)) return;
      sentNotifRef.current.add(key);
      sendNotification(title, body);
    };

    const check = async () => {
      const now = new Date();
      const nowMs = now.getTime();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const inQuietHours =
        settings.notifications.quietHoursEnabled &&
        isInsideQuietHours(settings.notifications.quietStart, settings.notifications.quietEnd, now);

      if (canNotify) {
        if (settings.notifications.morningAdhkar && hhmm === settings.notifications.morningTime) {
          notifyOnceDaily('morning', 'أذكار للمسلم — أذكار الصباح', 'حان موعد أذكار الصباح وحفظ الله.');
        }
        if (settings.notifications.eveningAdhkar && hhmm === settings.notifications.eveningTime) {
          notifyOnceDaily('evening', 'أذكار للمسلم — أذكار المساء', 'حان موعد أذكار المساء.');
        }
        if (settings.notifications.wird && hhmm === settings.notifications.wirdTime) {
          notifyOnceDaily('wird', 'أذكار للمسلم — الورد القرآني', 'لا تنسَ قراءة وردك اليومي من القرآن الكريم.');
        }
        if (settings.notifications.fridayKahf && now.getDay() === 5 && hhmm === '10:00') {
          notifyOnceDaily('kahf', 'أذكار للمسلم — جمعة مباركة', 'لا تنسَ قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ.');
        }

        // Mon/Thu Fasting Reminder: Sunday (0) & Wednesday (3) at 20:00 (#5)
        if (settings.notifications.monThuFasting && hhmm === '20:00') {
          const day = now.getDay();
          if (day === 0) {
            notifyOnceDaily(
              'fast_mon',
              'تذكير بصيام الإثنين',
              'غدًا الإثنين، سنة نبوية مباركة — لا تنسَ النية والسحور.'
            );
          } else if (day === 3) {
            notifyOnceDaily(
              'fast_thu',
              'تذكير بصيام الخميس',
              'غدًا الخميس، سنة نبوية مباركة — لا تنسَ النية والسحور.'
            );
          }
        }

        // Prayers, Short Adhan ("الله أكبر"), & White Days Fasting Reminder (12th of Hijri month at 20:00) (#5, #38)
        if (
          settings.notifications.prayers ||
          settings.notifications.whiteDaysFasting ||
          settings.notifications.adhanEnabled
        ) {
          try {
            const p = await fetchPrayerTimes(settings);
            if (canNotify && settings.notifications.whiteDaysFasting && hhmm === '20:00' && Number(p.hijriDay) === 12) {
              notifyOnceDaily(
                'fast_white_days',
                'تذكير بصيام الأيام القمرية',
                'غدًا تبدأ الأيام البيض (١٣ و١٤ و١٥ من الشهر الهجري) — صيام ثلاثة أيام كصيام الدهر.'
              );
            }
            if (settings.notifications.prayers || settings.notifications.adhanEnabled) {
              const prayers: [string, string][] = [
                ['الفجر', p.timings.Fajr],
                ['الظهر', p.timings.Dhuhr],
                ['العصر', p.timings.Asr],
                ['المغرب', p.timings.Maghrib],
                ['العشاء', p.timings.Isha],
              ];
              for (const [label, t] of prayers) {
                if (hhmm === t.slice(0, 5)) {
                  if (canNotify && settings.notifications.prayers) {
                    notifyOnceDaily(`prayer_${label}`, `حان وقت صلاة ${label}`, `حسب توقيت ${p.cityLabel}`);
                  }
                  if (settings.notifications.adhanEnabled) {
                    const adhanKey = `${getTodayKey()}|adhan_${label}`;
                    if (!sentNotifRef.current.has(adhanKey)) {
                      sentNotifRef.current.add(adhanKey);
                      void playDefaultAdhanAudioWithTone(settings.notifications.adhanVolume).then((played) => {
                        if (!played) {
                          speakAdhanTakbeer(settings.notifications.adhanVolume);
                        }
                      });
                    }
                  }
                }
              }
            }
          } catch {
            // ignore offline error
          }
        }

        // Periodic Short Dhikr Reminder (#12) + optionally Salawat voice with dhikr (#13)
        if (settings.notifications.dhikrReminderEnabled && !inQuietHours) {
          const intervalMs = settings.notifications.dhikrIntervalMinutes * 60 * 1000;
          const lastDhikrAt = readStorage<number>(STORAGE_KEYS.lastDhikrAt, 0);
          if (lastDhikrAt === 0) {
            writeStorage(STORAGE_KEYS.lastDhikrAt, nowMs);
          } else if (nowMs - lastDhikrAt >= intervalMs) {
            const cursor = readStorage<number>(STORAGE_KEYS.dhikrCursor, 0);
            const phrase = SHORT_REMINDER_ADHKAR[cursor % SHORT_REMINDER_ADHKAR.length];
            writeStorage(STORAGE_KEYS.dhikrCursor, (cursor + 1) % SHORT_REMINDER_ADHKAR.length);
            writeStorage(STORAGE_KEYS.lastDhikrAt, nowMs);
            sendNotification('أذكار للمسلم — ذكّر قلبك', phrase);
            if (
              settings.notifications.salawatVoiceEnabled &&
              settings.notifications.salawatMode === 'with-dhikr'
            ) {
              speakSalawat(settings.notifications.salawatVolume, SALAWAT_PHRASE);
            }
          }
        }
      }

      // Independent Arabic Salawat Voice Reminder (#13)
      if (canSpeakSeparately && !inQuietHours) {
        const intervalMs = settings.notifications.salawatIntervalMinutes * 60 * 1000;
        const lastSalawatAt = readStorage<number>(STORAGE_KEYS.lastSalawatAt, 0);
        if (lastSalawatAt === 0) {
          writeStorage(STORAGE_KEYS.lastSalawatAt, nowMs);
        } else if (nowMs - lastSalawatAt >= intervalMs) {
          writeStorage(STORAGE_KEYS.lastSalawatAt, nowMs);
          speakSalawat(settings.notifications.salawatVolume, SALAWAT_PHRASE);
        }
      }
    };

    check();
    const timer = window.setInterval(check, 20000);
    return () => window.clearInterval(timer);
  }, [settings]);

  const handleEnableNotifications = async (): Promise<boolean> => {
    try {
      const granted = await requestPlatformNotificationPermission();
      const next: AppSettings = {
        ...settings,
        notifications: { ...settings.notifications, enabled: granted },
      };
      setSettings(next);
      writeStorage(STORAGE_KEYS.settings, next);
      if (granted) {
        await showPlatformNotification(
          'أذكار للمسلم',
          'تم تفعيل الإشعارات وتذكيرات الصيام والذكر بنجاح.'
        );
      }
      return granted;
    } catch (error) {
      console.error('Could not enable notifications.', error);
      return false;
    }
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    writeStorage(STORAGE_KEYS.settings, next);
  };

  const handleChangePage = (page: number) => {
    const safe = Math.min(604, Math.max(1, page));
    setLastPage(safe);
    writeStorage(STORAGE_KEYS.lastPage, safe);
  };

  const handleNavigate = (
    nextRoute: AppRoute,
    options?: { page?: number; surah?: number; adhkarCat?: number }
  ) => {
    const nextAdhkarCat =
      options?.adhkarCat !== undefined
        ? options.adhkarCat
        : nextRoute === 'adhkar'
        ? null
        : adhkarCatId;
    const nextSurah = options?.surah ?? tafsirSurah;

    if (options?.page) handleChangePage(options.page);
    if (options?.surah) setTafsirSurah(options.surah);
    if (options?.adhkarCat !== undefined) setAdhkarCatId(options.adhkarCat);
    else if (nextRoute === 'adhkar') setAdhkarCatId(null);

    const currentState = getNavHistoryState();
    const currentDepth = getCurrentNavDepth();

    // Already on the exact same screen without an open sub-view
    if (
      nextRoute === route &&
      (nextRoute !== 'adhkar' || nextAdhkarCat === adhkarCatId) &&
      !currentState?.subView
    ) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Entering Home from initial LandingView promotes Home to root (depth 0)
    if (route === 'landing' && nextRoute === 'home' && currentDepth === 0) {
      const homeState: AppHistoryState = {
        __majedNav: true,
        route: 'home',
        depth: 0,
        adhkarCatId: null,
      };
      window.history.replaceState(homeState, '', buildRouteUrl('home'));
      setRoute('home');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    // Returning explicitly to Home rewinds to root Home (depth 0) so Android Back on Home exits the app
    if (nextRoute === 'home' && currentDepth > 0) {
      window.history.go(-currentDepth);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const nextDepth = currentDepth + 1;
    const nextState: AppHistoryState = {
      __majedNav: true,
      route: nextRoute,
      depth: nextDepth,
      adhkarCatId: nextRoute === 'adhkar' ? nextAdhkarCat : null,
      tafsirSurah: nextSurah,
    };
    window.history.pushState(
      nextState,
      '',
      nextRoute === 'landing' ? `${window.location.pathname}${window.location.search}#landing` : buildRouteUrl(nextRoute)
    );
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBack = () => {
    if (getCurrentNavDepth() > 0) {
      window.history.back();
    } else if (route !== 'home') {
      const homeState: AppHistoryState = {
        __majedNav: true,
        route: 'home',
        depth: 0,
        adhkarCatId: null,
      };
      window.history.replaceState(homeState, '', buildRouteUrl('home'));
      setRoute('home');
      setAdhkarCatId(null);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  return (
    <AudioPlayerProvider
      reciter={normalizeReciterId(settings.reciter)}
      onChangeReciter={(nextReciter) =>
        handleUpdateSettings({ ...settings, reciter: nextReciter })
      }
    >
      <KeepScreenOnManager route={route} forceOn={settings.keepScreenOn} />
      <DhikrBubble enabled={settings.dhikrBubbleEnabled} />
      {route === 'landing' ? (
        <LandingView
          settings={settings}
          onNavigate={handleNavigate}
          onUpdateSettings={handleUpdateSettings}
        />
      ) : route === 'mushaf' ? (
        <MushafView
          key={`mushaf-${syncVersion}`}
          page={lastPage}
          onChangePage={handleChangePage}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onBack={handleBack}
        />
      ) : (
        <AppShell
          route={route}
          onNavigate={handleNavigate}
          onBack={handleBack}
          title={ROUTE_TITLES[route]}
          fullBleed={route === 'instantQa'}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          headerRight={
            route === 'instantQa' ? (
              <button
                type="button"
                onClick={() => setQaResetSignal((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-[#0E3B2E]/10 hover:bg-[#0E3B2E]/15 dark:bg-[#B89348]/20 dark:hover:bg-[#B89348]/30 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>محادثة جديدة</span>
              </button>
            ) : undefined
          }
        >
          <div key={syncVersion}>
            {route === 'home' && (
              <HomeView
                settings={settings}
                lastPage={lastPage}
                onNavigate={handleNavigate}
                onEnableNotifications={handleEnableNotifications}
              />
            )}
            {route === 'adhkar' && <AdhkarView initialCategoryId={adhkarCatId} />}
            {route === 'duas' && (
              <DuasView onOpenMushafPage={(p) => handleNavigate('mushaf', { page: p })} />
            )}
            {route === 'tasbih' && (
              <TasbihView settings={settings} onUpdateSettings={handleUpdateSettings} />
            )}
            {route === 'more' && (
              <MoreView
                settings={settings}
                onNavigate={handleNavigate}
                onUpdateSettings={handleUpdateSettings}
              />
            )}
            {route === 'ruqyah' && <RuqyahView />}
            {route === 'tafsir' && (
              <TafsirView
                initialSurah={tafsirSurah}
                onOpenMushafPage={(p) => handleNavigate('mushaf', { page: p })}
              />
            )}
            {route === 'tajweed' && <TajweedView onNavigate={handleNavigate} />}
            {route === 'hifz' && <HifzView />}
            {route === 'audio' && (
              <AudioView onOpenMushafPage={(p) => handleNavigate('mushaf', { page: p })} />
            )}
            {route === 'radio' && <RadioView />}
            {route === 'prayer' && (
              <PrayerTimesView settings={settings} onUpdateSettings={handleUpdateSettings} />
            )}
            {route === 'adhan' && <AdhanView />}
            {route === 'qibla' && (
              <QiblaView settings={settings} onUpdateSettings={handleUpdateSettings} />
            )}
            {route === 'friday' && (
              <FridaySunnahView onOpenMushafPage={(p) => handleNavigate('mushaf', { page: p })} />
            )}
            {route === 'tracker' && <TrackerView settings={settings} />}
            {route === 'ramadan' && <RamadanView settings={settings} />}
            {route === 'tuhfah' && <TuhfatAlAtfalView />}
            {route === 'hadith' && <HadithView />}
            {route === 'asma' && <AsmaUlHusnaView />}
            {route === 'prophetsStories' && (
              <StoriesView
                title="قصص الأنبياء عليهم السلام"
                subtitle="مواقف وعبر من حياة الأنبياء من القرآن الكريم والسنة الصحيحة"
                stories={prophetsStories}
                favStorageKey={STORAGE_KEYS.prophetFavs}
              />
            )}
            {route === 'islamicStories' && (
              <StoriesView
                title="قصص إسلامية"
                subtitle="قصص موثقة من السيرة النبوية والصحابة والصالحين — اضغط على أي قصة لقراءتها وحفظها ومشاركتها"
                stories={islamicStories}
                favStorageKey={STORAGE_KEYS.storyFavs}
              />
            )}
            {route === 'fatwas' && <FatwasView />}
            {route === 'qa' && <IslamicQAView />}
            {route === 'instantQa' && <InstantQAView resetSignal={qaResetSignal} />}
            {route === 'challenge' && <DailyChallengeView onNavigate={handleNavigate} />}
            {route === 'account' && <AccountView />}
            {route === 'settings' && (
              <SettingsView
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onOpenAccount={() => handleNavigate('account')}
              />
            )}
          </div>
        </AppShell>
      )}
    </AudioPlayerProvider>
  );
}

function KeepScreenOnManager({ route, forceOn }: { route: AppRoute; forceOn: boolean }) {
  const { isPlaying } = useAudioPlayer();
  const shouldStayAwake =
    forceOn ||
    route === 'mushaf' ||
    route === 'tajweed' ||
    route === 'hifz' ||
    route === 'audio' ||
    route === 'adhan' ||
    isPlaying;
  useKeepScreenOn(shouldStayAwake);
  return null;
}
