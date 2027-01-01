import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Home,
  Library,
  Menu,
  Moon,
  MoreHorizontal,
  Plus,
  ScrollText,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import {
  fetchPrayerTimes,
  formatTime12h,
  getNextPrayer,
  PrayerTimesData,
} from '../lib/prayer';
import { shareIslamicText } from '../lib/share';
import { toArabicDigits } from '../lib/storage';
import { AppRoute, AppSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  settings: AppSettings;
  onNavigate: (route: AppRoute) => void;
  onUpdateSettings: (next: AppSettings) => void;
}

const APK_DOWNLOAD_URL =
  'https://github.com/magedwaheed1-art/adhkar-muslim/releases/latest/download/adhkar-muslim.apk';

const DRAWER_LINKS: {
  route: AppRoute;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { route: 'home', label: 'أذكاري', desc: 'الصفحة الرئيسية والمهام اليومية', icon: Home },
  { route: 'prayer', label: 'الأذان', desc: 'مواقيت الصلاة والإقامة', icon: Clock },
  { route: 'mushaf', label: 'القرآن', desc: 'المصحف الشريف والتفسير والتسميع', icon: BookOpen },
  { route: 'adhkar', label: 'أذكار المسلم', desc: 'أذكار الصباح والمساء ووضع التركيز', icon: ScrollText },
  { route: 'more', label: 'المزيد', desc: 'القصص والمكتبة الشاملة والأحاديث', icon: MoreHorizontal },
];

const FEATURE_CARDS: {
  route: AppRoute;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    route: 'mushaf',
    title: 'المصحف الشريف',
    desc: 'تلاوة مريحة بالرسم العثماني مع التفسير الميسر ووضع إخفاء الآيات للتسميع.',
    icon: BookOpen,
  },
  {
    route: 'adhkar',
    title: 'الأذكار والأدعية',
    desc: 'أذكار الصباح والمساء والنوم بوضع العرض العادي أو وضع التركيز التفاعلي.',
    icon: ScrollText,
  },
  {
    route: 'prayer',
    title: 'الأذان والمواقيت',
    desc: 'عد تنازلي حي للأذان والإقامة مع تنبيهات الفرائض والتقويم الهجري وأيام الصيام.',
    icon: Clock,
  },
  {
    route: 'more',
    title: 'القصص والمكتبة',
    desc: 'موسوعة قصص الأنبياء والصحابة والصحيحين والفتاوى والأحاديث النبوية.',
    icon: Library,
  },
];

