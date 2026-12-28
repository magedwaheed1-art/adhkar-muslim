import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, GraduationCap, Loader2, X } from 'lucide-react';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { fetchSurahEdition } from '../lib/quranApi';
import { TAJWEED_RULES, TajweedRuleMeta } from '../lib/tajweed';
import { AppRoute, QuranAyah } from '../types';
import { TajweedLine } from './TajweedLine';

interface Props {
  onNavigate: (route: AppRoute, options?: { page?: number }) => void;
}

const CATEGORIES: TajweedRuleMeta['category'][] = [
  'النون والميم',
  'المدود',
  'القلقلة واللام',
  'حروف تُقرأ ولا تُكتب',
];

const EXAMPLE_SURAHS = [
  { id: 1, label: 'سورة الفاتحة' },
  { id: 112, label: 'سورة الإخلاص' },
  { id: 113, label: 'سورة الفلق' },
  { id: 114, label: 'سورة الناس' },
  { id: 105, label: 'سورة الفيل' },
  { id: 106, label: 'سورة قريش' },
];

export const TajweedView: React.FC<Props> = ({ onNavigate }) => {
  const [exampleSurahId, setExampleSurahId] = useState(1);
  const [ayahs, setAyahs] = useState<QuranAyah[]>([]);
  const [loading, setLoading] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showMinor, setShowMinor] = useState(false);
  const [selectedRule, setSelectedRule] = useState<{ rule: TajweedRuleMeta; snippet: string } | null>(null);
  const pushedRuleRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'tajweed-rule' && pushedRuleRef.current) {
        pushedRuleRef.current = false;
        setSelectedRule(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openRule = (rule: TajweedRuleMeta, snippet: string) => {
    if (!pushedRuleRef.current) {
      pushSubViewHistory('tajweed-rule', 'tajweed');
      pushedRuleRef.current = true;
    }
    setSelectedRule({ rule, snippet });
  };

  const closeRule = () => {
    if (pushedRuleRef.current) {
      window.history.back();
    } else {
      setSelectedRule(null);
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSurahEdition(exampleSurahId, 'quran-tajweed')
      .then((d) => {
        if (active) setAyahs(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [exampleSurahId]);

  const rulesList = Object.values(TAJWEED_RULES);

  return (
    <div className="space-y-6">
      {/* Intro & quick links */}
      <div className="p-5 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold">أحكام التجويد التطبيقية</h2>
          <p className="text-xs text-[#DFCFA9]/90 leading-relaxed max-w-xl">
            تُعرض أسماء الأحكام مباشرةً فوق مواضعها الدقيقة اعتمادًا على ترميز التجويد المعتمد من قاعدة بيانات Al-Quran Cloud (دون أي توليد أو تخمين آلي).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('tuhfah')}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4" />
            <span>تحفة الأطفال</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mushaf')}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-[#F7F2E7] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>المصحف</span>
          </button>
        </div>
      </div>

      {/* Interactive Live Example with Rule Names Above Words */}
      <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] overflow-hidden">
        <div className="p-4 border-b border-[#E5DCC6]/70 dark:border-[#1E4739] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {EXAMPLE_SURAHS.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setExampleSurahId(ex.id)}
                className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  exampleSurahId === ex.id
                    ? 'bg-[#0E3B2E] text-[#F7F2E7]'
                    : 'bg-[#F7F2E7] dark:bg-[#091914] text-[#5C6B63] dark:text-[#A6B8AF]'
                }`}
              >
                {ex.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showLabels}
                onChange={(e) => setShowLabels(e.target.checked)}
                className="accent-[#0E3B2E]"
              />
              <span>إظهار الأسماء فوق المواضع</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showMinor}
                onChange={(e) => setShowMinor(e.target.checked)}
                className="accent-[#0E3B2E]"
              />
              <span>الوصل والشمسية</span>
            </label>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
            </div>
          ) : (
            <div className="space-y-4">
              {ayahs.map((a) => (
                <div key={a.number} className="leading-[3]">
                  <TajweedLine
                    tajweedText={a.text}
                    showLabels={showLabels}
                    showMinorRules={showMinor}
                    fontSize={26}
                    onSelectRule={openRule}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Complete Categorized Legend */}
      <section className="space-y-4">
        <h3 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
          دليل أحكام التجويد وألوانها
        </h3>
        {CATEGORIES.map((cat) => (
          <div key={cat} className="space-y-2">
            <div className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
              {cat}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {rulesList
                .filter((r) => r.category === cat)
                .map((rule) => (
                  <div
                    key={rule.code}
                    className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: rule.color }}
                        />
                        <span className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                          {rule.name}
                        </span>
                      </div>
                      {rule.harakat && (
                        <span className="text-[11px] font-medium text-[#5C6B63] dark:text-[#8DA399]">
                          {rule.harakat}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[#5C6B63] dark:text-[#C8D3CD]">
                      {rule.description}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        ))}
      </section>

      {selectedRule && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          onClick={closeRule}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-6 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                {selectedRule.rule.name}
              </h3>
              <button
                type="button"
                onClick={closeRule}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className="text-center py-3 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] font-quran text-4xl"
              style={{ color: selectedRule.rule.color }}
            >
              {selectedRule.snippet}
            </div>
            <p className="text-sm leading-relaxed text-[#1B2B25] dark:text-[#EDE5D2]">
              {selectedRule.rule.description}
            </p>
            {selectedRule.rule.harakat && (
              <div className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                المقدار: {selectedRule.rule.harakat}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
