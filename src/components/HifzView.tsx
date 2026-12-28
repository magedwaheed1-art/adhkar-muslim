import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, RotateCcw } from 'lucide-react';
import surahsRaw from '../data/surahs.json';
import { fetchSurahEdition } from '../lib/quranApi';
import { readStorage, STORAGE_KEYS, toArabicDigits, writeStorage } from '../lib/storage';
import { QuranAyah, SurahInfo } from '../types';

const surahs = surahsRaw as SurahInfo[];

type HideMode = 'first-word' | 'full-ayah' | 'alternate-words';

export const HifzView: React.FC = () => {
  const [surahId, setSurahId] = useState(78); // An-Naba default for memorization practice
  const [mode, setMode] = useState<HideMode>('first-word');
  const [ayahs, setAyahs] = useState<QuranAyah[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [memorizedPages, setMemorizedPages] = useState<number[]>(() =>
    readStorage<number[]>(STORAGE_KEYS.hifzPages, [])
  );

  const currentSurah = surahs.find((s) => s.id === surahId) || surahs[0];

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setRevealed(new Set());
    fetchSurahEdition(surahId, 'quran-uthmani')
      .then((d) => {
        if (active) setAyahs(d);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'تعذر تحميل السورة');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [surahId]);

  const toggleAyah = (id: number) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isSurahMarked =
    currentSurah &&
    Array.from(
      { length: currentSurah.endPage - currentSurah.startPage + 1 },
      (_, i) => currentSurah.startPage + i
    ).every((p) => memorizedPages.includes(p));

  const toggleSurahMemorized = () => {
    const pages = Array.from(
      { length: currentSurah.endPage - currentSurah.startPage + 1 },
      (_, i) => currentSurah.startPage + i
    );
    const next = isSurahMarked
      ? memorizedPages.filter((p) => !pages.includes(p))
      : Array.from(new Set([...memorizedPages, ...pages]));
    setMemorizedPages(next);
    writeStorage(STORAGE_KEYS.hifzPages, next);
  };

  const progressPct = Math.round((memorizedPages.length / 604) * 100);

  return (
    <div className="space-y-4">
      {/* Progress Overview */}
      <div className="p-4 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#DFCFA9]">تقدم الحفظ المسجل</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">
            {toArabicDigits(memorizedPages.length)} / ٦٠٤ صفحة ({toArabicDigits(progressPct)}٪)
          </div>
        </div>
        <button
          type="button"
          onClick={toggleSurahMemorized}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
            isSurahMarked
              ? 'bg-[#B89348] text-[#08271E]'
              : 'bg-white/10 hover:bg-white/20 text-[#F7F2E7]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{isSurahMarked ? 'السورة محفوظة' : 'تحديد السورة كمحفوظة'}</span>
        </button>
      </div>

      {/* Controls */}
      <div className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
        <select
          value={surahId}
          onChange={(e) => setSurahId(Number(e.target.value))}
          aria-label="اختر السورة للحفظ"
          className="w-full min-h-[44px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm font-semibold text-[#0E3B2E] dark:text-[#F7F2E7] outline-none"
        >
          {surahs.map((s) => (
            <option key={s.id} value={s.id}>
              {toArabicDigits(s.id)}. {s.name} ({toArabicDigits(s.ayahs)} آية)
            </option>
          ))}
        </select>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EDE6D4] dark:bg-[#091914]">
          {(
            [
              { id: 'first-word', label: 'أول كلمة' },
              { id: 'alternate-words', label: 'كلمات متفرقة' },
              { id: 'full-ayah', label: 'إخفاء كامل' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                setRevealed(new Set());
              }}
              className={`min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                mode === m.id
                  ? 'bg-[#0E3B2E] text-[#F7F2E7]'
                  : 'text-[#5C6B63] dark:text-[#A6B8AF]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs pt-1">
          <span className="text-[#5C6B63] dark:text-[#8DA399]">
            اضغط على أي آية لإظهارها أو إخفائها
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRevealed(new Set(ayahs.map((a) => a.number)))}
              className="inline-flex items-center gap-1 font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> إظهار الكل
            </button>
            <button
              type="button"
              onClick={() => setRevealed(new Set())}
              className="inline-flex items-center gap-1 font-semibold text-[#93702C] dark:text-[#DFCFA9] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> إخفاء الكل
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <div className="py-14 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
        </div>
      )}

      {!loading && error && (
        <div className="p-6 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] text-center text-sm">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-2.5">
          {ayahs.map((ayah) => {
            const shown = revealed.has(ayah.number);
            const words = ayah.text.split(' ');
            return (
              <button
                key={ayah.number}
                type="button"
                onClick={() => toggleAyah(ayah.number)}
                className="w-full text-right p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-[#5C6B63] dark:text-[#8DA399] mb-2">
                  <span>آية {toArabicDigits(ayah.numberInSurah)}</span>
                  <span className="inline-flex items-center gap-1">
                    {shown ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#0E3B2E] dark:text-[#DFCFA9]" /> ظاهرة
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-[#93702C] dark:text-[#DFCFA9]" /> مخفية
                      </>
                    )}
                  </span>
                </div>

                {shown ? (
                  <p className="font-quran text-2xl leading-[2.05] text-[#0E3B2E] dark:text-[#F7F2E7]">
                    {ayah.text}
                  </p>
                ) : mode === 'first-word' ? (
                  <p className="font-quran text-2xl leading-[2.05] text-[#0E3B2E] dark:text-[#F7F2E7]">
                    <span>{words[0]}</span>{' '}
                    <span className="text-[#5C6B63]/45 tracking-wider select-none">
                      {'ـــ '.repeat(Math.min(Math.max(words.length - 1, 2), 7))}
                    </span>
                  </p>
                ) : mode === 'alternate-words' ? (
                  <p className="font-quran text-2xl leading-[2.05] text-[#0E3B2E] dark:text-[#F7F2E7]">
                    {words.map((w, idx) => (
                      <span
                        key={idx}
                        className={idx % 2 === 1 ? 'inline-block px-2 mx-0.5 rounded bg-[#E5DCC6]/70 dark:bg-[#1E4739] text-transparent select-none' : ''}
                      >
                        {w}{' '}
                      </span>
                    ))}
                  </p>
                ) : (
                  <div className="h-9 rounded-xl bg-[#EDE6D4]/80 dark:bg-[#1E4739]/60 flex items-center justify-center text-xs text-[#5C6B63] dark:text-[#C8D3CD]">
                    اضغط هنا لكشف الآية ومراجعة حفظك
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
