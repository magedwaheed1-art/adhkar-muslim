import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Heart,
  Moon,
  RotateCcw,
  Search,
  Share2,
  Sun,
} from 'lucide-react';
import adhkarRaw from '../data/adhkar.json';
import morningEveningRaw from '../data/morningEveningAdhkar.json';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { shareIslamicText } from '../lib/share';
import { getTodayKey, readStorage, STORAGE_KEYS, toArabicDigits, writeStorage } from '../lib/storage';
import { DhikrCategory, DhikrItem } from '../types';

const allCategories = adhkarRaw as DhikrCategory[];
const morningEvening = morningEveningRaw as {
  morning: DhikrItem[];
  evening: DhikrItem[];
};

const MORNING_CAT: DhikrCategory = {
  id: 1001,
  category: 'أذكار الصباح',
  items: morningEvening.morning,
};

const EVENING_CAT: DhikrCategory = {
  id: 1002,
  category: 'أذكار المساء',
  items: morningEvening.evening,
};

// Replace combined id=1 with two completely separate Morning & Evening categories
const categories: DhikrCategory[] = [
  MORNING_CAT,
  EVENING_CAT,
  ...allCategories.filter((c) => c.id !== 1),
];

interface Props {
  initialCategoryId?: number | null;
}

interface ProgressMap {
  date: string;
  counts: Record<string, number>;
}

const FEATURED_IDS = [1001, 1002, 2, 3, 27, 34, 35, 96];

