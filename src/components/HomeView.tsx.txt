import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  CircleHelp,
  Info,
  MapPin,
  Moon,
  Plus,
  RotateCcw,
  Share2,
  Sun,
  Wind,
  X,
  type LucideIcon,
} from 'lucide-react';
import dailyAyahs from '../data/dailyAyahs.json';
import dailyContent from '../data/dailyHomeContent.json';
import duasRaw from '../data/duas.json';
import hadithsRaw from '../data/hadiths.json';
import asmaRaw from '../data/asmaUlHusna.json';
import {
  getEmptyTrackerEntry,
  getInitialTasbihState,
  getTodayKey,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { formatTime12h, getNextPrayer, fetchPrayerTimes, PrayerTimesData } from '../lib/prayer';
import { shareIslamicText } from '../lib/share';
import { AppRoute, AppSettings, DailyTrackerEntry, DuaItem, HadithItem, TasbihState } from '../types';
import { DailyStoriesStrip } from './DailyStoriesStrip';

interface Props {
  settings: AppSettings;
  lastPage: number;
  onNavigate: (route: AppRoute, options?: { page?: number; surah?: number; adhkarCat?: number }) => void;
  onEnableNotifications: () => Promise<boolean>;
}

type PrayerKey = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
type PrayerTrackerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

const PRAYERS: { key: PrayerKey; label: string; trackerKey?: PrayerTrackerKey }[] = [
  { key: 'Fajr', label: 'الفجر', trackerKey: 'fajr' },
  { key: 'Sunrise', label: 'الشروق' },
  { key: 'Dhuhr', label: 'الظهر', trackerKey: 'dhuhr' },
  { key: 'Asr', label: 'العصر', trackerKey: 'asr' },
  { key: 'Maghrib', label: 'المغرب', trackerKey: 'maghrib' },
  { key: 'Isha', label: 'العشاء', trackerKey: 'isha' },
];

const duas = duasRaw as DuaItem[];
const hadiths = hadithsRaw as HadithItem[];
const asma = asmaRaw as { number: number; name: string; meaning: string }[];

function getDayIndex(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

function getPrayerTimeInMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function getMidnightTime(data: PrayerTimesData): string {
  const maghrib = getPrayerTimeInMinutes(data.timings.Maghrib);
  const fajr = getPrayerTimeInMinutes(data.timings.Fajr) + 1440;
  const midnight = Math.floor((maghrib + fajr) / 2) % 1440;
  return `${String(Math.floor(midnight / 60)).padStart(2, '0')}:${String(midnight % 60).padStart(2, '0')}`;
}

function getLastPrayer(data: PrayerTimesData, now: Date) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const passed = PRAYERS.filter(
    ({ key, trackerKey }) => trackerKey && getPrayerTimeInMinutes(data.timings[key]) <= nowMinutes
  );
  return passed.at(-1) ?? PRAYERS[PRAYERS.length - 1];
}

const HOME_KAABA_LAT = 21.4225;
const HOME_KAABA_LNG = 39.8262;
const HOME_CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Cairo: { lat: 30.0444, lng: 31.2357 },
  Alexandria: { lat: 31.2001, lng: 29.9187 },
  Makkah: { lat: 21.4225, lng: 39.8262 },
  Madinah: { lat: 24.4672, lng: 39.6112 },
  Riyadh: { lat: 24.7136, lng: 46.6753 },
  Jeddah: { lat: 21.4858, lng: 39.1925 },
  Dubai: { lat: 25.2048, lng: 55.2708 },
  'Abu Dhabi': { lat: 24.4539, lng: 54.3773 },
  Doha: { lat: 25.2854, lng: 51.531 },
  'Kuwait City': { lat: 29.3759, lng: 47.9774 },
  Amman: { lat: 31.9454, lng: 35.9284 },
  Jerusalem: { lat: 31.7683, lng: 35.2137 },
  Baghdad: { lat: 33.3152, lng: 44.3661 },
  Beirut: { lat: 33.8938, lng: 35.5018 },
  Damascus: { lat: 33.5138, lng: 36.2765 },
  Rabat: { lat: 34.0209, lng: -6.8416 },
  Algiers: { lat: 36.7538, lng: 3.0588 },
  Tunis: { lat: 36.8065, lng: 10.1815 },
  Khartoum: { lat: 15.5007, lng: 32.5599 },
  Istanbul: { lat: 41.0082, lng: 28.9784 },
  London: { lat: 51.5072, lng: -0.1276 },
  Paris: { lat: 48.8566, lng: 2.3522 },
  Berlin: { lat: 52.52, lng: 13.405 },
  'New York': { lat: 40.7128, lng: -74.006 },
};

