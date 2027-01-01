import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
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
import adhkarRaw from '../data/adhkar.json';
import morningEveningRaw from '../data/morningEveningAdhkar.json';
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
import { getDeviceLocation } from '../lib/location';
import {
  AppRoute,
  AppSettings,
  DailyTrackerEntry,
  DhikrCategory,
  DhikrItem,
  DuaItem,
  HadithItem,
  TasbihState,
} from '../types';
import { DailyStoriesStrip } from './DailyStoriesStrip';

interface Props {
  settings: AppSettings;
  lastPage: number;
  onNavigate: (route: AppRoute, options?: { page?: number; surah?: number; adhkarCat?: number }) => void;
  onEnableNotifications: () => Promise<boolean>;
}

type PrayerKey = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
type PrayerTrackerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

const PRAYERS: { key: PrayerKey; label: string; emoji: string; trackerKey?: PrayerTrackerKey }[] = [
  { key: 'Fajr', label: 'الفجر', emoji: '🌅', trackerKey: 'fajr' },
  { key: 'Sunrise', label: 'الشروق', emoji: '🌤️' },
  { key: 'Dhuhr', label: 'الظهر', emoji: '☀️', trackerKey: 'dhuhr' },
  { key: 'Asr', label: 'العصر', emoji: '🌇', trackerKey: 'asr' },
  { key: 'Maghrib', label: 'المغرب', emoji: '🌆', trackerKey: 'maghrib' },
  { key: 'Isha', label: 'العشاء', emoji: '🌙', trackerKey: 'isha' },
];

const duas = duasRaw as DuaItem[];
const hadiths = hadithsRaw as HadithItem[];
const asma = asmaRaw as { number: number; name: string; meaning: string }[];
const allAdhkarCategories = adhkarRaw as DhikrCategory[];
const morningEveningAdhkar = morningEveningRaw as {
  morning: DhikrItem[];
  evening: DhikrItem[];
};
const ADHKAR_TASK_ITEMS: Record<number, DhikrItem[]> = {
  1001: morningEveningAdhkar.morning,
  1002: morningEveningAdhkar.evening,
  2: allAdhkarCategories.find((c) => c.id === 2)?.items ?? [],
  27: allAdhkarCategories.find((c) => c.id === 27)?.items ?? [],
  3: allAdhkarCategories.find((c) => c.id === 3)?.items ?? [],
};

const EXTRA_TASKS_STORAGE_KEY = 'majed_home_extra_tasks_v1';
const EXTRA_TASKS_DONE_STORAGE_KEY = 'majed_home_extra_tasks_done_v1';
const FASTING_REMINDER_KEY = 'majed_fasting_reminder_enabled_v1';
const FASTING_REMINDER_NOTIFIED_KEY = 'majed_fasting_reminder_notified_date_v1';
const FASTING_REMINDER_DISMISSED_KEY = 'majed_fasting_reminder_dismissed_date_v1';

const ARABIC_WEEKDAYS_SHORT = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
const ARABIC_WEEKDAYS_FULL = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

interface HijriNumericParts {
  day: number;
  month: number;
  year: number;
}

interface CalendarDayCell {
  date: Date;
  gregorianDay: number;
  gregorianMonth: number;
  gregorianYear: number;
  hijri: HijriNumericParts;
  hijriMonthName: string;
  gregorianMonthName: string;
  weekdayName: string;
  isWhiteDay: boolean;
  isSunnahMonThu: boolean;
  isToday: boolean;
}

interface FastingReminderInfo {
  tomorrowDate: Date;
  tomorrowHijri: HijriNumericParts;
  tomorrowHijriMonthName: string;
  tomorrowWeekday: string;
  isWhiteDay: boolean;
  isSunnahMonThu: boolean;
  title: string;
  body: string;
  reasonsLabel: string;
}

function makeNoonDate(year: number, monthIndex: number, day: number): Date {
  return new Date(year, monthIndex, day, 12, 0, 0, 0);
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getHijriNumericParts(date: Date): HijriNumericParts {
  const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).formatToParts(date);
  return {
    day: Number(parts.find((p) => p.type === 'day')?.value ?? 1),
    month: Number(parts.find((p) => p.type === 'month')?.value ?? 1),
    year: Number(parts.find((p) => p.type === 'year')?.value ?? 1447),
  };
}

function getHijriMonthName(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', {
    month: 'long',
  }).format(date);
}

function getGregorianMonthName(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long' }).format(date);
}

function createCalendarCell(date: Date, today: Date): CalendarDayCell {
  const hijri = getHijriNumericParts(date);
  const dow = date.getDay();
  return {
    date,
    gregorianDay: date.getDate(),
    gregorianMonth: date.getMonth() + 1,
    gregorianYear: date.getFullYear(),
    hijri,
    hijriMonthName: getHijriMonthName(date),
    gregorianMonthName: getGregorianMonthName(date),
    weekdayName: new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(date),
    isWhiteDay: hijri.day === 13 || hijri.day === 14 || hijri.day === 15,
    isSunnahMonThu: dow === 1 || dow === 4,
    isToday: isSameLocalDay(date, today),
  };
}