export const AdhkarView: React.FC<Props> = ({ initialCategoryId = null }) => {
  const [selectedCatId, setSelectedCatId] = useState<number | null>(initialCategoryId);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'favs'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(null);
  const [presentationMode, setPresentationMode] = useState<'normal' | 'focus'>('normal');
  const [focusExit, setFocusExit] = useState<{ key: string; direction: 'left' | 'right' } | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});

  const [favs, setFavs] = useState<number[]>(() =>
    readStorage<number[]>(STORAGE_KEYS.adhkarFavs, [1001, 1002, 2, 27])
  );

  const [progress, setProgress] = useState<ProgressMap>(() => {
    const today = getTodayKey();
    const saved = readStorage<ProgressMap | null>(STORAGE_KEYS.adhkarProgress, null);
    if (saved && saved.date === today) return saved;
    return { date: today, counts: {} };
  });

  const pushedSubViewRef = useRef(false);

  useEffect(() => {
    if (initialCategoryId !== null) {
      // Map legacy id=1 to Morning by default
      setSelectedCatId(initialCategoryId === 1 ? 1001 : initialCategoryId);
      setActiveItemIndex(0);
    }
  }, [initialCategoryId]);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'adhkar-cat' && pushedSubViewRef.current) {
        pushedSubViewRef.current = false;
        setSelectedCatId(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openCategory = (catId: number) => {
    if (!pushedSubViewRef.current) {
      pushSubViewHistory('adhkar-cat', 'adhkar');
      pushedSubViewRef.current = true;
    }
    setSelectedCatId(catId);
    setActiveItemIndex(0);
  };

  const closeCategory = () => {
    if (pushedSubViewRef.current) {
      pushedSubViewRef.current = false;
      window.history.back();
    } else {
      setSelectedCatId(null);
    }
  };

  const activeCategory = useMemo(
    () => (selectedCatId ? categories.find((c) => c.id === selectedCatId) || null : null),
    [selectedCatId]
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim();
    const base = tab === 'favs' ? categories.filter((c) => favs.includes(c.id)) : categories;
    if (!q) return base;
    return base.filter(
      (c) => c.category.includes(q) || c.items.some((item) => item.text.includes(q))
    );
  }, [search, tab, favs]);

  const toggleFav = (id: number) => {
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
    setFavs(next);
    writeStorage(STORAGE_KEYS.adhkarFavs, next);
  };

  /**
   * Decrement remaining count on every tap; when remaining reaches 0:
   * - mark completed
   * - smoothly auto-scroll to the very next unfinished dhikr below it!
   */
  const decrementDhikr = (cat: DhikrCategory, itemIndex: number) => {
    const item = cat.items[itemIndex];
    const key = `${cat.id}:${item.id}`;
    const doneSoFar = progress.counts[key] || 0;
    const remaining = Math.max(0, item.count - doneSoFar);
    if (remaining <= 0) return;

    const nextDone = doneSoFar + 1;
    const finishedNow = nextDone >= item.count;

    if (navigator.vibrate) {
      try {
        navigator.vibrate(finishedNow ? [30, 45, 30] : 15);
      } catch {
        // ignore
      }
    }

    const nextCounts = { ...progress.counts, [key]: nextDone };
    const next: ProgressMap = { date: getTodayKey(), counts: nextCounts };
    setProgress(next);
    writeStorage(STORAGE_KEYS.adhkarProgress, next);

    if (finishedNow) {
      // Find next dhikr right below it (or next incomplete one)
      let nextIdx = -1;
      for (let i = itemIndex + 1; i < cat.items.length; i++) {
        const k = `${cat.id}:${cat.items[i].id}`;
        if ((nextCounts[k] || 0) < cat.items[i].count) {
          nextIdx = i;
          break;
        }
      }
      if (presentationMode === 'focus') {
        setFocusExit({ key, direction: itemIndex % 2 === 0 ? 'left' : 'right' });
        window.setTimeout(() => {
          setActiveItemIndex(nextIdx);
          setFocusExit(null);
        }, 500);
      } else if (nextIdx !== -1) {
        setActiveItemIndex(nextIdx);
        const nextKey = `${cat.id}:${cat.items[nextIdx].id}`;
        window.setTimeout(() => {
          const el = itemRefs.current[nextKey];
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 500);
      }
    } else {
      setActiveItemIndex(itemIndex);
    }
  };

  const resetCategory = (cat: DhikrCategory) => {
    const nextCounts = { ...progress.counts };
    cat.items.forEach((it) => {
      delete nextCounts[`${cat.id}:${it.id}`];
    });
    const next: ProgressMap = { date: getTodayKey(), counts: nextCounts };
    setProgress(next);
    setActiveItemIndex(0);
    writeStorage(STORAGE_KEYS.adhkarProgress, next);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleShare = async (title: string, text: string) => {
    const res = await shareIslamicText(title, text);
    if (res === 'copied') {
      setCopiedKey(title);
      window.setTimeout(() => setCopiedKey(null), 1500);
    }
  };

  if (activeCategory) {
    const completedCount = activeCategory.items.filter(
      (it) => (progress.counts[`${activeCategory.id}:${it.id}`] || 0) >= it.count
    ).length;
    const isFav = favs.includes(activeCategory.id);
    const allDone = completedCount === activeCategory.items.length;

    return (
      <div className="space-y-4">
        {/* Category Header */}
        <div className="sticky top-14 z-20 p-3.5 rounded-2xl bg-[#FFFCF5]/95 dark:bg-[#102820]/95 backdrop-blur-md border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={closeCategory}
              className="w-10 h-10 -mr-1 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer shrink-0"
              aria-label="العودة للأذكار"
            >
              <ArrowRight className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7] truncate">
                {activeCategory.category}
              </h2>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                مكتمل {toArabicDigits(completedCount)} من {toArabicDigits(activeCategory.items.length)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <div className="flex rounded-xl bg-[#EDE6D4] dark:bg-[#0D211A] p-0.5">
              <button
                type="button"
                onClick={() => setPresentationMode('normal')}
                aria-pressed={presentationMode === 'normal'}
                className={`rounded-lg px-2.5 min-h-9 text-xs font-semibold cursor-pointer ${
                  presentationMode === 'normal' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
                }`}
              >
                عادي
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstIncomplete = activeCategory.items.findIndex(
                    (item, index) => (progress.counts[`${activeCategory.id}:${item.id}`] || 0) < item.count
                  );
                  setActiveItemIndex(firstIncomplete === -1 ? null : firstIncomplete);
                  setPresentationMode('focus');
                }}
                aria-pressed={presentationMode === 'focus'}
                className={`rounded-lg px-2.5 min-h-9 text-xs font-semibold cursor-pointer ${
                  presentationMode === 'focus' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
                }`}
              >
                تركيز
              </button>
            </div>
            <button
              type="button"
              onClick={() => toggleFav(activeCategory.id)}
              aria-label="إضافة للمفضلة"
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer"
            >
              <Heart
                className={`w-5 h-5 ${
                  isFav ? 'fill-[#B89348] text-[#B89348]' : 'text-[#5C6B63] dark:text-[#8DA399]'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => resetCategory(activeCategory)}
              aria-label="إعادة تصفير العدادات"
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer text-[#5C6B63] dark:text-[#8DA399]"
            >
              <RotateCcw className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* All Completed Notice */}
        {allDone && (
          <div className="p-4 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#DFCFA9] shrink-0" />
              <span className="text-sm font-semibold">
                تقبل الله منك! أتممت جميع {activeCategory.category}.
              </span>
            </div>
            <button
              type="button"
              onClick={() => resetCategory(activeCategory)}
              className="px-3 min-h-[34px] rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              إعادة
            </button>
          </div>
        )}

        {/* Dhikr Cards — tap text OR counter to decrement, auto-advance when 0 */}
        <div className="space-y-3">
          {activeCategory.items.map((item, idx) => {
            const key = `${activeCategory.id}:${item.id}`;
            if (presentationMode === 'focus' && idx !== activeItemIndex && focusExit?.key !== key) {
              return null;
            }
            const doneSoFar = progress.counts[key] || 0;
            const remaining = Math.max(0, item.count - doneSoFar);
            const done = remaining === 0;
            const isActive = activeItemIndex === idx && !done;

            return (
              <article
                key={item.id}
                ref={(el) => {
                  itemRefs.current[key] = el;
                }}
                className={`scroll-mt-24 rounded-2xl border overflow-hidden transition-all duration-500 ${
                  presentationMode === 'focus' && focusExit?.key === key
                    ? focusExit.direction === 'left'
                      ? '-translate-x-full opacity-0'
                      : 'translate-x-full opacity-0'
                    : presentationMode === 'normal' && done
                    ? 'max-h-0 -mt-3 border-transparent !opacity-0 -translate-y-5'
                    : 'max-h-[1200px] opacity-100'
                } ${
                  done
                    ? 'bg-[#0E3B2E]/6 dark:bg-[#175943]/25 border-[#0E3B2E]/30 dark:border-[#B89348]/40'
                    : isActive
                    ? 'bg-[#FFFCF5] dark:bg-[#102820] border-[#B89348] ring-1 ring-[#B89348]/40 shadow-sm'
                    : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (presentationMode === 'normal') decrementDhikr(activeCategory, idx);
                  }}
                  className="w-full p-5 text-right cursor-pointer active:scale-[0.995] transition-transform"
                >
                  <div className="flex items-center justify-between gap-2 mb-2 text-[11px]">
                    <span className="text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                      الذكر {toArabicDigits(idx + 1)} من {toArabicDigits(activeCategory.items.length)}
                    </span>
                    {done && (
                      <span className="inline-flex items-center gap-1 font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                        <CheckCircle2 className="w-4 h-4" />
                        تم بحمد الله
                      </span>
                    )}
                  </div>
                  <p className="font-quran text-xl sm:text-2xl leading-[2.05] text-[#0E3B2E] dark:text-[#F7F2E7]">
                    {item.text}
                  </p>
                </button>

                <div className={`px-4 py-2.5 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] flex items-center gap-2 ${
                  presentationMode === 'focus' ? 'justify-center' : 'justify-between'
                }`}>
                  {/* Decrementing Countdown Button */}
                  <button
                    type="button"
                    onClick={() => decrementDhikr(activeCategory, idx)}
                    aria-label={done ? 'الذكر مكتمل' : `تسجيل الذكر، المتبقي ${remaining}`}
                    className={`inline-flex items-center justify-center gap-2 px-5 min-h-[42px] rounded-xl text-sm font-bold tabular-nums cursor-pointer active:scale-95 transition-transform ${
                      presentationMode === 'focus' ? 'w-20 h-20 rounded-full text-xl' : ''
                    } ${
                      done
                        ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                        : 'bg-[#B89348] text-[#08271E] hover:bg-[#DFCFA9]'
                    }`}
                  >
                    {done ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>مكتمل</span>
                      </>
                    ) : (
                      <span>متبقي: {toArabicDigits(remaining)}</span>
                    )}
                  </button>

                  {presentationMode === 'normal' && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] ml-1 tabular-nums hidden sm:inline">
                        المطلوب {toArabicDigits(item.count)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(key, item.text)}
                        aria-label="نسخ الذكر"
                        className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                      >
                        {copiedKey === key ? (
                          <Check className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShare(activeCategory.category, item.text)}
                        aria-label="مشاركة الذكر على واتساب أو أي تطبيق"
                        className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full hover:bg-black/5 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>مشاركة</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  const featured = categories.filter((c) => FEATURED_IDS.includes(c.id));

  return (
    <div className="space-y-5">
      {/* Dedicated Prominent Morning & Evening Cards */}
      {!search.trim() && tab === 'all' && (
        <section className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => openCategory(MORNING_CAT.id)}
            className="p-5 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] hover:bg-[#175943] transition-colors text-right cursor-pointer flex flex-col justify-between min-h-[116px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#DFCFA9]/20 flex items-center justify-center">
              <Sun className="w-5 h-5 text-[#DFCFA9]" />
            </div>
            <div className="mt-3">
              <div className="font-quran text-xl font-bold leading-tight">أذكار الصباح</div>
              <div className="text-[11px] text-[#DFCFA9] tabular-nums mt-0.5">
                {toArabicDigits(MORNING_CAT.items.length)} ذكرًا منفصلًا
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openCategory(EVENING_CAT.id)}
            className="p-5 rounded-3xl bg-[#102E25] text-[#F7F2E7] hover:bg-[#175943] transition-colors text-right cursor-pointer flex flex-col justify-between min-h-[116px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#DFCFA9]/20 flex items-center justify-center">
              <Moon className="w-5 h-5 text-[#DFCFA9]" />
            </div>
            <div className="mt-3">
              <div className="font-quran text-xl font-bold leading-tight">أذكار المساء</div>
              <div className="text-[11px] text-[#DFCFA9] tabular-nums mt-0.5">
                {toArabicDigits(EVENING_CAT.items.length)} ذكرًا منفصلًا
              </div>
            </div>
          </button>
        </section>
      )}

      {/* Search + Tabs */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في أبواب حصن المسلم..."
            className="w-full pr-10 pl-4 min-h-[46px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#0E3B2E]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDE6D4] dark:bg-[#0D211A] w-fit">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-4 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'all' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
            }`}
          >
            الكل ({toArabicDigits(categories.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('favs')}
            className={`px-4 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'favs' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
            }`}
          >
            المفضلة ({toArabicDigits(favs.length)})
          </button>
        </div>
      </div>

      {/* Featured shortcuts */}
      {!search.trim() && tab === 'all' && (
        <section>
          <h2 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] mb-2 px-1">
            الأكثر استخدامًا
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {featured.slice(2).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => openCategory(cat.id)}
                className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors text-right cursor-pointer min-h-[68px] flex flex-col justify-between"
              >
                <div className="text-xs font-bold leading-snug line-clamp-2 text-[#0E3B2E] dark:text-[#F7F2E7]">
                  {cat.category}
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#8DA399] tabular-nums mt-1">
                  {toArabicDigits(cat.items.length)} ذكر
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Full Categories List */}
      <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
        {filteredCategories.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#5C6B63]">لا توجد نتائج مطابقة للبحث.</p>
        ) : (
          filteredCategories.map((cat) => {
            const doneCount = cat.items.filter(
              (it) => (progress.counts[`${cat.id}:${it.id}`] || 0) >= it.count
            ).length;
            const isFav = favs.includes(cat.id);
            return (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-[#0E3B2E]/4 dark:hover:bg-white/5"
              >
                <button
                  type="button"
                  onClick={() => openCategory(cat.id)}
                  className="flex-1 flex items-center justify-between gap-3 text-right min-w-0 cursor-pointer min-h-[44px]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1B2B25] dark:text-[#F7F2E7] leading-snug">
                      {cat.category}
                    </div>
                    <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] tabular-nums mt-0.5">
                      {toArabicDigits(cat.items.length)} ذكر
                      {doneCount > 0 ? ` · مكتمل ${toArabicDigits(doneCount)}` : ''}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFav(cat.id)}
                  aria-label="تفضيل"
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer shrink-0"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      isFav ? 'fill-[#B89348] text-[#B89348]' : 'text-[#5C6B63] dark:text-[#8DA399]'
                    }`}
                  />
                </button>
              </div>
            );
          })
        )}
      </section>

      <p className="text-[11px] text-center text-[#5C6B63] dark:text-[#8DA399]">
        المصدر: كتاب حصن المسلم من أذكار الكتاب والسنة — الشيخ سعيد بن علي بن وهف القحطاني.
      </p>
    </div>
  );
};
