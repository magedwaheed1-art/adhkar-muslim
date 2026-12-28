import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  Search,
  Share2,
  X,
} from 'lucide-react';
import qaRaw from '../data/islamicQA.json';
import { normalizeArabic } from '../lib/challenge';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { QaItem } from '../types';

const qaList = qaRaw as QaItem[];

const CATEGORIES = [
  'الكل',
  'القرآن الكريم',
  'السيرة النبوية',
  'الأنبياء',
  'العقيدة',
  'الفقه والعبادات',
  'الصحابة والتاريخ',
];

export const IslamicQAView: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [query, setQuery] = useState('');
  const [showAllAnswers, setShowAllAnswers] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const nq = normalizeArabic(query);
    return qaList.filter((item) => {
      if (selectedCategory !== 'الكل' && item.category !== selectedCategory) return false;
      if (!nq) return true;
      const haystack = normalizeArabic(
        `${item.category} ${item.question} ${item.answer} ${item.reference}`
      );
      return haystack.includes(nq);
    });
  }, [selectedCategory, query]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (item: QaItem) => {
    const text = `س: ${item.question}\nج: ${item.answer}\n(${item.reference})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async (item: QaItem) => {
    const text = `س: ${item.question}\nج: ${item.answer}\n(${item.reference})`;
    const res = await shareIslamicText('سؤال وجواب ديني', text);
    if (res === 'copied') {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header card */}
      <section className="rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] p-4 sm:p-5 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#B89348]/25 border border-[#DFCFA9]/40 flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5 text-[#DFCFA9]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#FFFCF5]">أسئلة وأجوبة دينية</h2>
            <p className="text-xs text-[#DFCFA9]/90 mt-0.5 leading-relaxed">
              موسوعة مبسطة للقراءة والمراجعة والبحث في القرآن والسيرة والأنبياء والفقه.
            </p>
          </div>
        </div>
      </section>

      {/* Search + Show/Hide Quiz Mode Toggle */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63] dark:text-[#8DA399] pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الأسئلة والأجوبة..."
            className="w-full min-h-[44px] pr-10 pl-9 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] focus:border-[#B89348] text-sm outline-none placeholder:text-[#5C6B63]/75 dark:placeholder:text-[#8DA399]/75"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="w-7 h-7 rounded-full absolute left-2 top-1/2 -translate-y-1/2 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAllAnswers((prev) => !prev);
            setRevealedIds(new Set());
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer whitespace-nowrap shrink-0"
        >
          {showAllAnswers ? (
            <>
              <EyeOff className="w-4 h-4" />
              <span>وضع الاختبار (إخفاء الأجوبة)</span>
            </>
          ) : (
            <>
              <Eye className="w-4 h-4" />
              <span>إظهار جميع الأجوبة</span>
            </>
          )}
        </button>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          const count =
            cat === 'الكل' ? qaList.length : qaList.filter((q) => q.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 px-3.5 min-h-[36px] rounded-full text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0E3B2E] border-[#0E3B2E] text-[#F7F2E7] shadow-xs'
                  : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] text-[#1B2B25] dark:text-[#EDE5D2] hover:border-[#B89348]'
              }`}
            >
              {cat} <span className={active ? 'text-[#DFCFA9]' : 'text-[#5C6B63] dark:text-[#8DA399]'}>({toArabicDigits(count)})</span>
            </button>
          );
        })}
      </div>

      {/* Count */}
      <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] px-1">
        عدد الأسئلة المعروضة: {toArabicDigits(filtered.length)}
      </div>

      {/* Q&A Cards */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-2">
          <p className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
            لم يتم العثور على أسئلة مطابقة
          </p>
          <p className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
            جرّب البحث بكلمة أخرى أو تصفح قسمًا مختلفًا.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const isAnswerVisible = showAllAnswers || revealedIds.has(item.id);
            return (
              <article
                key={item.id}
                className="p-4 sm:p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-[#B89348]/15 text-[10.5px] font-bold text-[#93702C] dark:text-[#DFCFA9]">
                    {item.category}
                  </span>
                  <span className="text-[11px] font-semibold text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                    سؤال {toArabicDigits(idx + 1)}
                  </span>
                </div>

                <h3 className="text-sm sm:text-[15.5px] font-bold text-[#0E3B2E] dark:text-[#F7F2E7] leading-relaxed">
                  {item.question}
                </h3>

                {isAnswerVisible ? (
                  <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-2.5">
                    <p className="text-sm leading-[1.9] text-[#1B2B25] dark:text-[#EDE5D2]">
                      <span className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">الجواب: </span>
                      {item.answer}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                        المصدر: {item.reference}
                      </span>
                      <div className="flex items-center gap-1">
                        {!showAllAnswers && (
                          <button
                            type="button"
                            onClick={() => toggleReveal(item.id)}
                            className="px-2.5 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold text-[#5C6B63] dark:text-[#A6B8AF] cursor-pointer"
                          >
                            إخفاء
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          aria-label="نسخ السؤال والجواب"
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === item.id ? 'نُسخ' : 'نسخ'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShare(item)}
                          aria-label="مشاركة السؤال والجواب"
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>مشاركة</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleReveal(item.id)}
                    className="w-full py-2.5 rounded-xl bg-[#0E3B2E]/6 dark:bg-[#B89348]/15 border border-dashed border-[#B89348]/60 text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] hover:bg-[#0E3B2E]/10 cursor-pointer transition-colors"
                  >
                    اضغط لإظهار الإجابة
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
