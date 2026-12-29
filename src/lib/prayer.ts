import { AppSettings } from '../types';
import { readStorage, STORAGE_KEYS, writeStorage } from './storage';

export interface PrayerCity {
  city: string;
  country: string;
  label: string;
  defaultMethod: number;
}

export const PRAYER_CITIES: PrayerCity[] = [
  { city: 'Cairo', country: 'Egypt', label: 'القاهرة، مصر', defaultMethod: 5 },
  { city: 'Alexandria', country: 'Egypt', label: 'الإسكندرية، مصر', defaultMethod: 5 },
  { city: 'Makkah', country: 'Saudi Arabia', label: 'مكة المكرمة، السعودية', defaultMethod: 4 },
  { city: 'Madinah', country: 'Saudi Arabia', label: 'المدينة المنورة، السعودية', defaultMethod: 4 },
  { city: 'Riyadh', country: 'Saudi Arabia', label: 'الرياض، السعودية', defaultMethod: 4 },
  { city: 'Jeddah', country: 'Saudi Arabia', label: 'جدة، السعودية', defaultMethod: 4 },
  { city: 'Dubai', country: 'United Arab Emirates', label: 'دبي، الإمارات', defaultMethod: 16 },
  { city: 'Abu Dhabi', country: 'United Arab Emirates', label: 'أبوظبي، الإمارات', defaultMethod: 16 },
  { city: 'Doha', country: 'Qatar', label: 'الدوحة، قطر', defaultMethod: 10 },
  { city: 'Kuwait City', country: 'Kuwait', label: 'مدينة الكويت، الكويت', defaultMethod: 9 },
  { city: 'Amman', country: 'Jordan', label: 'عمّان، الأردن', defaultMethod: 3 },
  { city: 'Jerusalem', country: 'Palestine', label: 'القدس، فلسطين', defaultMethod: 3 },
  { city: 'Baghdad', country: 'Iraq', label: 'بغداد، العراق', defaultMethod: 3 },
  { city: 'Beirut', country: 'Lebanon', label: 'بيروت، لبنان', defaultMethod: 3 },
  { city: 'Damascus', country: 'Syria', label: 'دمشق، سوريا', defaultMethod: 3 },
  { city: 'Rabat', country: 'Morocco', label: 'الرباط، المغرب', defaultMethod: 3 },
  { city: 'Algiers', country: 'Algeria', label: 'الجزائر، الجزائر', defaultMethod: 19 },
  { city: 'Tunis', country: 'Tunisia', label: 'تونس، تونس', defaultMethod: 18 },
  { city: 'Khartoum', country: 'Sudan', label: 'الخرطوم، السودان', defaultMethod: 5 },
  { city: 'Istanbul', country: 'Turkey', label: 'إسطنبول، تركيا', defaultMethod: 13 },
  { city: 'London', country: 'United Kingdom', label: 'لندن، المملكة المتحدة', defaultMethod: 3 },
  { city: 'Paris', country: 'France', label: 'باريس، فرنسا', defaultMethod: 12 },
  { city: 'Berlin', country: 'Germany', label: 'برلين، ألمانيا', defaultMethod: 3 },
  { city: 'New York', country: 'United States', label: 'نيويورك، أمريكا', defaultMethod: 2 },
];

export const CALCULATION_METHODS = [
  { id: 5, label: 'الهيئة المصرية العامة للمساحة' },
  { id: 4, label: 'جامعة أم القرى (مكة المكرمة)' },
  { id: 3, label: 'رابطة العالم الإسلامي' },
  { id: 2, label: 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)' },
  { id: 1, label: 'جامعة العلوم الإسلامية بكراتشي' },
  { id: 16, label: 'دبي (دائرة الشؤون الإسلامية)' },
  { id: 10, label: 'قطر' },
  { id: 9, label: 'الكويت' },
  { id: 13, label: 'رئاسة الشؤون الدينية (تركيا)' },
  { id: 12, label: 'اتحاد المنظمات الإسلامية (فرنسا)' },
  { id: 18, label: 'تونس' },
  { id: 19, label: 'الجزائر' },
];

export interface PrayerTimesData {
  timings: {
    Fajr: string;
    Sunrise: string;
    Dhuhr: string;
    Asr: string;
    Maghrib: string;
    Isha: string;
    Imsak: string;
  };
  hijriDate: string;
  hijriDay: string;
  hijriMonthAr: string;
  hijriYear: string;
  gregorianDate: string;
  weekdayAr: string;
  cityLabel: string;
  sourceDate: string;
  isCached?: boolean;
}

