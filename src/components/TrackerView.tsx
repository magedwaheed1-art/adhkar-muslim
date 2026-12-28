import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Minus, Plus } from 'lucide-react';
import {
  getEmptyTrackerEntry,
  getTodayKey,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { AppSettings, DailyTrackerEntry } from '../types';

type BoolKey = Exclude<keyof DailyTrackerEntry, 'date' | 'quranPages'>;

const HABIT_GROUPS: { title: string; items: { key: BoolKey; label: string }[] }[] = [
  {
    title: 'الصلوات المفروضة والرواتب',
    items: [
      { key: 'fajr', label: 'صلاة الفجر' },
      { key: 'dhuhr', label: 'صلاة الظهر' },
      { key: 'asr', label: 'صلاة العصر' },
      { key: 'maghrib', label: 'صلاة المغرب' },
      { key: 'isha', label: 'صلاة العشاء' },
      { key: 'sunnah', label: 'السنن الرواتب' },
      { key: 'witr', label: 'قيام الليل / الوتر' },
    ],
  },
  {
    title: 'الأذكار والأعمال اليومية',
    items: [
      { key: 'morningAdhkar', label: 'أذكار الصباح' },
      { key: 'eveningAdhkar', label: 'أذكار المساء' },
      { key: 'sleepAdhkar', label: 'أذكار النوم' },
      { key: 'tasbihDone', label: 'ورد التسبيح والاستغفار' },
      { key: 'dua', label: 'دعاء خاص للمؤمنين والنفس' },
      { key: 'sadaqah', label: 'صدقة أو عمل خير' },
    ],
  },
];

const TOTAL_BOOLS = HABIT_GROUPS.reduce((acc, g) => acc + g.items.length, 0);

function calcCompletion(entry: DailyTrackerEntry, wirdTarget: number): number {
  let done = 0;
  for (const g of HABIT_GROUPS) {
    for (const it of g.items) {
      if (entry[it.key]) done++;
    }
  }
  const quranGoalMet = entry.quranPages >= Math.max(1, wirdTarget) ? 1 : 0;
  return Math.round(((done + quranGoalMet) / (TOTAL_BOOLS + 1)) * 100);
}

const WEEKDAY_SHORT = ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];

interface Props {
  settings: AppSettings;
}

export const TrackerView: React.FC<Props> = ({ settings }) => {
  const today = getTodayKey();
  const [selectedDate, setSelectedDate] = useState(today);
  const [map, setMap] = useState<Record<string, DailyTrackerEntry>>(() =>
    readStorage<Record<string, DailyTrackerEntry>>(STORAGE_KEYS.tracker, {})
  );

  const entry = map[selectedDate] || getEmptyTrackerEntry(selectedDate);
  const pct = calcCompletion(entry, settings.dailyWirdPages);

  const saveEntry = (next: DailyTrackerEntry) => {
    const updated = { ...map, [selectedDate]: next };
    setMap(updated);
    writeStorage(STORAGE_KEYS.tracker, updated);
  };

  const toggleKey = (key: BoolKey) => {
    saveEntry({ ...entry, [key]: !entry[key] });
  };

  const changePages = (delta: number) => {
    saveEntry({ ...entry, quranPages: Math.max(0, entry.quranPages + delta) });
  };

  const last7Days = useMemo(() => {
    const arr: { date: string; dayNum: number; label: string; pct: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const e = map[key] || getEmptyTrackerEntry(key);
      arr.push({
        date: key,
        dayNum: d.getDate(),
        label: WEEKDAY_SHORT[d.getDay()],
        pct: calcCompletion(e, settings.dailyWirdPages),
      });
    }
    return arr;
  }, [map, settings.dailyWirdPages]);

  const radius = 32;
  const circ = 2 * Math.PI * radius;

  return (
    <div className="space-y-5">
      {/* Progress Summary Card */}
      <section className="p-5 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#DFCFA9]">
            {selectedDate === today ? 'إنجاز اليوم' : `تاريخ ${selectedDate}`}
          </div>
          <div className="text-2xl font-bold tabular-nums mt-0.5">
            {toArabicDigits(pct)}٪ من الورد اليومي
          </div>
          <div className="text-xs text-[#F7F2E7]/80 mt-1 tabular-nums">
            قرأت {toArabicDigits(entry.quranPages)} / {toArabicDigits(settings.dailyWirdPages)} صفحات
          </div>
        </div>
        <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r={radius} stroke="rgba(255,255,255,0.18)" strokeWidth="6" fill="none" />
            <circle
              cx="40"
              cy="40"
              r={radius}
              stroke="#DFCFA9"
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - pct / 100)}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <span className="absolute text-sm font-bold tabular-nums">{toArabicDigits(pct)}٪</span>
        </div>
      </section>

      {/* 7-Day Selector */}
      <div className="grid grid-cols-7 gap-1.5">
        {last7Days.map((d) => {
          const active = d.date === selectedDate;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => setSelectedDate(d.date)}
              className={`flex flex-col items-center gap-1 py-2.5 rounded-2xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0E3B2E] text-[#F7F2E7] border-[#0E3B2E]'
                  : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] text-[#1B2B25] dark:text-[#EDE5D2]'
              }`}
            >
              <span className="text-[10px] opacity-80">{d.label}</span>
              <span className="text-sm font-bold tabular-nums">{toArabicDigits(d.dayNum)}</span>
              <div className="w-6 h-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#B89348]"
                  style={{ width: `${d.pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Quran Wird Pages Counter */}
      <section className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">ورد القرآن الكريم</div>
          <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
            الهدف اليومي: {toArabicDigits(settings.dailyWirdPages)} صفحات
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => changePages(-1)}
            aria-label="إنقاص صفحة"
            className="w-10 h-10 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="min-w-[36px] text-center text-lg font-bold tabular-nums text-[#0E3B2E] dark:text-[#DFCFA9]">
            {toArabicDigits(entry.quranPages)}
          </span>
          <button
            type="button"
            onClick={() => changePages(1)}
            aria-label="إضافة صفحة"
            className="w-10 h-10 rounded-xl bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Habit Checklists */}
      {HABIT_GROUPS.map((group) => (
        <section key={group.title} className="space-y-2">
          <h3 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
            {group.title}
          </h3>
          <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
            {group.items.map((item) => {
              const checked = entry[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleKey(item.key)}
                  className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-[#0E3B2E]/4 dark:hover:bg-white/5 text-right cursor-pointer min-h-[52px]"
                >
                  <span
                    className={`text-sm font-medium ${
                      checked
                        ? 'text-[#0E3B2E] dark:text-[#DFCFA9] font-semibold'
                        : 'text-[#1B2B25] dark:text-[#EDE5D2]'
                    }`}
                  >
                    {item.label}
                  </span>
                  {checked ? (
                    <CheckCircle2 className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9] shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-[#B89348]/70 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
