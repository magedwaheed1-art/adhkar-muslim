import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Moon, Plus, RotateCcw, Sun } from 'lucide-react';
import dailyContent from '../data/dailyHomeContent.json';
import {
  getEmptyTrackerEntry,
  getInitialTasbihState,
  getTodayKey,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { AppRoute, AppSettings, DailyTrackerEntry, TasbihState } from '../types';
import { DailyStoriesStrip } from './DailyStoriesStrip';

interface Props {
  settings: AppSettings;
  lastPage: number;
  onNavigate: (route: AppRoute, options?: { page?: number; surah?: number; adhkarCat?: number }) => void;
  onEnableNotifications: () => Promise<boolean>;
}

function getDaysUntilRamadan(now: Date): number {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  for (let offset = 0; offset <= 366; offset += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + offset);
    const parts = formatter.formatToParts(day);
    const month = Number(parts.find((part) => part.type === 'month')?.value);
    const date = Number(parts.find((part) => part.type === 'day')?.value);
    if (month === 9 && date === 1) return offset;
  }
  return 0;
}

export const HomeView: React.FC<Props> = ({ onNavigate }) => {
  const [now, setNow] = useState(() => new Date());
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [expandedCard, setExpandedCard] = useState<'fact' | 'story' | null>(null);
  const todayKey = getTodayKey();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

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
  const daysUntilRamadan = getDaysUntilRamadan(now);

  const gregorianDate = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const hijriDate = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  const dayIndex = useMemo(() => {
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now.getTime() - start.getTime()) / 86400000);
  }, [now]);
  const question = dailyContent.questions[dayIndex % dailyContent.questions.length];
  const fact = dailyContent.facts[dayIndex % dailyContent.facts.length];
  const story = dailyContent.stories[dayIndex % dailyContent.stories.length];

  const openTask = (task: (typeof tasks)[number]) => {
    if (task.route === 'adhkar') onNavigate('adhkar', { adhkarCat: task.category });
    else onNavigate(task.route as AppRoute);
  };

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl bg-[#0E3B2E] border border-[#2F6B52] px-4 py-5 text-center">
        <div className="absolute right-5 top-0 flex flex-col items-center">
          <div className="w-px h-8 bg-gradient-to-b from-[#DFCFA9] to-[#B89348]" />
          <div className="text-4xl drop-shadow-[0_0_10px_rgba(223,207,169,.8)]" aria-label="فانوس رمضان">🏮</div>
          <div className="-mt-1 rounded-full border border-[#DFCFA9]/60 bg-[#08271E]/80 px-3 py-1 text-[10px] font-bold text-[#DFCFA9] shadow-lg">
            باقي {toArabicDigits(daysUntilRamadan)} يومًا على رمضان
          </div>
        </div>

        <p className="font-quran text-xl sm:text-2xl leading-relaxed text-[#BFE8C9]">
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </p>
        <p className="mt-2 text-xs sm:text-sm text-[#DFCFA9]">
          {hijriDate.replace(/[^ء-ي]+$/, '')} هـ • {gregorianDate}
        </p>
      </section>

      <DailyStoriesStrip />

      <section className="rounded-[26px] bg-[#123E31] border border-[#2F6B52] p-4 sm:p-5 text-[#F7F2E7] shadow-[0_12px_30px_rgba(8,39,30,.18)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#F5C75B]/15 border border-[#D8B85B]/30 flex items-center justify-center">
              {isMorning ? <Sun className="w-5 h-5 text-[#F5C75B]" /> : <Moon className="w-5 h-5 text-[#DDEBFF]" />}
            </div>
            <div>
              <h2 className="font-bold text-lg">{isMorning ? 'صباح الخير' : 'مساء الخير'}</h2>
              <p className="text-xs text-[#A9CABA] mt-0.5">يومي، أنجزت {toArabicDigits(completedTasks)} من ٤</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('tracker')}
              className="min-h-8 px-3 rounded-lg bg-[#175943] border border-[#2F6B52] text-xs font-bold"
            >
              تعديل
            </button>
            <div className="w-12 h-12 rounded-full border-4 border-[#2F6B52] border-t-[#E5C668] flex items-center justify-center text-xs font-bold tabular-nums">
              {toArabicDigits(completion)}%
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <article className="rounded-2xl bg-[#1B4E3C] border border-[#3B8064] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">أذكار {isMorning ? 'الصباح' : 'المساء'}</h3>
                <div className="mt-2 h-1.5 w-36 rounded-full bg-[#0A2D22] overflow-hidden">
                  <div className="h-full rounded-full bg-[#DFCFA9]" style={{ width: entry.morningAdhkar || entry.eveningAdhkar ? '100%' : '0%' }} />
                </div>
                <p className="mt-1.5 text-[11px] text-[#A9CABA]">{entry.morningAdhkar || entry.eveningAdhkar ? '٨ من ٨' : '٠ من ٨'}</p>
              </div>
              <button
                type="button"
                onClick={() => openTask(tasks[isMorning ? 0 : 1])}
                className="min-h-10 px-4 rounded-xl bg-[#E0C46C] text-[#08271E] text-xs font-bold"
              >
                ابدأ الآن
              </button>
            </div>
          </article>

          {isMorning ? (
            <>
              <button type="button" onClick={() => openTask(tasks[1])} className="w-full min-h-14 rounded-xl border border-[#2F6B52] bg-[#102F25]/70 px-4 flex items-center justify-between text-right">
                <span className="text-sm font-semibold">أذكار المساء</span>
                <span className="flex items-center gap-2">{entry.eveningAdhkar && <span className="text-xs text-[#9FE0B5]">تم الإنجاز</span>}<ChevronLeft className="w-4 h-4 text-[#DFCFA9]" /></span>
              </button>
              <button type="button" onClick={() => openTask(tasks[2])} className="w-full min-h-14 rounded-xl border border-[#2F6B52] bg-[#102F25]/70 px-4 flex items-center justify-between text-right">
                <span className="text-sm font-semibold">أذكار النوم</span>
                <span className="flex items-center gap-2">{entry.sleepAdhkar && <span className="text-xs text-[#9FE0B5]">تم الإنجاز</span>}<ChevronLeft className="w-4 h-4 text-[#DFCFA9]" /></span>
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => openTask(tasks[0])} className="w-full min-h-14 rounded-xl border border-[#2F6B52] bg-[#102F25]/70 px-4 flex items-center justify-between text-right">
                <span className="text-sm font-semibold">أذكار الصباح</span>
                <span className="flex items-center gap-2">{entry.morningAdhkar && <span className="text-xs text-[#9FE0B5]">تم الإنجاز</span>}<ChevronLeft className="w-4 h-4 text-[#DFCFA9]" /></span>
              </button>
              <button type="button" onClick={() => openTask(tasks[2])} className="w-full min-h-14 rounded-xl border border-[#2F6B52] bg-[#102F25]/70 px-4 flex items-center justify-between text-right">
                <span className="text-sm font-semibold">أذكار النوم</span>
                <span className="flex items-center gap-2">{entry.sleepAdhkar && <span className="text-xs text-[#9FE0B5]">تم الإنجاز</span>}<ChevronLeft className="w-4 h-4 text-[#DFCFA9]" /></span>
              </button>
            </>
          )}
        </div>

        <button type="button" onClick={() => onNavigate('tracker')} className="mt-4 w-full min-h-10 text-[#E5C668] text-xs font-bold">
          عرض كل مهام اليوم (٤)
        </button>
      </section>

      <section className="rounded-[26px] border border-[#2F6B52] bg-[#102F25] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#F7F2E7]">السبحة الرقمية</h2>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setTasbihScale((value) => Math.max(.75, value - .1))} className="w-8 h-8 rounded-lg border border-[#2F6B52] text-[#DFCFA9] text-xs" aria-label="تصغير السبحة">A−</button>
            <button type="button" onClick={() => setTasbihScale((value) => Math.min(1.25, value + .1))} className="w-8 h-8 rounded-lg border border-[#2F6B52] text-[#DFCFA9] text-xs" aria-label="تكبير السبحة">A+</button>
          </div>
        </div>
        <div className="flex items-center justify-center gap-5" style={{ transform: `scale(${tasbihScale})` }}>
          <button type="button" onClick={incrementTasbih} className="w-32 h-32 rounded-full border-4 border-[#B89348] bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-center text-4xl font-bold tabular-nums shadow-lg">
            {toArabicDigits(tasbih.currentCount)}
          </button>
        </div>
        <div className="mt-3 flex items-center justify-center gap-2">
          <button type="button" onClick={incrementTasbih} className="min-h-10 px-5 rounded-xl bg-[#175943] text-[#F7F2E7] text-xs font-bold"><Plus className="inline w-4 h-4 ml-1" />تسبيح</button>
          <button type="button" onClick={() => saveTasbih({ ...tasbih, currentCount: 0 })} className="min-h-10 px-5 rounded-xl border border-[#2F6B52] text-[#DFCFA9] text-xs font-bold"><RotateCcw className="inline w-4 h-4 ml-1" />تصفير</button>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <article className="rounded-2xl bg-[#102F25] border border-[#2F6B52] p-4">
          <h2 className="text-sm font-bold text-[#8BE0A8]">سؤال اليوم</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#F7F2E7]">{question.question}</p>
          <div className="mt-3 grid gap-2">
            {question.options.map((option, index) => (
              <button key={option} type="button" disabled={selectedAnswer !== null} onClick={() => setSelectedAnswer(index)}
                className={`min-h-9 rounded-xl border px-3 text-right text-xs ${
                  selectedAnswer !== null && index === question.answer ? 'border-[#72C78F] bg-[#175943] text-[#F7F2E7]' :
                  selectedAnswer === index ? 'border-red-400 bg-red-950/30 text-red-200' : 'border-[#2F6B52] text-[#DDE8E1]'
                }`}>{option}</button>
            ))}
          </div>
          {selectedAnswer !== null && <p className="mt-2 text-[11px] text-[#DFCFA9]">{question.explanation}</p>}
        </article>
        <button type="button" onClick={() => setExpandedCard(expandedCard === 'fact' ? null : 'fact')} className="rounded-2xl bg-[#102F25] border border-[#2F6B52] p-4 text-right">
          <h2 className="text-sm font-bold text-[#8BE0A8]">هل تعلم؟</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#F7F2E7]">{fact.text}</p>
          {expandedCard === 'fact' && <p className="mt-2 text-[10px] text-[#DFCFA9]">{fact.reference}</p>}
        </button>
        <button type="button" onClick={() => setExpandedCard(expandedCard === 'story' ? null : 'story')} className="rounded-2xl bg-[#102F25] border border-[#2F6B52] p-4 text-right">
          <h2 className="text-sm font-bold text-[#8BE0A8]">قصة دينية · {story.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#F7F2E7]">{story.text}</p>
          {expandedCard === 'story' && <p className="mt-2 text-[10px] text-[#DFCFA9]">{story.reference}</p>}
        </button>
      </section>
    </div>
  );
};
