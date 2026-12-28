import React, { useMemo, useState } from 'react';
import { Check, Copy, Search, Share2 } from 'lucide-react';
import hadithsRaw from '../data/hadiths.json';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { HadithItem } from '../types';

const hadiths = hadithsRaw as HadithItem[];

function cleanHadithText(raw: string): string {
  return raw.replace(/<br\s*\/?>/gi, ' ').replace(/\s{2,}/g, ' ').trim();
}

export const HadithView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const dayOfYear = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now.getTime() - start.getTime()) / 86400000);
  }, []);

  const todayHadith = hadiths[dayOfYear % hadiths.length];

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return hadiths;
    return hadiths.filter(
      (h) =>
        cleanHadithText(h.text).includes(q) ||
        h.source.includes(q) ||
        String(h.number) === q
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

  const handleShare = async (key: string, title: string, text: string) => {
    const res = await shareIslamicText(title, text);
    if (res === 'copied') {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const todayClean = cleanHadithText(todayHadith.text);

  return (
    <div className="space-y-5">
      {/* Today's Featured Hadith */}
      <article className="p-5 sm:p-6 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[#DFCFA9]">
          <span className="font-bold">حديث اليوم</span>
          <span>{todayHadith.source}</span>
        </div>
        <p className="font-quran text-xl sm:text-2xl leading-[2.05] text-[#FFFCF5]">
          {todayClean}
        </p>
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/15">
          <button
            type="button"
            onClick={() => handleCopy('today', `${todayClean}\n(${todayHadith.source})`)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            {copiedKey === 'today' ? <Check className="w-4 h-4 text-[#DFCFA9]" /> : <Copy className="w-4 h-4" />}
            <span>{copiedKey === 'today' ? 'تم النسخ' : 'نسخ'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleShare('today_share', 'حديث اليوم', `${todayClean}\n(${todayHadith.source})`)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>مشاركة</span>
          </button>
        </div>
      </article>

      {/* Search all 42 An-Nawawi Hadiths */}
      <div className="relative">
        <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث في الأربعين النووية..."
          className="w-full pr-10 pl-4 min-h-[44px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#B89348]"
        />
      </div>

      <div className="space-y-3">
        {filtered.map((h) => {
          const clean = cleanHadithText(h.text);
          const key = `h_${h.number}`;
          return (
            <article
              key={h.number}
              className="p-4 sm:p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#93702C] dark:text-[#DFCFA9] font-semibold">
                <span>حديث رقم {toArabicDigits(h.number)}</span>
                <span className="text-[#5C6B63] dark:text-[#8DA399] font-normal">{h.source}</span>
              </div>
              <p className="text-[15px] leading-[2] text-[#1B2B25] dark:text-[#EDE5D2]">
                {clean}
              </p>
              <div className="flex items-center justify-end gap-1 pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
                <button
                  type="button"
                  onClick={() => handleCopy(key, `${clean}\n(${h.source})`)}
                  aria-label="نسخ الحديث"
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                >
                  {copiedKey === key ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(`${key}_s`, `حديث رقم ${h.number}`, `${clean}\n(${h.source})`)}
                  className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>مشاركة</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
