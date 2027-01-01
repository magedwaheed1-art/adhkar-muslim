import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  MapPin,
  Menu,
  Navigation,
  Play,
  RefreshCw,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import {
  CALCULATION_METHODS,
  fetchPrayerTimes,
  formatTime12h,
  getNextPrayer,
  PRAYER_CITIES,
  PrayerTimesData,
} from '../lib/prayer';
import { getDeviceLocation } from '../lib/location';
import {
  DEFAULT_ADHAN_STORAGE_KEY,
  setDefaultAdhanType,
  stopPrayerAdhanAudio,
} from '../lib/adhanAudio';
import { syncPrayerWidget } from '../lib/prayerWidget';
import { STORAGE_CHANGED_EVENT } from '../lib/storage';
import { AppSettings } from '../types';

interface Props {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

type FardPrayerKey = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
type MuezzinId =
  | 'short'
  | 'full'
  | 'nasr-al-din-tobar'
  | 'fajr-tobar'
  | 'makkah-ali-mulla'
  | 'madinah'
  | 'muhammad-refaat';
type FullMuezzinId = Exclude<MuezzinId, 'short'>;
type PrayerAlertMode = 'full' | 'takbir' | 'silent';

interface PrayerAlertSetting {
  mode: PrayerAlertMode;
  muezzin: FullMuezzinId;
}

type PrayerAlertsMap = Record<FardPrayerKey, PrayerAlertSetting>;

interface MuezzinTrack {
  id: MuezzinId;
  label: string;
  url: string;
}

const MUEZZIN_STORAGE_KEY = 'majed_prayer_muezzin_v1';
const PRAYER_ALERTS_STORAGE_KEY = 'majed_per_prayer_alerts_v1';

const MUEZZIN_TRACKS: MuezzinTrack[] = [
  {
    id: 'short',
    label: 'أذان مختصر — الله أكبر، الله أكبر فقط',
    url: './audio/adhan-short.mp3',
  },
  {
    id: 'full',
    label: 'أذان كامل مضمّن — تسجيل مرخّص CC0',
    url: './audio/adhan-full.mp3',
  },
  {
    id: 'nasr-al-din-tobar',
    label: 'أذان الشيخ نصر الدين طوبار',
    url: 'https://prayertime.live/audio/adhan/192-nasreddine-toubar.mp3',
  },
  {
    id: 'fajr-tobar',
    label: 'أذان الفجر — الصلاة خير من النوم (نصر الدين طوبار)',
    url: 'https://prayertime.live/audio/adhan/110-nasreddine-toubar-fajr.mp3',
  },
  {
    id: 'makkah-ali-mulla',
    label: 'أذان الحرم المكي — الشيخ علي ملا',
    url: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
  },
  {
    id: 'madinah',
    label: 'أذان المسجد النبوي',
    url: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
  },
  {
    id: 'muhammad-refaat',
    label: 'أذان الشيخ محمد رفعت',
    url: 'https://archive.org/download/Athan_Mawsoa_mp3/026.mp3',
  },
];

const FULL_MUEZZIN_TRACKS = MUEZZIN_TRACKS.filter(
  (track): track is MuezzinTrack & { id: FullMuezzinId } => track.id !== 'short'
);

function getSavedMuezzin(): MuezzinId {
  try {
    const raw = window.localStorage.getItem(MUEZZIN_STORAGE_KEY);
    const saved = MUEZZIN_TRACKS.find((track) => track.id === raw);
    if (saved) return saved.id;
    const legacy = window.localStorage.getItem(DEFAULT_ADHAN_STORAGE_KEY);
    if (legacy === 'short') return 'short';
  } catch {
    // ignore storage errors
  }
  return 'full';
}

function isFullMuezzinId(value: unknown): value is FullMuezzinId {
  return typeof value === 'string'
    && value !== 'short'
    && MUEZZIN_TRACKS.some((track) => track.id === value);
}

function isPrayerAlertMode(value: unknown): value is PrayerAlertMode {
  return value === 'full' || value === 'takbir' || value === 'silent';
}

function buildDefaultPrayerAlerts(defaultId: MuezzinId): PrayerAlertsMap {
  const baseMode: PrayerAlertMode = defaultId === 'short' ? 'takbir' : 'full';
  const baseMuezzin: FullMuezzinId = isFullMuezzinId(defaultId) ? defaultId : 'full';
  return {
    Fajr: { mode: baseMode, muezzin: baseMuezzin },
    Dhuhr: { mode: baseMode, muezzin: baseMuezzin },
    Asr: { mode: baseMode, muezzin: baseMuezzin },
    Maghrib: { mode: baseMode, muezzin: baseMuezzin },
    Isha: { mode: baseMode, muezzin: baseMuezzin },
  };
}

function getSavedPrayerAlerts(defaultId: MuezzinId): PrayerAlertsMap {
  const fallback = buildDefaultPrayerAlerts(defaultId);
  try {
    const raw = window.localStorage.getItem(PRAYER_ALERTS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<FardPrayerKey, Partial<PrayerAlertSetting>>>;
    const result = { ...fallback };
    (['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as FardPrayerKey[]).forEach((key) => {
      const item = parsed?.[key];
      if (item && isPrayerAlertMode(item.mode)) {
        result[key] = {
          mode: item.mode,
          muezzin: isFullMuezzinId(item.muezzin) ? item.muezzin : fallback[key].muezzin,
        };
      }
    });
    return result;
  } catch {
    return fallback;
  }
}

const FARD_PRAYERS: {
  key: FardPrayerKey;
  label: string;
  emoji: string;
  iqamahOffset: number;
}[] = [
  { key: 'Fajr', label: 'الصبح', emoji: '🌅', iqamahOffset: 30 },
  { key: 'Dhuhr', label: 'الظهر', emoji: '☀️', iqamahOffset: 15 },
  { key: 'Asr', label: 'العصر', emoji: '🌇', iqamahOffset: 10 },
  { key: 'Maghrib', label: 'المغرب', emoji: '🌆', iqamahOffset: 10 },
  { key: 'Isha', label: 'العشاء', emoji: '🌙', iqamahOffset: 15 },
];

function cleanTime24(raw: string): string {
  return (raw || '').split(' ')[0].trim();
}

function addMinutesToTime24(time24: string, offsetMinutes: number): string {
  const cleaned = cleanTime24(time24);
  const [hStr, mStr] = cleaned.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return cleaned || '--:--';
  const total = (h * 60 + m + offsetMinutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function to12HourParts(time24: string): { time: string; shortPeriod: string; fullPeriod: string } {
  const cleaned = cleanTime24(time24);
  const [hStr, mStr] = cleaned.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) {
    return { time: '--:--', shortPeriod: '', fullPeriod: '' };
  }
  const isPm = h >= 12;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return {
    time: `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    shortPeriod: isPm ? 'م' : 'ص',
    fullPeriod: isPm ? 'مساءً' : 'صباحاً',
  };
}

function GoldStar({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 1L14.9 6.6L21 6.1L17.9 11.4L22 15.8L16 17.1L14.2 23L10.3 18.2L4.3 20.1L5.8 14.1L1 10.1L7.1 9L9.8 3.3L12 1Z"
        fill="#E5C158"
      />
      <circle cx="12" cy="12" r="3" fill="#0E2E21" />
    </svg>
  );
}

function MinaretLanternIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      {/* Subtle sound waves */}
      <path d="M7 22C5.2 20.2 5.2 17.8 7 16" stroke="#D9F2E4" strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M29 22C30.8 20.2 30.8 17.8 29 16" stroke="#D9F2E4" strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />
      {/* Crescent */}
      <path d="M18.8 5.2C17.1 5.2 15.7 6.5 15.7 8.1C15.7 9.7 17.1 11 18.8 11C19.6 11 20.3 10.7 20.9 10.2C20.2 10.3 19.4 10 18.9 9.5C18 8.6 18 7.2 18.9 6.3C19.4 5.8 20.2 5.5 20.9 5.6C20.3 5.3 19.6 5.2 18.8 5.2Z" fill="#E5C158" />
      {/* Dome */}
      <path d="M18 11.5C14.8 11.5 12.6 13.7 12.6 16.5H23.4C23.4 13.7 21.2 11.5 18 11.5Z" fill="#FFFCF5" />
      {/* Lantern body */}
      <rect x="11.5" y="16.5" width="13" height="10.5" rx="1.8" fill="#FFFCF5" />
      <rect x="14" y="18.8" width="2.2" height="5.5" rx="1" fill="#0A1812" />
      <rect x="19.8" y="18.8" width="2.2" height="5.5" rx="1" fill="#0A1812" />
      {/* Base */}
      <rect x="9.5" y="27" width="17" height="2.4" rx="1" fill="#D9F2E4" />
      <rect x="16.9" y="10" width="2.2" height="2" fill="#E5C158" />
    </svg>
  );
}

export const PrayerTimesView: React.FC<Props> = ({ settings, onUpdateSettings }) => {
  const [data, setData] = useState<PrayerTimesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [showWidgetHelp, setShowWidgetHelp] = useState(false);
  const [defaultAdhan, setDefaultAdhan] = useState<MuezzinId>(() => getSavedMuezzin());
  const [prayerAlerts, setPrayerAlerts] = useState<PrayerAlertsMap>(() =>
    getSavedPrayerAlerts(getSavedMuezzin())
  );
  const [editingPrayerKey, setEditingPrayerKey] = useState<FardPrayerKey | null>(null);
  const [adhanTestError, setAdhanTestError] = useState<string | null>(null);
  const [adhanTestNotice, setAdhanTestNotice] = useState<string | null>(null);
  const [isAdhanPlaying, setIsAdhanPlaying] = useState(false);
  const [isAdhanLoading, setIsAdhanLoading] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState<MuezzinId | null>(null);
  const [activeAlert, setActiveAlert] = useState<{ key: FardPrayerKey; label: string } | null>(null);
  const pushedHelpRef = useRef(false);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const adhanAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastAlertedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'prayer-widget-help' && pushedHelpRef.current) {
        pushedHelpRef.current = false;
        setShowWidgetHelp(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onStorageChanged = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key === DEFAULT_ADHAN_STORAGE_KEY || key === MUEZZIN_STORAGE_KEY) {
        setDefaultAdhan(getSavedMuezzin());
      }
    };
    window.addEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
    return () => window.removeEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
  }, []);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    adhanAudioRef.current = audio;

    const handleWaiting = () => setIsAdhanLoading(true);
    const handlePlaying = () => {
      setIsAdhanLoading(false);
      setIsAdhanPlaying(true);
      setAdhanTestError(null);
      setAdhanTestNotice(null);
    };
    const handlePause = () => {
      setIsAdhanLoading(false);
      setIsAdhanPlaying(false);
    };
    const handleEnded = () => {
      setIsAdhanLoading(false);
      setIsAdhanPlaying(false);
    };
    const handleError = () => {
      setIsAdhanLoading(false);
      setIsAdhanPlaying(false);
      setAdhanTestError('تعذر تشغيل صوت الأذان المختار. تحقق من الاتصال بالإنترنت.');
    };

    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.pause();
      audio.src = '';
      adhanAudioRef.current = null;
    };
  }, []);

  const stopSelectedAdhan = () => {
    stopPrayerAdhanAudio();
    const audio = adhanAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsAdhanLoading(false);
    setIsAdhanPlaying(false);
    setPlayingTrackId(null);
  };

  const playSelectedAdhan = async (muezzinId: MuezzinId = defaultAdhan) => {
    const track = MUEZZIN_TRACKS.find((item) => item.id === muezzinId) ?? MUEZZIN_TRACKS[0];
    stopSelectedAdhan();
    setAdhanTestError(null);
    setAdhanTestNotice(null);

    const audio = adhanAudioRef.current;
    if (!audio) return;

    audio.volume = Math.max(0, Math.min(1, settings.notifications.adhanVolume ?? 0.9));
    audio.src = new URL(track.url, document.baseURI).href;
    setPlayingTrackId(track.id);
    setIsAdhanLoading(true);

    try {
      await audio.play();
    } catch (error) {
      setIsAdhanLoading(false);
      setIsAdhanPlaying(false);
      setPlayingTrackId(null);
      const isPlaybackBlocked = error instanceof DOMException && error.name === 'NotAllowedError';
      if (!isPlaybackBlocked && track.id !== 'short' && track.id !== 'full') {
        try {
          audio.src = new URL('./audio/adhan-full.mp3', document.baseURI).href;
          setPlayingTrackId(track.id);
          await audio.play();
          setAdhanTestNotice('تعذر تحميل التسجيل المحدد؛ تم تشغيل الأذان المضمّن بدلًا منه.');
          return;
        } catch {
          setPlayingTrackId(null);
        }
      }
      setAdhanTestError(
        isPlaybackBlocked
          ? 'منع المتصفح تشغيل الصوت. اضغط «تجربة» مرة أخرى.'
          : 'تعذر تشغيل التسجيل. تحقق من الاتصال أو اختر الأذان المضمّن.'
      );
    }
  };

  const resolveTrackForPrayer = (prayerKey: FardPrayerKey): MuezzinId | null => {
    const setting = prayerAlerts[prayerKey];
    if (!setting || setting.mode === 'silent') return null;
    if (setting.mode === 'takbir') return 'short';
    return setting.muezzin;
  };

  const toggleSelectedAdhan = (muezzinId: MuezzinId = defaultAdhan) => {
    if ((isAdhanPlaying || isAdhanLoading) && playingTrackId === muezzinId) {
      stopSelectedAdhan();
    } else {
      void playSelectedAdhan(muezzinId);
    }
  };

  const updatePrayerAlertSetting = (
    prayerKey: FardPrayerKey,
    nextSetting: PrayerAlertSetting
  ) => {
    setPrayerAlerts((prev) => {
      const updated: PrayerAlertsMap = { ...prev, [prayerKey]: nextSetting };
      try {
        window.localStorage.setItem(PRAYER_ALERTS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
    if (nextSetting.mode === 'silent') {
      stopSelectedAdhan();
    }
  };

  const selectDefaultAdhan = (nextId: MuezzinId) => {
    stopSelectedAdhan();
    setAdhanTestError(null);
    setAdhanTestNotice(null);
    setDefaultAdhan(nextId);
    try {
      window.localStorage.setItem(MUEZZIN_STORAGE_KEY, nextId);
    } catch {
      // ignore storage errors
    }
    setDefaultAdhanType(nextId === 'short' ? 'short' : 'full');
  };

  const openWidgetHelp = () => {
    if (!pushedHelpRef.current) {
      pushSubViewHistory('prayer-widget-help', 'prayer');
      pushedHelpRef.current = true;
    }
    setShowWidgetHelp(true);
  };

  const closeWidgetHelp = () => {
    if (pushedHelpRef.current) {
      window.history.back();
    } else {
      setShowWidgetHelp(false);
    }
  };

  const loadTimes = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPrayerTimes(settings);
      setData(res);
      void syncPrayerWidget(res, settings);
    } catch {
      setError('تعذر جلب مواقيت الصلاة. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimes();
  }, [settings.city, settings.country, settings.calculationMethod, settings.useGps, settings.coords]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Automatically show floating prayer alert card and play selected MP3 when prayer time enters
  useEffect(() => {
    if (!data) return;
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const todayStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const matched = FARD_PRAYERS.find((prayer) => cleanTime24(data.timings[prayer.key]) === hhmm);
    if (!matched) return;

    const alertKey = `${todayStamp}|${matched.key}`;
    if (lastAlertedKeyRef.current === alertKey) return;
    lastAlertedKeyRef.current = alertKey;

    const trackId = resolveTrackForPrayer(matched.key);
    setActiveAlert({ key: matched.key, label: matched.label });
    if (settings.notifications.adhanEnabled && trackId) {
      void playSelectedAdhan(trackId);
    }
  }, [now, data, prayerAlerts, settings.notifications.adhanEnabled]);

  const nextPrayer = useMemo(() => {
    if (!data) return null;
    void now;
    return getNextPrayer(data.timings);
  }, [data, now]);

  // Determine if we are currently between a prayer's Adhan and Iqamah
  const countdownInfo = useMemo(() => {
    if (!data) return null;
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    for (const prayer of FARD_PRAYERS) {
      const cleaned = cleanTime24(data.timings[prayer.key]);
      const [hStr, mStr] = cleaned.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (Number.isNaN(h) || Number.isNaN(m)) continue;
      const adhanSec = h * 3600 + m * 60;
      const iqamahSec = adhanSec + prayer.iqamahOffset * 60;
      if (nowSec >= adhanSec && nowSec < iqamahSec) {
        const rem = iqamahSec - nowSec;
        const mm = String(Math.floor(rem / 60)).padStart(2, '0');
        const ss = String(rem % 60).padStart(2, '0');
        return {
          mode: 'iqamah' as const,
          prayerKey: prayer.key,
          label: prayer.label,
          formatted: `${mm}:${ss}`,
        };
      }
    }

    if (!nextPrayer) return null;
    return {
      mode: 'adhan' as const,
      prayerKey:
        nextPrayer.key === 'Fajr' ||
        nextPrayer.key === 'Dhuhr' ||
        nextPrayer.key === 'Asr' ||
        nextPrayer.key === 'Maghrib' ||
        nextPrayer.key === 'Isha'
          ? nextPrayer.key
          : ('Dhuhr' as FardPrayerKey),
      label: nextPrayer.label,
      formatted: nextPrayer.formattedCountdown.slice(0, 5),
    };
  }, [data, now, nextPrayer]);

  // Active card among the 5 fard prayers (highlights prayer in iqamah window first, else next fard prayer)
  const activeFardKey: FardPrayerKey = useMemo(() => {
    if (countdownInfo?.mode === 'iqamah') return countdownInfo.prayerKey;
    if (!nextPrayer) return 'Fajr';
    if (nextPrayer.key === 'Sunrise') return 'Dhuhr';
    if (
      nextPrayer.key === 'Fajr' ||
      nextPrayer.key === 'Dhuhr' ||
      nextPrayer.key === 'Asr' ||
      nextPrayer.key === 'Maghrib' ||
      nextPrayer.key === 'Isha'
    ) {
      return nextPrayer.key;
    }
    return 'Fajr';
  }, [countdownInfo, nextPrayer]);

  const rawHours24 = now.getHours();
  const livePeriod = rawHours24 >= 12 ? 'مساءً' : 'صباحاً';
  const liveHours = String(rawHours24 % 12 === 0 ? 12 : rawHours24 % 12).padStart(2, '0');
  const liveMinutes = String(now.getMinutes()).padStart(2, '0');
  const liveSeconds = String(now.getSeconds()).padStart(2, '0');

  const fallbackHijri = useMemo(
    () =>
      new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now),
    [now.toDateString()]
  );

  const fallbackWeekday = useMemo(
    () => new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now),
    [now.toDateString()]
  );

  const fallbackGregorian = useMemo(
    () =>
      new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now),
    [now.toDateString()]
  );

  const handleUseGps = () => {
    setGpsStatus('جاري تحديد موقعك...');
    void getDeviceLocation()
      .then((coords) => {
        setGpsStatus(null);
        onUpdateSettings({
          ...settings,
          useGps: true,
          coords,
        });
      })
      .catch(() => {
        setGpsStatus('تعذر الحصول على الموقع. تأكد من السماح بإذن الموقع أو اختر مدينتك يدويًا.');
      });
  };

  const handleSelectCity = (value: string) => {
    const found = PRAYER_CITIES.find((c) => `${c.city}|${c.country}` === value);
    if (!found) return;
    onUpdateSettings({
      ...settings,
      useGps: false,
      coords: null,
      city: found.city,
      country: found.country,
      cityLabel: found.label,
      calculationMethod: found.defaultMethod,
    });
  };

  const countdownShort = nextPrayer ? nextPrayer.formattedCountdown.slice(0, 5) : '--:--';
  const sunrise12 = to12HourParts(data ? data.timings.Sunrise : '');
  const jumuah12 = to12HourParts(data ? data.timings.Dhuhr : '');

  return (
    <div className="space-y-4">
      {/* Digital Mosque Display Screen */}
      <section
        aria-label="شاشة مواقيت الصلاة"
        className="relative overflow-hidden rounded-[26px] border border-[#B89348]/45 bg-gradient-to-b from-[#0C1410] via-[#0F1B15] to-[#13221A] p-3.5 text-[#FFFCF5] shadow-[0_18px_48px_rgba(0,0,0,0.45)] sm:p-5 lg:p-6"
      >
        {/* Subtle ambient mosque radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(20,122,83,0.16),transparent_58%),radial-gradient(ellipse_at_15%_80%,rgba(184,147,72,0.08),transparent_48%),radial-gradient(ellipse_at_85%_80%,rgba(20,122,83,0.1),transparent_48%)]"
        />

        <div className="relative z-10 space-y-5">
          {/* 1. Top Header Bar */}
          <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-[#B89348]/20 pb-3 text-[11px] sm:text-sm">
            {/* Right (RTL first): Hijri Date + Menu / Refresh */}
            <div className="flex min-w-0 items-center justify-start gap-2">
              <button
                type="button"
                onClick={() => controlsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                aria-label="إعدادات المدينة والأذان"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#B89348]/30 bg-white/5 text-[#FFFCF5] transition hover:bg-white/10"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="truncate font-bold text-[#F5F5EF]" dir="rtl">
                {data ? data.hijriDate : fallbackHijri}
              </span>
            </div>

            {/* Center: City / Location Name */}
            <div className="flex min-w-0 items-center justify-center gap-1.5 text-center">
              <MapPin className="hidden h-3.5 w-3.5 shrink-0 text-[#E5C158] sm:inline" />
              <span className="truncate text-xs font-extrabold text-[#FFFFFF] sm:text-base">
                {data ? data.cityLabel : settings.cityLabel}
              </span>
              <button
                type="button"
                onClick={loadTimes}
                aria-label="تحديث المواقيت"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#DFCFA9] transition hover:bg-white/10"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Left (RTL last): Weekday + Gregorian Date */}
            <div className="min-w-0 text-left font-bold text-[#F5F5EF]">
              <span className="truncate block">
                {data ? `${data.weekdayAr} ${data.gregorianDate}` : `${fallbackWeekday} ${fallbackGregorian}`}
              </span>
            </div>
          </header>

          {/* 2. Middle Section: Sunrise (Right) | Islamic Dome Clock (Center) | Jumu'ah (Left) */}
          <div className="grid grid-cols-2 items-center gap-3 sm:grid-cols-[1fr_minmax(0,2.35fr)_1fr] sm:gap-4">
            {/* Center Dome Clock (Full width on mobile first, Center column on sm+) */}
            <div className="col-span-2 sm:col-span-1 sm:order-2 flex flex-col items-center">
              <div className="relative w-full max-w-[460px] pt-2">
                {/* Islamic Dome Arch SVG */}
                <svg
                  viewBox="0 0 380 120"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%-36px)] w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M 10 120 L 10 42 Q 10 26 26 24 C 95 16 145 11 190 4 C 235 11 285 16 354 24 Q 370 26 370 42 L 370 120 Z"
                    fill="#147A53"
                    stroke="#B89348"
                    strokeWidth="2.4"
                  />
                  <path
                    d="M 16 116 L 16 44 Q 16 31 30 29 C 98 21 147 16 190 10 C 233 16 282 21 350 29 Q 364 31 364 44 L 364 116"
                    fill="none"
                    stroke="#FFFCF5"
                    strokeOpacity="0.32"
                    strokeWidth="1"
                  />
                </svg>

                {/* Gold Star at Dome Apex */}
                <GoldStar className="pointer-events-none absolute -top-1 left-1/2 z-20 h-5 w-5 -translate-x-1/2 drop-shadow-[0_0_6px_rgba(229,193,88,0.85)]" />

                {/* Live Digital Clock (12-hour format with صباحاً / مساءً) */}
                <div
                  dir="ltr"
                  className="relative z-10 flex items-baseline justify-center gap-2 px-4 pt-7 pb-3 font-extrabold tracking-tight tabular-nums select-none sm:pt-8 sm:pb-4"
                >
                  <div className="flex items-baseline font-mono">
                    <span className="text-[42px] leading-none text-[#FFFFFF] sm:text-[54px] lg:text-[60px]">
                      {liveHours}:{liveMinutes}
                    </span>
                    <span className="text-[34px] leading-none text-[#C6EAD9]/85 sm:text-[46px] lg:text-[52px]">
                      :{liveSeconds}
                    </span>
                  </div>
                  <span
                    dir="rtl"
                    className="self-center rounded-lg border border-[#E5C158]/40 bg-[#08120E]/55 px-2 py-0.5 text-xs font-extrabold text-[#DFCFA9] sm:text-sm"
                  >
                    {livePeriod}
                  </span>
                </div>

                {/* Dark Countdown Bar Underneath */}
                <div className="relative z-10 mx-auto flex w-[calc(100%-16px)] items-center justify-between gap-2 rounded-b-xl border-x border-b border-[#B89348]/70 bg-[#08120E] px-3 py-2 shadow-inner sm:px-5">
                  <MinaretLanternIcon className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
                  <p className="truncate text-center text-sm font-extrabold text-[#FFFFFF] sm:text-base" dir="rtl">
                    {countdownInfo ? (
                      <>
                        <span className={countdownInfo.mode === 'iqamah' ? 'text-[#E5C158]' : ''}>
                          {countdownInfo.mode === 'iqamah'
                            ? 'متبقي على الإقامة: '
                            : 'متبقي على الأذان: '}
                        </span>
                        <span dir="ltr" className="inline-block font-mono tabular-nums text-[#E5F7EE]">
                          {countdownInfo.formatted}
                        </span>
                      </>
                    ) : loading ? (
                      'جارٍ تحميل المواقيت...'
                    ) : (
                      'مواقيت الصلاة اليوم'
                    )}
                  </p>
                  <MinaretLanternIcon className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
                </div>
              </div>
            </div>

            {/* Right Side of Dome (RTL first): Sunrise */}
            <div className="sm:order-1 flex flex-col items-center justify-center rounded-2xl border border-[#B89348]/20 bg-white/[0.03] px-3 py-3 text-center sm:border-0 sm:bg-transparent sm:p-2">
              <span className="flex items-center gap-1.5 text-sm font-bold text-[#E9F1EC] sm:text-lg">
                <span aria-hidden="true" className="text-base sm:text-xl leading-none">
                  🌤️
                </span>
                <span>الشروق</span>
              </span>
              <div
                dir="rtl"
                className="mt-1 flex items-baseline justify-center gap-1 text-2xl font-extrabold text-[#FFFFFF] tabular-nums sm:text-3xl"
              >
                <span dir="ltr" className="font-mono">
                  {sunrise12.time}
                </span>
                {sunrise12.shortPeriod && (
                  <span className="text-xs font-bold text-[#DFCFA9] sm:text-sm">
                    {sunrise12.shortPeriod}
                  </span>
                )}
              </div>
            </div>

            {/* Left Side of Dome (RTL last): Jumu'ah */}
            <div className="sm:order-3 flex flex-col items-center justify-center rounded-2xl border border-[#B89348]/20 bg-white/[0.03] px-3 py-3 text-center sm:border-0 sm:bg-transparent sm:p-2">
              <span className="text-sm font-bold text-[#E9F1EC] sm:text-lg">الجمعة</span>
              <div
                dir="rtl"
                className="mt-1 flex items-baseline justify-center gap-1 text-2xl font-extrabold text-[#FFFFFF] tabular-nums sm:text-3xl"
              >
                <span dir="ltr" className="font-mono">
                  {jumuah12.time}
                </span>
                {jumuah12.shortPeriod && (
                  <span className="text-xs font-bold text-[#DFCFA9] sm:text-sm">
                    {jumuah12.shortPeriod}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Error state when no cached data is available */}
          {error && !data ? (
            <div className="rounded-2xl border border-rose-400/30 bg-rose-950/30 p-5 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-100">{error}</p>
              <button
                type="button"
                onClick={loadTimes}
                className="px-4 min-h-[40px] rounded-xl bg-[#147A53] text-[#FFFCF5] text-xs font-bold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : loading && !data ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#E5C158]" />
            </div>
          ) : (
            /* 3. Bottom Section: 5 Islamic Mihrab/Arch Prayer Cards */
            <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-5 sm:gap-3">
              {FARD_PRAYERS.map((prayer, index) => {
                const isActive = activeFardKey === prayer.key;
                const adhanTimeRaw = data ? cleanTime24(data.timings[prayer.key]) : '';
                const iqamahTimeRaw = data
                  ? addMinutesToTime24(adhanTimeRaw, prayer.iqamahOffset)
                  : '';
                const adhan12 = to12HourParts(adhanTimeRaw);
                const iqamah12 = to12HourParts(iqamahTimeRaw);

                return (
                  <div
                    key={prayer.key}
                    className={`flex flex-col items-stretch ${
                      index === FARD_PRAYERS.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                    }`}
                  >
                    {/* Iqamah offset above frame */}
                    <div
                      dir="rtl"
                      className="mb-1 text-center text-[11px] font-extrabold tracking-wide text-[#DFCFA9] tabular-nums px-1 sm:text-xs"
                    >
                      الإقامة بعد +{prayer.iqamahOffset} د
                    </div>

                    {/* Mihrab/Arch Frame Card */}
                    <div className="relative flex min-h-[168px] flex-col items-center justify-center px-2.5 py-5 text-center sm:min-h-[184px] sm:py-6">
                      <svg
                        viewBox="0 0 180 200"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                        aria-hidden="true"
                      >
                        <path
                          d="M 18 14 L 70 14 Q 82 14 90 5 Q 98 14 110 14 L 162 14 Q 168 14 172 22 L 176 26 L 176 174 L 172 178 Q 168 186 162 186 L 110 186 Q 98 186 90 195 Q 82 186 70 186 L 18 186 Q 12 186 8 178 L 4 174 L 4 26 L 8 22 Q 12 14 18 14 Z"
                          fill={isActive ? '#147A53' : '#0B120E'}
                          stroke={isActive ? '#147A53' : '#B89348'}
                          strokeOpacity={isActive ? '1' : '0.68'}
                          strokeWidth="2"
                        />
                        {isActive && (
                          <path
                            d="M 18 14 L 70 14 Q 82 14 90 5 Q 98 14 110 14 L 162 14 Q 168 14 172 22 L 176 26 L 176 174 L 172 178 Q 168 186 162 186 L 110 186 Q 98 186 90 195 Q 82 186 70 186 L 18 186 Q 12 186 8 178 L 4 174 L 4 26 L 8 22 Q 12 14 18 14 Z"
                            fill="none"
                            stroke="#E5C158"
                            strokeOpacity="0.85"
                            strokeWidth="1.6"
                          />
                        )}
                      </svg>

                      {isActive && (
                        <GoldStar className="pointer-events-none absolute -top-1 left-1/2 z-20 h-4 w-4 -translate-x-1/2 drop-shadow-[0_0_5px_rgba(229,193,88,0.85)]" />
                      )}

                      {/* Corner sound settings button */}
                      {(() => {
                        const alertSetting = prayerAlerts[prayer.key];
                        const isSilent = alertSetting.mode === 'silent';
                        const modeTitle =
                          alertSetting.mode === 'silent'
                            ? 'صامت'
                            : alertSetting.mode === 'takbir'
                              ? 'تكبير مختصر'
                              : 'أذان كامل';
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setAdhanTestError(null);
                              setEditingPrayerKey(prayer.key);
                            }}
                            aria-label={`إعداد صوت تنبيه صلاة ${prayer.label}: ${modeTitle}`}
                            title={`تنبيه ${prayer.label}: ${modeTitle}`}
                            className={`absolute top-4 left-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-full border text-[12px] leading-none transition active:scale-95 cursor-pointer sm:left-3 ${
                              isSilent
                                ? 'border-white/20 bg-black/45 opacity-80 hover:opacity-100'
                                : isActive
                                  ? 'border-[#E5C158]/75 bg-[#0A2C1E]/80 hover:bg-[#0A2C1E]'
                                  : 'border-[#B89348]/55 bg-[#08120E]/85 hover:border-[#E5C158]'
                            }`}
                          >
                            <span aria-hidden="true">{isSilent ? '🔇' : '🔊'}</span>
                          </button>
                        );
                      })()}

                      <div className="relative z-10 flex w-full flex-col items-center gap-1.5 pt-2">
                        <span
                          className={`flex items-center gap-1.5 text-base font-extrabold sm:text-lg ${
                            isActive ? 'text-[#FFFFFF]' : 'text-[#E9EFEA]'
                          }`}
                        >
                          <span aria-hidden="true" className="text-lg leading-none sm:text-xl">
                            {prayer.emoji}
                          </span>
                          <span>{prayer.label}</span>
                        </span>

                        <div
                          dir="rtl"
                          className="flex items-baseline justify-center gap-1 text-sm font-extrabold text-[#FFFFFF] sm:text-[15px]"
                        >
                          <span className={isActive ? 'text-[#E5F7EE]' : 'text-[#DFCFA9]'}>
                            أذان:
                          </span>
                          <span dir="ltr" className="font-mono tabular-nums">
                            {adhan12.time}
                          </span>
                          {adhan12.shortPeriod && (
                            <span
                              className={`text-[11px] font-bold ${
                                isActive ? 'text-[#E5F7EE]' : 'text-[#DFCFA9]'
                              }`}
                            >
                              {adhan12.shortPeriod}
                            </span>
                          )}
                        </div>

                        <div
                          dir="rtl"
                          className={`flex items-baseline justify-center gap-1 text-xs font-bold sm:text-[13px] ${
                            isActive ? 'text-[#E8F9F0]' : 'text-[#D6E0DA]'
                          }`}
                        >
                          <span className="opacity-85">إقامة:</span>
                          <span dir="ltr" className="font-mono tabular-nums">
                            {iqamah12.time}
                          </span>
                          {iqamah12.shortPeriod && (
                            <span className="text-[10px] font-bold opacity-90">
                              {iqamah12.shortPeriod}
                            </span>
                          )}
                        </div>

                        {isActive && countdownInfo && (
                          <div
                            dir="rtl"
                            className={`mt-1 rounded-full border px-2 py-0.5 text-[10px] font-bold leading-tight whitespace-nowrap ${
                              countdownInfo.mode === 'iqamah'
                                ? 'border-[#E5C158]/70 bg-[#0A2C1E]/85 text-[#E5C158]'
                                : 'border-white/25 bg-[#0A2C1E]/60 text-[#E5F7EE]'
                            }`}
                          >
                            {countdownInfo.mode === 'iqamah'
                              ? 'متبقي على الإقامة: '
                              : 'متبقي على الأذان: '}
                            <span dir="ltr" className="font-mono tabular-nums">
                              {countdownInfo.formatted}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {data?.isCached && (
            <p className="text-center text-[11px] text-[#DFCFA9]/80">
              يتم عرض المواقيت المحفوظة محليًا بدون إنترنت
            </p>
          )}
        </div>
      </section>

      {/* Controls Section (Preserved Functionality) */}
      <div ref={controlsRef} className="space-y-4">
        {/* Location & Calculation Method Controls */}
        <section className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={`${settings.city}|${settings.country}`}
              onChange={(e) => handleSelectCity(e.target.value)}
              aria-label="اختر المدينة"
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm font-medium outline-none"
            >
              {PRAYER_CITIES.map((c) => (
                <option key={`${c.city}|${c.country}`} value={`${c.city}|${c.country}`}>
                  {c.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              <span>استخدام موقعي (GPS)</span>
            </button>
          </div>

          <select
            value={settings.calculationMethod}
            onChange={(e) =>
              onUpdateSettings({ ...settings, calculationMethod: Number(e.target.value) })
            }
            aria-label="طريقة الحساب"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-medium outline-none"
          >
            {CALCULATION_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                طريقة الحساب: {m.label}
              </option>
            ))}
          </select>

          {gpsStatus && <p className="text-xs text-[#93702C] dark:text-[#DFCFA9]">{gpsStatus}</p>}
        </section>

        {/* Adhan notification audio + home-screen prayer widget help */}
        <section className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {settings.notifications.adhanEnabled ? (
                <Volume2 className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#5C6B63]" />
              )}
              <div>
                <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  صوت الأذان للإشعارات
                </div>
                <p className="mt-0.5 text-[10px] text-[#5C6B63] dark:text-[#8DA399]">
                  التجربة تشغّل المؤذن المختار؛ تنبيهات النظام تستخدم الصوت المضمّن.
                </p>
                <select
                  value={defaultAdhan}
                  onChange={(event) => selectDefaultAdhan(event.target.value as MuezzinId)}
                  aria-label="اختيار صوت الأذان للإشعارات"
                  className="mt-1 max-w-full rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] bg-transparent px-2 py-1 text-[11px] text-[#5C6B63] dark:text-[#DFCFA9]"
                >
                  {MUEZZIN_TRACKS.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleSelectedAdhan(defaultAdhan)}
                className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
              >
                {isAdhanLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isAdhanPlaying ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                <span>{isAdhanPlaying || isAdhanLoading ? 'إيقاف' : 'تجربة'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    notifications: {
                      ...settings.notifications,
                      adhanEnabled: !settings.notifications.adhanEnabled,
                    },
                  })
                }
                className={`px-3 min-h-[32px] rounded-lg text-[11px] font-bold cursor-pointer ${
                  settings.notifications.adhanEnabled
                    ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                    : 'bg-[#EDE5D2] dark:bg-[#091914] text-[#5C6B63]'
                }`}
              >
                {settings.notifications.adhanEnabled ? 'مفعّل' : 'موقوف'}
              </button>
            </div>
          </div>
          {adhanTestError && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300">
              {adhanTestError}
            </p>
          )}
          {adhanTestNotice && (
            <p role="status" className="text-xs text-[#93702C] dark:text-[#DFCFA9]">
              {adhanTestNotice}
            </p>
          )}

          <button
            type="button"
            onClick={openWidgetHelp}
            className="w-full flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl bg-[#0E3B2E]/8 dark:bg-[#B89348]/15 border border-[#B89348]/40 text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>إضافة اختصار الصلاة القادمة للشاشة الرئيسية</span>
          </button>
        </section>
      </div>

      {showWidgetHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={closeWidgetHelp}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                اختصار الصلاة القادمة على الشاشة الرئيسية
              </h3>
              <button
                type="button"
                onClick={closeWidgetHelp}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] text-center space-y-1">
              <div className="text-[11px] text-[#DFCFA9]">
                {nextPrayer ? `الصلاة القادمة: ${nextPrayer.label}` : 'مواقيت الصلاة'}
              </div>
              <div className="text-2xl font-bold tabular-nums">
                {nextPrayer ? nextPrayer.formattedCountdown : '—'}
              </div>
              {nextPrayer && (
                <div className="text-xs text-[#DFCFA9]">
                  الموعد: {formatTime12h(nextPrayer.time)}
                </div>
              )}
            </div>
            <ol className="text-xs leading-relaxed text-[#1B2B25] dark:text-[#EDE5D2] space-y-1.5 list-decimal list-inside">
              <li>على أندرويد (Chrome): ثبّت التطبيق، ثم اضغط مطولًا على أيقونة «أذكار للمسلم» واسحب اختصار «الصلاة القادمة» للشاشة الرئيسية.</li>
              <li>على آيفون (Safari): افتح صفحة مواقيت الصلاة واضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».</li>
            </ol>
            <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] leading-relaxed bg-[#F7F2E7] dark:bg-[#091914] p-2.5 rounded-xl">
              ملاحظة: تطبيقات الويب (PWA) تتيح وضع اختصار يفتح الصلاة القادمة مباشرة، لكن الويدجت الحي الذي يعرض العدّاد ويتحدث خارج التطبيق وهو مغلق يحتاج تطبيق هاتف أصلي (Android/iOS).
            </p>
          </div>
        </div>
      )}

      {editingPrayerKey && (() => {
        const targetPrayer = FARD_PRAYERS.find((p) => p.key === editingPrayerKey);
        if (!targetPrayer) return null;
        const currentSetting = prayerAlerts[editingPrayerKey];
        const previewFullPlaying =
          (isAdhanPlaying || isAdhanLoading) && playingTrackId === currentSetting.muezzin;
        const previewTakbirPlaying =
          (isAdhanPlaying || isAdhanLoading) && playingTrackId === 'short';

        const closeModal = () => {
          stopSelectedAdhan();
          setEditingPrayerKey(null);
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prayer-alert-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={closeModal}
          >
            <div
              className="w-full max-w-sm space-y-4 rounded-[24px] border border-[#B89348]/60 bg-gradient-to-b from-[#0E241B] to-[#0B1913] p-5 text-[#FFFCF5] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-2 border-b border-[#B89348]/25 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span aria-hidden="true" className="text-xl leading-none">
                    {targetPrayer.emoji}
                  </span>
                  <h3
                    id="prayer-alert-modal-title"
                    className="truncate text-sm font-extrabold text-[#FFFCF5] sm:text-base"
                  >
                    إعداد تنبيه صلاة {targetPrayer.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="إغلاق النافذة"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B89348]/35 text-[#DFCFA9] transition hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Alert Mode Options */}
              <div className="space-y-2.5">
                {/* 1. Full Adhan with Muezzin selector */}
                <div
                  className={`rounded-2xl border p-3 transition ${
                    currentSetting.mode === 'full'
                      ? 'border-[#E5C158] bg-[#147A53]/25'
                      : 'border-[#B89348]/25 bg-white/[0.03] hover:border-[#B89348]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      updatePrayerAlertSetting(editingPrayerKey, {
                        ...currentSetting,
                        mode: 'full',
                      })
                    }
                    className="flex w-full items-center justify-between gap-2 text-right cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-[#FFFCF5] sm:text-sm">
                        🔊 أذان كامل
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#C6EAD9]/80">
                        تشغيل الأذان كاملاً بصوت المؤذن الذي تختاره
                      </p>
                    </div>
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        currentSetting.mode === 'full'
                          ? 'border-[#E5C158] bg-[#E5C158]'
                          : 'border-[#B89348]/50'
                      }`}
                    >
                      {currentSetting.mode === 'full' && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#0E241B]" />
                      )}
                    </span>
                  </button>

                  {currentSetting.mode === 'full' && (
                    <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-2.5">
                      <select
                        value={currentSetting.muezzin}
                        onChange={(e) => {
                          stopSelectedAdhan();
                          updatePrayerAlertSetting(editingPrayerKey, {
                            mode: 'full',
                            muezzin: e.target.value as FullMuezzinId,
                          });
                        }}
                        aria-label="اختيار صوت المؤذن"
                        className="flex-1 min-h-[36px] rounded-xl border border-[#B89348]/40 bg-[#08120E] px-2.5 text-xs font-semibold text-[#FFFCF5] outline-none"
                      >
                        {FULL_MUEZZIN_TRACKS.map((track) => (
                          <option key={track.id} value={track.id}>
                            {track.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => toggleSelectedAdhan(currentSetting.muezzin)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#E5C158]/50 bg-[#E5C158]/15 px-3 text-[11px] font-bold text-[#E5C158] transition hover:bg-[#E5C158]/25 cursor-pointer"
                      >
                        {isAdhanLoading && playingTrackId === currentSetting.muezzin ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : previewFullPlaying ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Play className="h-3 w-3 fill-current" />
                        )}
                        <span>{previewFullPlaying ? 'إيقاف' : 'تجربة'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Short Takbir */}
                <div
                  className={`rounded-2xl border p-3 transition ${
                    currentSetting.mode === 'takbir'
                      ? 'border-[#E5C158] bg-[#147A53]/25'
                      : 'border-[#B89348]/25 bg-white/[0.03] hover:border-[#B89348]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updatePrayerAlertSetting(editingPrayerKey, {
                          ...currentSetting,
                          mode: 'takbir',
                        })
                      }
                      className="flex-1 text-right cursor-pointer"
                    >
                      <p className="text-xs font-extrabold text-[#FFFCF5] sm:text-sm">
                        🔊 تكبير مختصر
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#C6EAD9]/80">
                        الله أكبر الله أكبر فقط
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      {currentSetting.mode === 'takbir' && (
                        <button
                          type="button"
                          onClick={() => toggleSelectedAdhan('short')}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#E5C158]/50 bg-[#E5C158]/15 px-2.5 text-[11px] font-bold text-[#E5C158] transition hover:bg-[#E5C158]/25 cursor-pointer"
                        >
                          {isAdhanLoading && playingTrackId === 'short' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : previewTakbirPlaying ? (
                            <Square className="h-2.5 w-2.5 fill-current" />
                          ) : (
                            <Play className="h-2.5 w-2.5 fill-current" />
                          )}
                          <span>{previewTakbirPlaying ? 'إيقاف' : 'تجربة'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updatePrayerAlertSetting(editingPrayerKey, {
                            ...currentSetting,
                            mode: 'takbir',
                          })
                        }
                        aria-label="اختيار تكبير مختصر"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border cursor-pointer ${
                          currentSetting.mode === 'takbir'
                            ? 'border-[#E5C158] bg-[#E5C158]'
                            : 'border-[#B89348]/50'
                        }`}
                      >
                        {currentSetting.mode === 'takbir' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0E241B]" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Silent */}
                <button
                  type="button"
                  onClick={() =>
                    updatePrayerAlertSetting(editingPrayerKey, {
                      ...currentSetting,
                      mode: 'silent',
                    })
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-2xl border p-3 text-right transition cursor-pointer ${
                    currentSetting.mode === 'silent'
                      ? 'border-[#E5C158] bg-[#147A53]/25'
                      : 'border-[#B89348]/25 bg-white/[0.03] hover:border-[#B89348]/50'
                  }`}
                >
                  <div>
                    <p className="text-xs font-extrabold text-[#FFFCF5] sm:text-sm">
                      🔇 صامت
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#C6EAD9]/80">
                      إيقاف صوت التنبيه لهذه الصلاة
                    </p>
                  </div>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      currentSetting.mode === 'silent'
                        ? 'border-[#E5C158] bg-[#E5C158]'
                        : 'border-[#B89348]/50'
                    }`}
                  >
                    {currentSetting.mode === 'silent' && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0E241B]" />
                    )}
                  </span>
                </button>
              </div>

              {adhanTestError && (
                <p role="alert" className="text-center text-[11px] text-rose-300">
                  {adhanTestError}
                </p>
              )}

              <button
                type="button"
                onClick={closeModal}
                className="w-full min-h-[42px] rounded-xl bg-[#147A53] border border-[#E5C158]/60 text-xs font-extrabold text-[#FFFCF5] transition hover:brightness-110 active:scale-[0.98] cursor-pointer"
              >
                حفظ وإغلاق
              </button>
            </div>
          </div>
        );
      })()}

      {activeAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border-2 border-[#d4af37] bg-[#143627] p-4 text-[#FFFCF5] shadow-[0_18px_48px_rgba(0,0,0,0.55)] lg:bottom-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#d4af37]">
                حان الآن وقت الصلاة
              </p>
              <p className="truncate text-base font-extrabold text-[#FFFCF5]">
                {FARD_PRAYERS.find((p) => p.key === activeAlert.key)?.emoji}{' '}
                صلاة {activeAlert.label}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => toggleSelectedAdhan(resolveTrackForPrayer(activeAlert.key) ?? defaultAdhan)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#d4af37] px-3.5 text-xs font-extrabold text-[#143627] transition hover:brightness-105 active:scale-[0.97] cursor-pointer"
              >
                {isAdhanLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isAdhanPlaying ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                <span>{isAdhanPlaying || isAdhanLoading ? 'إيقاف' : 'تشغيل'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopSelectedAdhan();
                  setActiveAlert(null);
                }}
                aria-label="إغلاق تنبيه الصلاة"
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#d4af37]/50 text-[#d4af37] transition hover:bg-[#d4af37]/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] text-center text-[#5C6B63] dark:text-[#8DA399]">
        تُجلب المواقيت الحقيقية مباشرةً من خدمة AlAdhan وفق طريقة الحساب المعتمدة لمدينتك، وتُحفظ تلقائيًا للاستخدام عند انقطاع الإنترنت.
      </p>
    </div>
  );
};
