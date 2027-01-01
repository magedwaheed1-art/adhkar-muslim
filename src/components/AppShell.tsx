import React from 'react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  BookMarked,
  CheckSquare,
  CircleDot,
  Clock,
  Compass,
  EyeOff,
  GraduationCap,
  HandHeart,
  Headphones,
  Home,
  MoreHorizontal,
  MessageCircleQuestion,
  Moon,
  Radio,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  Volume2,
} from 'lucide-react';
import { useAuthSync } from '../lib/authContext';
import { APP_ICON_URL } from '../lib/storage';
import { AppRoute } from '../types';
import { MiniAudioPlayer } from './MiniAudioPlayer';
import { PWAInstallButton } from './PWAInstallButton';
import { AppSettings } from '../types';

interface Props {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onBack?: () => void;
  title: string;
  children: React.ReactNode;
  headerRight?: React.ReactNode;
  fullBleed?: boolean;
  settings?: AppSettings;
  onUpdateSettings?: (next: AppSettings) => void;
}

const MosqueIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Crescent above central dome */}
    <path d="M12 2.5a1.6 1.6 0 1 0 1.4 2.35 1.35 1.35 0 0 1-1.4-2.35Z" />
    {/* Central dome */}
    <path d="M7.5 11.5C7.5 8.8 9.5 6.8 12 6.8s4.5 2 4.5 4.7" />
    {/* Side minaret */}
    <path d="M4.2 21V9.2L5.5 7l1.3 2.2V21" />
    {/* Main mosque body & arch doorway */}
    <path d="M3 21h18" />
    <path d="M6.8 11.5h10.4V21" />
    <path d="M17.2 11.5h2.2V21" />
    <path d="M10.4 21v-4.2a1.6 1.6 0 0 1 3.2 0V21" />
  </svg>
);

const MOBILE_TABS: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'more', label: 'المزيد', icon: MoreHorizontal },
  { id: 'adhkar', label: 'أذكار المسلم', icon: ScrollText },
  { id: 'mushaf', label: 'قرآن', icon: BookOpen },
  { id: 'prayer', label: 'الأذان', icon: MosqueIcon },
  { id: 'home', label: 'أذكاري', icon: Home },
];

const DESKTOP_NAV: { group: string; items: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] }[] = [
  {
    group: 'الأساسية',
    items: [
      { id: 'home', label: 'الرئيسية', icon: Home },
      { id: 'mushaf', label: 'المصحف الشريف', icon: BookOpen },
      { id: 'tafsir', label: 'التفسير الميسر', icon: BookText },
      { id: 'tajweed', label: 'أحكام التجويد', icon: Sparkles },
      { id: 'hifz', label: 'إخفاء الآيات للحفظ', icon: EyeOff },
      { id: 'audio', label: 'الصوتيات والقرّاء', icon: Headphones },
      { id: 'radio', label: 'إذاعة القرآن الكريم', icon: Radio },
      { id: 'instantQa', label: 'سؤال وجواب فوري', icon: MessageCircleQuestion },
    ],
  },
  {
    group: 'الأذكار والعبادات',
    items: [
      { id: 'adhkar', label: 'أذكار المسلم', icon: ScrollText },
      { id: 'duas', label: 'أدعية جاهزة', icon: HandHeart },
      { id: 'tasbih', label: 'السبحة الإلكترونية', icon: CircleDot },
      { id: 'hadith', label: 'حديث اليوم والأربعون', icon: BookMarked },
      { id: 'asma', label: 'أسماء الله الحسنى', icon: Sparkles },
      { id: 'prophetsStories', label: 'قصص الأنبياء', icon: BookOpen },
      { id: 'islamicStories', label: 'قصص إسلامية', icon: BookText },
      { id: 'ruqyah', label: 'الرقية الشرعية', icon: ShieldCheck },
      { id: 'friday', label: 'سنن الجمعة', icon: Sun },
      { id: 'tracker', label: 'التتبع اليومي', icon: CheckSquare },
    ],
  },
  {
    group: 'المواقيت والمتون',
    items: [
      { id: 'prayer', label: 'مواقيت الصلاة', icon: Clock },
      { id: 'adhan', label: 'الأذان', icon: Volume2 },
      { id: 'qibla', label: 'بوصلة القبلة', icon: Compass },
      { id: 'ramadan', label: 'إمساكية رمضان', icon: Moon },
      { id: 'tuhfah', label: 'تحفة الأطفال', icon: GraduationCap },
      { id: 'account', label: 'حسابي', icon: UserCircle2 },
      { id: 'settings', label: 'الإعدادات والإشعارات', icon: Settings },
    ],
  },
];

const PRIMARY_TAB_IDS = new Set<AppRoute>(['home', 'mushaf', 'adhkar', 'prayer', 'more']);

