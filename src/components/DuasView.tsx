import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, ChevronLeft, Copy, Share2 } from 'lucide-react';
import duasRaw from '../data/duas.json';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { buildWhatsAppShareUrl, shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { DuaItem } from '../types';

const duas = duasRaw as DuaItem[];

const CAT_META: { id: DuaItem['category']; label: string; desc: string }[] = [
  { id: 'rizq', label: 'أدعية الرزق', desc: 'الكفاية بالحلال وقضاء الدين والتوكل' },
  { id: 'healing', label: 'أدعية الشفاء', desc: 'طلب العافية والشفاء للمريض' },
  { id: 'relief', label: 'أدعية فك الكرب', desc: 'تفريج الهم والحزن والشدائد' },
  { id: 'parents', label: 'أدعية للوالدين', desc: 'الرحمة والمغفرة والإحسان للوالدين' },
];

interface Props {
  onOpenMushafPage: (page: number) => void;
}

export const DuasView: React.FC<Props> = ({ onOpenMushafPage }) => {
  const [selectedCat, setSelectedCat] = useState<'all' | DuaItem['category']>('all');
  const [openDua, setOpenDua] = useState<DuaItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const pushedDuaRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'dua-detail' && pushedDuaRef.current) {
        pushedDuaRef.current = false;
        setOpenDua(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openDuaItem = (dua: DuaItem) => {
    if (!pushedDuaRef.current) {
      pushSubViewHistory('dua-detail', 'duas');
      pushedDuaRef.current = true;
    }
    setOpenDua(dua);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const closeDua = () => {
    if (pushedDuaRef.current) {
      window.history.back();
    } else {
      setOpenDua(null);
    }
  };

  const visibleDuas = useMemo(
    () => (selectedCat === 'all' ? duas : duas.filter((d) => d.category === selectedCat)),
    [selectedCat]
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleShare = async (dua: DuaItem) => {
    const content = `${dua.title}\n\n${dua.text}\n(${dua.reference})`;
    const res = await shareIslamicText(dua.title, content);
    if (res === 'copied') {
      setCopiedId(dua.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    }
  };

  // Single Dua Reading View
  if (openDua) {
    const shareText = `${openDua.title}\n\n${openDua.text}\n(${openDua.reference})`;
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={closeDua}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer min-h-[40px]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى قائمة الأدعية</span>
        </button>

        <article className="p-6 sm:p-8 rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-5 shadow-sm">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
              {CAT_META.find((c) => c.id === openDua.category)?.label}
            </div>
            <h2 className="text-xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              {openDua.title}
            </h2>
          </div>

          <p className="font-quran text-2xl sm:text-3xl leading-[2.2] text-[#0E3B2E] dark:text-[#F7F2E7]">
            {openDua.text}
          </p>

          <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
            المصدر: {openDua.reference}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleShare(openDua)}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>مشاركة</span>
            </button>

            <a
              href={buildWhatsAppShareUrl(shareText)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#175943] text-[#F7F2E7] text-xs font-semibold"
            >
              <span>واتساب</span>
            </a>

            <button
              type="button"
              onClick={() => handleCopy(openDua.id, shareText)}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
            >
              {copiedId === openDua.id ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              <span>{copiedId === openDua.id ? 'تم النسخ' : 'نسخ'}</span>
            </button>

            {openDua.page && (
              <button
                type="button"
                onClick={() => onOpenMushafPage(openDua.page!)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl border border-[#B89348] text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>المصحف ص {toArabicDigits(openDua.page)}</span>
              </button>
            )}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Category Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {CAT_META.map((cat) => {
          const active = selectedCat === cat.id;
          const count = duas.filter((d) => d.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(active ? 'all' : cat.id)}
              className={`p-3.5 rounded-2xl border text-right transition-colors cursor-pointer min-h-[76px] flex flex-col justify-between ${
                active
                  ? 'bg-[#0E3B2E] text-[#F7F2E7] border-[#0E3B2E]'
                  : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348]'
              }`}
            >
              <div className={`text-xs font-bold ${active ? 'text-[#FFFCF5]' : 'text-[#0E3B2E] dark:text-[#F7F2E7]'}`}>
                {cat.label}
              </div>
              <div className={`text-[11px] tabular-nums mt-1 ${active ? 'text-[#DFCFA9]' : 'text-[#5C6B63] dark:text-[#8DA399]'}`}>
                {toArabicDigits(count)} أدعية
              </div>
            </button>
          );
        })}
      </section>

      {/* Filter Indicator */}
      {selectedCat !== 'all' && (
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
            {CAT_META.find((c) => c.id === selectedCat)?.label}
          </span>
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className="text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] underline cursor-pointer"
          >
            عرض الكل
          </button>
        </div>
      )}

      {/* Duas List */}
      <section className="space-y-2.5">
        {visibleDuas.map((dua) => (
          <article
            key={dua.id}
            className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors overflow-hidden"
          >
            <button
              type="button"
              onClick={() => openDuaItem(dua)}
              className="w-full p-4 text-right flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  {dua.title}
                </div>
                <p className="font-quran text-lg text-[#1B2B25] dark:text-[#EDE5D2] line-clamp-1">
                  {dua.text}
                </p>
                <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                  {dua.reference}
                </div>
              </div>
              <ChevronLeft className="w-4 h-4 text-[#5C6B63] shrink-0" />
            </button>

            <div className="px-4 py-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => handleCopy(dua.id, `${dua.title}\n${dua.text}\n(${dua.reference})`)}
                aria-label="نسخ الدعاء"
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
              >
                {copiedId === dua.id ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => handleShare(dua)}
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full hover:bg-black/5 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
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
