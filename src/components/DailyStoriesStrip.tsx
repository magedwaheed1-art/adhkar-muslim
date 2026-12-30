import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Pause, Play, Share2, X } from 'lucide-react';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { shareIslamicText } from '../lib/share';
import { getTodayKey, readStorage, STORAGE_KEYS, writeStorage } from '../lib/storage';
import dailyHomeContent from '../data/dailyHomeContent.json';

interface StoryCard {
  id: 'dhikr' | 'dua' | 'tasbih' | 'salawat' | 'question' | 'fact' | 'story';
  label: string;
  emoji: string;
  title: string;
  text: string;
  reference: string;
  bgGradient: string;
}

const DAILY_DHIKR = [
  { text: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ', ref: 'متفق عليه' },
  { text: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ وَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ', ref: 'أذكار الصباح والمساء' },
  { text: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا', ref: 'أذكار الصباح والمساء' },
  { text: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ ۖ عَلَيْهِ تَوَكَّلْتُ ۖ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ', ref: 'سورة التوبة' },
  { text: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ', ref: 'رواه أبو داود والترمذي' },
  { text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', ref: 'كنز من كنوز الجنة · متفق عليه' },
  { text: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ', ref: 'رواه أبو داود والترمذي' },
];

const DAILY_DUA = [
  { text: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا', ref: 'رواه ابن ماجه' },
  { text: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', ref: 'سورة البقرة: ٢٠١' },
  { text: 'اللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', ref: 'رواه أبو داود' },
  { text: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي', ref: 'رواه الترمذي' },
  { text: 'رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي', ref: 'سورة طه: ٢٥–٢٦' },
  { text: 'اللَّهُمَّ اغْفِرْ لِي وَارْحَمْنِي وَاهْدِنِي وَعَافِنِي وَارْزُقْنِي', ref: 'رواه مسلم' },
  { text: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَىٰ دِينِكَ', ref: 'رواه الترمذي' },
];

const DAILY_TASBIH = [
  { text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', ref: 'كلمتان حبيبتان إلى الرحمن · متفق عليه' },
  { text: 'سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ', ref: 'أحب الكلام إلى الله · رواه مسلم' },
  { text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ', ref: 'رواه مسلم' },
  { text: 'الْحَمْدُ لِلَّهِ حَمْدًا كَثِيرًا طَيِّبًا مُبَارَكًا فِيهِ', ref: 'رواه مسلم' },
  { text: 'سُبْحَانَ اللَّهِ الْعَظِيمِ وَبِحَمْدِهِ', ref: 'غُرست له نخلة في الجنة · رواه الترمذي' },
  { text: 'اللَّهُ أَكْبَرُ كَبِيرًا، وَالْحَمْدُ لِلَّهِ كَثِيرًا، وَسُبْحَانَ اللَّهِ بُكْرَةً وَأَصِيلًا', ref: 'رواه مسلم' },
  { text: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ', ref: 'سورة الأنبياء: ٨٧' },
];

const DAILY_SALAWAT = [
  { text: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ', ref: 'من صلى عليَّ صلاة صلى الله عليه بها عشرًا · مسلم' },
  { text: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ', ref: 'الصلاة الإبراهيمية · متفق عليه' },
  { text: 'اللَّهُمَّ بَارِكْ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ كَمَا بَارَكْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ', ref: 'الصلاة الإبراهيمية · متفق عليه' },
  { text: 'صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ — أَكْثِرُوا مِنَ الصَّلَاةِ عَلَى النَّبِيِّ ﷺ', ref: 'سورة الأحزاب: ٥٦' },
];

const STORY_DURATION_MS = 7000;

export const DailyStoriesStrip: React.FC = () => {
  const [todayKey, setTodayKey] = useState(() => getTodayKey());

  useEffect(() => {
    const timer = window.setInterval(() => setTodayKey(getTodayKey()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const stories = useMemo<StoryCard[]>(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);

    const d = DAILY_DHIKR[dayOfYear % DAILY_DHIKR.length];
    const u = DAILY_DUA[dayOfYear % DAILY_DUA.length];
    const t = DAILY_TASBIH[dayOfYear % DAILY_TASBIH.length];
    const s = DAILY_SALAWAT[dayOfYear % DAILY_SALAWAT.length];

    const question = dailyHomeContent.questions[dayOfYear % dailyHomeContent.questions.length];
    const fact = dailyHomeContent.facts[dayOfYear % dailyHomeContent.facts.length];
    const dailyStory = dailyHomeContent.stories[dayOfYear % dailyHomeContent.stories.length];

    return [
      {
        id: 'dhikr',
        label: 'ذكر اليوم',
        emoji: '🌿',
        title: 'ذِكر اليوم',
        text: d.text,
        reference: d.ref,
        bgGradient: 'from-[#08271E] via-[#0E3B2E] to-[#175943]',
      },
      {
        id: 'dua',
        label: 'دعاء اليوم',
        emoji: '🤲',
        title: 'دُعاء اليوم',
        text: u.text,
        reference: u.ref,
        bgGradient: 'from-[#102A36] via-[#0E3B2E] to-[#1E4B3C]',
      },
      {
        id: 'tasbih',
        label: 'تسبيح لله',
        emoji: '📿',
        title: 'تسبيح اليوم',
        text: t.text,
        reference: t.ref,
        bgGradient: 'from-[#2A2212] via-[#1B3A2C] to-[#0E3B2E]',
      },
      {
        id: 'salawat',
        label: 'صلاة على النبي',
        emoji: '🕌',
        title: 'الصلاة على النبي ﷺ',
        text: s.text,
        reference: s.ref,
        bgGradient: 'from-[#1C2F23] via-[#0E3B2E] to-[#3A2F16]',
      },
      {
        id: 'question',
        label: 'سؤال اليوم',
        emoji: '❔',
        title: 'سؤال اليوم',
        text: question.question,
        reference: question.reference,
        bgGradient: 'from-[#102A36] via-[#0E3B2E] to-[#1E4B3C]',
      },
      {
        id: 'fact',
        label: 'هل تعلم؟',
        emoji: '💡',
        title: 'هل تعلم؟',
        text: fact.text,
        reference: fact.reference,
        bgGradient: 'from-[#2A2212] via-[#1B3A2C] to-[#0E3B2E]',
      },
      {
        id: 'story',
        label: 'قصة دينية',
        emoji: '📖',
        title: dailyStory.title,
        text: dailyStory.text,
        reference: dailyStory.reference,
        bgGradient: 'from-[#1C2F23] via-[#0E3B2E] to-[#3A2F16]',
      },
    ];
  }, [todayKey]);

  const [viewedIds, setViewedIds] = useState<string[]>(() => {
    const saved = readStorage<{ date: string; ids: string[] }>(STORAGE_KEYS.storiesViewed, {
      date: todayKey,
      ids: [],
    });
    return saved.date === todayKey ? saved.ids : [];
  });

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const pushedModalRef = useRef(false);

  useEffect(() => {
    const saved = readStorage<{ date: string; ids: string[] }>(STORAGE_KEYS.storiesViewed, {
      date: todayKey,
      ids: [],
    });
    setViewedIds(saved.date === todayKey ? saved.ids : []);
  }, [todayKey]);

  const markViewed = (id: string) => {
    setViewedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeStorage(STORAGE_KEYS.storiesViewed, { date: todayKey, ids: next });
      return next;
    });
  };

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'daily-story' && pushedModalRef.current) {
        pushedModalRef.current = false;
        setActiveIndex(null);
        setProgress(0);
        setPaused(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const closeStory = useCallback(() => {
    if (pushedModalRef.current) {
      pushedModalRef.current = false;
      window.history.back();
    } else {
      setActiveIndex(null);
      setProgress(0);
      setPaused(false);
    }
  }, []);

  const openStory = (idx: number) => {
    if (!pushedModalRef.current) {
      pushSubViewHistory('daily-story', 'home');
      pushedModalRef.current = true;
    }
    setActiveIndex(idx);
    setProgress(0);
    setPaused(false);
    setCopied(false);
    markViewed(stories[idx].id);
  };

  const goNext = () => {
    if (activeIndex === null) return;
    if (activeIndex < stories.length - 1) {
      openStory(activeIndex + 1);
    } else {
      closeStory();
    }
  };

  const goPrev = () => {
    if (activeIndex === null) return;
    if (activeIndex > 0) {
      openStory(activeIndex - 1);
    } else {
      setProgress(0);
    }
  };

  // Auto-advance timer when story viewer is open
  useEffect(() => {
    if (activeIndex === null || paused) return;
    const STEP_MS = 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (STEP_MS / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          if (activeIndex < stories.length - 1) {
            const ni = activeIndex + 1;
            setActiveIndex(ni);
            markViewed(stories[ni].id);
            return 0;
          } else {
            window.setTimeout(closeStory, 0);
            return 0;
          }
        }
        return next;
      });
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [activeIndex, paused, stories, closeStory]);

  const activeStory = activeIndex !== null ? stories[activeIndex] : null;

  const handleCopy = async () => {
    if (!activeStory) return;
    try {
      await navigator.clipboard.writeText(`${activeStory.text}\n(${activeStory.reference})`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (!activeStory) return;
    const res = await shareIslamicText(
      activeStory.title,
      `${activeStory.text}\n(${activeStory.reference})`
    );
    if (res === 'copied') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <>
      {/* Small Instagram-style circular daily stories strip */}
      <section aria-label="ستوري اليوم" className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        {stories.map((story, idx) => {
          const isViewed = viewedIds.includes(story.id);
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => openStory(idx)}
              className="flex flex-col items-center gap-1.5 shrink-0 flex-1 min-w-[70px] cursor-pointer group"
            >
              <div
                className={`p-[2.5px] rounded-full transition-transform group-active:scale-95 ${
                  isViewed
                    ? 'bg-[#C9C1AD] dark:bg-[#2C473C]'
                    : 'bg-gradient-to-tr from-[#B89348] via-[#DFCFA9] to-[#0E3B2E]'
                }`}
              >
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#FFFCF5] dark:bg-[#102820] border-2 border-[#F7F2E7] dark:border-[#091914] flex items-center justify-center text-2xl">
                  <span aria-hidden="true">{story.emoji}</span>
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#0E3B2E] dark:text-[#EDE5D2] whitespace-nowrap leading-none">
                {story.label}
              </span>
            </button>
          );
        })}
      </section>

      {/* Full-Screen Story Viewer Modal */}
      {activeStory && activeIndex !== null && (
        <div
          className={`fixed inset-0 z-[80] flex flex-col bg-gradient-to-b ${activeStory.bgGradient} text-[#FFFCF5]`}
          role="dialog"
          aria-modal="true"
          aria-label={activeStory.title}
        >
          {/* Top Progress Bars */}
          <div className="pt-safe px-3 pt-3 grid grid-cols-7 gap-1.5">
            {stories.map((s, idx) => (
              <div key={s.id} className="h-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-[#DFCFA9] transition-all duration-100 ease-linear"
                  style={{
                    width:
                      idx < activeIndex ? '100%' : idx === activeIndex ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          {/* Story Header */}
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-lg">
                {activeStory.emoji}
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">{activeStory.title}</div>
                <div className="text-[11px] text-[#DFCFA9]/90">تتجدد كل يوم</div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((v) => !v)}
                aria-label={paused ? 'تشغيل التقدم التلقائي' : 'إيقاف مؤقت'}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={closeStory}
                aria-label="إغلاق الستوري"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Tap Area (Right = Prev, Left = Next in RTL) */}
          <div className="relative flex-1 flex items-center justify-center px-6">
            <button
              type="button"
              onClick={goPrev}
              aria-label="الستوري السابقة"
              className="hidden sm:flex absolute right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center cursor-pointer z-10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={goNext}
              aria-label="الستوري التالية"
              className="hidden sm:flex absolute left-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center cursor-pointer z-10"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            {/* Invisible mobile tap zones */}
            <div className="absolute inset-y-0 right-0 w-1/3 z-0 sm:hidden" onClick={goPrev} />
            <div className="absolute inset-y-0 left-0 w-1/3 z-0 sm:hidden" onClick={goNext} />

            <div className="relative z-10 max-w-lg text-center space-y-5 pointer-events-none">
              <div className="text-5xl select-none">{activeStory.emoji}</div>
              <p className="font-quran text-3xl sm:text-4xl leading-[2.1] text-[#FFFCF5] drop-shadow-sm">
                {activeStory.text}
              </p>
              <p className="text-xs sm:text-sm text-[#DFCFA9] font-medium">
                {activeStory.reference}
              </p>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="pb-safe px-5 pb-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-[#DFCFA9]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-full bg-[#B89348] text-[#08271E] text-xs font-bold cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>مشاركة</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
