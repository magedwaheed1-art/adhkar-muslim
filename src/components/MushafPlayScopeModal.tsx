import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import { toArabicDigits } from '../lib/storage';

export type PlayScopeType =
  | 'ayah'
  | 'page'
  | 'surah'
  | 'surah_from_here'
  | 'juz'
  | 'hizb'
  | 'full_from_here'
  | 'custom'
  | 'tafsir'
  | 'tajweed'
  | 'hide';

interface Props {
  surahName: string;
  surahNumber: number;
  ayahNumber: number;
  page: number;
  juzName: string;
  maxAyahInSurah: number;
  onSelectScope: (scope: PlayScopeType, customStart?: number, customEnd?: number, repeat?: number) => void;
  onClose: () => void;
}

export const MushafPlayScopeModal: React.FC<Props> = ({
  surahName,
  ayahNumber,
  page,
  juzName,
  maxAyahInSurah,
  onSelectScope,
  onClose,
}) => {
  const [customMode, setCustomMode] = useState(false);
  const [fromAyah, setFromAyah] = useState(ayahNumber);
  const [toAyah, setToAyah] = useState(maxAyahInSurah);
  const [repeatCount, setRepeatCount] = useState<number>(1);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = Math.min(fromAyah, toAyah);
    const end = Math.max(fromAyah, toAyah);
    onSelectScope('custom', start, end, repeatCount);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border-2 border-[#B89348]/70 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#0E3B2E] text-[#F7F2E7] shrink-0">
          <div className="flex items-center gap-2 font-quran text-base font-bold text-[#DFCFA9]">
            <span>الاستماع إلى؟</span>
            <span className="text-xs font-sans font-normal text-white/85">
              ({surahName} · آية {toArabicDigits(ayahNumber)})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 text-right">
          {customMode ? (
            <form onSubmit={handleCustomSubmit} className="space-y-4">
              <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] pb-1 border-b border-[#E5DCC6] dark:border-[#1E4739]">
                تخصيص التلاوة (من آية إلى آية)
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs text-[#5C6B63] dark:text-[#C8D3CD]">من الآية:</span>
                  <input
                    type="number"
                    min={1}
                    max={maxAyahInSurah}
                    value={fromAyah}
                    onChange={(e) => setFromAyah(Math.max(1, Number(e.target.value)))}
                    className="w-full p-2.5 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] outline-none"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-xs text-[#5C6B63] dark:text-[#C8D3CD]">إلى الآية:</span>
                  <input
                    type="number"
                    min={fromAyah}
                    max={maxAyahInSurah}
                    value={toAyah}
                    onChange={(e) => setToAyah(Math.max(fromAyah, Number(e.target.value)))}
                    className="w-full p-2.5 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] outline-none"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-[#5C6B63] dark:text-[#C8D3CD]">عدد مرات التكرار:</span>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 3, 5, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRepeatCount(num)}
                      className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        repeatCount === num
                          ? 'bg-[#0E3B2E] text-[#DFCFA9] border border-[#B89348]'
                          : 'bg-[#F7F2E7] dark:bg-[#091914] text-[#0E3B2E] dark:text-[#F7F2E7] border border-[#E5DCC6] dark:border-[#1E4739]'
                      }`}
                    >
                      {toArabicDigits(num)} مرات
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>بدء التشغيل المخصص</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode(false)}
                  className="px-4 py-3 rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#5C6B63] dark:text-[#C8D3CD] cursor-pointer"
                >
                  رجوع
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-1.5">
              {[
                { id: 'ayah', label: `الآية نفسها (آية ${toArabicDigits(ayahNumber)})` },
                { id: 'page', label: `الصفحة (${toArabicDigits(page)})` },
                { id: 'surah', label: `السورة (${surahName} كاملة)` },
                { id: 'surah_from_here', label: `${surahName} (من هذه الآية للنهاية)` },
                { id: 'juz', label: `الجزء (${juzName})` },
                { id: 'hizb', label: 'الربع والحزب الحالي' },
                { id: 'full_from_here', label: 'القرآن كاملاً من هذه الآية' },
                { id: 'custom', label: 'مخصص (من آية كذا لآية كذا مع التكرار)' },
                { id: 'tafsir', label: 'التفسير (فتح التفسير الميسر للآية)' },
                { id: 'tajweed', label: 'التجويد (عرض وتوضيح أحكام التجويد للآية)' },
                { id: 'hide', label: 'إخفاء الآية (إخفاء كلامها بالصفحة)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (opt.id === 'custom') {
                      setCustomMode(true);
                    } else {
                      onSelectScope(opt.id as PlayScopeType);
                    }
                  }}
                  className="w-full text-right p-3 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors flex items-center justify-between text-xs font-bold text-[#0E3B2E] dark:text-[#F7F2E7] cursor-pointer"
                >
                  <span>{opt.label}</span>
                  <Play className="w-3.5 h-3.5 text-[#93702C] dark:text-[#DFCFA9] fill-current shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