function buildHijriMonthGrid(anchorDate: Date, today: Date) {
  const target = getHijriNumericParts(anchorDate);
  let start = makeNoonDate(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  for (let i = 0; i < 35; i++) {
    const prev = makeNoonDate(start.getFullYear(), start.getMonth(), start.getDate() - 1);
    const p = getHijriNumericParts(prev);
    if (p.month !== target.month || p.year !== target.year) break;
    start = prev;
  }

  const days: CalendarDayCell[] = [];
  let cursor = start;
  for (let i = 0; i < 32; i++) {
    const c = getHijriNumericParts(cursor);
    if (c.month !== target.month || c.year !== target.year) break;
    days.push(createCalendarCell(cursor, today));
    cursor = makeNoonDate(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  }

  const first = days[0]?.date ?? anchorDate;
  const last = days[days.length - 1]?.date ?? anchorDate;
  const startMonthG = getGregorianMonthName(first);
  const endMonthG = getGregorianMonthName(last);
  const gregorianSpan =
    startMonthG === endMonthG
      ? `${startMonthG} ${toArabicDigits(first.getFullYear())}`
      : `${startMonthG} – ${endMonthG} ${toArabicDigits(last.getFullYear())}`;

  return {
    title: `${getHijriMonthName(first)} ${toArabicDigits(target.year)} هـ`,
    subtitle: gregorianSpan,
    startOffset: (first.getDay() + 1) % 7,
    days,
    firstDate: first,
    lastDate: last,
    hijriMonth: target.month,
    hijriYear: target.year,
  };
}

function buildGregorianMonthGrid(anchorDate: Date, today: Date) {
  const year = anchorDate.getFullYear();
  const monthIdx = anchorDate.getMonth();
  const totalDays = new Date(year, monthIdx + 1, 0).getDate();
  const days: CalendarDayCell[] = [];
  for (let d = 1; d <= totalDays; d++) {
    days.push(createCalendarCell(makeNoonDate(year, monthIdx, d), today));
  }
  const first = days[0].date;
  const last = days[days.length - 1].date;
  const startH = getHijriMonthName(first);
  const endH = getHijriMonthName(last);
  const startHY = getHijriNumericParts(first).year;
  const endHY = getHijriNumericParts(last).year;
  const hijriSpan =
    startH === endH
      ? `${startH} ${toArabicDigits(startHY)} هـ`
      : startHY === endHY
      ? `${startH} – ${endH} ${toArabicDigits(endHY)} هـ`
      : `${startH} ${toArabicDigits(startHY)} – ${endH} ${toArabicDigits(endHY)} هـ`;

  return {
    title: `${getGregorianMonthName(first)} ${toArabicDigits(year)}`,
    subtitle: hijriSpan,
    startOffset: (first.getDay() + 1) % 7,
    days,
    firstDate: first,
    lastDate: last,
  };
}

function getFastingReminderForNight(baseDate: Date): FastingReminderInfo | null {
  const tomorrow = makeNoonDate(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 1);
  const tomorrowDow = tomorrow.getDay();
  const tomorrowHijri = getHijriNumericParts(tomorrow);
  const isWhiteDay =
    tomorrowHijri.day === 13 || tomorrowHijri.day === 14 || tomorrowHijri.day === 15;
  const isSunnahMonThu = tomorrowDow === 1 || tomorrowDow === 4;
  if (!isWhiteDay && !isSunnahMonThu) return null;

  const tomorrowWeekday = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(tomorrow);
  const tomorrowHijriMonthName = getHijriMonthName(tomorrow);
  const reasons: string[] = [];
  if (isWhiteDay) {
    reasons.push(`أيام بيض (${toArabicDigits(tomorrowHijri.day)} ${tomorrowHijriMonthName})`);
  }
  if (isSunnahMonThu) {
    reasons.push(`صيام سنة (${tomorrowWeekday})`);
  }
  const reasonsLabel = reasons.join(' و');

  return {
    tomorrowDate: tomorrow,
    tomorrowHijri,
    tomorrowHijriMonthName,
    tomorrowWeekday,
    isWhiteDay,
    isSunnahMonThu,
    reasonsLabel,
    title: `تذكير بصيام غدٍ ${tomorrowWeekday}`,
    body: `غداً ${reasonsLabel} — لا تنسَ نية الصيام الليلة والاستيقاظ للسحور.`,
  };
}

function findNextFastingNight(baseDate: Date): { date: Date; info: FastingReminderInfo } | null {
  for (let offset = 1; offset <= 35; offset++) {
    const candidate = makeNoonDate(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate() + offset
    );
    const info = getFastingReminderForNight(candidate);
    if (info) return { date: candidate, info };
  }
  return null;
}

interface ExtraTaskOption {
  id: string;
  label: string;
  subtitle: string;
  route?: AppRoute;
  category?: number;
  page?: number;
}

const EXTRA_TASK_CATALOG: ExtraTaskOption[] = [
  { id: 'afterPrayer', label: 'أذكار بعد الصلاة', subtitle: 'أذكار مأثورة بعد السلام', route: 'adhkar', category: 27 },
  { id: 'quranWird', label: 'ورد القرآن اليومي', subtitle: 'قراءة الورد اليومي من المصحف', route: 'mushaf' },
  { id: 'duhaPrayer', label: 'صلاة الضحى', subtitle: 'ركعتان أو أكثر في وقت الضحى' },
  { id: 'qiyam', label: 'قيام الليل', subtitle: 'صلاة التهجد أو ركعتين بالليل' },
  { id: 'istighfar100', label: 'الاستغفار ١٠٠ مرة', subtitle: 'أستغفر الله وأتوب إليه', route: 'tasbih' },
  { id: 'salawat', label: 'الصلاة على النبي ﷺ', subtitle: 'الإكثار من الصلاة على الحبيب', route: 'tasbih' },
  { id: 'surahMulk', label: 'سورة الملك قبل النوم', subtitle: 'من قرأها شُفع له · ص ٥٦٢', route: 'mushaf', page: 562 },
  { id: 'wakeupAdhkar', label: 'أذكار الاستيقاظ', subtitle: 'أذكار القيام من النوم', route: 'adhkar', category: 3 },
  { id: 'witr', label: 'صلاة الوتر', subtitle: 'ختام صلاة الليل بركعة أو أكثر' },
  { id: 'sunnah', label: 'سنن الرواتب', subtitle: 'اثنتا عشرة ركعة في اليوم والليلة' },
];

interface AdhkarProgressMap {
  date: string;
  counts: Record<string, number>;
}

interface ExtraTasksDoneMap {
  date: string;
  done: Record<string, boolean>;
}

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
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [compassActive, setCompassActive] = useState(false);
  const [compassHint, setCompassHint] = useState<string | null>(null);
  const [prayerFeedback, setPrayerFeedback] = useState<'yes' | 'no' | null>(null);
  const [hidePrayerQuestion, setHidePrayerQuestion] = useState(false);
  const todayKey = getTodayKey();
  const [showTasksModal, setShowTasksModal] = useState(false);
  const [enabledExtraTaskIds, setEnabledExtraTaskIds] = useState<string[]>(() =>
    readStorage<string[]>(EXTRA_TASKS_STORAGE_KEY, [])
  );
  const [extraTasksDone, setExtraTasksDone] = useState<ExtraTasksDoneMap>(() => {
    const saved = readStorage<ExtraTasksDoneMap | null>(EXTRA_TASKS_DONE_STORAGE_KEY, null);
    if (saved && saved.date === todayKey && saved.done) return saved;
    return { date: todayKey, done: {} };
  });
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [calendarMode, setCalendarMode] = useState<'hijri' | 'gregorian'>('hijri');
  const [calendarAnchor, setCalendarAnchor] = useState<Date>(() => {
    const d = new Date();
    return makeNoonDate(d.getFullYear(), d.getMonth(), d.getDate());
  });
  const [selectedCalDay, setSelectedCalDay] = useState<CalendarDayCell | null>(null);
  const [fastingReminderEnabled, setFastingReminderEnabled] = useState<boolean>(() =>
    readStorage<boolean>(FASTING_REMINDER_KEY, false)
  );
  const [fastingReminderDismissedDate, setFastingReminderDismissedDate] = useState<string>(() =>
    readStorage<string>(FASTING_REMINDER_DISMISSED_KEY, '')
  );
  const [notifPermStatus, setNotifPermStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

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

  const [adhkarProgress, setAdhkarProgress] = useState<AdhkarProgressMap>(() => {
    const saved = readStorage<AdhkarProgressMap | null>(STORAGE_KEYS.adhkarProgress, null);
    if (saved && saved.date === todayKey && saved.counts) return saved;
    return { date: todayKey, counts: {} };
  });

  useEffect(() => {
    const syncProgress = () => {
      const savedAdhkar = readStorage<AdhkarProgressMap | null>(STORAGE_KEYS.adhkarProgress, null);
      setAdhkarProgress(
        savedAdhkar && savedAdhkar.date === todayKey && savedAdhkar.counts
          ? savedAdhkar
          : { date: todayKey, counts: {} }
      );
      setTracker(readStorage<Record<string, DailyTrackerEntry>>(STORAGE_KEYS.tracker, {}));
    };

    syncProgress();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncProgress();
    };
    window.addEventListener('storage', syncProgress);
    window.addEventListener('focus', syncProgress);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', syncProgress);
      window.removeEventListener('focus', syncProgress);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [todayKey]);

  const [tasbih, setTasbih] = useState<TasbihState>(() => getInitialTasbihState());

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
    const activeCount = tasbih.currentCount + 1;
    saveTasbih({
      ...tasbih,
      currentCount: activeCount,
      totalLifetime: tasbih.totalLifetime + 1,
      todayCount: tasbih.todayDate === todayKey ? tasbih.todayCount + 1 : 1,
      todayDate: todayKey,
    });
  };

  const activeTasbihPreset =
    tasbih.presets.find((preset) => preset.id === tasbih.activePresetId) ?? tasbih.presets[0];

  const getAdhkarTaskStats = (categoryId: number, markedDone: boolean) => {
    const items = ADHKAR_TASK_ITEMS[categoryId] ?? [];
    const total = items.length;
    const counts = adhkarProgress.date === todayKey ? adhkarProgress.counts : {};
    const realDoneCount = items.filter((it) => (counts[`${categoryId}:${it.id}`] || 0) >= it.count).length;
    const doneCount = total > 0 && markedDone && realDoneCount === 0 ? total : realDoneCount;
    const done = total > 0 ? realDoneCount >= total || markedDone : markedDone;
    const percent = total > 0 ? Math.min(100, Math.round((doneCount / total) * 100)) : done ? 100 : 0;
    return { doneCount, total, done, percent };
  };

  const toggleExtraTaskEnabled = (taskId: string) => {
    setEnabledExtraTaskIds((prev) => {
      const next = prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId];
      writeStorage(EXTRA_TASKS_STORAGE_KEY, next);
      return next;
    });
  };

  const toggleExtraTaskDone = (taskId: string) => {
    setExtraTasksDone((prev) => {
      const baseDone = prev.date === todayKey ? prev.done : {};
      const next: ExtraTasksDoneMap = {
        date: todayKey,
        done: { ...baseDone, [taskId]: !baseDone[taskId] },
      };
      writeStorage(EXTRA_TASKS_DONE_STORAGE_KEY, next);
      return next;
    });
  };

  const morningStats = getAdhkarTaskStats(1001, entry.morningAdhkar);
  const eveningStats = getAdhkarTaskStats(1002, entry.eveningAdhkar);
  const sleepStats = getAdhkarTaskStats(2, entry.sleepAdhkar);

  const coreTasks = [
    {
      key: 'morningAdhkar',
      label: 'أذكار الصباح',
      route: 'adhkar' as AppRoute,
      category: 1001,
      isExtra: false,
      ...morningStats,
    },
    {
      key: 'eveningAdhkar',
      label: 'أذكار المساء',
      route: 'adhkar' as AppRoute,
      category: 1002,
      isExtra: false,
      ...eveningStats,
    },
    {
      key: 'sleepAdhkar',
      label: 'أذكار النوم',
      route: 'adhkar' as AppRoute,
      category: 2,
      isExtra: false,
      ...sleepStats,
    },
  ];

  const activeExtraTasks = EXTRA_TASK_CATALOG.filter((item) =>
    enabledExtraTaskIds.includes(item.id)
  ).map((item) => {
    const manualDone =
      extraTasksDone.date === todayKey ? Boolean(extraTasksDone.done[item.id]) : false;
    if (item.route === 'adhkar' && item.category && ADHKAR_TASK_ITEMS[item.category]) {
      const stats = getAdhkarTaskStats(item.category, manualDone);
      return {
        key: item.id,
        label: item.label,
        subtitle: item.subtitle,
        route: item.route,
        category: item.category,
        page: item.page,
        isExtra: true,
        isAdhkar: true,
        ...stats,
      };
    }
    return {
      key: item.id,
      label: item.label,
      subtitle: item.subtitle,
      route: item.route,
      category: item.category ?? 0,
      page: item.page,
      isExtra: true,
      isAdhkar: false,
      doneCount: manualDone ? 1 : 0,
      total: 1,
      done: manualDone,
      percent: manualDone ? 100 : 0,
    };
  });

  const tasbihTask = {
    key: 'tasbihDone',
    label: 'السبحة الرقمية',
    done: entry.tasbihDone || (tasbih.todayDate === todayKey && tasbih.todayCount >= 33),
    route: 'tasbih' as AppRoute,
    category: 0,
    doneCount: entry.tasbihDone
      ? 33
      : tasbih.todayDate === todayKey
        ? Math.min(33, tasbih.todayCount)
        : 0,
    total: 33,
    percent: entry.tasbihDone
      ? 100
      : tasbih.todayDate === todayKey
        ? Math.min(100, Math.round((tasbih.todayCount / 33) * 100))
        : 0,
  };

  const allDailyTasks = [...coreTasks, tasbihTask, ...activeExtraTasks];
  const completedTasks = allDailyTasks.filter((task) => task.done).length;
  const totalProgressFraction = allDailyTasks.reduce(
    (sum, task) => sum + (task.total > 0 ? Math.min(1, task.doneCount / task.total) : task.done ? 1 : 0),
    0
  );
  const completion =
    allDailyTasks.length > 0 ? Math.round((totalProgressFraction / allDailyTasks.length) * 100) : 0;
  const tasks = coreTasks;

  const hourNow = now.getHours();
  const isMorning = hourNow >= 4 && hourNow < 12;
  const isEveningPeriod = hourNow >= 12 && hourNow < 20;
  const activePeriodTaskKey = isMorning
    ? 'morningAdhkar'
    : isEveningPeriod
      ? 'eveningAdhkar'
      : 'sleepAdhkar';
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
  const todayFastingReminder = useMemo(() => getFastingReminderForNight(now), [todayKey]);
  const nextFastingNight = useMemo(
    () => (todayFastingReminder ? null : findNextFastingNight(now)),
    [todayKey, todayFastingReminder]
  );
  const activeCalendarData = useMemo(() => {
    if (calendarMode === 'hijri') return buildHijriMonthGrid(calendarAnchor, now);
    return buildGregorianMonthGrid(calendarAnchor, now);
  }, [calendarMode, calendarAnchor, todayKey]);

  const trySendFastingBrowserNotification = (reminder: FastingReminderInfo) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const lastSent = readStorage<string>(FASTING_REMINDER_NOTIFIED_KEY, '');
    if (lastSent === todayKey) return;
    try {
      new Notification(reminder.title, {
        body: reminder.body,
        tag: `fasting-reminder-${todayKey}`,
      });
      writeStorage(FASTING_REMINDER_NOTIFIED_KEY, todayKey);
    } catch {
      // Ignore browser notification errors inside restricted WebViews
    }
  };

  useEffect(() => {
    if (!fastingReminderEnabled || !todayFastingReminder) return;
    if (now.getHours() >= 18 || now.getHours() < 4) {
      trySendFastingBrowserNotification(todayFastingReminder);
    }
  }, [fastingReminderEnabled, todayFastingReminder, todayKey, now]);

  const handleToggleFastingReminder = async () => {
    const next = !fastingReminderEnabled;
    setFastingReminderEnabled(next);
    writeStorage(FASTING_REMINDER_KEY, next);
    if (next) {
      setFastingReminderDismissedDate('');
      writeStorage(FASTING_REMINDER_DISMISSED_KEY, '');
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'default') {
          try {
            const perm = await Notification.requestPermission();
            setNotifPermStatus(perm);
            if (perm === 'granted' && todayFastingReminder) {
              trySendFastingBrowserNotification(todayFastingReminder);
            }
          } catch {
            setNotifPermStatus('denied');
          }
        } else {
          setNotifPermStatus(Notification.permission);
          if (Notification.permission === 'granted' && todayFastingReminder) {
            trySendFastingBrowserNotification(todayFastingReminder);
          }
        }
      }
    }
  };

  const openCalendarModal = () => {
    const d = new Date();
    const todayNoon = makeNoonDate(d.getFullYear(), d.getMonth(), d.getDate());
    setCalendarAnchor(todayNoon);
    setSelectedCalDay(createCalendarCell(todayNoon, todayNoon));
    setShowCalendarModal(true);
  };

  const stepCalendarMonth = (dir: -1 | 1) => {
    if (calendarMode === 'hijri') {
      const ref = dir === 1 ? activeCalendarData.lastDate : activeCalendarData.firstDate;
      setCalendarAnchor(makeNoonDate(ref.getFullYear(), ref.getMonth(), ref.getDate() + dir));
    } else {
      setCalendarAnchor(
        makeNoonDate(calendarAnchor.getFullYear(), calendarAnchor.getMonth() + dir, 15)
      );
    }
    setSelectedCalDay(null);
  };

  const jumpCalendarToToday = () => {
    const d = new Date();
    const todayNoon = makeNoonDate(d.getFullYear(), d.getMonth(), d.getDate());
    setCalendarAnchor(todayNoon);
    setSelectedCalDay(createCalendarCell(todayNoon, todayNoon));
  };
  const qiblaCoords = useMemo(
    () => liveCoords ?? settings.coords ?? HOME_CITY_COORDS[settings.city] ?? HOME_CITY_COORDS.Cairo,
    [liveCoords, settings.coords, settings.city]
  );
  const qiblaAngle = useMemo(
    () => Math.round(calcHomeQiblaBearing(qiblaCoords.lat, qiblaCoords.lng)),
    [qiblaCoords.lat, qiblaCoords.lng]
  );
  const qiblaQuadrant = useMemo(() => getQiblaQuadrant(qiblaAngle), [qiblaAngle]);
  const qiblaDelta = useMemo(() => {
    if (compassHeading === null) return null;
    return ((qiblaAngle - compassHeading + 540) % 360) - 180;
  }, [qiblaAngle, compassHeading]);
  const isQiblaAligned = qiblaDelta !== null && Math.abs(qiblaDelta) <= 8;
  const qiblaMarkerPercent = useMemo(() => {
    if (qiblaDelta !== null) {
      return 50 + (Math.max(-90, Math.min(90, qiblaDelta)) / 90) * 38;
    }
    return Math.max(12, Math.min(88, qiblaQuadrant.percent));
  }, [qiblaDelta, qiblaQuadrant.percent]);
  const lastPrayer = prayerTimes ? getLastPrayer(prayerTimes, now) : null;
  const lastPrayerTrackerKey = lastPrayer?.trackerKey;
  const lastPrayerStatus = lastPrayerTrackerKey ? entry[lastPrayerTrackerKey] : undefined;

  // Reset prayer feedback whenever the active prayer or date changes
  useEffect(() => {
    setPrayerFeedback(null);
    setHidePrayerQuestion(false);
  }, [lastPrayerTrackerKey, todayKey]);

  // Gradually hide the prayer question after pressing Check
  useEffect(() => {
    if (prayerFeedback !== 'yes') return;
    const hideTimer = window.setTimeout(() => {
      setHidePrayerQuestion(true);
    }, 2400);
    return () => window.clearTimeout(hideTimer);
  }, [prayerFeedback]);

  // Real-time DeviceOrientation listener when live Qibla compass is activated
  useEffect(() => {
    if (!compassActive) return;

    const handleOrientation = (event: Event) => {
      const ev = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
      let nextHeading: number | null = null;
      if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) {
        nextHeading = ev.webkitCompassHeading;
      } else if (typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)) {
        nextHeading = (360 - ev.alpha) % 360;
      }
      if (nextHeading !== null) {
        setCompassHeading((nextHeading + 360) % 360);
        setCompassHint(null);
      }
    };

    const eventName =
      'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(eventName, handleOrientation, true);
    return () => {
      window.removeEventListener(eventName, handleOrientation, true);
    };
  }, [compassActive]);

  const activateLiveQibla = async () => {
    // Request fresh GPS coordinates in background
    void getDeviceLocation()
      .then((coords) => {
        setLiveCoords(coords);
      })
      .catch(() => {
        // Keep fallback city coordinates gracefully
      });

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setCompassHint('حساس البوصلة غير مدعوم هنا');
      return;
    }

    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DOE.requestPermission === 'function') {
      try {
        const permission = await DOE.requestPermission();
        if (permission !== 'granted') {
          setCompassHint('يرجى السماح بحساس الاتجاه');
          return;
        }
      } catch {
        setCompassHint('تعذر تفعيل حساس الاتجاه');
        return;
      }
    }

    setCompassActive(true);
    setCompassHint('حرّك الهاتف نحو الكعبة');
  };

  const handlePrayerAnswer = (value: boolean) => {
    if (!lastPrayerTrackerKey) return;
    updateTracker({ [lastPrayerTrackerKey]: value });
    setPrayerFeedback(value ? 'yes' : 'no');
    if (!value) {
      setHidePrayerQuestion(false);
    }
  };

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
          {/* Right Half (RTL): Clickable Darker Date Card (#0F1D16) */}
          <button
            type="button"
            onClick={openCalendarModal}
            aria-label="عرض التقويم الهجري والميلادي وتنبيهات الصيام"
            className="group relative flex flex-col items-center justify-center rounded-[22px] border border-white/[0.04] bg-[#0F1D16] px-3 py-4 text-center transition hover:border-[#B89348]/55 hover:bg-[#13251C] active:scale-[0.985] sm:px-5 sm:py-5 cursor-pointer"
          >
            <CalendarDays
              aria-hidden="true"
              className="absolute left-3 top-3 h-3.5 w-3.5 text-[#DFCFA9]/55 transition group-hover:text-[#DFCFA9]"
            />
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
          </button>

          {/* Left Half (RTL): Qibla Compass Bar (Top) + Prayer Tracking & Smart Adhkar (Bottom) */}
          <div className="flex min-w-0 flex-col justify-between gap-2.5 py-1 sm:gap-3.5">
            {/* Top: Live Horizontal Qibla Compass Arc (GPS + DeviceOrientation) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => void activateLiveQibla()}
                aria-label={`اتجاه القبلة ${qiblaAngle} درجة — اضغط لتفعيل البوصلة الحية`}
                className="group relative flex w-full flex-col pt-3 pb-0.5 text-center transition hover:opacity-95 cursor-pointer"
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
                      stroke={isQiblaAligned ? 'rgba(74,222,128,0.55)' : 'rgba(217,242,228,0.28)'}
                      strokeWidth="1.2"
                    />
                    <line x1="6" y1="20" x2="6" y2="8" stroke="rgba(217,242,228,0.38)" strokeWidth="1.2" />
                    <line x1="53" y1="16" x2="53" y2="8" stroke="rgba(217,242,228,0.32)" strokeWidth="1.1" />
                    <line x1="100" y1="15" x2="100" y2="6" stroke={isQiblaAligned ? '#4ADE80' : 'rgba(217,242,228,0.45)'} strokeWidth="1.4" />
                    <line x1="147" y1="16" x2="147" y2="8" stroke="rgba(217,242,228,0.32)" strokeWidth="1.1" />
                    <line x1="194" y1="20" x2="194" y2="8" stroke="rgba(217,242,228,0.38)" strokeWidth="1.2" />
                  </svg>

                  {/* Kaaba Marker + Live Needle */}
                  <div
                    className={`pointer-events-none absolute -top-3 flex -translate-x-1/2 flex-col items-center ${
                      compassActive ? 'transition-[left] duration-100 ease-out' : 'transition-all duration-500'
                    } group-hover:scale-105`}
                    style={{ left: `${qiblaMarkerPercent}%` }}
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                    >
                      <path
                        d="M4 7.2L12 3.5L20 7.2V16.8L12 20.5L4 16.8V7.2Z"
                        fill={isQiblaAligned ? '#DCFCE7' : '#E8F5EE'}
                      />
                      <path d="M4 10.2L12 13.8L20 10.2" stroke="#1A3326" strokeWidth="2.1" />
                      <path d="M12 13.8V20.5" stroke="#1A3326" strokeOpacity="0.35" strokeWidth="1.1" />
                      <rect x="6.5" y="12.2" width="2.5" height="3.2" rx="0.4" fill="#1A3326" />
                    </svg>
                    <span
                      className={`-mt-0.5 h-8 w-[3px] rounded-full transition-colors ${
                        isQiblaAligned
                          ? 'bg-[#4ADE80] shadow-[0_0_10px_rgba(74,222,128,0.85)]'
                          : 'bg-[#F26522] shadow-[0_0_8px_rgba(242,101,34,0.6)]'
                      }`}
                    />
                  </div>
                </div>

                <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-bold tracking-wide text-[#D9F2E4]/90 sm:text-[11px]">
                  <span>{compassActive ? `${Math.round(compassHeading ?? 0)}°` : qiblaQuadrant.startLabel}</span>
                  <span
                    dir="rtl"
                    className={`truncate px-1 text-[10px] font-semibold tracking-normal ${
                      isQiblaAligned ? 'text-[#4ADE80]' : 'text-[#D9F2E4]/75'
                    }`}
                  >
                    {isQiblaAligned
                      ? 'أنت باتجاه القبلة ✓'
                      : compassHint ?? (compassActive ? `القبلة ${qiblaAngle}°` : 'فعّل البوصلة الحية')}
                  </span>
                  <span>{compassActive ? `${qiblaAngle}°` : qiblaQuadrant.endLabel}</span>
                </div>
              </button>
            </div>

            {/* Bottom: Prayer Tracking Question (gradually fades after Check) + Feedback + Smart Adhkar Shortcut */}
            <div className="flex flex-col justify-end gap-2.5 sm:gap-3">
              {/* Animated Prayer Question Area */}
              <div
                className={`transition-all duration-700 ease-out overflow-hidden ${
                  hidePrayerQuestion ? 'max-h-0 opacity-0 pointer-events-none' : 'max-h-48 opacity-100'
                }`}
              >
                <div className="flex flex-col gap-2.5">
                  <p className="text-right text-[18px] font-bold leading-[1.35] text-[#D9F2E4] sm:text-[21px]">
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
                      onClick={() => handlePrayerAnswer(true)}
                      className={`flex h-10 w-full items-center justify-center rounded-full border bg-[#121A16] transition active:scale-[0.97] disabled:opacity-50 sm:h-11 cursor-pointer ${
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
                      onClick={() => handlePrayerAnswer(false)}
                      className={`flex h-10 w-full items-center justify-center rounded-full border bg-[#121A16] transition active:scale-[0.97] disabled:opacity-50 sm:h-11 cursor-pointer ${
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

              {/* Motivational / Encouraging Feedback Message */}
              {prayerFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-2xl border px-3 py-2 text-center text-xs font-bold leading-relaxed transition-all duration-500 ${
                    prayerFeedback === 'yes'
                      ? 'border-[#4ADE80]/35 bg-[#0F2A1D] text-[#A7F3D0]'
                      : 'border-[#B89348]/45 bg-[#231F14] text-[#FDE68A]'
                  }`}
                >
                  {prayerFeedback === 'yes'
                    ? 'تقبل الله طاعتك وثبتك الله على الخير'
                    : 'بادر بالصلاة الآن، ففيها راحتك وطمأنينتك'}
                </div>
              )}

              {/* Smart Time-of-Day Adhkar Shortcut */}
              <button
                type="button"
                onClick={() =>
                  onNavigate('adhkar', { adhkarCat: isMorning ? 1001 : 1002 })
                }
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-[#B89348]/45 bg-[#0F1D16] px-3 py-2 text-[11px] font-bold text-[#DFCFA9] transition hover:border-[#B89348] hover:bg-[#14271E] active:scale-[0.98] sm:text-xs cursor-pointer"
              >
                {isMorning ? (
                  <Sun className="h-3.5 w-3.5 shrink-0 text-[#E5C158]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 shrink-0 text-[#E5C158]" />
                )}
                <span className="truncate">
                  {isMorning ? 'قراءة أذكار الصباح' : 'قراءة أذكار المساء'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* In-app Fasting Night Reminder Banner (appears when toggle is ON and tonight precedes Mon/Thu or Ayyam al-Beed) */}
      {fastingReminderEnabled &&
        todayFastingReminder &&
        fastingReminderDismissedDate !== todayKey && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-3 rounded-[22px] border border-[#B89348]/55 bg-gradient-to-l from-[#1D2B1F] to-[#10251C] px-4 py-3 text-[#F7F2E7] shadow-lg"
          >
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#B89348]/45 bg-[#B89348]/20 text-[#E5C158]">
              <Moon className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-[#E5C158]">
                {todayFastingReminder.title}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#DFCFA9]">
                {todayFastingReminder.body}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFastingReminderDismissedDate(todayKey);
                writeStorage(FASTING_REMINDER_DISMISSED_KEY, todayKey);
              }}
              aria-label="إخفاء تذكير الصيام لليلة"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 text-[#DFCFA9]/80 hover:bg-white/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

      <section className="rounded-[26px] border border-emerald-300/15 bg-gradient-to-br from-[#13392A] to-[#10271E] p-4 shadow-[0_16px_42px_rgba(0,0,0,.18)] sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-200/10 text-emerald-200">
              {isMorning ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#F5F5EF]">{isMorning ? 'صباح الخير' : 'مساء الخير'}</h2>
              <p className="mt-0.5 text-xs text-[#A7BCAD]">
                يومي، أنجزت {toArabicDigits(completedTasks)} من {toArabicDigits(allDailyTasks.length)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowTasksModal(true)}
              className="min-h-9 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-bold text-[#E8EEE8] hover:bg-white/10 cursor-pointer"
            >
              تعديل
            </button>
            <div
              className="relative flex h-12 w-12 items-center justify-center text-[11px] font-bold text-emerald-100 tabular-nums"
              aria-label={`الإنجاز ${completion}%`}
            >
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r="20.5"
                  fill="none"
                  stroke="rgba(167,243,208,0.2)"
                  strokeWidth="3"
                />
                <circle
                  cx="24"
                  cy="24"
                  r="20.5"
                  fill="none"
                  stroke="#6EE7B7"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 20.5}
                  strokeDashoffset={2 * Math.PI * 20.5 * (1 - completion / 100)}
                  className="transition-all duration-500 ease-out"
                />
              </svg>
              <span>{toArabicDigits(completion)}%</span>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {tasks.map((task) => {
            const primary = task.key === activePeriodTaskKey;
            const done = task.done;
            return (
              <article key={task.key} className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${primary ? 'border-emerald-300/20 bg-[#0D241A]' : 'border-white/[.06] bg-white/[.025]'}`}>
                <button type="button" onClick={() => openTask(task)} className="min-w-0 flex-1 text-right cursor-pointer">
                  <span className="block text-sm font-bold text-[#F1F4EF]">{task.label}</span>
                  <span className="mt-1 block text-[10px] text-[#9BAFA3] tabular-nums">
                    {done
                      ? `${toArabicDigits(task.doneCount)} من ${toArabicDigits(task.total)} · تم الإنجاز`
                      : `${toArabicDigits(task.doneCount)} من ${toArabicDigits(task.total)} · أذكار يومية`}
                  </span>
                  <span className="mt-2 block h-1.5 max-w-48 overflow-hidden rounded-full bg-white/10">
                    <span
                      className="block h-full rounded-full bg-emerald-300 transition-all duration-300"
                      style={{ width: `${task.percent}%` }}
                    />
                  </span>
                </button>
                {primary ? (
                  <button
                    type="button"
                    onClick={() => openTask(task)}
                    className="min-h-10 shrink-0 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-[#10251D] transition hover:bg-emerald-200 cursor-pointer"
                  >
                    ابدأ الآن
                  </button>
                ) : (
                  <button type="button" onClick={() => openTask(task)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-[#9BAFA3] hover:bg-white/5 cursor-pointer" aria-label={`افتح ${task.label}`}>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}
              </article>
            );
          })}

          {activeExtraTasks.map((extra) => (
            <article
              key={extra.key}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#B89348]/25 bg-white/[.03] px-3.5 py-2.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (extra.route === 'adhkar' && extra.category) {
                    onNavigate('adhkar', { adhkarCat: extra.category });
                  } else if (extra.route === 'mushaf') {
                    onNavigate('mushaf', extra.page ? { page: extra.page } : undefined);
                  } else if (extra.route) {
                    onNavigate(extra.route);
                  } else {
                    toggleExtraTaskDone(extra.key);
                  }
                }}
                className="min-w-0 flex-1 text-right cursor-pointer"
              >
                <span className="block text-sm font-bold text-[#F1F4EF]">{extra.label}</span>
                {extra.isAdhkar ? (
                  <>
                    <span className="mt-0.5 block text-[10px] text-[#9BAFA3] tabular-nums">
                      {extra.done
                        ? `${toArabicDigits(extra.doneCount)} من ${toArabicDigits(extra.total)} · تم الإنجاز`
                        : `${toArabicDigits(extra.doneCount)} من ${toArabicDigits(extra.total)} · أذكار مضافة`}
                    </span>
                    <span className="mt-1.5 block h-1.5 max-w-48 overflow-hidden rounded-full bg-white/10">
                      <span
                        className="block h-full rounded-full bg-emerald-300 transition-all duration-300"
                        style={{ width: `${extra.percent}%` }}
                      />
                    </span>
                  </>
                ) : (
                  <span className="mt-0.5 block text-[10px] text-[#9BAFA3]">
                    {extra.done ? 'تم الإنجاز اليوم ✓' : extra.subtitle}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleExtraTaskDone(extra.key)}
                aria-label={extra.done ? `إلغاء إنجاز ${extra.label}` : `تحديد ${extra.label} كمنجز`}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
                  extra.done
                    ? 'border-emerald-300 bg-emerald-300 text-[#10251D]'
                    : 'border-white/15 bg-white/5 text-[#C2D2C8] hover:border-emerald-300/50'
                }`}
              >
                <Check className="h-4 w-4 stroke-[2.5]" />
              </button>
            </article>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.08] pt-3.5">
          <button type="button" onClick={() => onNavigate('tracker')} className="text-xs font-bold text-emerald-200 cursor-pointer">
            عرض كل مهام اليوم ({toArabicDigits(allDailyTasks.length)})
          </button>
        </div>
      </section>

      <section
        aria-label="أوقات الصلاة"
        className="relative overflow-hidden rounded-[26px] border border-[#B89348]/30 bg-gradient-to-br from-[#0F2C21] via-[#10251D] to-[#0A1D16] p-4 shadow-[0_14px_40px_rgba(0,0,0,.18)] sm:p-5"
      >
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#F7F2E7]">أوقات الصلاة</h2>
            <button
              type="button"
              onClick={() => onNavigate('prayer')}
              className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#DFCFA9]/85 hover:text-[#DFCFA9] cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 text-[#B89348]" />
              <span>{settings.useGps ? 'موقعك الحالي' : settings.cityLabel}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('prayer')}
            className="inline-flex items-center gap-1 rounded-xl border border-[#B89348]/45 bg-[#0A2018] px-3 py-1.5 text-[11px] font-bold text-[#DFCFA9] transition hover:border-[#B89348] hover:bg-[#133528] cursor-pointer"
          >
            <span>عرض التفاصيل</span>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>

        {nextPrayer && prayerTimes ? (
          <button
            type="button"
            onClick={() => onNavigate('prayer')}
            className="mb-3.5 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#B89348]/50 bg-gradient-to-l from-[#174635] via-[#12372A] to-[#0D291F] px-4 py-3 text-right shadow-inner transition hover:border-[#E5C158] cursor-pointer"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base leading-none" aria-hidden="true">
                  {PRAYERS.find((p) => p.key === nextPrayer.key)?.emoji ?? '🕌'}
                </span>
                <p className="text-xs sm:text-sm font-extrabold text-[#F7F2E7]">
                  تبقى على {nextPrayer.label}
                </p>
              </div>
              <p className="mt-1 text-[10.5px] font-medium text-[#DFCFA9]/80">
                الصلاة القادمة · {weekday} · {formatTime12h(nextPrayer.time)}
              </p>
            </div>
            <div
              className="shrink-0 rounded-xl border border-[#B89348]/40 bg-[#081A13]/80 px-3 py-1.5 font-mono text-lg sm:text-xl font-extrabold text-[#DFCFA9] tabular-nums"
              dir="ltr"
            >
              {nextPrayer.formattedCountdown}
            </div>
          </button>
        ) : prayerError ? (
          <p role="alert" className="mb-3 rounded-xl border border-rose-300/15 bg-rose-400/5 px-3 py-2 text-xs text-rose-200">{prayerError}</p>
        ) : (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-3 text-xs text-[#A7BCAD]"><AlarmClock className="h-4 w-4 text-[#DFCFA9]" /> جارٍ تحميل المواقيت...</div>
        )}

        {prayerTimes && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
            {PRAYERS.map(({ key, label, emoji }) => {
              const isNext = nextPrayer?.key === key;
              return (
                <div
                  key={key}
                  className={`relative flex flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition-all ${
                    isNext
                      ? 'border-[#B89348] bg-gradient-to-b from-[#B89348]/25 to-[#0D271D] shadow-[0_4px_16px_rgba(184,147,72,0.2)]'
                      : 'border-[#B89348]/20 bg-[#0A2018]/90 hover:border-[#B89348]/45'
                  }`}
                >
                  <span className="text-lg leading-none mb-1" aria-hidden="true">
                    {emoji}
                  </span>
                  <p className={`text-[11px] font-bold ${isNext ? 'text-[#DFCFA9]' : 'text-[#A7BCAD]'}`}>
                    {label}
                  </p>
                  <p className="mt-1 text-xs font-extrabold text-[#F7F2E7] tabular-nums" dir="ltr">
                    {formatTime12h(prayerTimes.timings[key])}
                  </p>
                </div>
              );
            })}
            <div className="col-span-3 sm:col-span-1 flex sm:flex-col items-center justify-between sm:justify-center gap-2 sm:gap-0 rounded-2xl border border-[#B89348]/20 bg-[#0A2018]/90 px-3 sm:px-2 py-2.5 text-center hover:border-[#B89348]/45 transition-all">
              <div className="flex sm:flex-col items-center gap-1.5 sm:gap-0">
                <span className="text-lg leading-none sm:mb-1" aria-hidden="true">
                  🌌
                </span>
                <p className="text-[11px] font-bold text-[#A7BCAD]">منتصف الليل</p>
              </div>
              <p className="sm:mt-1 text-xs font-extrabold text-[#F7F2E7] tabular-nums" dir="ltr">
                {formatTime12h(getMidnightTime(prayerTimes))}
              </p>
            </div>
          </div>
        )}
      </section>

      <section
        aria-label="المسبحة الإلكترونية"
        className="overflow-hidden rounded-[26px] border border-emerald-200/20 bg-gradient-to-br from-[#16372A] via-[#102A20] to-[#0C2119] p-4 shadow-[0_14px_40px_rgba(0,0,0,.16)] sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#F5F5EF]">المسبحة الإلكترونية</h2>
          <button
            type="button"
            onClick={() => onNavigate('tasbih')}
            className="rounded-xl border border-emerald-200/25 bg-emerald-200/10 px-3 py-1.5 text-xs font-bold text-emerald-100 transition hover:bg-emerald-200/15 cursor-pointer"
          >
            للمزيد
          </button>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-black/10 px-4 py-4 sm:px-5">
          <div className="min-w-0 text-right">
            <p className="text-xs font-semibold text-emerald-200/80">الذكر الحالي</p>
            <p className="mt-1 text-lg font-bold leading-relaxed text-[#F5F5EF] sm:text-xl">
              {activeTasbihPreset?.text ?? 'سُبْحَانَ اللَّهِ'}
            </p>
            {activeTasbihPreset?.target ? (
              <p className="mt-1 text-[11px] text-[#A7BCAD]">
                الهدف: {toArabicDigits(activeTasbihPreset.target)} مرة
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-col items-center gap-1">
            <button
              type="button"
              onClick={incrementTasbih}
              aria-label={`زيادة عداد التسبيح إلى ${toArabicDigits(tasbih.currentCount + 1)}`}
              className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-[3px] border-[#DFCFA9] bg-[#0E3B2E] text-3xl font-extrabold tabular-nums text-[#F7F2E7] shadow-[0_6px_20px_rgba(16,185,129,0.25)] transition hover:bg-[#175943] active:scale-95 cursor-pointer sm:h-[88px] sm:w-[88px]"
            >
              {toArabicDigits(tasbih.currentCount)}
            </button>
            <button
              type="button"
              onClick={() => saveTasbih({ ...tasbih, currentCount: 0 })}
              aria-label="تصفير عداد التسبيح"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#B9C9BE] transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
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

      {showTasksModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="extra-tasks-title"
          onClick={() => setShowTasksModal(false)}
        >
          <section
            className="w-full max-w-md max-h-[82vh] flex flex-col overflow-hidden rounded-[26px] border border-[#B89348]/55 bg-[#0F241B] text-[#F5F5EF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 id="extra-tasks-title" className="text-base font-extrabold text-[#F5F5EF]">
                  تعديل مهام اليوم
                </h2>
                <p className="mt-0.5 text-[11px] text-[#A7BCAD]">
                  اختر المهام الإضافية التي تريد إضافتها لبطاقتك اليومية
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTasksModal(false)}
                aria-label="إغلاق نافذة المهام"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#DFCFA9] hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {EXTRA_TASK_CATALOG.map((item) => {
                const enabled = enabledExtraTaskIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleExtraTaskEnabled(item.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-right transition cursor-pointer ${
                      enabled
                        ? 'border-emerald-300/60 bg-emerald-300/12'
                        : 'border-white/10 bg-white/[.03] hover:bg-white/[.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-[#F5F5EF]">{item.label}</span>
                      <span className="mt-0.5 block text-[11px] text-[#A7BCAD]">
                        {item.subtitle}
                      </span>
                    </div>
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                        enabled
                          ? 'border-emerald-300 bg-emerald-300 text-[#0F241B]'
                          : 'border-white/25 text-[#A7BCAD]'
                      }`}
                    >
                      {enabled ? <Check className="h-4 w-4 stroke-[2.8]" /> : <Plus className="h-4 w-4" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={() => setShowTasksModal(false)}
                className="w-full min-h-11 rounded-xl bg-emerald-300 text-xs font-extrabold text-[#10251D] transition hover:bg-emerald-200 cursor-pointer"
              >
                حفظ وإغلاق
              </button>
            </div>
          </section>
        </div>
      )}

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
      {showCalendarModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hijri-calendar-modal-title"
          onClick={() => setShowCalendarModal(false)}
        >
          <section
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[26px] border border-[#B89348]/60 bg-[#0D231A] text-[#F5F5EF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[#B89348]/25 bg-[#081A13] px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#B89348]/45 bg-[#B89348]/18 text-[#E5C158]">
                  <CalendarDays className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="hijri-calendar-modal-title"
                    className="truncate text-sm font-extrabold text-[#DFCFA9]"
                  >
                    {calendarMode === 'hijri' ? 'التقويم الهجري' : 'التقويم الميلادي'}
                  </h2>
                  <p className="truncate text-[10.5px] text-[#A7BCAD]">
                    أيام الصيام المستحبة وتنبيه النية والسحور
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCalendarModal(false)}
                aria-label="إغلاق التقويم"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-[#DFCFA9] hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* Calendar Mode Switcher + Today button */}
              <div className="flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 rounded-xl border border-[#B89348]/35 bg-[#081A13] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCalendarMode('hijri')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      calendarMode === 'hijri'
                        ? 'bg-[#B89348] text-[#08271E]'
                        : 'text-[#DFCFA9]/80 hover:text-[#DFCFA9]'
                    }`}
                  >
                    هجري
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarMode('gregorian')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      calendarMode === 'gregorian'
                        ? 'bg-[#B89348] text-[#08271E]'
                        : 'text-[#DFCFA9]/80 hover:text-[#DFCFA9]'
                    }`}
                  >
                    ميلادي
                  </button>
                </div>

                <button
                  type="button"
                  onClick={jumpCalendarToToday}
                  className="rounded-xl border border-emerald-300/25 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-400/20 cursor-pointer"
                >
                  اليوم
                </button>
              </div>

              {/* Month Navigation */}
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => stepCalendarMonth(-1)}
                  aria-label="الشهر السابق"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#B89348]/30 bg-[#081A13] text-[#DFCFA9] hover:border-[#B89348] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <div className="min-w-0 text-center">
                  <p className="truncate text-sm font-extrabold text-[#F7F2E7]">
                    {activeCalendarData.title}
                  </p>
                  <p className="truncate text-[10.5px] text-[#DFCFA9]/80">
                    {activeCalendarData.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => stepCalendarMonth(1)}
                  aria-label="الشهر التالي"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#B89348]/30 bg-[#081A13] text-[#DFCFA9] hover:border-[#B89348] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              {/* Weekday Headers (Saturday -> Friday) */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {ARABIC_WEEKDAYS_SHORT.map((d, idx) => {
                  const isMonOrThuCol = idx === 2 || idx === 5;
                  return (
                    <div
                      key={d}
                      title={ARABIC_WEEKDAYS_FULL[idx]}
                      className={`py-1 text-[11px] font-bold ${
                        isMonOrThuCol ? 'text-emerald-300' : 'text-[#DFCFA9]/75'
                      }`}
                    >
                      {d}
                    </div>
                  );
                })}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: activeCalendarData.startOffset }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-12" />
                ))}

                {activeCalendarData.days.map((cell) => {
                  const primaryNum =
                    calendarMode === 'hijri' ? cell.hijri.day : cell.gregorianDay;
                  const secondaryNum =
                    calendarMode === 'hijri' ? cell.gregorianDay : cell.hijri.day;
                  const isSelected =
                    selectedCalDay !== null && isSameLocalDay(selectedCalDay.date, cell.date);

                  const cellStyle =
                    cell.isWhiteDay && cell.isSunnahMonThu
                      ? 'border-[#E5C158] bg-gradient-to-br from-[#B89348]/35 to-emerald-500/25 text-[#FEF3C7]'
                      : cell.isWhiteDay
                      ? 'border-[#E5C158]/80 bg-[#B89348]/28 text-[#FEF3C7]'
                      : cell.isSunnahMonThu
                      ? 'border-emerald-400/55 bg-emerald-500/16 text-emerald-100'
                      : 'border-white/[0.06] bg-white/[0.025] text-[#E9EFEA] hover:bg-white/[0.06]';

                  return (
                    <button
                      key={cell.date.toISOString()}
                      type="button"
                      onClick={() => setSelectedCalDay(cell)}
                      className={`relative flex h-12 flex-col items-center justify-center rounded-xl border transition cursor-pointer ${cellStyle} ${
                        cell.isToday ? 'ring-2 ring-[#F7F2E7] ring-offset-1 ring-offset-[#0D231A]' : ''
                      } ${isSelected ? 'scale-[1.03] shadow-md' : ''}`}
                    >
                      <span className="text-[13px] font-extrabold leading-none tabular-nums">
                        {toArabicDigits(primaryNum)}
                      </span>
                      <span className="mt-0.5 text-[9px] leading-none opacity-75 tabular-nums">
                        {toArabicDigits(secondaryNum)}
                      </span>
                      {(cell.isWhiteDay || cell.isSunnahMonThu) && (
                        <span className="mt-0.5 flex items-center gap-0.5">
                          {cell.isWhiteDay && (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-[#E5C158]"
                              aria-hidden="true"
                            />
                          )}
                          {cell.isSunnahMonThu && (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-emerald-300"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 text-[10.5px]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C158]/55 bg-[#B89348]/20 px-2.5 py-1 font-bold text-[#FEF3C7]">
                  <span className="h-2 w-2 rounded-full bg-[#E5C158]" />
                  <span>أيام بيض (١٣، ١٤، ١٥)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-100">
                  <span className="h-2 w-2 rounded-full bg-emerald-300" />
                  <span>صيام سنة (الاثنين والخميس)</span>
                </span>
              </div>

              {/* Selected Day Detail */}
              {selectedCalDay && (
                <div className="rounded-2xl border border-white/10 bg-[#081A13]/90 px-3.5 py-2.5 text-right">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#F7F2E7]">
                      {selectedCalDay.weekdayName} · {toArabicDigits(selectedCalDay.hijri.day)}{' '}
                      {selectedCalDay.hijriMonthName} {toArabicDigits(selectedCalDay.hijri.year)} هـ
                    </p>
                    <p className="text-[10.5px] text-[#A7BCAD] tabular-nums">
                      {toArabicDigits(selectedCalDay.gregorianDay)}{' '}
                      {selectedCalDay.gregorianMonthName}
                    </p>
                  </div>
                  {(selectedCalDay.isWhiteDay || selectedCalDay.isSunnahMonThu) ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedCalDay.isWhiteDay && (
                        <span className="rounded-lg bg-[#B89348]/25 border border-[#E5C158]/50 px-2 py-0.5 text-[10px] font-bold text-[#FEF3C7]">
                          أيام بيض · صيام مستحب
                        </span>
                      )}
                      {selectedCalDay.isSunnahMonThu && (
                        <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/45 px-2 py-0.5 text-[10px] font-bold text-emerald-100">
                          صيام سنة · {selectedCalDay.weekdayName}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[10.5px] text-[#9BAFA3]">
                      يوم عادي من الشهر
                    </p>
                  )}
                </div>
              )}

              {/* Fasting Reminder Toggle Switch */}
              <div className="rounded-2xl border border-[#B89348]/40 bg-[#081A13] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B89348]/20 text-[#E5C158]">
                      <Bell className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#F7F2E7]">
                        تنبيه التذكير بالصيام
                      </p>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#A7BCAD]">
                        تذكير في ليلة الأحد والأربعاء وليلة ١٢ و١٣ و١٤ هجرياً بالنية والسحور
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={fastingReminderEnabled}
                    aria-label="تفعيل تنبيه التذكير بالصيام"
                    onClick={() => void handleToggleFastingReminder()}
                    className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors cursor-pointer ${
                      fastingReminderEnabled
                        ? 'border-[#E5C158] bg-[#B89348]'
                        : 'border-white/20 bg-white/10'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5.5 w-5.5 rounded-full bg-[#F7F2E7] shadow transition-all ${
                        fastingReminderEnabled ? 'left-0.5' : 'right-0.5'
                      }`}
                    />
                  </button>
                </div>

                {fastingReminderEnabled && (
                  <div className="mt-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[10.5px] text-emerald-100">
                    {todayFastingReminder ? (
                      <p className="font-bold">
                        تذكير الليلة نشط: {todayFastingReminder.title} ({todayFastingReminder.reasonsLabel})
                      </p>
                    ) : nextFastingNight ? (
                      <p>
                        التذكير القادم: ليلة{' '}
                        <span className="font-bold text-[#FEF3C7]">
                          {nextFastingNight.info.tomorrowWeekday}{' '}
                          {toArabicDigits(nextFastingNight.info.tomorrowHijri.day)}{' '}
                          {nextFastingNight.info.tomorrowHijriMonthName}
                        </span>{' '}
                        ({nextFastingNight.info.reasonsLabel})
                      </p>
                    ) : null}
                    {notifPermStatus === 'granted' ? (
                      <p className="mt-0.5 text-[10px] text-emerald-200/80">
                        مفعّل داخل التطبيق ومع إشعارات المتصفح.
                      </p>
                    ) : notifPermStatus === 'denied' || notifPermStatus === 'unsupported' ? (
                      <p className="mt-0.5 text-[10px] text-[#DFCFA9]/80">
                        مفعّل داخل التطبيق (إشعارات المتصفح غير متاحة أو مرفوضة).
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
