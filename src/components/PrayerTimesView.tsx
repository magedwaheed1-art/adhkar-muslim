import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  MapPin,
  Menu,
  Navigation,
  RefreshCw,
  Smartphone,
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
  getDefaultAdhanType,
  playDefaultAdhanAudioWithTone,
  setDefaultAdhanType,
} from '../lib/adhanAudio';
import { syncPrayerWidget } from '../lib/prayerWidget';
import { STORAGE_CHANGED_EVENT } from '../lib/storage';
import { AppSettings } from '../types';

interface Props {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

type FardPrayerKey = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

const FARD_PRAYERS: { key: FardPrayerKey; label: string; iqamahOffset: number }[] = [
  { key: 'Fajr', label: 'الصبح', iqamahOffset: 30 },
  { key: 'Dhuhr', label: 'الظهر', iqamahOffset: 15 },
  { key: 'Asr', label: 'العصر', iqamahOffset: 10 },
  { key: 'Maghrib', label: 'المغرب', iqamahOffset: 10 },
  { key: 'Isha', label: 'العشاء', iqamahOffset: 15 },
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
  const [defaultAdhan, setDefaultAdhan] = useState(() => getDefaultAdhanType());
  const [adhanTestError, setAdhanTestError] = useState<string | null>(null);
  const pushedHelpRef = useRef(false);
  const controlsRef = useRef<HTMLDivElement | null>(null);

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
      if (key === DEFAULT_ADHAN_STORAGE_KEY) setDefaultAdhan(getDefaultAdhanType());
    };
    window.addEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
    return () => window.removeEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
  }, []);

  const testSelectedAdhan = async () => {
    const played = await playDefaultAdhanAudioWithTone(settings.notifications.adhanVolume);
    setAdhanTestError(played ? null : 'تعذر تشغيل الصوت على هذا الجهاز.');
  };

  const selectDefaultAdhan = (type: 'full' | 'short') => {
    setDefaultAdhan(type);
    setDefaultAdhanType(type);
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

  const nextPrayer = useMemo(() => {
    if (!data) return null;
    void now;
    return getNextPrayer(data.timings);
  }, [data, now]);

  // Active card among the 5 fard prayers (if Sunrise is next, highlight Dhuhr)
  const activeFardKey: FardPrayerKey = useMemo(() => {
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
  }, [nextPrayer]);

  const liveHours = String(now.getHours()).padStart(2, '0');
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
  const sunriseTime = data ? cleanTime24(data.timings.Sunrise) : '--:--';
  const jumuahTime = data ? cleanTime24(data.timings.Dhuhr) : '--:--';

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

                {/* Live Digital Clock */}
                <div
                  dir="ltr"
                  className="relative z-10 flex items-baseline justify-center px-4 pt-7 pb-3 font-mono font-extrabold tracking-tight tabular-nums select-none sm:pt-8 sm:pb-4"
                >
                  <span className="text-[46px] leading-none text-[#FFFFFF] sm:text-[58px] lg:text-[64px]">
                    {liveHours}:{liveMinutes}
                  </span>
                  <span className="text-[40px] leading-none text-[#C6EAD9]/85 sm:text-[52px] lg:text-[58px]">
                    :{liveSeconds}
                  </span>
                </div>

                {/* Dark Countdown Bar Underneath */}
                <div className="relative z-10 mx-auto flex w-[calc(100%-16px)] items-center justify-between gap-2 rounded-b-xl border-x border-b border-[#B89348]/70 bg-[#08120E] px-3 py-2 shadow-inner sm:px-5">
                  <MinaretLanternIcon className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
                  <p className="truncate text-center text-sm font-extrabold text-[#FFFFFF] sm:text-lg" dir="rtl">
                    {nextPrayer ? (
                      <>
                        <span>أذان {nextPrayer.label} بعد </span>
                        <span dir="ltr" className="inline-block font-mono tabular-nums text-[#E5F7EE]">
                          {countdownShort}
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
              <span className="text-sm font-bold text-[#E9F1EC] sm:text-lg">الشروق</span>
              <span
                dir="ltr"
                className="mt-1 font-mono text-2xl font-extrabold text-[#FFFFFF] tabular-nums sm:text-3xl lg:text-4xl"
              >
                {sunriseTime}
              </span>
            </div>

            {/* Left Side of Dome (RTL last): Jumu'ah */}
            <div className="sm:order-3 flex flex-col items-center justify-center rounded-2xl border border-[#B89348]/20 bg-white/[0.03] px-3 py-3 text-center sm:border-0 sm:bg-transparent sm:p-2">
              <span className="text-sm font-bold text-[#E9F1EC] sm:text-lg">الجمعة</span>
              <span
                dir="ltr"
                className="mt-1 font-mono text-2xl font-extrabold text-[#FFFFFF] tabular-nums sm:text-3xl lg:text-4xl"
              >
                {jumuahTime}
              </span>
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
                const adhanTime = data ? cleanTime24(data.timings[prayer.key]) : '--:--';
                const iqamahTime = data
                  ? addMinutesToTime24(adhanTime, prayer.iqamahOffset)
                  : '--:--';

                return (
                  <div
                    key={prayer.key}
                    className={`flex flex-col items-stretch ${
                      index === FARD_PRAYERS.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                    }`}
                  >
                    {/* Iqamah offset above frame */}
                    <div
                      dir="ltr"
                      className="mb-1 text-left text-xs font-extrabold tracking-wide text-[#F5F5EF]/90 tabular-nums px-1.5 sm:text-sm"
                    >
                      +{prayer.iqamahOffset}
                    </div>

                    {/* Mihrab/Arch Frame Card */}
                    <div className="relative flex min-h-[146px] flex-col items-center justify-center px-3 py-5 text-center sm:min-h-[162px] sm:py-6">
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

                      <div className="relative z-10 flex flex-col items-center gap-1.5">
                        <span
                          className={`text-base font-extrabold sm:text-lg ${
                            isActive ? 'text-[#FFFFFF]' : 'text-[#E9EFEA]'
                          }`}
                        >
                          {prayer.label}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono text-2xl font-extrabold leading-tight text-[#FFFFFF] tabular-nums sm:text-[26px]"
                        >
                          {adhanTime}
                        </span>
                        <span
                          dir="ltr"
                          className={`font-mono text-xl font-bold leading-tight tabular-nums sm:text-[23px] ${
                            isActive ? 'text-[#E8F9F0]' : 'text-[#D6E0DA]'
                          }`}
                        >
                          {iqamahTime}
                        </span>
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
                <select
                  value={defaultAdhan}
                  onChange={(event) =>
                    selectDefaultAdhan(event.target.value === 'short' ? 'short' : 'full')
                  }
                  aria-label="اختيار صوت الأذان للإشعارات"
                  className="mt-1 max-w-full rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] bg-transparent px-2 py-1 text-[11px] text-[#5C6B63] dark:text-[#DFCFA9]"
                >
                  <option value="full">أذان الشيخ عبد الباسط عبد الصمد</option>
                  <option value="short">أذان مختصر (الله أكبر الله أكبر فقط)</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void testSelectedAdhan()}
                className="px-2.5 min-h-[32px] rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
              >
                تجربة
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

      <p className="text-[11px] text-center text-[#5C6B63] dark:text-[#8DA399]">
        تُجلب المواقيت الحقيقية مباشرةً من خدمة AlAdhan وفق طريقة الحساب المعتمدة لمدينتك، وتُحفظ تلقائيًا للاستخدام عند انقطاع الإنترنت.
      </p>
    </div>
  );
};