export const LandingView: React.FC<Props> = ({
  settings,
  onNavigate,
  onUpdateSettings,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [prayerData, setPrayerData] = useState<PrayerTimesData | null>(null);
  const [tick, setTick] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [copiedIosLink, setCopiedIosLink] = useState(false);
  const [copyIosLinkFailed, setCopyIosLinkFailed] = useState(false);

  const isDark = settings.theme === 'dark';

  useEffect(() => {
    let active = true;
    fetchPrayerTimes(settings)
      .then((data) => {
        if (active) setPrayerData(data);
      })
      .catch(() => {
        // fail quietly on landing strip if offline without cache
      });
    return () => {
      active = false;
    };
  }, [settings]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const nextPrayer = useMemo(() => {
    void tick;
    if (!prayerData?.timings) return null;
    return getNextPrayer(prayerData.timings);
  }, [prayerData, tick]);

  const toggleTheme = () => {
    onUpdateSettings({ ...settings, theme: isDark ? 'light' : 'dark' });
  };

  const handleShareApp = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    const message = `تطبيق الماجد أذكار وقرآن — رفيقك اليومي للذكر والقرآن ومواقيت الصلاة بدون إعلانات:\n${shareUrl}`;
    const res = await shareIslamicText('تطبيق الماجد أذكار وقرآن', message);
    if (res === 'copied') {
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  const handleCopyIosLink = async () => {
    const appUrl = `${window.location.origin}${window.location.pathname}`;
    const copyWithFallback = () => {
      const input = document.createElement('textarea');
      input.value = appUrl;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      let copied = false;
      try {
        input.focus();
        input.select();
        copied = document.execCommand('copy');
      } finally {
        document.body.removeChild(input);
      }
      if (!copied) throw new Error('Clipboard copy was not available.');
    };

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(appUrl);
        } catch {
          copyWithFallback();
        }
      } else {
        copyWithFallback();
      }
      setCopiedIosLink(true);
      setCopyIosLinkFailed(false);
      window.setTimeout(() => setCopiedIosLink(false), 2200);
    } catch (error) {
      console.error('Could not copy the app link for iOS installation.', error);
      setCopiedIosLink(false);
      setCopyIosLinkFailed(true);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F2E7] text-[#1B2B25] dark:bg-[#091914] dark:text-[#EDE5D2] transition-colors duration-200">
      {/* Top Bar: App Icon + Name on Right (RTL start), Menu ☰ + Theme on Left (RTL end) */}
      <header className="sticky top-0 z-30 h-16 pt-safe bg-[#F7F2E7]/95 dark:bg-[#091914]/95 backdrop-blur-md border-b border-[#E5DCC6]/90 dark:border-[#1B3D31]">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Right (Start in RTL): Logo + Name */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 cursor-pointer min-w-0"
          >
            <img
              src="./pwa-192x192.png"
              alt="شعار الماجد أذكار وقرآن"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#B89348]/50 shadow-sm shrink-0"
            />
            <span className="font-quran text-lg sm:text-xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7] whitespace-nowrap truncate">
              الماجد أذكار وقرآن
            </span>
          </button>

          {/* Left (End in RTL): Theme toggle + 3-bar Menu Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              className="h-10 w-10 rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] bg-[#FFFCF5] dark:bg-[#102820] flex items-center justify-center text-[#0E3B2E] dark:text-[#DFCFA9] hover:border-[#B89348] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="فتح قائمة أقسام التطبيق"
              className="h-10 w-10 rounded-xl border border-[#B89348]/50 bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-center shadow-sm hover:bg-[#144C3B] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Live Next Prayer Countdown Strip */}
      <button
        type="button"
        onClick={() => onNavigate('prayer')}
        className="w-full bg-[#0E3B2E] text-[#F7F2E7] border-b border-[#B89348]/40 py-2.5 px-4 cursor-pointer hover:bg-[#124637] transition-colors"
      >
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#DFCFA9]">
            <Clock className="w-4 h-4 shrink-0" />
            {nextPrayer ? (
              <span>
                صلاة {nextPrayer.label} بعد:{' '}
                <span className="tabular-nums font-extrabold text-[#FFFCF5]" dir="ltr">
                  {toArabicDigits(nextPrayer.formattedCountdown)}
                </span>
              </span>
            ) : (
              <span>مواقيت الصلاة والأذان المباشرة</span>
            )}
          </span>
          {prayerData && nextPrayer && (
            <span className="text-[#DFCFA9]/80 text-[11px] sm:text-xs">
              · {prayerData.cityLabel} ({toArabicDigits(formatTime12h(nextPrayer.time))})
            </span>
          )}
        </div>
      </button>

      {/* Main Hero & Showcase */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        <section className="relative overflow-hidden rounded-[28px] border border-[#E5DCC6] dark:border-[#1E4739] bg-[#FFFCF5] dark:bg-[#102820] p-6 sm:p-10 shadow-sm">
          {/* Subtle geometric Islamic background texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.045] dark:opacity-[0.06]"
            style={{
              backgroundImage:
                'radial-gradient(#B89348 1px, transparent 1px), radial-gradient(#0E3B2E 1px, transparent 1px)',
              backgroundSize: '26px 26px',
              backgroundPosition: '0 0, 13px 13px',
            }}
          />

          <div className="relative max-w-3xl mx-auto text-center space-y-5">
            {/* Release Announcement Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl border border-[#B89348]/50 bg-[#F7F2E7] dark:bg-[#091914] text-[#93702C] dark:text-[#DFCFA9] text-xs sm:text-sm font-bold">
              <Sparkles className="w-4 h-4 shrink-0 text-[#B89348]" />
              <span>تحديث: أطلقنا النسخة الجديدة من التطبيق</span>
            </div>

            {/* Hero Title */}
            <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold text-[#0E3B2E] dark:text-[#F7F2E7] leading-[1.35] text-balance">
              رفيقك اليومي للذكر والقرآن ومواقيت الصلاة
            </h1>

            {/* Hero Subtitle */}
            <p className="text-sm sm:text-base lg:text-lg text-[#45564F] dark:text-[#D3DFD9] leading-[1.85] max-w-2xl mx-auto">
              تجربة روحانية متكاملة تجمع لك الأذكار، المصحف الشريف، الأذان، والقصص الإسلامية في مكان واحد بواجهة هادئة وبدون إعلانات
            </p>

            {/* Two Prominent Dark Green Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <div className="flex flex-col gap-2">
                <a
                  href={APK_DOWNLOAD_URL}
                  download="adhkar-muslim.apk"
                  className="inline-flex items-center justify-center gap-2.5 min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#0E3B2E] hover:bg-[#144C3B] text-[#F7F2E7] border border-[#B89348]/70 font-extrabold text-sm sm:text-base shadow-md transition-all active:scale-[0.99]"
                >
                  <Download className="w-5 h-5 text-[#DFCFA9] shrink-0" />
                  <span>تحميل التطبيق للأندرويد (APK)</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIosGuideOpen(true)}
                  className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-6 py-3 rounded-2xl bg-[#102820] hover:bg-[#173A2E] text-[#DFCFA9] border border-[#B89348]/75 font-extrabold text-sm shadow-md transition-all active:scale-[0.99] cursor-pointer"
                >
                  <Smartphone className="w-5 h-5 shrink-0" />
                  <span>تنزيل للآيفون (iOS)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="inline-flex items-center justify-center gap-2.5 min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#102820] hover:bg-[#173A2E] text-[#DFCFA9] border border-[#B89348]/75 font-extrabold text-sm sm:text-base shadow-md transition-all active:scale-[0.99] cursor-pointer"
              >
                <span>تصفح التطبيق الآن</span>
                <ArrowLeft className="w-5 h-5 shrink-0" />
              </button>
            </div>

            {/* Subtle Share & Web Install Row */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleShareApp()}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] bg-[#F7F2E7]/80 dark:bg-[#091914]/70 text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] hover:border-[#B89348] transition-colors cursor-pointer"
              >
                {copiedShare ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>تم نسخ رابط التطبيق</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 text-[#B89348]" />
                    <span>مشاركة التطبيق مع من تحب</span>
                  </>
                )}
              </button>

              <PWAInstallButton variant="button" />
            </div>

            {/* Quiet Trust Attributes */}
            <div className="pt-4 border-t border-[#E5DCC6]/80 dark:border-[#1E4739] flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#5C6B63] dark:text-[#9CB0A6]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#B89348]" />
                <span>بدون إعلانات تماماً</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <WifiOff className="w-4 h-4 text-[#B89348]" />
                <span>يعمل دون إنترنت للأذكار والمصحف</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Moon className="w-4 h-4 text-[#B89348]" />
                <span>دعم كامل للوضع النهاري والليلي</span>
              </span>
            </div>
          </div>
        </section>

        {/* Core App Highlights Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0E3B2E] dark:text-[#F7F2E7]">
              ماذا يقدّم لك التطبيق؟
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9] hover:underline cursor-pointer"
            >
              الدخول إلى الرئيسية
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {FEATURE_CARDS.map(({ route, title, desc, icon: Icon }) => (
              <button
                key={route}
                type="button"
                onClick={() => onNavigate(route)}
                className="text-right p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-all shadow-xs flex flex-col justify-between gap-3 cursor-pointer group"
              >
                <div className="space-y-2.5">
                  <div className="w-11 h-11 rounded-xl bg-[#0E3B2E] text-[#DFCFA9] border border-[#B89348]/45 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0E3B2E] dark:text-[#F7F2E7]">
                    {title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#5C6B63] dark:text-[#9CB0A6]">
                    {desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                  <span>فتح القسم</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Ornate Islamic Calligraphic Developer Signature Footer */}
      <footer className="mt-auto border-t border-[#E5DCC6] dark:border-[#1B3D31] bg-[#FFFCF5]/80 dark:bg-[#0D211A]/90 py-6 px-4">
        <div className="max-w-3xl mx-auto flex flex-col items-center justify-center gap-2 text-center">
          <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl border border-[#B89348]/55 bg-gradient-to-l from-[#0E3B2E] via-[#102820] to-[#0E3B2E] shadow-sm">
            <span className="font-calligraphy text-lg sm:text-xl text-[#DFCFA9] tracking-wide leading-relaxed">
              تطوير وتصميم: ۞ مَـاجِـدْ وَحِـيـدْ ۞
            </span>
          </div>
          <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
            أذكار المسلم — صدقة جارية ورفيق يومي للذكر والطاعة
          </p>
        </div>
      </footer>

      {/* Side Slide-Over Drawer Menu (Left in RTL) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة الانتقال السريع"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full bg-[#FFFCF5] dark:bg-[#0D211A] border-r border-[#E5DCC6] dark:border-[#1E4739] shadow-2xl flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5DCC6] dark:border-[#1E4739]">
              <div className="flex items-center gap-2.5">
                <img
                  src="./pwa-192x192.png"
                  alt="شعار الماجد أذكار وقرآن"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover ring-1 ring-[#B89348]/50"
                />
                <div>
                  <div className="font-quran text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                    الماجد أذكار وقرآن
                  </div>
                  <div className="text-[11px] text-[#93702C] dark:text-[#DFCFA9]">
                    الانتقال السريع للأقسام
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="إغلاق القائمة"
                className="w-9 h-9 rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto py-4 space-y-2">
              {DRAWER_LINKS.map(({ route, label, desc, icon: Icon }) => (
                <button
                  key={route}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigate(route);
                  }}
                  className="w-full p-3 rounded-2xl bg-[#F7F2E7]/80 dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] flex items-center gap-3 text-right transition-colors cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#0E3B2E] text-[#DFCFA9] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                      {label}
                    </div>
                    <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] truncate">
                      {desc}
                    </div>
                  </div>
                </button>
              ))}
            </nav>

            <div className="pt-3 border-t border-[#E5DCC6] dark:border-[#1E4739] space-y-2.5">
              <a
                href={APK_DOWNLOAD_URL}
                download="adhkar-muslim.apk"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] border border-[#B89348]/60 text-xs font-extrabold"
              >
                <Download className="w-4 h-4 text-[#DFCFA9]" />
                <span>تحميل للأندرويد (APK)</span>
              </a>
              <div className="text-center font-calligraphy text-sm text-[#93702C] dark:text-[#DFCFA9]">
                ۞ مَـاجِـدْ وَحِـيـدْ ۞
              </div>
            </div>
          </aside>
        </div>
      )}
      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setIosGuideOpen(false)}
        >
          <section
            className="w-full max-w-md rounded-3xl border border-[#B89348]/45 bg-[#FFFCF5] p-6 text-[#1B2B25] shadow-2xl dark:bg-[#102820] dark:text-[#EDE5D2]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 id="ios-install-title" className="text-lg font-extrabold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  إضافة ماجد إلى الشاشة الرئيسية
                </h2>
                <p className="mt-1 text-sm text-[#5C6B63] dark:text-[#9CB0A6]">
                  اتبع هذه الخطوات في Safari لإضافة التطبيق إلى شاشتك:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="إغلاق دليل التثبيت"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5DCC6] text-[#0E3B2E] dark:border-[#1E4739] dark:text-[#DFCFA9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-3 text-sm leading-relaxed">
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E3B2E] text-xs font-bold text-[#DFCFA9]">١</span>
                <span>افتح رابط التطبيق في متصفح Safari <Smartphone className="inline h-4 w-4 align-[-3px]" />.</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E3B2E] text-xs font-bold text-[#DFCFA9]">٢</span>
                <span>اضغط زر المشاركة <Share2 className="inline h-4 w-4 align-[-3px]" /> ⬆️ بالأسفل.</span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E3B2E] text-xs font-bold text-[#DFCFA9]">٣</span>
                <span>اختر «إضافة إلى الشاشة الرئيسية» <Plus className="inline h-4 w-4 align-[-3px]" />.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => void handleCopyIosLink()}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0E3B2E] px-4 text-sm font-bold text-[#F7F2E7] hover:bg-[#144C3B]"
            >
              {copiedIosLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedIosLink
                ? 'تم نسخ رابط التطبيق'
                : copyIosLinkFailed
                  ? 'تعذر النسخ، حاول مرة أخرى'
                  : 'نسخ رابط التطبيق'}
            </button>
            <p className="mt-4 rounded-xl bg-[#F7F2E7] p-3 text-xs leading-relaxed text-[#5C6B63] dark:bg-[#091914] dark:text-[#9CB0A6]">
              يجب تنفيذ هذه الخطوات من Safari؛ لا يتوفر خيار الإضافة في بعض المتصفحات الأخرى.
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
