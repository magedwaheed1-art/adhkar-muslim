import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Circle, Copy, Eye, EyeOff, Search } from 'lucide-react';
import tuhfahRaw from '../data/tuhfatAlAtfal.json';
import { readStorage, STORAGE_KEYS, toArabicDigits, writeStorage } from '../lib/storage';
import { TuhfahSection } from '../types';

const sections = tuhfahRaw as TuhfahSection[];

export const TuhfatAlAtfalView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('الكل');
  const [search, setSearch] = useState('');
  const [hifzMode, setHifzMode] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [memorized, setMemorized] = useState<number[]>(() =>
    readStorage<number[]>(STORAGE_KEYS.tuhfahMem, [])
  );
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const visibleSections = useMemo(() => {
    const q = search.trim();
    return sections
      .filter((sec) => activeSection === 'الكل' || sec.title === activeSection)
      .map((sec) => ({
        ...sec,
        verses: q
          ? sec.verses.filter(
              (v) => v.first.includes(q) || v.second.includes(q) || String(v.number) === q
            )
          : sec.verses,
      }))
      .filter((sec) => sec.verses.length > 0);
  }, [activeSection, search]);

  const toggleMemorized = (num: number) => {
    const next = memorized.includes(num)
      ? memorized.filter((n) => n !== num)
      : [...memorized, num];
    setMemorized(next);
    writeStorage(STORAGE_KEYS.tuhfahMem, next);
  };

  const toggleReveal = (num: number) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(num)) next.delete(num);
      else next.add(num);
      return next;
    });
  };

  const handleCopy = async (num: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(num);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="p-5 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] space-y-2">
        <h2 className="font-quran text-2xl sm:text-3xl font-bold">
          تحفة الأطفال والغلمان في تجويد القرآن
        </h2>
        <p className="text-xs text-[#DFCFA9] leading-relaxed">
          للعلامة سليمان الجمزوري (فرغ من نظمها سنة ١١٩٨هـ) · المتن كاملًا (٦١ بيتًا) موثّقًا من ويكي مصدر العربية.
        </p>
        <div className="text-xs text-[#F7F2E7]/85 pt-1 tabular-nums">
          الأبيات المحفوظة: {toArabicDigits(memorized.length)} من ٦١ بيتًا
        </div>
      </section>

      {/* Search + Hifz toggle + Section tabs */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث داخل أبيات تحفة الأطفال..."
              className="w-full pr-10 pl-4 min-h-[44px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#0E3B2E]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setHifzMode((m) => !m);
              setRevealed(new Set());
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
              hifzMode
                ? 'bg-[#B89348] text-[#08271E]'
                : 'bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-[#0E3B2E] dark:text-[#DFCFA9]'
            }`}
          >
            {hifzMode ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hifzMode ? 'إنهاء وضع الحفظ' : 'وضع الحفظ (إخفاء العجز)'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['الكل', ...sections.map((s) => s.title)].map((title) => (
            <button
              key={title}
              type="button"
              onClick={() => setActiveSection(title)}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeSection === title
                  ? 'bg-[#0E3B2E] text-[#F7F2E7]'
                  : 'bg-[#EDE6D4] dark:bg-[#0D211A] text-[#5C6B63] dark:text-[#A6B8AF]'
              }`}
            >
              {title}
            </button>
          ))}
        </div>
      </div>

      {/* Sections & Verses */}
      <div className="space-y-5">
        {visibleSections.map((sec) => (
          <section key={sec.title} className="space-y-2.5">
            <h3 className="font-quran text-xl font-bold text-[#0E3B2E] dark:text-[#DFCFA9] px-1">
              {sec.title}
            </h3>
            <div className="space-y-2.5">
              {sec.verses.map((v) => {
                const isMem = memorized.includes(v.number);
                const isHidden = hifzMode && !revealed.has(v.number);
                return (
                  <article
                    key={v.number}
                    className={`p-4 sm:p-5 rounded-2xl border transition-colors ${
                      isMem
                        ? 'bg-[#0E3B2E]/5 dark:bg-[#175943]/25 border-[#0E3B2E]/30'
                        : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
                        البيت {toArabicDigits(v.number)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(v.number, `${v.first}  ...  ${v.second}`)}
                          aria-label="نسخ البيت"
                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                        >
                          {copiedId === v.number ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMemorized(v.number)}
                          aria-label="تحديد كمحفوظ"
                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer"
                        >
                          {isMem ? (
                            <CheckCircle2 className="w-4.5 h-4.5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
                          ) : (
                            <Circle className="w-4.5 h-4.5 text-[#B89348]/70" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-6 items-center">
                      <p className="font-quran text-xl sm:text-2xl text-[#0E3B2E] dark:text-[#F7F2E7] leading-[1.9] text-right">
                        {v.first}
                      </p>
                      <button
                        type="button"
                        onClick={() => hifzMode && toggleReveal(v.number)}
                        className={`font-quran text-xl sm:text-2xl leading-[1.9] text-right sm:text-left ${
                          hifzMode ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {isHidden ? (
                          <span className="inline-block px-4 py-1 rounded-xl bg-[#EDE6D4] dark:bg-[#1E4739] font-sans text-xs text-[#5C6B63] dark:text-[#C8D3CD]">
                            اضغط لكشف عجز البيت
                          </span>
                        ) : (
                          <span className="text-[#0E3B2E] dark:text-[#F7F2E7]">{v.second}</span>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
