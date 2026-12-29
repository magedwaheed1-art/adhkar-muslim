import React, { useEffect, useMemo, useState } from 'react';
import {
  BookText,
  Check,
  CheckSquare,
  ChevronLeft,
  Clock,
  Copy,
  EyeOff,
  GraduationCap,
  Headphones,
  HelpCircle,
  MessageCircleQuestion,
  Moon,
  Radio,
  Scale,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  UserCircle2,
  Volume2,
} from 'lucide-react';
import dailyAyahsRaw from '../data/dailyAyahs.json';
import hadithsRaw from '../data/hadiths.json';
import { fetchPrayerTimes, formatTime12h, getNextPrayer, PrayerTimesData } from '../lib/prayer';
import { shareIslamicText } from '../lib/share';
import {
  APP_ICON_URL,
  HERO_BACKDROP_URL,
  toArabicDigits,
} from '../lib/storage';
import { AppRoute, AppSettings, DailyAyah, HadithItem } from '../types';
import { DailyStoriesStrip } from './DailyStoriesStrip';
import { PWAInstallButton } from './PWAInstallButton';

const dailyAyahs = dailyAyahsRaw as DailyAyah[];
const hadiths = hadithsRaw as HadithItem[];

function cleanHadithText(raw: string): string {
  return raw.replace(/<br\s*\/?>/gi, ' ').replace(/\s{2,}/g, ' ').trim();
}

interface Props {
  settings: AppSettings;
  lastPage: number;
  onNavigate: (route: AppRoute, options?: { page?: number; surah?: number; adhkarCat?: number }) => void;
  onEnableNotifications: () => Promise<boolean>;
}

const COMPACT_SQUARE_CARDS: {
  id: AppRoute;
  title: string;
  emoji: string;
  bgClass: string;
  adhkarCat?: number;
}[] = [
  {
    id: 'adhkar',
    title: 'أذكار الصباح',
    emoji: '☀️',
    bgClass: 'bg-[#FFF8E6] dark:bg-[#173326] border-[#E8D7A8] dark:border-[#2C5542]',
    adhkarCat: 1001,
  },
  {
    id: 'adhkar',
    title: 'أذكار المساء',
    emoji: '🌙',
    bgClass: 'bg-[#F0F4F8] dark:bg-[#10262A] border-[#CED9E2] dark:border-[#21454A]',
    adhkarCat: 1002,
  },
  {
    id: 'duas',
    title: 'الأدعية',
    emoji: '🤲',
    bgClass: 'bg-[#F2F7F3] dark:bg-[#122D22] border-[#C9DDCE] dark:border-[#214E3B]',
  },
  {
    id: 'tasbih',
    title: 'السبحة',
    emoji: '📿',
    bgClass: 'bg-[#FAF4EC] dark:bg-[#1B2C22] border-[#E2D2BA] dark:border-[#3A4D38]',
  },
  {
    id: 'mushaf',
    title: 'المصحف',
    emoji: '📖',
    bgClass: 'bg-[#F4F8F4] dark:bg-[#102B20] border-[#C7DCC9] dark:border-[#1E4739]',
  },
  {
    id: 'hadith',
    title: 'الأحاديث',
    emoji: '📜',
    bgClass: 'bg-[#FCF6EB] dark:bg-[#1A2A21] border-[#E4D6B8] dark:border-[#2F4638]',
  },
  {
    id: 'asma',
    title: 'أسماء الله الحسنى',
    emoji: '✨',
    bgClass: 'bg-[#FBF7EE] dark:bg-[#172B23] border-[#E6D9BE] dark:border-[#344A39]',
  },
  {
    id: 'prophetsStories',
    title: 'قصص الأنبياء',
    emoji: '🕊️',
    bgClass: 'bg-[#F3F6F8] dark:bg-[#112726] border-[#D0DCE2] dark:border-[#234341]',
  },
  {
    id: 'islamicStories',
    title: 'قصص إسلامية',
    emoji: '🕌',
    bgClass: 'bg-[#F5F7F1] dark:bg-[#132920] border-[#D5DEC9] dark:border-[#264636]',
  },
  {
    id: 'qibla',
    title: 'اتجاه القبلة',
    emoji: '🧭',
    bgClass: 'bg-[#F7F3EB] dark:bg-[#162922] border-[#DFD4BF] dark:border-[#2B4337]',
  },
];

