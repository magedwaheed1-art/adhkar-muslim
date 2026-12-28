import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Circle, Headphones, RotateCcw, Share2 } from 'lucide-react';
import fridayHadithsRaw from '../data/fridayHadiths.json';
import { useAudioPlayer } from '../lib/audioContext';
import { shareIslamicText } from '../lib/share';
import {
  getWeekFridayKey,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { FridayHadith } from '../types';

const hadiths = fridayHadithsRaw as FridayHadith[];

interface FridayState {
  weekKey: string;
  done: Record<string, boolean>;
  salawatCount: number;
}

const CHECKLIST = [
  { id: 'ghusl', label: 'الغُسل يوم الجمعة', note: 'سنة مؤكدة' },
  { id: 'siwak', label: 'السواك والتطيّب ولبس أحسن الثياب', note: 'آداب الجمعة' },
  { id: 'early', label: 'التبكير إلى صلاة الجمعة', note: 'أجر مضاعف' },
  { id: 'kahf', label: 'قراءة سورة الكهف', note: 'صفحة ٢٩٣' },
  { id: 'salawat', label: 'الإكثار من الصلاة على النبي ﷺ', note: 'يوم وليلة الجمعة' },
  { id: 'dua', label: 'تحرّي ساعة الاستجابة بالدعاء', note: 'خاصة آخر ساعة قبل المغرب' },
];

interface Props {
  onOpenMushafPage: (page: number) => void;
}

export const FridaySunnahView: React.FC<Props> = ({ onOpenMushafPage }) => {
  const { playSurah } = useAudioPlayer();
  const weekKey = getWeekFridayKey();

  const [state, setState] = useState<FridayState>(() => {
    const saved = readStorage<FridayState | null>(STORAGE_KEYS.friday, null);
    if (saved && saved.weekKey === weekKey) return saved;
    return { weekKey, done: {}, salawatCount: 0 };
  });

  const save = (next: FridayState) => {
    setState(next);
    writeStorage(STORAGE_KEYS.friday, next);
  };

  const toggleItem = (id: string) => {
    save({ ...state, done: { ...state.done, [id]: !state.done[id] } });
  };

  const addSalawat = () => {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(15);
      } catch {
        // ignore
      }
    }
    const count = state.salawatCount + 1;
    save({
      ...state,
      salawatCount: count,
      done: count >= 10 ? { ...state.done, salawat: true } : state.done,
    });
  };

  const completed = CHECKLIST.filter((c) => state.done[c.id]).length;

  return (
    <div className="space-y-5">
      {/* Header Progress */}
      <div className="p-5 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-quran text-2xl font-bold">سنن يوم الجمعة</h2>
            <p className="text-xs text-[#DFCFA9] mt-0.5 tabular-nums">
              أتممت {toArabicDigits(completed)} من {toArabicDigits(CHECKLIST.length)} سنن لهذا الأسبوع
            </p>
          </div>
          <button
            type="button"
            onClick={() => save({ weekKey, done: {}, salawatCount: 0 })}
            className="w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
            aria-label="إعادة ضبط القائمة"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Surah Al-Kahf Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenMushafPage(293)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>قراءة سورة الكهف</span>
          </button>
          <button
            type="button"
            onClick={() => playSurah(18)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-white/12 hover:bg-white/20 text-[#F7F2E7] text-xs font-semibold cursor-pointer"
          >
            <Headphones className="w-4 h-4" />
            <span>الاستماع للكهف</span>
          </button>
        </div>
      </div>

      {/* Checklist */}
      <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
        {CHECKLIST.map((item) => {
          const checked = Boolean(state.done[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleItem(item.id)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#0E3B2E]/4 dark:hover:bg-white/5 text-right cursor-pointer min-h-[60px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                {checked ? (
                  <CheckCircle2 className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9] shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-[#B89348]/70 shrink-0" />
                )}
                <div className="min-w-0">
                  <div
                    className={`text-sm font-semibold ${
                      checked
                        ? 'line-through text-[#5C6B63] dark:text-[#8DA399]'
                        : 'text-[#1B2B25] dark:text-[#F7F2E7]'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">{item.note}</div>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Mini Salawat Counter */}
      <button
        type="button"
        onClick={addSalawat}
        className="w-full p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#B89348]/50 hover:border-[#B89348] flex items-center justify-between gap-4 text-right cursor-pointer active:scale-[0.99] transition-transform"
      >
        <div>
          <div className="font-quran text-xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
            اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ
          </div>
          <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] mt-1">
            اضغط للعدّ (تُحفظ تلقائيًا)
          </div>
        </div>
        <div className="w-14 h-14 rounded-2xl bg-[#0E3B2E] text-[#DFCFA9] flex items-center justify-center text-xl font-bold tabular-nums shrink-0">
          {toArabicDigits(state.salawatCount)}
        </div>
      </button>

      {/* Verified Hadiths */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] px-1">
          أحاديث صحيحة في فضل الجمعة وسننها
        </h3>
        {hadiths.map((h) => (
          <article
            key={h.id}
            className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">{h.title}</span>
              <span className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">{h.source}</span>
            </div>
            <p className="text-xs sm:text-sm leading-[1.9] text-[#1B2B25] dark:text-[#EDE5D2]">
              {h.hadith}
            </p>
            <div className="pt-2 border-t border-[#E5DCC6]/60 dark:border-[#1E4739] flex justify-end">
              <button
                type="button"
                onClick={() => shareIslamicText(h.title, `${h.hadith}\n(${h.source})`)}
                className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-full hover:bg-black/5 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>مشاركة</span>
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};
