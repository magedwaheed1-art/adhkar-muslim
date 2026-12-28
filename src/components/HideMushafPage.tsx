import React, { useMemo } from 'react';
import { MUSHAF_THEMES, MushafThemeId } from '../lib/mushafTheme';
import { toArabicDigits } from '../lib/storage';
import { QuranAyah } from '../types';

const BASMALAH_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

function stripLeadingBasmalah(text: string, surahNumber: number, ayahInSurah: number): string {
  let cleaned = text.replace(/^\uFEFF/, '');
  if (surahNumber !== 1 && surahNumber !== 9 && ayahInSurah === 1) {
    cleaned = cleaned.replace(
      /^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/,
      ''
    );
  }
  return cleaned.trim();
}

const CornerOrnament: React.FC<{ className: string }> = ({ className }) => (
  <svg
    viewBox="0 0 28 28"
    aria-hidden="true"
    className={`w-6 h-6 text-[#B89348] pointer-events-none select-none ${className}`}
    fill="none"
  >
    <path
      d="M2 2H26V6H6V26H2V2Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path d="M8 8L14 11L11 14L8 8Z" fill="currentColor" fillOpacity="0.7" />
    <circle cx="6.5" cy="6.5" r="1.6" fill="#0E3B2E" stroke="currentColor" strokeWidth="0.9" />
  </svg>
);

interface Props {
  page: number;
  juzName: string;
  surahName: string;
  ayahs: QuranAyah[];
  hiddenAyahs: Set<number>;
  mushafTheme?: MushafThemeId;
  fontScale?: number;
  onToggleAyah: (ayahNumber: number) => void;
  onHideAll: () => void;
  onShowAll: () => void;
}

/**
 * Full ornate Madinah 1405H-style Mushaf page for memorization self-testing ('إخفاء'):
 * - Tap any ayah directly on the page to hide it; tap again to reveal it.
 * - Preserves exact page geometry & line wrapping using transparent masked inline spans
 *   (NO cards, NO lists, NO layout shift).
 */
