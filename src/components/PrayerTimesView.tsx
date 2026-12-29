import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MapPin, Navigation, RefreshCw, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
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
  getAdhanTrack,
  getDefaultAdhanType,
  playDefaultAdhanAudio,
  setDefaultAdhanType,
} from '../lib/adhanAudio';
import { syncPrayerWidget } from '../lib/prayerWidget';
import { STORAGE_CHANGED_EVENT } from '../lib/storage';
import { AppSettings } from '../types';

interface Props {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

export const PrayerTimesView: React.FC<Props> = ({ settings, onUpdateSettings }) => {
  const [data, setData] = useState<PrayerTimesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [showWidgetHelp, setShowWidgetHelp] = useState(false);
  const [defaultAdhan, setDefaultAdhan] = useState(() => getDefaultAdhanType());
  const [adhanTestError, setAdhanTestError] = useState<string | null>(null);
  const pushedHelpRef = useRef(false);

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

  const selectedAdhan = getAdhanTrack(defaultAdhan);
  const testSelectedAdhan = async () => {
    const played = await playDefaultAdhanAudio(settings.notifications.adhanVolume);
    setAdhanTestError(
      played ? null : 'تعذر تشغيل ملف الأذان. تحقق من الاتصال أو حمّل التسجيل للعمل دون إنترنت.'
    );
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
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const nextPrayer = useMemo(() => {
    if (!data) return null;
    void tick;
    return getNextPrayer(data.timings);
  }, [data, tick]);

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

  const rows = data
    ? [
        { key: 'Imsak', label: 'الإمساك', time: data.timings.Imsak },
        { key: 'Fajr', label: 'الفجر', time: data.timings.Fajr },
        { key: 'Sunrise', label: 'الشروق', time: data.timings.Sunrise },
        { key: 'Dhuhr', label: 'الظهر', time: data.timings.Dhuhr },
        { key: 'Asr', label: 'العصر', time: data.timings.Asr },
        { key: 'Maghrib', label: 'المغرب', time: data.timings.Maghrib },
        { key: 'Isha', label: 'العشاء', time: data.timings.Isha },
      ]
    : [];

  return (
    <div className="space-y-5">
      {/* Live Countdown Hero */}
      <section className="p-6 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-[#DFCFA9]">
            <MapPin className="w-3.5 h-3.5" />
            <span>{data ? data.cityLabel : settings.cityLabel}</span>
            {data?.isCached && <span>· محفوظ محليًا</span>}
          </div>
          <button
            type="button"
            onClick={loadTimes}
            aria-label="تحديث المواقيت"
            className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="text-center py-2">
          <div className="text-xs text-[#DFCFA9]/90">
            {nextPrayer ? `الوقت المتبقي لصلاة ${nextPrayer.label}` : 'مواقيت الصلاة اليوم'}
          </div>
          <div className="text-4xl sm:text-5xl font-bold tabular-nums mt-1 tracking-tight">
            {nextPrayer ? nextPrayer.formattedCountdown : loading ? '...' : '—'}
          </div>
          {data && (
            <div className="text-xs text-[#F7F2E7]/80 mt-2">
              {data.weekdayAr} · {data.hijriDate} · {data.gregorianDate}
            </div>
          )}
        </div>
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

      {/* Location & Method Controls */}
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

      {/* Times Table */}
      {loading && !data ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
        </div>
      ) : error && !data ? (
        <div className="p-6 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] text-center space-y-3">
          <p className="text-sm font-semibold">{error}</p>
          <button
            type="button"
            onClick={loadTimes}
            className="px-4 min-h-[40px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : (
        <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
          {rows.map((r) => {
            const isNext = nextPrayer?.key === r.key;
            return (
              <div
                key={r.key}
                className={`flex items-center justify-between px-5 py-4 ${
                  isNext ? 'bg-[#0E3B2E]/8 dark:bg-[#175943]/30' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                    {r.label}
                  </span>
                  {isNext && (
                    <span className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                      · القادمة
                    </span>
                  )}
                </div>
                <span className="text-base font-bold tabular-nums text-[#1B2B25] dark:text-[#DFCFA9]">
                  {formatTime12h(r.time)}
                </span>
              </div>
            );
          })}
        </section>
      )}

      <p className="text-[11px] text-center text-[#5C6B63] dark:text-[#8DA399]">
        تُجلب المواقيت الحقيقية مباشرةً من خدمة AlAdhan وفق طريقة الحساب المعتمدة لمدينتك، وتُحفظ تلقائيًا للاستخدام عند انقطاع الإنترنت.
      </p>
    </div>
  );
};