const MORE_SECTIONS: {
  id: AppRoute;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'fatwas', title: 'الفتاوى الدينية', subtitle: 'مرتبة حسب الموضوع', icon: Scale },
  { id: 'qa', title: 'الأسئلة الدينية', subtitle: 'سؤال وجواب وبحث', icon: HelpCircle },
  { id: 'challenge', title: 'التحدي اليومي', subtitle: 'تحدٍّ جديد وسلسلة أيام', icon: Trophy },
  { id: 'ruqyah', title: 'الرقية الشرعية', subtitle: 'من القرآن والسنة', icon: ShieldCheck },
  { id: 'tafsir', title: 'التفسير الميسر', subtitle: 'تفسير كل آية', icon: BookText },
  { id: 'tajweed', title: 'أحكام التجويد', subtitle: 'الأسماء فوق المواضع', icon: Sparkles },
  { id: 'hifz', title: 'إخفاء الآيات للحفظ', subtitle: 'تسميع ومراجعة', icon: EyeOff },
  { id: 'audio', title: 'الصوتيات والقرّاء', subtitle: 'ياسر سلامة (حدر) والمنشاوي', icon: Headphones },
  { id: 'radio', title: 'إذاعة القرآن', subtitle: 'بث مباشر ٢٤ ساعة', icon: Radio },
  { id: 'prayer', title: 'مواقيت الصلاة', subtitle: 'توقيت مباشر وأذان', icon: Clock },
  { id: 'adhan', title: 'الأذان', subtitle: 'عبد الباسط والطوبار والأذان المختصر', icon: Volume2 },
  { id: 'friday', title: 'سنن الجمعة', subtitle: 'قائمة أسبوعية وأحاديث', icon: Sun },
  { id: 'tracker', title: 'التتبع اليومي', subtitle: 'متابعة العبادات', icon: CheckSquare },
  { id: 'ramadan', title: 'البرنامج الرمضاني', subtitle: 'الفجر للتراويح وإمساكية', icon: Moon },
  { id: 'tuhfah', title: 'تحفة الأطفال', subtitle: '٦١ بيتاً كاملاً', icon: GraduationCap },
  { id: 'account', title: 'حسابي', subtitle: 'المزامنة وحفظ التقدم', icon: UserCircle2 },
];

