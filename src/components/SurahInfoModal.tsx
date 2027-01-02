import React from 'react';
import { X } from 'lucide-react';
import { getSurahDetail } from '../data/surahDetails';
import { toArabicDigits } from '../lib/storage';
import { SurahInfo } from '../types';

interface Props {
  surah: SurahInfo;
  previousSurah?: SurahInfo;
  onClose: () => void;
}

const SECTIONS: { key: keyof ReturnType<typeof getSurahDetail>; title: string }[] = [
  { key: 'meaning', title: 'معنى اسمها' },
  { key: 'namingReason', title: 'سبب تسميتها' },
  { key: 'otherNames', title: 'أسماؤها' },
  { key: 'objective', title: 'مقصدها العام' },
  { key: 'revelationContext', title: 'سبب نزولها' },
  { key: 'virtues', title: 'فضلها' },
  { key: 'connections', title: 'مناسباتها' },
];

export const SurahInfoModal: React.FC<Props> = ({ surah, previousSurah, onClose }) => {
  const details = getSurahDetail(surah, previousSurah);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`معلومات سورة ${surah.name}`}
        dir="rtl"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#B89348]/50 bg-[#FFFCF5] text-[#0E3B2E] shadow-2xl dark:bg-[#102820] dark:text-[#F7F2E7]"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 bg-[#0E3B2E] px-5 py-4 text-[#F7F2E7]">
          <div>
            <div className="text-[10px] font-semibold tracking-wide text-[#DFCFA9]">
              بطاقة تعريف السورة
            </div>
            <h2 className="mt-1 font-quran text-2xl font-bold">
              {surah.name.startsWith('سورة') ? surah.name : `سورة ${surah.name}`}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-white/80">
              <span>{surah.revelation}</span>
              <span aria-hidden="true">·</span>
              <span>{toArabicDigits(surah.ayahs)} آية</span>
              <span aria-hidden="true">·</span>
              <span>ترتيبها {toArabicDigits(surah.id)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق معلومات السورة"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#DFCFA9] hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
          <article className="rounded-2xl border border-[#B89348]/35 bg-[#F7F2E7] p-3 dark:bg-[#091914]">
            <h3 className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">عدد آياتها</h3>
            <p className="mt-1 text-sm leading-7">{toArabicDigits(surah.ayahs)} آية.</p>
          </article>
          {SECTIONS.map(({ key, title }) => (
            <article
              key={key}
              className="rounded-2xl border border-[#0E3B2E]/10 bg-white/75 p-3 dark:border-white/10 dark:bg-white/[0.04]"
            >
              <h3 className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">{title}</h3>
              <p className="mt-1 text-sm leading-7">{details[key]}</p>
            </article>
          ))}
          <p className="px-1 pb-1 text-[10px] leading-5 text-[#5C6B63] dark:text-[#A6B8AF]">
            خلاصة تعريفية موجزة؛ تُذكر فضائل السور وأسباب النزول عند ثبوت الرواية، ولا يُجزم بسبب خاص دون دليل.
          </p>
        </div>
      </section>
    </div>
  );
};