function calcHomeQiblaBearing(lat: number, lng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat);
  const phi2 = toRad(HOME_KAABA_LAT);
  const dLambda = toRad(HOME_KAABA_LNG - lng);
  const y = Math.sin(dLambda);
  const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function getDateParts(date: Date, locale: string) {
  const parts = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(date);
  return {
    day: parts.find((p) => p.type === 'day')?.value ?? '',
    month: parts.find((p) => p.type === 'month')?.value ?? '',
    year: parts.find((p) => p.type === 'year')?.value ?? '',
  };
}

function getQiblaQuadrant(angle: number): { startLabel: string; endLabel: string; percent: number } {
  const normalized = ((angle % 360) + 360) % 360;
  if (normalized < 90) return { startLabel: 'N', endLabel: 'E', percent: (normalized / 90) * 100 };
  if (normalized < 180) return { startLabel: 'E', endLabel: 'S', percent: ((normalized - 90) / 90) * 100 };
  if (normalized < 270) return { startLabel: 'S', endLabel: 'W', percent: ((normalized - 180) / 90) * 100 };
  return { startLabel: 'W', endLabel: 'N', percent: ((normalized - 270) / 90) * 100 };
}

function CardHeading({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
        <Icon className="h-4.5 w-4.5" />
      </span>
      <h2 className="text-base font-bold text-[#F5F5EF]">{children}</h2>
    </div>
  );
}