export const HomeView: React.FC<Props> = ({
  settings,
  onNavigate,
}) => {
  const [prayerData, setPrayerData] = useState<PrayerTimesData | null>(null);
  const [prayerErr, setPrayerErr] = useState(false);
  const [tick, setTick] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const dayOfYear = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now.getTime() - start.getTime()) / 86400000);
  }, []);

  const todayAyah = dailyAyahs[dayOfYear % dailyAyahs.length];
  const todayHadith = hadiths[dayOfYear % hadiths.length];
  const todayHadithClean = useMemo(() => cleanHadithText(todayHadith.text), [todayHadith]);

  useEffect(() => {
    let active = true;
    fetchPrayerTimes(settings)
      .then((data) => {
        if (active) {
          setPrayerData(data);
          setPrayerErr(false);
        }
      })
      .catch(() => {
        if (active) setPrayerErr(true);
      });
    return () => {
      active = false;
    };
  }, [settings.city, settings.country, settings.calculationMethod, settings.useGps, settings.coords]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const nextPrayer = useMemo(() => {
    if (!prayerData) return null;
    void tick;
    return getNextPrayer(prayerData.timings);
  }, [prayerData, tick]);

  const allPrayers = useMemo(() => {
    if (!prayerData) return [];
    return [
      { key: 'Fajr', label: 'الفجر', emoji: '🌅', time: prayerData.timings.Fajr },
      { key: 'Sunrise', label: 'الشروق', emoji: '☀️', time: prayerData.timings.Sunrise },
      { key: 'Dhuhr', label: 'الظهر', emoji: '☀️', time: prayerData.timings.Dhuhr },
      { key: 'Asr', label: 'العصر', emoji: '🌤️', time: prayerData.timings.Asr },
      { key: 'Maghrib', label: 'المغرب', emoji: '🌇', time: prayerData.timings.Maghrib },
      { key: 'Isha', label: 'العشاء', emoji: '🌙', time: prayerData.timings.Isha },
    ];
  }, [prayerData]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async (key: string, title: string, text: string) => {
    const res = await shareIslamicText(title, text);
    if (res === 'copied') {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const isFriday = new Date().getDay() === 5;

  return (
    <div className="space-y-4">
      {/* 1) Instagram-style Daily Stories Strip at the very top (#38) */}
      <DailyStoriesStrip />

      {/* 2) Super-Compact Hero + Small Next Prayer Countdown Card (#38) + All 6 Prayers Strip */}
      <section className="space-y-2">
        <div className="relative overflow-hidden rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] shadow-sm">
          <img
            src={HERO_BACKDROP_URL}
            alt="خلفية معمارية إسلامية هادئة"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25 mix-blend-luminosity"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#08271E]/95 via-[#0E3B2E]/90 to-[#0E3B2E]/78" />

          <div className="relative px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-3">
            {/* Compact Brand + "الطريق إلى الجنة" */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex flex-col items-center shrink-0">
                <img
                  src={APP_ICON_URL}
                  alt="أيقونة تطبيق أذكار للمسلم"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#DFCFA9]/50"
                />
                <span className="font-quran text-[9px] font-bold text-[#DFCFA9] leading-none mt-0.5">
                  ماجد
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="font-quran text-lg sm:text-xl font-bold text-[#FFFCF5] leading-tight truncate">
                  الطريق إلى الجنة
                </h2>
                <p className="text-[10px] text-[#DFCFA9]/90 truncate mt-0.5">
                  {prayerData ? `${prayerData.weekdayAr} · ${prayerData.hijriDate}` : settings.cityLabel}
                </p>
              </div>
            </div>

            {/* Very Compact Next Prayer Countdown Box (#38) */}
            <button
              type="button"
              onClick={() => onNavigate('prayer')}
              className="shrink-0 text-right px-2.5 py-1.5 rounded-xl bg-[#08271E]/80 border border-[#DFCFA9]/35 hover:border-[#DFCFA9]/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
                <span className="text-[#DFCFA9]/90">القادمة</span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#B89348] text-[#08271E] font-bold leading-none">
                  {nextPrayer ? nextPrayer.label : '—'}
                </span>
              </div>
              <div className="text-sm sm:text-base font-bold tabular-nums text-[#FFFCF5] leading-tight mt-1">
                {nextPrayer ? nextPrayer.formattedCountdown : prayerErr ? '—' : '...'}
              </div>
              {nextPrayer && (
                <div className="text-[10px] text-[#DFCFA9] tabular-nums leading-none mt-0.5">
                  {formatTime12h(nextPrayer.time)}
                </div>
              )}
            </button>
          </div>
        </div>

        {/* Compact All 6 Prayers Strip directly beneath — Upcoming highlighted in gold */}
        {allPrayers.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {allPrayers.map((p) => {
              const isNext = nextPrayer?.key === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onNavigate('prayer')}
                  className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border transition-colors cursor-pointer ${
                    isNext
                      ? 'bg-[#B89348] border-[#93702C] text-[#08271E] shadow-xs ring-1 ring-[#DFCFA9]'
                      : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] text-[#1B2B25] dark:text-[#EDE5D2] hover:border-[#B89348]'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-0.5 text-[10px] font-bold leading-tight whitespace-nowrap ${
                      isNext ? 'text-[#08271E]' : 'text-[#5C6B63] dark:text-[#8DA399]'
                    }`}
                  >
                    <span aria-hidden="true" className="text-[11px] leading-none">
                      {p.emoji}
                    </span>
                    <span>{p.label}</span>
                  </span>
                  <span
                    className={`text-[11px] font-bold tabular-nums mt-0.5 whitespace-nowrap ${
                      isNext ? 'text-[#08271E]' : 'text-[#0E3B2E] dark:text-[#F7F2E7]'
                    }`}
                  >
                    {formatTime12h(p.time)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3) Unified Compact Small Square Icon Grid in Rows (#38) */}
      <section aria-label="الأقسام الرئيسية">
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
          {COMPACT_SQUARE_CARDS.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() =>
                onNavigate(card.id, card.adhkarCat ? { adhkarCat: card.adhkarCat } : undefined)
              }
              className={`aspect-square rounded-2xl border flex flex-col items-center justify-center gap-1.5 p-2 transition-transform active:scale-[0.96] hover:border-[#B89348] cursor-pointer shadow-xs ${card.bgClass}`}
            >
              <span className="text-2xl sm:text-[26px] leading-none select-none" aria-hidden="true">
                {card.emoji}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-[#0E3B2E] dark:text-[#FFFCF5] text-center leading-tight line-clamp-2">
                {card.title}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Instant Q&A AI Screen Entry Card */}
      <button
        type="button"
        onClick={() => onNavigate('instantQa')}
        className="w-full rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] border border-[#B89348]/45 p-3.5 sm:p-4 flex items-center justify-between gap-3 text-right cursor-pointer hover:bg-[#134A3A] transition-colors shadow-xs"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#B89348]/20 text-[#DFCFA9] flex items-center justify-center shrink-0">
            <MessageCircleQuestion className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#FFFCF5] truncate">
              سؤال وجواب فوري
            </div>
            <div className="text-[11px] text-[#DFCFA9]/90 truncate mt-0.5">
              اسأل في أي موضوع وهيرد عليك بعربي بسيط
            </div>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 px-3 min-h-[34px] rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold">
          <span>اسأل الآن</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </span>
      </button>

      {/* Friday Highlight Banner */}
      {isFriday && (
        <button
          type="button"
          onClick={() => onNavigate('friday')}
          className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#0E3B2E]/8 dark:bg-[#175943]/30 border border-[#B89348]/40 text-right cursor-pointer hover:bg-[#0E3B2E]/12 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Sun className="w-5 h-5 text-[#93702C] dark:text-[#DFCFA9] shrink-0" />
            <div>
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                تذكير يوم الجمعة
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#C8D3CD]">
                لا تنسَ سورة الكهف، الإكثار من الصلاة على النبي ﷺ، وتحرّي ساعة الاستجابة.
              </div>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9] shrink-0" />
        </button>
      )}

      {/* In-App Install Prompt */}
      <PWAInstallButton variant="card" />

      {/* Remaining App Sections */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
            أقسام أخرى
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('more')}
            className="text-xs font-medium text-[#5C6B63] dark:text-[#DFCFA9] hover:text-[#0E3B2E] cursor-pointer"
          >
            عرض المزيد
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {MORE_SECTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors text-right cursor-pointer min-h-[62px]"
              >
                <div className="w-8 h-8 rounded-xl bg-[#0E3B2E]/8 dark:bg-[#B89348]/15 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-[#1B2B25] dark:text-[#F7F2E7] leading-snug">
                    {item.title}
                  </div>
                  <div className="text-[10.5px] text-[#5C6B63] dark:text-[#8DA399] mt-0.5 truncate">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Ayah & Hadith */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch pt-1">
        <article className="flex flex-col justify-between p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739]">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                آية اليوم
              </span>
              <span className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                {todayAyah.surah} · آية {toArabicDigits(todayAyah.ayahNumber)}
              </span>
            </div>
            <p className="font-quran text-xl sm:text-2xl leading-[2] text-[#0E3B2E] dark:text-[#F7F2E7]">
              ﴿{todayAyah.text}﴾
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <button
              type="button"
              onClick={() => onNavigate('mushaf', { page: todayAyah.page })}
              className="text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] hover:underline cursor-pointer"
            >
              قراءة في المصحف
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'ayah',
                    `﴿${todayAyah.text}﴾ [${todayAyah.surah}: ${todayAyah.ayahNumber}]`
                  )
                }
                aria-label="نسخ الآية"
                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
              >
                {copiedKey === 'ayah' ? (
                  <Check className="w-4 h-4 text-emerald-700" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleShare(
                    'ayah',
                    'آية اليوم',
                    `﴿${todayAyah.text}﴾ [${todayAyah.surah}: ${todayAyah.ayahNumber}]`
                  )
                }
                aria-label="مشاركة الآية"
                className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>
        </article>

        <article className="flex flex-col justify-between p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739]">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                حديث اليوم
              </span>
              <span className="text-xs text-[#5C6B63] dark:text-[#8DA399] truncate">
                {todayHadith.source}
              </span>
            </div>
            <p className="text-sm sm:text-[15px] leading-[1.95] text-[#1B2B25] dark:text-[#EDE5D2] line-clamp-6">
              {todayHadithClean}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <button
              type="button"
              onClick={() => onNavigate('hadith')}
              className="text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] hover:underline cursor-pointer"
            >
              عرض الأربعين النووية
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  handleCopy('hadith', `${todayHadithClean}\n(${todayHadith.source})`)
                }
                aria-label="نسخ الحديث"
                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#5C6B63] dark:text-[#DFCFA9] cursor-pointer"
              >
                {copiedKey === 'hadith' ? (
                  <Check className="w-4 h-4 text-emerald-700" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleShare(
                    'hadith',
                    'حديث اليوم',
                    `${todayHadithClean}\n(${todayHadith.source})`
                  )
                }
                aria-label="مشاركة الحديث"
                className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>
        </article>
      </section>

      {/* Ready Duas Card at the VERY BOTTOM of HomeView (#37) */}
      <section className="pt-1">
        <button
          type="button"
          onClick={() => onNavigate('duas')}
          className="w-full flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors text-right cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#B89348]/15 text-[#93702C] dark:text-[#DFCFA9] flex items-center justify-center shrink-0 text-2xl">
              🤲
            </div>
            <div className="min-w-0">
              <div className="text-xs text-[#93702C] dark:text-[#DFCFA9] font-semibold">
                مناجاة ودعاء
              </div>
              <div className="text-base sm:text-lg font-bold text-[#0E3B2E] dark:text-[#F7F2E7] mt-0.5">
                الأدعية الجاهزة
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] mt-0.5">
                أدعية الرزق والشفاء وفك الكرب والوالدين
              </div>
            </div>
          </div>
          <ChevronLeft className="w-5 h-5 text-[#B89348] shrink-0" />
        </button>
      </section>
    </div>
  );
};