export const AppShell: React.FC<Props> = ({
  route,
  onNavigate,
  onBack,
  title,
  children,
  headerRight,
  fullBleed = false,
  settings,
  onUpdateSettings,
}) => {
  const { user } = useAuthSync();
  const showBack = !PRIMARY_TAB_IDS.has(route);

  const isDark = settings?.theme === 'dark';

  const handleToggleTheme = () => {
    if (!settings || !onUpdateSettings) return;
    onUpdateSettings({ ...settings, theme: isDark ? 'light' : 'dark' });
  };

  const isMobileTabActive = (id: AppRoute) => {
    if (id === 'more') return route === 'more';
    if (id === 'prayer') return route === 'prayer' || route === 'adhan';
    return route === id;
  };

  const subPageTitle =
    route !== 'home' && route !== 'adhkar' && title && title !== 'أذكار المسلم' ? title : null;

  return (
    <div className="min-h-screen flex bg-[#F7F2E7] text-[#1B2B25] dark:bg-[#091914] dark:text-[#EDE5D2] transition-colors duration-200">
      {/* Desktop Right RTL Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:right-0 border-l z-30 bg-[#FFFCF5] dark:bg-[#0D211A] border-[#E5DCC6] dark:border-[#1B3D31] transition-colors duration-200">
        <div className="pt-6 pb-4 px-5 flex flex-col items-center border-b border-[#E5DCC6]/70 dark:border-[#1B3D31]">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex flex-col items-center gap-1.5 cursor-pointer group"
          >
            <img
              src={APP_ICON_URL}
              alt="أيقونة الماجد أذكار وقرآن"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover shadow-sm ring-1 ring-[#B89348]/35 group-hover:scale-[1.03] transition-transform"
            />
            <span className="font-quran text-sm font-bold text-[#0E3B2E] dark:text-[#DFCFA9] leading-none mt-0.5">
              الماجد أذكار وقرآن
            </span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {DESKTOP_NAV.map((group) => (
            <div key={group.group}>
              <div className="px-3 mb-1.5 text-[11px] font-medium text-[#5C6B63] dark:text-[#8DA399]">
                {group.group}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-xl text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0E3B2E] text-[#F7F2E7] dark:bg-[#175943]'
                          : 'text-[#1B2B25] dark:text-[#EDE5D2] hover:bg-[#0E3B2E]/6 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#DFCFA9]' : 'text-[#5C6B63] dark:text-[#8DA399]'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E5DCC6]/70 dark:border-[#1B3D31]">
          <PWAInstallButton variant="button" />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:mr-64">
        {/* Unified Sticky Top Header Bar across all pages */}
        <header className="sticky top-0 z-30 h-14 pt-safe flex items-center justify-between gap-2 px-3.5 sm:px-4 lg:px-6 bg-[#F7F2E7]/95 dark:bg-[#091914]/95 backdrop-blur-md border-b border-[#E5DCC6]/90 dark:border-[#1B3D31] transition-colors duration-200">
          <div className="flex items-center gap-2 min-w-0">
            {showBack && (
              <button
                type="button"
                onClick={() => (onBack ? onBack() : onNavigate(route === 'settings' ? 'more' : 'home'))}
                aria-label="رجوع"
                className="w-9 h-9 -mr-1.5 flex items-center justify-center rounded-full hover:bg-[#0E3B2E]/8 dark:hover:bg-white/10 text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer shrink-0"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center gap-2 shrink-0 cursor-pointer min-w-0"
              aria-label="الماجد أذكار وقرآن - الرئيسية"
            >
              <img
                src={APP_ICON_URL}
                alt="شعار الماجد أذكار وقرآن"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover ring-1 ring-[#B89348]/45 shrink-0"
              />
              <h1 className="text-[15px] sm:text-base font-extrabold text-[#0E3B2E] dark:text-[#F7F2E7] whitespace-nowrap truncate">
                الماجد أذكار وقرآن
              </h1>
            </button>
            {subPageTitle && (
              <span className="hidden sm:inline-block text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]/80 truncate whitespace-nowrap">
                · {subPageTitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {headerRight}
            {!headerRight && (
              <span className="hidden md:inline-block font-calligraphy text-lg font-bold text-[#93702C] dark:text-[#DFCFA9] whitespace-nowrap leading-none pt-0.5 select-none ml-1">
                {user?.displayName || 'ماجد وحيد'}
              </span>
            )}
            {settings && onUpdateSettings && (
              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
                title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#B89348]/40 bg-[#0E3B2E]/8 text-[#0E3B2E] transition hover:border-[#B89348] hover:bg-[#0E3B2E]/14 dark:border-[#B89348]/45 dark:bg-[#B89348]/15 dark:text-[#E5C158] dark:hover:bg-[#B89348]/25 cursor-pointer"
              >
                {isDark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
              </button>
            )}
            {!headerRight && (
              <>
                {route !== 'account' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('account')}
                    aria-label="حسابي"
                    className="relative w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#0E3B2E]/8 dark:hover:bg-white/10 text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    <UserCircle2 className="w-5 h-5" />
                    {user && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-[#F7F2E7] dark:ring-[#091914]" />
                    )}
                  </button>
                )}
                {route !== 'settings' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    aria-label="الإعدادات"
                    className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#0E3B2E]/8 dark:hover:bg-white/10 text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    <Settings className="w-5 h-5" />
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main
          className={`flex-1 w-full ${
            fullBleed ? 'pb-0' : 'max-w-5xl mx-auto px-4 lg:px-8 py-5 pb-28 lg:pb-14'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Persistent Global Audio Mini-Player */}
      <MiniAudioPlayer onNavigate={onNavigate} currentRoute={route} />

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="التنقل الرئيسي"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 pb-safe bg-[#FFFCF5]/95 dark:bg-[#0D211A]/95 backdrop-blur-md border-t border-[#E5DCC6] dark:border-[#1B3D31] grid grid-cols-5 items-center"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = isMobileTabActive(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-[#0E3B2E] dark:text-[#DFCFA9]'
                  : 'text-[#5C6B63] dark:text-[#8DA399]'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-full transition-colors ${
                  active ? 'bg-[#0E3B2E]/10 dark:bg-[#B89348]/20' : ''
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
