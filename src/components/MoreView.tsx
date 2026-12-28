import React from 'react';
import {
  BookMarked,
  BookOpen,
  BookText,
  CheckSquare,
  ChevronLeft,
  Clock,
  Compass,
  Download,
  EyeOff,
  GraduationCap,
  HandHeart,
  Headphones,
  HelpCircle,
  MessageCircleQuestion,
  Moon,
  Radio,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  UserCircle2,
  Volume2,
} from 'lucide-react';
import { useAuthSync } from '../lib/authContext';
import { AppRoute, AppSettings } from '../types';
import { MushafDownloadButton } from './MushafDownloadButton';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  settings: AppSettings;
  onNavigate: (route: AppRoute) => void;
}

const GROUPS: {
  title: string;
  items: { id: AppRoute; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    title: 'القرآن وعلومه',
    items: [
      { id: 'tafsir', label: 'التفسير الميسر', desc: 'تفسير الآيات كاملًا بحسب السورة أو الصفحة', icon: BookText },
      { id: 'tajweed', label: 'أحكام التجويد', desc: 'شرح الأحكام مع وضع أسمائها فوق مواضعها', icon: Sparkles },
      { id: 'hifz', label: 'إخفاء الآيات للحفظ', desc: 'اختبار الحفظ بإخفاء الكلمات أو الآيات', icon: EyeOff },
      { id: 'audio', label: 'الصوتيات والقرّاء', desc: 'الشيخ ياسر سلامة (حدر) والمنشاوي (مرتل)', icon: Headphones },
      { id: 'radio', label: 'إذاعة القرآن الكريم', desc: 'بث مباشر ٢٤ ساعة وتلاوات متواصلة بزر تشغيل وإيقاف', icon: Radio },
      { id: 'tuhfah', label: 'تحفة الأطفال', desc: 'المتن كاملًا (٦١ بيتًا) مع وضع الحفظ', icon: GraduationCap },
    ],
  },
  {
    title: 'الفتاوى والأسئلة والتحدي اليومي',
    items: [
      { id: 'instantQa', label: 'سؤال وجواب فوري', desc: 'محادثة ذكية تجيبك في أي موضوع بعربي بسيط', icon: MessageCircleQuestion },
      { id: 'fatwas', label: 'الفتاوى الدينية', desc: 'فتاوى ميسرة في الطهارة والصلاة والصيام والزكاة مع البحث', icon: Scale },
      { id: 'qa', label: 'الأسئلة الدينية', desc: 'أسئلة وأجوبة دينية مع وضع الاختبار والبحث السريع', icon: HelpCircle },
      { id: 'challenge', label: 'التحدي الإسلامي اليومي', desc: 'تحدٍّ جديد كل يوم مع عداد الأيام المتتالية', icon: Trophy },
    ],
  },
  {
    title: 'العبادات والقصص والمواقيت',
    items: [
      { id: 'hadith', label: 'حديث اليوم والأربعون النووية', desc: 'الأحاديث النبوية الصحيحة كاملة مع البحث والمشاركة', icon: BookMarked },
      { id: 'asma', label: 'أسماء الله الحسنى', desc: 'الأسماء التسعة والتسعون مع معانيها الميسرة', icon: Sparkles },
      { id: 'prophetsStories', label: 'قصص الأنبياء', desc: 'قصص الأنبياء عليهم السلام بخط كبير ومريح للقراءة', icon: BookOpen },
      { id: 'islamicStories', label: 'قصص إسلامية', desc: 'قصص السيرة والصحابة مع المفضلة وتكبير الخط', icon: BookText },
      { id: 'prayer', label: 'مواقيت الصلاة', desc: 'توقيت مباشر حسب مدينتك أو موقعك', icon: Clock },
      { id: 'adhan', label: 'الأذان', desc: 'الأذان الكامل للشيخ ناصر الدين الطوبار والأذان المختصر بدون نت', icon: Volume2 },
      { id: 'qibla', label: 'بوصلة القبلة', desc: 'تحديد اتجاه القبلة مع حركة الهاتف', icon: Compass },
      { id: 'duas', label: 'الأدعية الجاهزة', desc: 'أدعية الرزق، الشفاء، فك الكرب، والوالدين', icon: HandHeart },
      { id: 'ramadan', label: 'البرنامج الرمضاني والإمساكية', desc: 'جدول يومي من الفجر للتراويح وإمساكية رمضان ١٤٤٨ هـ', icon: Moon },
      { id: 'ruqyah', label: 'الرقية الشرعية', desc: 'آيات وأدعية نبوية ثابتة بالعدّادات', icon: ShieldCheck },
      { id: 'friday', label: 'سنن الجمعة', desc: 'قائمة السنن الأسبوعية والأحاديث الصحيحة', icon: Sun },
      { id: 'tracker', label: 'التتبع اليومي', desc: 'متابعة الصلوات والأذكار وورد القرآن', icon: CheckSquare },
    ],
  },
  {
    title: 'التطبيق',
    items: [
      { id: 'settings', label: 'الإعدادات والإشعارات', desc: 'المظهر، المدينة، التنبيهات، والتخزين دون إنترنت', icon: Settings },
    ],
  },
];

