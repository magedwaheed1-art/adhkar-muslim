import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  Flame,
  Trophy,
} from 'lucide-react';
import {
  computeCurrentStreak,
  DAILY_CHALLENGES,
  getDateKeyOffset,
  getDayIndex,
  getTodayChallenge,
  readChallengeProgress,
  toggleTodayChallengeCompletion,
} from '../lib/challenge';
import { getTodayKey, toArabicDigits } from '../lib/storage';
import { AppRoute, ChallengeProgress } from '../types';

interface Props {
  onNavigate: (route: AppRoute, options?: { page?: number; adhkarCat?: number }) => void;
}

const WEEKDAY_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

const CATEGORY_LABELS: Record<string, string> = {
  quran: 'القرآن الكريم',
  dhikr: 'ذكر وتسبيح',
  sunnah: 'سنة نبوية',
  charity: 'صدقة وإحسان',
  prayer: 'صلاة وقيام',
};

export const DailyChallengeView: React.FC<Props> = ({ onNavigate }) => {
  const [progress, setProgress] = useState<ChallengeProgress>(() => readChallengeProgress());

  const todayKey = getTodayKey();
  const todayChallenge = useMemo(() => getTodayChallenge(), []);
  const isDoneToday = progress.completedDates.includes(todayKey);
  const currentStreak = useMemo(
    () => computeCurrentStreak(progress.completedDates),
    [progress.completedDates]
  );

  const last7Days = useMemo(() => {
    const set = new Set(progress.completedDates);
    return Array.from({ length: 7 }, (_, i) => {
      const daysAgo = 6 - i;
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      const key = getDateKeyOffset(daysAgo);
      return {
        key,
        dayName: WEEKDAY_SHORT[d.getDay()],
        dayNum: d.getDate(),
        done: set.has(key),
        isToday: daysAgo === 0,
      };
    });
  }, [progress.completedDates]);

  const upcomingChallenges = useMemo(() => {
    const baseIdx = getDayIndex();
    return Array.from({ length: 5 }, (_, i) => {
      const idx = (baseIdx + i + 1) % DAILY_CHALLENGES.length;
      return { offset: i + 1, item: DAILY_CHALLENGES[idx] };
    });
  }, []);

  const handleToggleToday = () => {
    const next = toggleTodayChallengeCompletion();
    setProgress(next);
  };

  return (
    <div className="space-y-4">
      {/* Main Today's Challenge Card */}
      <section className="rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] p-5 sm:p-6 shadow-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#B89348] text-[#08271E] text-[11px] font-bold">
            <Trophy className="w-3.5 h-3.5" />
            <span>تحدي اليوم · {CATEGORY_LABELS[todayChallenge.category] || 'عبادة'}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#DFCFA9] tabular-nums">
            <Flame className="w-4 h-4 text-[#E6B85C]" />
            <span>{toArabicDigits(currentStreak)} {currentStreak === 1 ? 'يوم متتالي' : currentStreak === 2 ? 'يومان متتاليان' : 'أيام متتالية'}</span>
          </span>
        </div>

        <div className="space-y-2">
          <h2 className="font-quran text-2xl sm:text-3xl font-bold text-[#FFFCF5] leading-snug">
            {todayChallenge.title}
          </h2>
          <p className="text-sm leading-relaxed text-[#EDE5D2]/90">
            {todayChallenge.description}
          </p>
          <div className="text-xs font-semibold text-[#DFCFA9]">
            الهدف اليوم: {todayChallenge.targetText}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleToggleToday}
            className={`flex-1 min-h-[48px] px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
              isDoneToday
                ? 'bg-[#B89348] text-[#08271E] shadow-sm'
                : 'bg-[#FFFCF5] text-[#0E3B2E] hover:bg-[#F7F2E7]'
            }`}
          >
            <Check className={`w-5 h-5 ${isDoneToday ? 'stroke-[3]' : ''}`} />
            <span>{isDoneToday ? 'تم إنجاز تحدي اليوم ✓' : 'أنجزت التحدي — علّم عليه'}</span>
          </button>

          {todayChallenge.actionRoute && (
            <button
              type="button"
              onClick={() =>
                onNavigate(todayChallenge.actionRoute!, {
                  ...(todayChallenge.actionPage ? { page: todayChallenge.actionPage } : {}),
                  ...(todayChallenge.adhkarCat ? { adhkarCat: todayChallenge.adhkarCat } : {}),
                })
              }
              className="min-h-[48px] px-4 rounded-2xl border border-[#DFCFA9]/50 hover:bg-white/10 text-[#FFFCF5] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{todayChallenge.actionLabel || 'ابدأ الآن'}</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Streak Stats Row */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-1">
          <Flame className="w-5 h-5 text-[#B89348] mx-auto" />
          <div className="text-xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
            {toArabicDigits(currentStreak)}
          </div>
          <div className="text-[11px] font-semibold text-[#5C6B63] dark:text-[#8DA399]">
            أيام ورا بعض
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-1">
          <Trophy className="w-5 h-5 text-[#B89348] mx-auto" />
          <div className="text-xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
            {toArabicDigits(progress.bestStreak)}
          </div>
          <div className="text-[11px] font-semibold text-[#5C6B63] dark:text-[#8DA399]">
            أفضل سلسلة
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-1">
          <Award className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9] mx-auto" />
          <div className="text-xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
            {toArabicDigits(progress.completedDates.length)}
          </div>
          <div className="text-[11px] font-semibold text-[#5C6B63] dark:text-[#8DA399]">
            إجمالي التحديات
          </div>
        </div>
      </section>

      {/* Last 7 days visual streak tracker */}
      <section className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
        <h3 className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
          سلسلة آخر ٧ أيام
        </h3>
        <div className="grid grid-cols-7 gap-1.5">
          {last7Days.map((day) => (
            <div key={day.key} className="flex flex-col items-center gap-1.5">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center border text-xs font-bold transition-colors ${
                  day.done
                    ? 'bg-[#0E3B2E] border-[#B89348] text-[#DFCFA9]'
                    : day.isToday
                    ? 'border-[#B89348] border-dashed bg-[#B89348]/10 text-[#0E3B2E] dark:text-[#DFCFA9]'
                    : 'bg-[#F7F2E7] dark:bg-[#091914] border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63] dark:text-[#8DA399]'
                }`}
              >
                {day.done ? <Check className="w-4 h-4" /> : toArabicDigits(day.dayNum)}
              </div>
              <span
                className={`text-[10px] ${
                  day.isToday
                    ? 'font-bold text-[#0E3B2E] dark:text-[#DFCFA9]'
                    : 'text-[#5C6B63] dark:text-[#8DA399]'
                }`}
              >
                {day.isToday ? 'اليوم' : day.dayName}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Upcoming Challenges Preview */}
      <section className="space-y-2">
        <h3 className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9] px-1">
          تحديات الأيام القادمة
        </h3>
        <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
          {upcomingChallenges.map(({ offset, item }) => (
            <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#1B2B25] dark:text-[#F7F2E7] truncate">
                  {item.title}
                </div>
                <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] truncate mt-0.5">
                  {item.targetText}
                </div>
              </div>
              <span className="shrink-0 text-[10.5px] font-semibold px-2 py-1 rounded-lg bg-[#F7F2E7] dark:bg-[#091914] text-[#93702C] dark:text-[#DFCFA9] whitespace-nowrap">
                {offset === 1 ? 'غدًا' : `بعد ${toArabicDigits(offset)} أيام`}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