export const HomeView: React.FC<Props> = ({ settings, onNavigate }) => {
  const [now, setNow] = useState(() => new Date());
  const [tick, setTick] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [questionOffset, setQuestionOffset] = useState(0);
  const [factAnswer, setFactAnswer] = useState<boolean | null>(null);
  const [breathing, setBreathing] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimesData | null>(null);
  const [prayerError, setPrayerError] = useState<string | null>(null);
  const todayKey = getTodayKey();

  useEffect(() => {
    const minuteTimer = window.setInterval(() => setNow(new Date()), 60_000);
    const secondTimer = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => {
      window.clearInterval(minuteTimer);
      window.clearInterval(secondTimer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPrayerError(null);
    void fetchPrayerTimes(settings)
      .then((data) => {
        if (!cancelled) setPrayerTimes(data);
      })
      .catch(() => {
        if (!cancelled) setPrayerError('تعذر تحميل مواقيت الصلاة. تحقق من إعدادات الموقع أو الاتصال.');
      });
    return () => {
      cancelled = true;
    };
  }, [settings.city, settings.country, settings.calculationMethod, settings.useGps, settings.coords]);

  useEffect(() => {
    setSelectedAnswer(null);
    setFactAnswer(null);
    setQuestionOffset(0);
  }, [todayKey]);

  const [tracker, setTracker] = useState<Record<string, DailyTrackerEntry>>(() =>
    readStorage<Record<string, DailyTrackerEntry>>(STORAGE_KEYS.tracker, {})
  );
  const entry = tracker[todayKey] ?? getEmptyTrackerEntry(todayKey);

  const [tasbih, setTasbih] = useState<TasbihState>(() => getInitialTasbihState());
  const [tasbihScale, setTasbihScale] = useState(1);

  const updateTracker = (partial: Partial<DailyTrackerEntry>) => {
    const nextEntry = { ...entry, ...partial, date: todayKey };
    const next = { ...tracker, [todayKey]: nextEntry };
    setTracker(next);
    writeStorage(STORAGE_KEYS.tracker, next);
  };

  const saveTasbih = (next: TasbihState) => {
    setTasbih(next);
    writeStorage(STORAGE_KEYS.tasbih, next);
  };

  const incrementTasbih = () => {
    saveTasbih({
      ...tasbih,
      currentCount: tasbih.currentCount + 1,
      totalLifetime: tasbih.totalLifetime + 1,
      todayCount: tasbih.todayDate === todayKey ? tasbih.todayCount + 1 : 1,
      todayDate: todayKey,
    });
  };

  const tasks = [
    { key: 'morningAdhkar', label: 'أذكار الصباح', done: entry.morningAdhkar, route: 'adhkar', category: 1001 },
    { key: 'eveningAdhkar', label: 'أذكار المساء', done: entry.eveningAdhkar, route: 'adhkar', category: 1002 },
    { key: 'sleepAdhkar', label: 'أذكار النوم', done: entry.sleepAdhkar, route: 'adhkar', category: 1003 },
    { key: 'tasbihDone', label: 'السبحة الرقمية', done: entry.tasbihDone, route: 'tasbih', category: 0 },
  ] as const;
  const completedTasks = tasks.filter((task) => task.done).length;
  const completion = Math.round((completedTasks / tasks.length) * 100);
  const isMorning = now.getHours() >= 4 && now.getHours() < 12;
  const dayIndex = useMemo(() => getDayIndex(now), [now]);
  const questionIndex =
    (dayIndex + dailyContent.questions.length - questionOffset) % dailyContent.questions.length;
  const question = dailyContent.questions[questionIndex];
  const fact = dailyContent.facts[dayIndex % dailyContent.facts.length];
  const story = dailyContent.stories[dayIndex % dailyContent.stories.length];
  const ayah = dailyAyahs[dayIndex % dailyAyahs.length];
  const hadith = hadiths[dayIndex % hadiths.length];
  const dua = duas[dayIndex % duas.length];
  const nameOfAllah = asma[dayIndex % asma.length];
  const nextPrayer = prayerTimes ? getNextPrayer(prayerTimes.timings) : null;
  void tick;

  const weekday = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now);
  const hijriParts = useMemo(() => getDateParts(now, 'ar-EG-u-ca-islamic-umalqura-nu-latn'), [now]);
  const gregorianParts = useMemo(() => getDateParts(now, 'ar-EG-u-nu-latn'), [now]);
  const qiblaCoords = useMemo(
    () => settings.coords ?? HOME_CITY_COORDS[settings.city] ?? HOME_CITY_COORDS.Cairo,
    [settings.coords, settings.city]
  );
  const qiblaAngle = useMemo(
    () => Math.round(calcHomeQiblaBearing(qiblaCoords.lat, qiblaCoords.lng)),
    [qiblaCoords.lat, qiblaCoords.lng]
  );
  const qiblaQuadrant = useMemo(() => getQiblaQuadrant(qiblaAngle), [qiblaAngle]);
  const lastPrayer = prayerTimes ? getLastPrayer(prayerTimes, now) : null;
  const lastPrayerTrackerKey = lastPrayer?.trackerKey;
  const lastPrayerStatus = lastPrayerTrackerKey ? entry[lastPrayerTrackerKey] : undefined;

  const openTask = (task: (typeof tasks)[number]) => {
    if (task.route === 'adhkar') onNavigate('adhkar', { adhkarCat: task.category });
    else onNavigate(task.route as AppRoute);
  };

  const shareCard = async (title: string, text: string) => {
    const result = await shareIslamicText(title, text);
    setShareMessage(result === 'failed' ? 'تعذرت المشاركة أو النسخ.' : result === 'copied' ? 'تم نسخ المحتوى للمشاركة.' : 'تم فتح المشاركة.');
    window.setTimeout(() => setShareMessage(''), 2600);
  };

  const dailyContentCards = [
    {
      id: 'ayah',
      title: 'آية اليوم',
      text: `﴿${ayah.text}﴾`,
      reference: `${ayah.surah} · الآية ${toArabicDigits(ayah.ayahNumber)}`,
      badge: ayah.surah,
      className: 'font-quran text-xl leading-[2.1]',
    },
    {
      id: 'hadith',
      title: 'حديث اليوم',
      text: hadith.text.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ''),
      reference: hadith.text.includes('رَوَاهُ مُسْلِم') ? 'رواه مسلم' : hadith.source,
      className: 'font-quran text-base leading-[2]',
    },
    {
      id: 'dua',
      title: 'دعاء اليوم',
      text: dua.text.replace(/[()«»]/g, ''),
      reference: dua.reference,
      className: 'font-quran text-lg leading-[2]',
    },
  ];

  return (
    <div className="space-y-4 text-[#F2F5F1]">
      {shareMessage && (
        <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-300/20 bg-[#12382B] px-4 py-2 text-xs font-semibold text-emerald-100 shadow-xl">
          {shareMessage}
        </div>
      )}

      {/* 1. Daily Stories Strip directly under header */}
      <DailyStoriesStrip />

      {/* 2. Compact Two-Column Dashboard Card (#1A3326) */}
      <section
        aria-label="التاريخ واتجاه القبلة ومتابعة الصلاة"
        className="rounded-[28px] border border-white/[0.06] bg-[#1A3326] p-3.5 text-[#D9F2E4] shadow-[0_14px_38px_rgba(15,29,22,0.28)] sm:p-5"
      >
        <div className="grid grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] items-stretch gap-3 sm:gap-5">
          {/* Right Half (RTL): Darker Date Card (#0F1D16) */}
          <div className="flex flex-col items-center justify-center rounded-[22px] bg-[#0F1D16] px-3 py-4 text-center sm:px-5 sm:py-5">
            <p className="font-['Aref_Ruqaa',serif] text-[30px] font-bold leading-tight text-[#D9F2E4] sm:text-[42px]">
              {weekday}
            </p>
            <div className="my-3 h-px w-full bg-white/15 sm:my-3.5" />
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-stretch gap-1.5 text-center sm:gap-3">
              {/* Hijri Column (Right in RTL) */}
              <div className="flex min-w-0 flex-col items-center justify-between gap-1.5">
                <p className="truncate text-xs font-medium text-[#D9F2E4]/95 sm:text-sm">
                  {hijriParts.month}
                </p>
                <p className="text-xl font-extrabold leading-none text-[#D9F2E4] tabular-nums sm:text-2xl">
                  {hijriParts.day}
                </p>
                <p className="text-sm font-medium leading-none text-[#D9F2E4]/90 tabular-nums sm:text-base">
                  {hijriParts.year}
                </p>
              </div>
              <div className="w-px bg-white/15" aria-hidden="true" />
              {/* Gregorian Column (Left in RTL) */}
              <div className="flex min-w-0 flex-col items-center justify-between gap-1.5">
                <p className="truncate text-xs font-medium text-[#D9F2E4]/95 sm:text-sm">
                  {gregorianParts.month}
                </p>
                <p className="text-xl font-extrabold leading-none text-[#D9F2E4] tabular-nums sm:text-2xl">
                  {gregorianParts.day}
                </p>
                <p className="text-sm font-medium leading-none text-[#D9F2E4]/90 tabular-nums sm:text-base">
                  {gregorianParts.year}
                </p>
              </div>
            </div>
          </div>

          {/* Left Half (RTL): Qibla Compass Bar (Top) + Prayer Tracking (Bottom) */}
          <div className="flex min-w-0 flex-col justify-between gap-3 py-1 sm:gap-4">
            {/* Top: Simplified Horizontal Qibla Compass Arc */}
            <button
              type="button"
              onClick={() => onNavigate('qibla')}
              aria-label={`اتجاه القبلة ${qiblaAngle} درجة — افتح البوصلة`}
              className="group relative flex w-full flex-col pt-3 pb-0.5 text-center transition hover:opacity-90"
              dir="ltr"
            >
              <div className="relative h-8 w-full">
                {/* Curved horizon arc with ticks */}
                <svg
                  viewBox="0 0 200 28"
                  preserveAspectRatio="none"
                  className="h-full w-full overflow-visible"
                  aria-hidden="true"
                >
                  <path
                    d="M 6 20 Q 100 10 194 20"
                    fill="none"
                    stroke="rgba(217,242,228,0.28)"
                    strokeWidth="1.2"
                  />
                  <line x1="6" y1="20" x2="6" y2="8" stroke="rgba(217,242,228,0.38)" strokeWidth="1.2" />
                  <line x1="53" y1="16" x2="53" y2="8" stroke="rgba(217,242,228,0.32)" strokeWidth="1.1" />
                  <line x1="100" y1="15" x2="100" y2="6" stroke="rgba(217,242,228,0.38)" strokeWidth="1.2" />
                  <line x1="147" y1="16" x2="147" y2="8" stroke="rgba(217,242,228,0.32)" strokeWidth="1.1" />
                  <line x1="194" y1="20" x2="194" y2="8" stroke="rgba(217,242,228,0.38)" strokeWidth="1.2" />
                </svg>

                {/* Kaaba Marker + Orange/Gold Needle */}
                <div
                  className="pointer-events-none absolute -top-3 flex -translate-x-1/2 flex-col items-center transition-all duration-500 group-hover:scale-105"
                  style={{ left: `${Math.max(12, Math.min(88, qiblaQuadrant.percent))}%` }}
                >
                  <svg
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                  >
                    <path d="M4 7.2L12 3.5L20 7.2V16.8L12 20.5L4 16.8V7.2Z" fill="#E8F5EE" />
                    <path d="M4 10.2L12 13.8L20 10.2" stroke="#1A3326" strokeWidth="2.1" />
                    <path d="M12 13.8V20.5" stroke="#1A3326" strokeOpacity="0.35" strokeWidth="1.1" />
                    <rect x="6.5" y="12.2" width="2.5" height="3.2" rx="0.4" fill="#1A3326" />
                  </svg>
                  <span className="-mt-0.5 h-8 w-[3px] rounded-full bg-[#F26522] shadow-[0_0_8px_rgba(242,101,34,0.6)]" />
                </div>
              </div>

              <div className="mt-1 flex items-center justify-between px-1 text-[11px] font-bold tracking-wide text-[#D9F2E4]/90 sm:text-xs">
                <span>{qiblaQuadrant.startLabel}</span>
                <span>{qiblaQuadrant.endLabel}</span>
              </div>
            </button>

            {/* Bottom: Prayer Tracking Question + Two Wide Pill Buttons */}
            <div className="flex flex-col justify-end gap-3 sm:gap-3.5">
              <p className="text-right text-[18px] font-bold leading-[1.35] text-[#D9F2E4] sm:text-[22px]">
                {lastPrayer ? `هل صليت ${lastPrayer.label}` : 'هل صليت الصلاة'}
                <br />
                في وقتها؟
              </p>

              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {/* Right button in RTL: Green check */}
                <button
                  type="button"
                  aria-label="نعم، صليت في وقتها"
                  aria-pressed={lastPrayerStatus === true}
                  disabled={!lastPrayerTrackerKey}
                  onClick={() => {
                    if (lastPrayerTrackerKey) {
                      updateTracker({ [lastPrayerTrackerKey]: true });
                    }
                  }}
                  className={`flex h-11 w-full items-center justify-center rounded-full border bg-[#121A16] transition active:scale-[0.97] disabled:opacity-50 sm:h-12 ${
                    lastPrayerStatus === true
                      ? 'border-[#4ADE80]/70 ring-1 ring-[#4ADE80]/40'
                      : 'border-white/[0.06] hover:border-[#4ADE80]/40'
                  }`}
                >
                  <Check className="h-5 w-5 stroke-[2.8] text-[#4ADE80]" />
                </button>

                {/* Left button in RTL: Red cross */}
                <button
                  type="button"
                  aria-label="لم أصلّ في وقتها"
                  aria-pressed={lastPrayerStatus === false}
                  disabled={!lastPrayerTrackerKey}
                  onClick={() => {
                    if (lastPrayerTrackerKey) {
                      updateTracker({ [lastPrayerTrackerKey]: false });
                    }
                  }}
                  className={`flex h-11 w-full items-center justify-center rounded-full border bg-[#121A16] transition active:scale-[0.97] disabled:opacity-50 sm:h-12 ${
                    lastPrayerStatus === false
                      ? 'border-[#EF4444]/70 ring-1 ring-[#EF4444]/40'
                      : 'border-white/[0.06] hover:border-[#EF4444]/40'
                  }`}
                >
                  <X className="h-5 w-5 stroke-[2.8] text-[#EF4444]" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-[26px] border border-emerald-300/15 bg-gradient-to-br from-[#13392A] to-[#10271E] p-4 shadow-[0_16px_42px_rgba(0,0,0,.18)] sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-200/10 text-emerald-200">
              {isMorning ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#F5F5EF]">{isMorning ? 'صباح الخير' : 'مساء الخير'}</h2>
              <p className="mt-0.5 text-xs text-[#A7BCAD]">يومي، أنجزت {toArabicDigits(completedTasks)} من ٤</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => onNavigate('tracker')} className="min-h-9 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-bold text-[#E8EEE8] hover:bg-white/10">تعديل</button>
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-emerald-200/20 border-t-emerald-300 text-[11px] font-bold text-emerald-100" aria-label={`الإنجاز ${completion}%`}>
              {toArabicDigits(completion)}%
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {tasks.slice(0, 3).map((task, index) => {
            const primary = index === 0;
            const done = task.done;
            return (
              <article key={task.key} className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${primary ? 'border-emerald-300/15 bg-[#0D241A]' : 'border-white/[.06] bg-white/[.025]'}`}>
                <button type="button" onClick={() => openTask(task)} className="min-w-0 flex-1 text-right">
                  <span className="block text-sm font-bold text-[#F1F4EF]">{task.label}</span>
                  <span className="mt-1 block text-[10px] text-[#9BAFA3]">{done ? '٨ من ٨ · تم الإنجاز' : '٠ من ٨ · أذكار يومية'}</span>
                  <span className="mt-2 block h-1.5 max-w-48 overflow-hidden rounded-full bg-white/10">
                    <span className={`block h-full rounded-full transition-all ${done ? 'w-full bg-emerald-300' : 'w-0 bg-emerald-300'}`} />
                  </span>
                </button>
                {primary ? (
                  <button type="button" onClick={() => openTask(task)} className="min-h-10 shrink-0 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-[#10251D] transition hover:bg-emerald-200">ابدأ الآن</button>
                ) : (
                  <button type="button" onClick={() => openTask(task)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-[#9BAFA3] hover:bg-white/5" aria-label={`افتح ${task.label}`}>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}
              </article>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[.08] pt-3">
          <button type="button" onClick={() => onNavigate('tracker')} className="text-xs font-bold text-emerald-200">عرض كل مهام اليوم (٤)</button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setTasbihScale((value) => Math.max(.75, value - .1))} className="h-8 w-8 rounded-lg border border-white/10 text-xs text-[#C2D2C8]" aria-label="تصغير عداد التسبيح">A−</button>
            <button type="button" onClick={() => setTasbihScale((value) => Math.min(1.25, value + .1))} className="h-8 w-8 rounded-lg border border-white/10 text-xs text-[#C2D2C8]" aria-label="تكبير عداد التسبيح">A+</button>
            <button type="button" onClick={() => onNavigate('tasbih')} className="text-[10px] font-semibold text-emerald-200">السبحة</button>
            <button type="button" onClick={incrementTasbih} className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-emerald-200/15 bg-emerald-200/[.08] px-3 text-xs font-bold text-emerald-100" style={{ transform: `scale(${tasbihScale})` }}>
              <Plus className="h-3.5 w-3.5" />
              {toArabicDigits(tasbih.currentCount)}
            </button>
            <button type="button" onClick={() => saveTasbih({ ...tasbih, currentCount: 0 })} className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#C2D2C8]" aria-label="تصفير عداد التسبيح">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-[26px] border border-white/10 bg-[#10251D] p-4 shadow-[0_14px_40px_rgba(0,0,0,.14)] sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#F5F5EF]">أوقات الصلاة</h2>
            <button type="button" onClick={() => onNavigate('prayer')} className="mt-1 flex items-center gap-1 text-[11px] text-[#95A99D]">
              <MapPin className="h-3 w-3 text-emerald-300" />
              {settings.useGps ? 'موقعك الحالي' : settings.cityLabel}
            </button>
          </div>
          <button type="button" onClick={() => onNavigate('prayer')} className="text-[11px] font-semibold text-emerald-200">عرض التفاصيل <ChevronLeft className="inline h-3.5 w-3.5" /></button>
        </div>
        {nextPrayer && prayerTimes ? (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-[#BFEBD0] px-4 py-3 text-[#103A29]">
            <div>
              <p className="text-xs font-bold">تبقى على {nextPrayer.label}</p>
              <p className="mt-1 text-[10px] opacity-75">الصلاة القادمة · {weekday}</p>
            </div>
            <div className="font-mono text-xl font-bold tabular-nums" dir="ltr">{nextPrayer.formattedCountdown}</div>
          </div>
        ) : prayerError ? (
          <p role="alert" className="mb-3 rounded-xl border border-rose-300/15 bg-rose-400/5 px-3 py-2 text-xs text-rose-200">{prayerError}</p>
        ) : (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-3 text-xs text-[#A7BCAD]"><AlarmClock className="h-4 w-4" /> جارٍ تحميل المواقيت...</div>
        )}
        {prayerTimes && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {PRAYERS.map(({ key, label }) => {
              const isNext = nextPrayer?.key === key;
              return (
                <div key={key} className={`rounded-xl border px-2 py-2.5 text-center ${isNext ? 'border-emerald-200/30 bg-emerald-300/10' : 'border-white/[.07] bg-white/[.025]'}`}>
                  <p className={`text-[10px] ${isNext ? 'text-emerald-200' : 'text-[#95A99D]'}`}>{label}</p>
                  <p className="mt-1 text-xs font-bold text-[#EEF2ED]" dir="ltr">{formatTime12h(prayerTimes.timings[key])}</p>
                </div>
              );
            })}
            <div className="rounded-xl border border-white/[.07] bg-white/[.025] px-2 py-2.5 text-center">
              <p className="text-[10px] text-[#95A99D]">منتصف الليل</p>
              <p className="mt-1 text-xs font-bold text-[#EEF2ED]" dir="ltr">{formatTime12h(getMidnightTime(prayerTimes))}</p>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-[26px] border border-white/10 bg-[#10251D] p-4 sm:p-5">
        <CardHeading icon={Wind}>سكينة</CardHeading>
        <button type="button" onClick={() => setBreathing(true)} className="group flex w-full items-center justify-between gap-3 overflow-hidden rounded-2xl border border-emerald-200/15 bg-[radial-gradient(ellipse_at_85%_50%,rgba(75,163,113,.18),transparent_45%),#0C1D17] p-4 text-right transition hover:border-emerald-200/30">
          <span>
            <span className="block font-bold text-[#F0F4EF]">تنفّس مع الذِّكر</span>
            <span className="mt-1 block text-xs text-[#A7BCAD]">ألا بذكر الله تطمئن القلوب</span>
          </span>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-emerald-200/20 bg-emerald-200/10 text-emerald-200 transition group-hover:scale-105">
            <Wind className="h-5 w-5" />
          </span>
        </button>
      </section>

      <section className="space-y-3">
        {dailyContentCards.map((card) => (
          <article key={card.id} className="rounded-[24px] border border-white/10 bg-[#10251D] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-emerald-200">{card.title}</h2>
              <button type="button" onClick={() => void shareCard(card.title, `${card.text}\n${card.reference}`)} className="flex min-h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[11px] text-[#B9C9BE] hover:bg-white/5">
                <Share2 className="h-3.5 w-3.5" /> شارك
              </button>
            </div>
            <p className={`${card.className} text-[#F1F2EA]`}>{card.text}</p>
            {card.badge && <span className="mt-3 inline-flex rounded-full border border-emerald-200/20 bg-emerald-300/10 px-3 py-1 text-[10px] font-bold text-emerald-200">{card.badge}</span>}
            <p className="mt-3 text-[10px] text-[#91A79A]">{card.reference}</p>
          </article>
        ))}

        <article className="relative overflow-hidden rounded-[24px] border border-emerald-200/15 bg-gradient-to-br from-[#142F23] to-[#10251D] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-emerald-200">أسماء الله الحسنى</h2>
            <span className="rounded-full border border-emerald-200/20 bg-emerald-300/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-100">اسم اليوم</span>
          </div>
          <p className="font-quran text-3xl font-bold text-emerald-200">{nameOfAllah.name}</p>
          <p className="mt-2 text-xs leading-6 text-[#B8C8BD]">{nameOfAllah.meaning}</p>
        </article>

        <article className="rounded-[24px] border border-white/10 bg-[#10251D] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#F1F4EF]">سؤال اليوم</h2>
              <Info className="h-4 w-4 text-[#96AA9D]" aria-label="اختر إجابة واحدة" />
            </div>
            <span className="text-[10px] text-[#8EA497]">اختر الإجابة الصحيحة</span>
          </div>
          <p className="text-sm font-semibold leading-7 text-[#E7ECE7]">{question.question}</p>
          <div className="mt-3 grid gap-2">
            {question.options.map((option, index) => {
              const answered = selectedAnswer !== null;
              const correct = answered && index === question.answer;
              const wrong = answered && index === selectedAnswer && index !== question.answer;
              return (
                <button key={option} type="button" disabled={answered} onClick={() => setSelectedAnswer(index)} className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3 text-right text-xs transition ${correct ? 'border-emerald-300/35 bg-emerald-300/10 text-emerald-100' : wrong ? 'border-rose-300/30 bg-rose-400/5 text-rose-200' : 'border-white/[.08] text-[#D0DAD2] hover:bg-white/[.04]'}`}>
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${correct ? 'border-emerald-300 bg-emerald-300' : wrong ? 'border-rose-300' : 'border-white/25'}`}>
                    {correct && <Check className="h-3 w-3 text-[#123323]" />}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
          {selectedAnswer !== null && <p role="status" className="mt-3 text-xs leading-6 text-[#AFC2B4]">{question.explanation} <span className="text-emerald-200">({question.reference})</span></p>}
          <button type="button" onClick={() => { setQuestionOffset((value) => (value + 1) % dailyContent.questions.length); setSelectedAnswer(null); }} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-200">
            <ArrowLeft className="h-3.5 w-3.5" /> السؤال السابق
          </button>
        </article>

        <article className="rounded-[24px] border border-white/10 bg-[#10251D] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#F1F4EF]">هل تعلم؟</h2>
              <CircleHelp className="h-4 w-4 text-emerald-200" />
            </div>
            <button type="button" onClick={() => void shareCard('هل تعلم؟', `${fact.text}\n${fact.reference}`)} className="flex min-h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[11px] text-[#B9C9BE] hover:bg-white/5">
              <Share2 className="h-3.5 w-3.5" /> شارك
            </button>
          </div>
          <p className="text-sm leading-7 text-[#E5EBE5]">{fact.text}</p>
          <p className="mt-2 text-[10px] text-[#91A79A]">{fact.reference}</p>
          <div className="mt-4 flex gap-2">
            {[true, false].map((answer) => (
              <button key={String(answer)} type="button" onClick={() => setFactAnswer(answer)} className={`min-h-9 min-w-20 rounded-xl border px-4 text-xs font-bold transition ${factAnswer === answer ? 'border-emerald-200/30 bg-emerald-300/10 text-emerald-100' : 'border-white/10 text-[#CBD6CE] hover:bg-white/5'}`}>
                {answer ? 'نعم' : 'لا'}
              </button>
            ))}
            {factAnswer !== null && <span role="status" className="self-center text-[11px] text-[#A8BBAE]">شكرًا لتفاعلك</span>}
          </div>
        </article>
      </section>

      <section className="rounded-[24px] border border-white/10 bg-[#10251D] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F1F4EF]">قصة اليوم · {story.title}</h2>
          <BookOpen className="h-4 w-4 text-emerald-200" />
        </div>
        <p className="text-xs leading-7 text-[#C5D1C8]">{story.text}</p>
        <p className="mt-2 text-[10px] text-[#91A79A]">{story.reference}</p>
      </section>

      {breathing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="breathing-title">
          <section className="relative w-full max-w-sm rounded-[28px] border border-emerald-200/20 bg-[#10251D] p-6 text-center shadow-2xl">
            <button type="button" onClick={() => setBreathing(false)} aria-label="إغلاق تمرين التنفس" className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-[#B8C8BD]">
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-full border border-emerald-200/20 bg-emerald-300/5">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-300/10 text-emerald-200 animate-[pulse_4s_ease-in-out_infinite]">
                <Wind className="h-8 w-8" />
              </div>
            </div>
            <h2 id="breathing-title" className="mt-5 text-lg font-bold text-[#F1F4EF]">تنفّس مع الذِّكر</h2>
            <p className="mt-2 font-quran text-lg text-emerald-100">سُبْحَانَ اللهِ وَبِحَمْدِهِ</p>
            <p className="mt-2 text-xs text-[#A7BCAD]">تنفّس بهدوء، وردّد الذكر على مهل</p>
            <button type="button" onClick={() => setBreathing(false)} className="mt-5 min-h-10 rounded-xl bg-emerald-300 px-5 text-xs font-bold text-[#10251D]">إنهاء الجلسة</button>
          </section>
        </div>
      )}
    </div>
  );
};