export const MoreView: React.FC<Props> = ({ settings, onNavigate }) => {
  const { user, profile, syncStatus } = useAuthSync();
  const accountTitle = user
    ? `حسابي · ${profile?.displayName || user.displayName || user.email?.split('@')[0] || 'مسجّل الدخول'}`
    : 'حسابي والمزامنة السحابية';
  const accountDesc = user
    ? syncStatus === 'syncing'
      ? 'جاري مزامنة بياناتك على السحابة...'
      : syncStatus === 'offline'
      ? 'الحفظ يعمل محليًا وستتم المزامنة عند عودة الإنترنت'
      : 'حسابك نشط وبياناتك محفوظة ومزامنة تلقائيًا'
    : 'تسجيل الدخول أو إنشاء حساب لحفظ بياناتك ومزامنتها بين الأجهزة (اختياري)';

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-xs font-semibold text-[#5C6B63] dark:text-[#8DA399] mb-2 px-1">
          صفحة التطبيق وتحميل APK
        </h2>
        <a
          href="/landing.html"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[#0E3B2E] text-[#FFFCF5] hover:bg-[#134A3A] transition-colors text-right cursor-pointer min-h-[64px] shadow-sm"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#B89348]/25 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5 text-[#DFCFA9]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                الموقع الرسمي وتحميل APK
              </div>
              <div className="text-xs text-[#DFCFA9] truncate mt-0.5">
                صفحة التعريف بالبرنامج، صور التطبيق، وتحميل مباشر لأجهزة أندرويد
              </div>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-[#DFCFA9] shrink-0" />
        </a>
      </section>

      <section>
        <h2 className="text-xs font-semibold text-[#5C6B63] dark:text-[#8DA399] mb-2 px-1">
          الحساب والنسخ السحابي
        </h2>
        <button
          type="button"
          onClick={() => onNavigate('account')}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors text-right cursor-pointer min-h-[64px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-10 h-10 rounded-xl bg-[#0E3B2E]/10 dark:bg-[#B89348]/20 flex items-center justify-center shrink-0">
              <UserCircle2 className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
              {user && (
                <span className="absolute -top-0.5 -left-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[#FFFCF5] dark:ring-[#102820]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#1B2B25] dark:text-[#F7F2E7] truncate">
                {accountTitle}
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] truncate mt-0.5">
                {accountDesc}
              </div>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-[#5C6B63] dark:text-[#8DA399] shrink-0" />
        </button>
      </section>

      <PWAInstallButton variant="card" />

      {/* Full 604-page Mushaf Offline Download card moved here from Home (#32, #37) */}
      <MushafDownloadButton quality={settings.mushafQuality} variant="card" />

      {GROUPS.map((group) => (
        <section key={group.title}>
          <h2 className="text-xs font-semibold text-[#5C6B63] dark:text-[#8DA399] mb-2 px-1">
            {group.title}
          </h2>
          <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#0E3B2E]/4 dark:hover:bg-white/5 transition-colors text-right cursor-pointer min-h-[64px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#0E3B2E]/8 dark:bg-[#B89348]/15 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1B2B25] dark:text-[#F7F2E7]">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] truncate mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#5C6B63] dark:text-[#8DA399] shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
