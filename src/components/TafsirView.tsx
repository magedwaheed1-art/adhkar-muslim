import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Copy, Loader2, Minus, Plus, Search, Share2 } from 'lucide-react';
import surahsRaw from '../data/surahs.json';
import { fetchSurahEdition } from '../lib/quranApi';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { QuranAyah, SurahInfo } from '../types';

const surahs = surahsRaw as SurahInfo[];

interface Props {
  initialSurah?: number;
  onOpenMushafPage: (page: number) => void;
}

export const TafsirView: React.FC<Props> = ({ initialSurah = 1, onOpenMushafPage }) => {
  const [surahId, setSurahId] = useState(initialSurah);
  const [uthmani, setUthmani] = useState<QuranAyah[]>([]);
  const [tafsir, setTafsir] = useState<QuranAyah[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [fontSize, setFontSize] = useState(16);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const currentSurah = surahs.find((s) => s.id === surahId) || surahs[0];

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchSurahEdition(surahId, 'quran-uthmani'),
      fetchSurahEdition(surahId, 'ar.muyassar'),
    ])
      .then(([u, t]) => {
        if (active) {
          setUthmani(u);
          setTafsir(t);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'تعذر تحميل التفسير');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [surahId]);

  const pairs = uthmani
    .map((u, i) => ({ ayah: u, taf: tafsir[i] }))
    .filter((p) => {
      const q = search.trim();
      if (!q) return true;
      return (
        p.ayah.text.includes(q) ||
        (p.taf?.text || '').includes(q) ||
        String(p.ayah.numberInSurah) === q
      );
    });

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={surahId}
            onChange={(e) => {
              setSurahId(Number(e.target.value));
              setSearch('');
            }}
            aria-label="اختر السورة"
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm font-semibold text-[#0E3B2E] dark:text-[#F7F2E7] outline-none"
          >
            {surahs.map((s) => (
              <option key={s.id} value={s.id}>
                {toArabicDigits(s.id)}. {s.name} ({toArabicDigits(s.ayahs)} آية)
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenMushafPage(currentSurah.startPage)}
              className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>فتح في المصحف</span>
            </button>
            <div className="flex items-center gap-1 bg-[#F7F2E7] dark:bg-[#091914] rounded-xl p-1 border border-[#E5DCC6] dark:border-[#1E4739]">
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.max(13, f - 1))}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="تصغير الخط"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.min(22, f + 1))}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="تكبير الخط"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث داخل السورة أو رقم الآية أو التفسير..."
            className="w-full pr-9 pl-3 min-h-[42px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#0E3B2E]"
          />
        </div>
      </div>

      <p className="text-xs text-[#5C6B63] dark:text-[#8DA399] px-1">
        التفسير الميسر — إعداد نخبة من العلماء بإشراف مجمع الملك فهد لطباعة المصحف الشريف.
      </p>

      {loading && (
        <div className="py-16 flex flex-col items-center gap-2 text-[#5C6B63]">
          <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
          <span className="text-xs">جاري تحميل {currentSurah.name}...</span>
        </div>
      )}

      {!loading && error && (
        <div className="p-6 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] text-center text-sm text-[#0E3B2E] dark:text-[#F7F2E7]">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-3">
          {pairs.map(({ ayah, taf }) => (
            <article
              key={ayah.number}
              className="p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
                  {currentSurah.name} · آية {toArabicDigits(ayah.numberInSurah)} · ص {toArabicDigits(ayah.page)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        ayah.number,
                        `﴿${ayah.text}﴾\nالتفسير الميسر: ${taf?.text || ''}`
                      )
                    }
                    aria-label="نسخ الآية والتفسير"
                    className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    {copiedId === ayah.number ? (
                      <Check className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await shareIslamicText(
                        `${currentSurah.name} · آية ${toArabicDigits(ayah.numberInSurah)}`,
                        `﴿${ayah.text}﴾\n(${currentSurah.name}: ${toArabicDigits(ayah.numberInSurah)})\n\nالتفسير الميسر: ${taf?.text || ''}`
                      );
                      if (res === 'copied') {
                        setCopiedId(ayah.number);
                        window.setTimeout(() => setCopiedId(null), 1500);
                      }
                    }}
                    aria-label="مشاركة الآية والتفسير"
                    className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-full hover:bg-black/5 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة</span>
                  </button>
                </div>
              </div>
              <p
                className="font-quran leading-[2.05] text-[#0E3B2E] dark:text-[#F7F2E7]"
                style={{ fontSize: `${fontSize + 9}px` }}
              >
                {ayah.text}
              </p>
              <p
                className="leading-[1.95] text-[#1B2B25] dark:text-[#EDE5D2] pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]"
                style={{ fontSize: `${fontSize}px` }}
              >
                {taf?.text}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
