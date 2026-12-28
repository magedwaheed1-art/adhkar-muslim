import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, RotateCcw, Share2 } from 'lucide-react';
import ruqyahQuranRaw from '../data/ruqyahQuran.json';
import ruqyahSunnahRaw from '../data/ruqyahSunnah.json';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { RuqyahItem } from '../types';

const ruqyahQuran = ruqyahQuranRaw as RuqyahItem[];
const ruqyahSunnah = ruqyahSunnahRaw as RuqyahItem[];

export const RuqyahView: React.FC = () => {
  const [tab, setTab] = useState<'quran' | 'sunnah'>('quran');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const items = tab === 'quran' ? ruqyahQuran : ruqyahSunnah;

  const tapItem = (key: string, target: number) => {
    setCounts((prev) => {
      const cur = prev[key] || 0;
      if (cur >= target) return prev;
      if (navigator.vibrate) {
        try {
          navigator.vibrate(15);
        } catch {
          // ignore
        }
      }
      return { ...prev, [key]: cur + 1 };
    });
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleShare = async (key: string, title: string, text: string) => {
    const res = await shareIslamicText(title, `${title}\n${text}`);
    if (res === 'copied') {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    }
  };

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">الرقية الشرعية الصحيحة</h2>
          <p className="text-xs text-[#DFCFA9]/90 mt-0.5">
            آيات قرآنية وأحاديث نبوية ثابتة من صحيحي البخاري ومسلم.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCounts({})}
          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>إعادة العدادات</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EDE6D4] dark:bg-[#0D211A]">
        <button
          type="button"
          onClick={() => setTab('quran')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'quran' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
          }`}
        >
          الرقية من القرآن ({toArabicDigits(ruqyahQuran.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('sunnah')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'sunnah' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
          }`}
        >
          الرقية من السنة ({toArabicDigits(ruqyahSunnah.length)})
        </button>
      </div>

      <div className="space-y-3">
        {items.map((item, idx) => {
          const key = `${tab}:${idx}`;
          const cur = counts[key] || 0;
          const done = cur >= item.repeat;
          return (
            <article
              key={key}
              className={`rounded-2xl border overflow-hidden transition-colors ${
                done
                  ? 'bg-[#0E3B2E]/6 dark:bg-[#175943]/25 border-[#0E3B2E]/30'
                  : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739]'
              }`}
            >
              <button
                type="button"
                onClick={() => tapItem(key, item.repeat)}
                className="w-full p-5 text-right space-y-3 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                    {item.title}
                  </span>
                  <span className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                    {item.reference}
                  </span>
                </div>
                <p
                  className={
                    tab === 'quran'
                      ? 'font-quran text-xl sm:text-2xl leading-[2.1] text-[#0E3B2E] dark:text-[#F7F2E7]'
                      : 'text-sm sm:text-[15px] leading-[1.95] text-[#1B2B25] dark:text-[#EDE5D2]'
                  }
                >
                  {item.text}
                </p>
              </button>

              <div className="px-4 py-2.5 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => tapItem(key, item.repeat)}
                  className={`inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                    done
                      ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                      : 'bg-[#EDE6D4] dark:bg-[#091914] text-[#0E3B2E] dark:text-[#F7F2E7]'
                  }`}
                >
                  {done && <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {toArabicDigits(cur)} / {toArabicDigits(item.repeat)}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(key, `${item.title}\n${item.text}\n(${item.reference})`)}
                    aria-label="نسخ"
                    className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    {copiedKey === key ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShare(key, item.title, `${item.text}\n(${item.reference})`)}
                    aria-label="مشاركة"
                    className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-full hover:bg-black/5 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
