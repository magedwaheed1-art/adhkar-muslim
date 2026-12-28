import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Search, Share2, X } from 'lucide-react';
import asmaRaw from '../data/asmaUlHusna.json';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { AsmaItem } from '../types';

const asmaList = asmaRaw as AsmaItem[];

function stripTashkeel(s: string): string {
  return s.replace(/[\u064B-\u065F\u0670]/g, '');
}

export const AsmaUlHusnaView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AsmaItem | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const pushedItemRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'asma-detail' && pushedItemRef.current) {
        pushedItemRef.current = false;
        setSelected(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openItem = (item: AsmaItem) => {
    if (!pushedItemRef.current) {
      pushSubViewHistory('asma-detail', 'asma');
      pushedItemRef.current = true;
    }
    setSelected(item);
  };

  const closeItem = () => {
    if (pushedItemRef.current) {
      window.history.back();
    } else {
      setSelected(null);
    }
  };

  const filtered = useMemo(() => {
    const q = stripTashkeel(query.trim());
    if (!q) return asmaList;
    return asmaList.filter(
      (item) =>
        stripTashkeel(item.name).includes(q) ||
        item.meaning.includes(query.trim()) ||
        String(item.number) === q
    );
  }, [query]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async (key: string, item: AsmaItem) => {
    const res = await shareIslamicText(
      `من أسماء الله الحسنى: ${item.name}`,
      `${item.name}\n${item.meaning}`
    );
    if (res === 'copied') {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] text-center space-y-1">
        <p className="font-quran text-xl text-[#FFFCF5]">
          ﴿وَلِلَّهِ الْأَسْمَاءُ الْحُسْنَىٰ فَادْعُوهُ بِهَا﴾
        </p>
        <p className="text-xs text-[#DFCFA9]">اضغط على أي اسم لقراءة معناه ومشاركته</p>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث عن اسم من أسماء الله الحسنى..."
          className="w-full pr-10 pl-4 min-h-[44px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#B89348]"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {filtered.map((item) => (
          <button
            key={item.number}
            type="button"
            onClick={() => openItem(item)}
            className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors text-center space-y-1.5 cursor-pointer"
          >
            <div className="text-[10px] font-semibold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
              {toArabicDigits(item.number)}
            </div>
            <div className="font-quran text-2xl font-bold text-[#0E3B2E] dark:text-[#FFFCF5] leading-snug">
              {item.name}
            </div>
            <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] line-clamp-2 leading-relaxed">
              {item.meaning}
            </p>
          </button>
        ))}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={closeItem}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-6 shadow-2xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
                الاسم رقم {toArabicDigits(selected.number)}
              </span>
              <button
                type="button"
                onClick={closeItem}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739]">
              <h2 className="font-quran text-5xl font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                {selected.name}
              </h2>
            </div>

            <p className="text-base leading-[1.9] text-[#1B2B25] dark:text-[#EDE5D2]">
              {selected.meaning}
            </p>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleCopy('sel', `${selected.name} — ${selected.meaning}`)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
              >
                {copiedKey === 'sel' ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                <span>{copiedKey === 'sel' ? 'تم النسخ' : 'نسخ'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleShare('sel_s', selected)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