export interface RamadanDay {
  hijriDay: number;
  gregorianDate: string;
  weekdayAr: string;
  imsak: string;
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

const WEEKDAY_MAP: Record<string, string> = {
  Sunday: 'الأحد',
  Monday: 'الإثنين',
  Tuesday: 'الثلاثاء',
  Wednesday: 'الأربعاء',
  Thursday: 'الخميس',
  Friday: 'الجمعة',
  Saturday: 'السبت',
};

function cleanTime(t: string): string {
  return (t || '').split(' ')[0].trim();
}

export function formatTime12h(time24: string): string {
  const cleaned = cleanTime(time24);
  const [hStr, mStr] = cleaned.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return cleaned;
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getNextPrayer(timings: PrayerTimesData['timings']) {
  const list = [
    { key: 'Fajr', label: 'الفجر', time: cleanTime(timings.Fajr) },
    { key: 'Sunrise', label: 'الشروق', time: cleanTime(timings.Sunrise) },
    { key: 'Dhuhr', label: 'الظهر', time: cleanTime(timings.Dhuhr) },
    { key: 'Asr', label: 'العصر', time: cleanTime(timings.Asr) },
    { key: 'Maghrib', label: 'المغرب', time: cleanTime(timings.Maghrib) },
    { key: 'Isha', label: 'العشاء', time: cleanTime(timings.Isha) },
  ];

  const now = new Date();
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (const item of list) {
    const [h, m] = item.time.split(':').map(Number);
    const sec = h * 3600 + m * 60;
    if (sec > nowSec) {
      const rem = sec - nowSec;
      return {
        ...item,
        remainingSeconds: rem,
        formattedCountdown: formatCountdown(rem),
      };
    }
  }

  // Next is tomorrow's Fajr
  const [fh, fm] = list[0].time.split(':').map(Number);
  const rem = 24 * 3600 - nowSec + (fh * 3600 + fm * 60);
  return {
    ...list[0],
    remainingSeconds: rem,
    formattedCountdown: formatCountdown(rem),
    isTomorrow: true,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export async function fetchPrayerTimes(
  settings: AppSettings,
  date = new Date()
): Promise<PrayerTimesData> {
  const d = `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
  const cacheKey = `${d}|${settings.useGps && settings.coords ? `${settings.coords.lat.toFixed(2)},${settings.coords.lng.toFixed(2)}` : `${settings.city},${settings.country}`}|${settings.calculationMethod}`;

  const cache = readStorage<Record<string, PrayerTimesData>>(STORAGE_KEYS.prayerCache, {});
  const url =
    settings.useGps && settings.coords
      ? `https://api.aladhan.com/v1/timings/${d}?latitude=${settings.coords.lat}&longitude=${settings.coords.lng}&method=${settings.calculationMethod}`
      : `https://api.aladhan.com/v1/timingsByCity/${d}?city=${encodeURIComponent(settings.city)}&country=${encodeURIComponent(settings.country)}&method=${settings.calculationMethod}`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('تعذر جلب مواقيت الصلاة');
    const json = await res.json();
    const data = json.data;
    const result: PrayerTimesData = {
      timings: {
        Fajr: cleanTime(data.timings.Fajr),
        Sunrise: cleanTime(data.timings.Sunrise),
        Dhuhr: cleanTime(data.timings.Dhuhr),
        Asr: cleanTime(data.timings.Asr),
        Maghrib: cleanTime(data.timings.Maghrib),
        Isha: cleanTime(data.timings.Isha),
        Imsak: cleanTime(data.timings.Imsak),
      },
      hijriDate: `${data.date.hijri.day} ${data.date.hijri.month.ar} ${data.date.hijri.year} هـ`,
      hijriDay: data.date.hijri.day,
      hijriMonthAr: data.date.hijri.month.ar,
      hijriYear: data.date.hijri.year,
      gregorianDate: `${data.date.gregorian.day}-${data.date.gregorian.month.number}-${data.date.gregorian.year}`,
      weekdayAr: WEEKDAY_MAP[data.date.gregorian.weekday.en] || data.date.hijri.weekday.ar || '',
      cityLabel: settings.useGps && settings.coords ? 'موقعك الحالي (GPS)' : settings.cityLabel,
      sourceDate: d,
    };
    if (date.toDateString() === new Date().toDateString()) {
      // Keep only the current day's entry in the prayer cache.
      const pruned: Record<string, PrayerTimesData> = { [cacheKey]: result };
      writeStorage(STORAGE_KEYS.prayerCache, pruned);
    }
    return result;
  } catch (err) {
    if (cache[cacheKey]) {
      return { ...cache[cacheKey], isCached: true };
    }
    const anyKey = Object.keys(cache)[0];
    if (anyKey) {
      return { ...cache[anyKey], isCached: true };
    }
    throw err;
  }
}

export async function fetchRamadanImsakiyah(
  settings: AppSettings,
  hijriYear = 1448
): Promise<{ days: RamadanDay[]; isCached?: boolean }> {
  const cacheKey = `${hijriYear}|${settings.city}|${settings.country}|${settings.calculationMethod}`;
  const cache = readStorage<Record<string, RamadanDay[]>>(STORAGE_KEYS.ramadanCache, {});

  const url =
    settings.useGps && settings.coords
      ? `https://api.aladhan.com/v1/hijriCalendar/${hijriYear}/9?latitude=${settings.coords.lat}&longitude=${settings.coords.lng}&method=${settings.calculationMethod}`
      : `https://api.aladhan.com/v1/hijriCalendarByCity/${hijriYear}/9?city=${encodeURIComponent(settings.city)}&country=${encodeURIComponent(settings.country)}&method=${settings.calculationMethod}`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('تعذر تحميل إمساكية رمضان');
    const json = await res.json();
    const list = (json.data || []) as Array<{
      timings: Record<string, string>;
      date: { gregorian: { date: string; weekday: { en: string } }; hijri: { day: string } };
    }>;
    const days: RamadanDay[] = list.map((item) => ({
      hijriDay: Number(item.date.hijri.day),
      gregorianDate: item.date.gregorian.date,
      weekdayAr: WEEKDAY_MAP[item.date.gregorian.weekday.en] || '',
      imsak: cleanTime(item.timings.Imsak),
      fajr: cleanTime(item.timings.Fajr),
      sunrise: cleanTime(item.timings.Sunrise),
      dhuhr: cleanTime(item.timings.Dhuhr),
      asr: cleanTime(item.timings.Asr),
      maghrib: cleanTime(item.timings.Maghrib),
      isha: cleanTime(item.timings.Isha),
    }));
    cache[cacheKey] = days;
    writeStorage(STORAGE_KEYS.ramadanCache, cache);
    return { days };
  } catch (err) {
    if (cache[cacheKey]) {
      return { days: cache[cacheKey], isCached: true };
    }
    throw err;
  }
}