export const HideMushafPage: React.FC<Props> = ({
  page,
  juzName,
  surahName,
  ayahs,
  hiddenAyahs,
  mushafTheme = 'cream',
  fontScale = 1,
  onToggleAyah,
  onHideAll,
  onShowAll,
}) => {
  const themeStyle = MUSHAF_THEMES[mushafTheme] || MUSHAF_THEMES.cream;
  const sections = useMemo(() => {
    const out: {
      surahNumber: number;
      surahName: string;
      showHeader: boolean;
      showBasmalah: boolean;
      items: QuranAyah[];
    }[] = [];

    ayahs.forEach((ayah) => {
      const last = out[out.length - 1];
      if (!last || last.surahNumber !== ayah.surah.number) {
        const isStart = ayah.numberInSurah === 1;
        out.push({
          surahNumber: ayah.surah.number,
          surahName: ayah.surah.name,
          showHeader: isStart,
          showBasmalah: isStart && ayah.surah.number !== 1 && ayah.surah.number !== 9,
          items: [ayah],
        });
      } else {
        last.items.push(ayah);
      }
    });
    return out;
  }, [ayahs]);

  const hiddenCount = ayahs.filter((a) => hiddenAyahs.has(a.number)).length;
  const allHidden = ayahs.length > 0 && hiddenCount === ayahs.length;

  return (
    <div className="w-full max-w-[680px] mx-auto select-none space-y-1.5">
      {/* Compact Hide All / Show All Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-2 py-0.5 text-[11px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 font-semibold text-[#0E3B2E] dark:text-[#DFCFA9]">
          <span>{juzName}</span>
          <span className="text-[#5C6B63] dark:text-[#C8D3CD] font-normal text-[10px]">
            · {surahName}
            {hiddenCount > 0 ? ` · مخفي ${toArabicDigits(hiddenCount)}/${toArabicDigits(ayahs.length)}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onHideAll}
            disabled={allHidden}
            className="px-2.5 h-7 rounded-lg bg-[#0E3B2E] text-[#DFCFA9] text-[10px] font-bold cursor-pointer disabled:opacity-45"
          >
            إخفاء الكل
          </button>
          <button
            type="button"
            onClick={onShowAll}
            disabled={hiddenCount === 0}
            className="px-2.5 h-7 rounded-lg border border-[#B89348] text-[#0E3B2E] dark:text-[#DFCFA9] text-[10px] font-bold cursor-pointer disabled:opacity-45"
          >
            إظهار الكل
          </button>
        </div>
      </div>

      {/* Ornate Madinah 1405H-Style Double Gold/Emerald Mushaf Frame */}
      <div className={`relative rounded-md ${themeStyle.pageBg} border-2 ${themeStyle.borderOuter} p-[3px] shadow-sm transition-colors`}>
        <div className="relative rounded-[3px] border-[1.5px] border-[#B89348] px-3 sm:px-6 pt-5 pb-4 min-h-[72vh] flex flex-col justify-between">
          <CornerOrnament className="absolute top-0 right-0" />
          <CornerOrnament className="absolute top-0 left-0 -scale-x-100" />
          <CornerOrnament className="absolute bottom-0 right-0 -scale-y-100" />
          <CornerOrnament className="absolute bottom-0 left-0 -scale-x-100 -scale-y-100" />

          {/* Side Juz Marker */}
          <div
            aria-hidden="true"
            className="hidden sm:flex absolute -right-[14px] top-16 flex-col items-center justify-center px-1 py-2 rounded-full bg-[#0E3B2E] border border-[#B89348] text-[#DFCFA9] text-[9px] font-bold [writing-mode:vertical-rl]"
          >
            {juzName}
          </div>

          <div dir="rtl" className="relative flex-1 pt-2 pb-2 space-y-4">
            {sections.map((section) => (
              <section key={`${page}-${section.surahNumber}`} className="space-y-2">
                {section.showHeader && (
                  <div className="space-y-1.5 pt-1">
                    <div className="relative flex items-center justify-center py-1.5 px-6 rounded border-y-2 border-[#B89348] bg-gradient-to-l from-[#0E3B2E]/10 via-[#B89348]/14 to-[#0E3B2E]/10 dark:from-[#175943]/35 dark:via-[#B89348]/20 dark:to-[#175943]/35">
                      <span className="absolute right-2 w-2.5 h-2.5 rotate-45 border border-[#B89348] bg-[#0E3B2E]/20" />
                      <span className="font-quran text-[22px] sm:text-[26px] font-bold text-[#0E3B2E] dark:text-[#DFCFA9] leading-tight">
                        {section.surahName}
                      </span>
                      <span className="absolute left-2 w-2.5 h-2.5 rotate-45 border border-[#B89348] bg-[#0E3B2E]/20" />
                    </div>

                    {section.showBasmalah && (
                      <p className="text-center font-quran text-[21px] sm:text-[24px] leading-[1.85] text-[#0E3B2E] dark:text-[#F7F2E7] pt-0.5">
                        {BASMALAH_TEXT}
                      </p>
                    )}
                  </div>
                )}

                <p
                  style={{
                    fontSize: `${Math.round((page <= 2 ? 26 : 23) * fontScale)}px`,
                  }}
                  className={`font-quran leading-[2.35] sm:leading-[2.45] m-0 p-0 ${
                    page <= 2 ? 'text-center' : 'text-justify [text-align-last:center]'
                  }`}
                  dir="rtl"
                >
                  {section.items.map((ayah) => {
                    const isHidden = hiddenAyahs.has(ayah.number);
                    const text = stripLeadingBasmalah(
                      ayah.text,
                      ayah.surah.number,
                      ayah.numberInSurah
                    );
                    return (
                      <React.Fragment key={ayah.number}>
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={
                            isHidden
                              ? `إظهار الآية ${toArabicDigits(ayah.numberInSurah)}`
                              : `إخفاء الآية ${toArabicDigits(ayah.numberInSurah)}`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleAyah(ayah.number);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              onToggleAyah(ayah.number);
                            }
                          }}
                          style={{
                            WebkitBoxDecorationBreak: 'clone',
                            boxDecorationBreak: 'clone',
                          }}
                          className={`cursor-pointer rounded transition-colors px-0.5 ${
                            isHidden
                              ? 'text-transparent bg-[#B89348]/28 dark:bg-[#B89348]/22'
                              : `${themeStyle.textColor} hover:bg-[#0E3B2E]/6 active:bg-[#B89348]/18`
                          }`}
                        >
                          {text}
                        </span>{' '}
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleAyah(ayah.number);
                          }}
                          className={`font-quran text-[0.76em] mx-0.5 cursor-pointer select-none ${
                            isHidden
                              ? 'text-[#0E3B2E] dark:text-[#DFCFA9] font-bold'
                              : 'text-[#93702C] dark:text-[#DFCFA9]'
                          }`}
                        >
                          ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                        </span>{' '}
                      </React.Fragment>
                    );
                  })}
                </p>
              </section>
            ))}
          </div>

          {/* Centered Ornate Bottom Page Number Ornament */}
          <div className="pt-2 flex items-center justify-center">
            <div className="flex items-center gap-2 text-[#0E3B2E] dark:text-[#DFCFA9]">
              <span className="h-[1px] w-10 bg-[#B89348]/70" />
              <span className="inline-flex items-center justify-center min-w-[34px] h-6 px-2.5 rounded-full border border-[#B89348] bg-[#B89348]/10 text-[11px] font-bold tabular-nums">
                {toArabicDigits(page)}
              </span>
              <span className="h-[1px] w-10 bg-[#B89348]/70" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
