import React, { useEffect, useState } from 'react';
import { AppRoute } from '../types';
import { getTodayKey } from '../lib/storage';
import dailyContent from '../data/dailyHomeContent.json';

interface Props {
  onNavigate: (route: AppRoute, options?: { adhkarCat?: number }) => void;
}

const MORNING_ADHKAR = [
  {
    text: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ.',
    count: 'مرة واحدة',
  },
  {
    text: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ وَإِلَيْكَ النُّشُورُ.',
    count: 'مرة واحدة',
  },
  {
    text: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا.',
    count: 'ثلاث مرات',
  },
];

const EVENING_ADHKAR = [
  {
    text: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ.',
    count: 'مرة واحدة',
  },
  {
    text: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ وَإِلَيْكَ الْمَصِيرُ.',
    count: 'مرة واحدة',
  },
  {
    text: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا.',
    count: 'ثلاث مرات',
  },
];

function getDayIndex(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

export const DailyHomeHighlights: React.FC<Props> = ({ onNavigate }) => {
  const [now, setNow] = useState(() => new Date());
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [expandedCard, setExpandedCard] = useState<'fact' | 'story' | null>(null);
  const dayKey = getTodayKey();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => setSelectedAnswer(null), [dayKey]);
  useEffect(() => setExpandedCard(null), [dayKey]);

  const todayIndex = getDayIndex(now) % dailyContent.questions.length;
  const question = dailyContent.questions[todayIndex];
  const fact = dailyContent.facts[todayIndex % dailyContent.facts.length];
  const story = dailyContent.stories[todayIndex % dailyContent.stories.length];
  const isMorning = now.getHours() >= 4 && now.getHours() < 12;
  const adhkar = isMorning ? MORNING_ADHKAR : EVENING_ADHKAR;
  const prayerTitle = isMorning ? 'صباح الخير' : 'مساء الخير';
  const adhkarRoute = isMorning ? 1001 : 1002;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] overflow-hidden">
        <div className="px-4 py-3 bg-[#0E3B2E]/5 dark:bg-[#175943]/20 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">{prayerTitle}</h2>
            <p className="text-[11px] text-[#5C6B63] dark:text-[#A6B8AF]">
              أذكار {isMorning ? 'الصباح' : 'المساء'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('adhkar', { adhkarCat: adhkarRoute })}
            className="px-3 min-h-8 rounded-lg bg-[#0E3B2E] text-[#FFFCF5] text-[11px] font-bold"
          >
            جميع الأذكار
          </button>
        </div>
        <div className="divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739]">
          {adhkar.map((item, index) => (
            <article key={index} className="px-4 py-3">
              <p className="font-quran text-base sm:text-lg leading-[1.9] text-[#1B2B25] dark:text-[#F7F2E7]">
                {item.text}
              </p>
              <p className="text-[10px] text-[#93702C] dark:text-[#DFCFA9] mt-1">{item.count}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">سؤال اليوم</h2>
          <span className="text-[10px] text-[#5C6B63] dark:text-[#A6B8AF]">يتجدد يوميًا</span>
        </div>
        <p className="text-sm font-semibold text-[#1B2B25] dark:text-[#EDE5D2]">{question.question}</p>
        <div className="grid gap-2">
          {question.options.map((option, index) => {
            const isCorrect = selectedAnswer !== null && index === question.answer;
            const isWrong = selectedAnswer === index && index !== question.answer;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setSelectedAnswer(index)}
                disabled={selectedAnswer !== null}
                className={`min-h-10 rounded-xl border px-3 text-right text-xs font-semibold transition-colors ${
                  isCorrect
                    ? 'border-emerald-600 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300'
                    : isWrong
                      ? 'border-red-500 bg-red-500/10 text-red-700 dark:text-red-300'
                      : 'border-[#E5DCC6] dark:border-[#1E4739] text-[#1B2B25] dark:text-[#EDE5D2]'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
        {selectedAnswer !== null && (
          <p role="status" className="text-xs leading-relaxed text-[#0E3B2E] dark:text-[#DFCFA9]">
            {question.explanation} <span className="font-semibold">({question.reference})</span>
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          aria-expanded={expandedCard === 'fact'}
          onClick={() => setExpandedCard(expandedCard === 'fact' ? null : 'fact')}
          className="rounded-2xl bg-[#102820] border border-[#1E4739] p-4 text-right text-[#F7F2E7]"
        >
          <h2 className="text-sm font-bold text-[#8BE0A8]">هل تعلم؟</h2>
          <p className="mt-2 text-sm leading-relaxed">{fact.text}</p>
          {expandedCard === 'fact' && (
            <p className="mt-2 text-[10px] text-[#DFCFA9]">{fact.reference}</p>
          )}
        </button>
        <button
          type="button"
          aria-expanded={expandedCard === 'story'}
          onClick={() => setExpandedCard(expandedCard === 'story' ? null : 'story')}
          className="rounded-2xl bg-[#102820] border border-[#1E4739] p-4 text-right text-[#F7F2E7]"
        >
          <h2 className="text-sm font-bold text-[#8BE0A8]">قصة دينية · {story.title}</h2>
          <p className="mt-2 text-sm leading-relaxed">{story.text}</p>
          {expandedCard === 'story' && (
            <p className="mt-2 text-[10px] text-[#DFCFA9]">{story.reference}</p>
          )}
        </button>
      </div>
    </div>
  );
};
