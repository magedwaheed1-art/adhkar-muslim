import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Scale,
  Search,
  Share2,
  X,
} from 'lucide-react';
import fatwasRaw from '../data/fatwas.json';
import { normalizeArabic } from '../lib/challenge';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { FatwaItem } from '../types';

const fatwas = fatwasRaw as FatwaItem[];

const CATEGORIES = [
  'الكل',
  'الطهارة',
  'الصلاة',
  'الصيام',
  'الزكاة',
  'الحج والعمرة',
  'القرآن والأذكار',
  'المعاملات والآداب',
  'الأسرة',
];

export const FatwasView: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(fatwas[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const nq = normalizeArabic(query);
    return fatwas.filter((item) => {
      if (selectedCategory !== 'الكل' && item.category !== selectedCategory) return false;
      if (!nq) return true;
      const haystack = normalizeArabic(
        `${item.category} ${item.question} ${item.answer} ${item.source}`
      );
      return haystack.includes(nq);
    });
  }, [selectedCategory, query]);

  const handleCopy = async (item: FatwaItem) => {
    const text = `س: ${item.question}\nج: ${item.answer}\n(${item.source})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async (item: FatwaItem) => {
    const text = `س: ${item.question}\nج: ${item.answer}\n(${item.source})`;
    const res = await shareIslamicText(item.category, text);
    if (res === 'copied') {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header card */}
      <section className="rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] p-4 sm:p-5 flex items-center gap-3.5 shadow-sm">
        <div className="w-11 h-11 rounded-2xl bg-[#B89348]/25 border border-[#DFCFA9]/40 flex items-center justify-center shrink-0">
          <Scale className="w-5 h-5 text-[#DFCFA9]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-[#FFFCF5]">الفتاوى الدينية الميسرة</h2>
          <p className="text-xs text-[#DFCFA9]/90 mt-0.5 leading-relaxed">
            أحكام شرعية موثوقة مرتبة حسب الموضوع في الطهارة والصلاة والصيام والزكاة وغيرها — تعمل دون إنترنت.
          </p>
        </div>
      </section>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63] dark:text-[#8DA399] pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث في الفتاوى (مثال: المسح على الجوربين، صيام، زكاة...)"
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

      {/* Topic filter tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          const count =
            cat === 'الكل' ? fatwas.length : fatwas.filter((f) => f.category === cat).length;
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

      {/* Results count */}
      <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] px-1">
        {filtered.length === fatwas.length
          ? `إجمالي الفتاوى: ${toArabicDigits(filtered.length)}`
          : `نتائج البحث: ${toArabicDigits(filtered.length)} فتوى`}
      </div>

      {/* Fatwa accordion list */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-2">
          <p className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
            لا توجد نتائج مطابقة لبحثك
          </p>
          <p className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
            جرّب كلمة بحث أخرى أو اختر موضوعًا مختلفًا من الأعلى.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const isOpen = expandedId === item.id;
            return (
              <article
                key={item.id}
                className={`rounded-2xl border transition-colors overflow-hidden ${
                  isOpen
                    ? 'bg-[#FFFCF5] dark:bg-[#102820] border-[#B89348]/80 shadow-xs'
                    : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : item.id)}
                  className="w-full p-4 flex items-start justify-between gap-3 text-right cursor-pointer"
                >
                  <div className="min-w-0 space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-[#0E3B2E]/8 dark:bg-[#B89348]/20 text-[10.5px] font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                      {item.category}
                    </span>
                    <h3 className="text-sm sm:text-[15px] font-bold text-[#0E3B2E] dark:text-[#F7F2E7] leading-relaxed">
                      {item.question}
                    </h3>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-[#93702C] dark:text-[#DFCFA9] shrink-0 mt-1 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-3">
                    <p className="text-sm leading-[1.95] text-[#1B2B25] dark:text-[#EDE5D2]">
                      {item.answer}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5DCC6]/50 dark:border-[#1E4739]/70">
                      <span className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                        الدليل/المصدر: {item.source}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          aria-label="نسخ الفتوى"
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === item.id ? 'تم النسخ' : 'نسخ'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShare(item)}
                          aria-label="مشاركة الفتوى"
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>مشاركة</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Disclaimer note */}
      <p className="text-[11px] leading-relaxed text-[#5C6B63] dark:text-[#8DA399] px-1 pt-1">
        تنبيه: هذه الفتاوى عامة ميسرة للتثقيف الفقهي، وفي المسائل الشخصية الدقيقة أو النوازل الخاصة يُرجى استشارة أهل العلم الثقات أو دار الإفتاء المعتمدة.
      </p>
    </div>
  );
};
