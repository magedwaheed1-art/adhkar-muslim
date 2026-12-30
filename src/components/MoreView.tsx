import React, { useMemo, useState } from 'react';
import {
  BadgeInfo,
  BookMarked,
  BookOpen,
  BookText,
  CalendarDays,
  CheckSquare,
  CircleHelp,
  Clock,
  Compass,
  EyeOff,
  Flower2,
  GraduationCap,
  HeartPulse,
  Library,
  Moon,
  MoonStar,
  MapPin,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
} from 'lucide-react';
import { AppRoute, AppSettings } from '../types';

interface Props {
  settings: AppSettings;
  onNavigate: (route: AppRoute) => void;
  onUpdateSettings: (next: AppSettings) => void;
}

type MoreItem = {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: 'جديد' | 'محدّث';
};

const GROUPS: { title: string; items: MoreItem[] }[] = [
  {
    title: 'الأذكار والأدعية',
    items: [
      { id: 'duas', label: 'مكتبة الأدعية', icon: Library, badge: 'جديد' },
      { id: 'ruqyah', label: 'الرقية الشرعية', icon: ShieldCheck },
      { id: 'tasbih', label: 'المسبحة الإلكترونية', icon: Flower2, badge: 'محدّث' },
      { id: 'instantQa', label: 'بماذا تشعر؟', icon: HeartPulse },
      { id: 'adhkar', label: 'أذكار المسلم', icon: ScrollText },
      { id: 'adhkar', label: 'أذكاري', icon: HeartPulse },
      { id: 'radio', label: 'سكينة', icon: MoonStar },
    ],
  },
  {
    title: 'القرآن والحديث',
    items: [
      { id: 'asma', label: 'أسماء الله الحسنى', icon: Sparkles },
      { id: 'mushaf', label: 'قرآن', icon: BookOpen },
      { id: 'hadith', label: 'الأربعون النووية', icon: BookMarked },
      { id: 'hifz', label: 'حفظ', icon: EyeOff, badge: 'جديد' },
      { id: 'mushaf', label: 'ختمة', icon: BookText },
      { id: 'friday', label: 'سنن النبي ﷺ', icon: Sun },
      { id: 'hadith', label: 'الأحاديث النبوية', icon: BadgeInfo, badge: 'جديد' },
      { id: 'tajweed', label: 'تعلّم التجويد', icon: GraduationCap, badge: 'جديد' },
    ],
  },
  {
    title: 'العبادات اليومية',
    items: [
      { id: 'qibla', label: 'بوصلة القبلة', icon: Compass, badge: 'محدّث' },
      { id: 'tracker', label: 'متعقب العادة', icon: CheckSquare },
      { id: 'friday', label: 'سنن الجمعة', icon: Clock },
      { id: 'ramadan', label: 'رمضان', icon: Moon, badge: 'محدّث' },
      { id: 'ramadan', label: 'سجل الصيام والقضاء', icon: CalendarDays, badge: 'جديد' },
      { id: 'prayer', label: 'أقرب المساجد', icon: MapPin },
      { id: 'ramadan', label: 'أيام مهمة', icon: Trophy },
      { id: 'settings', label: 'دليل', icon: CircleHelp, badge: 'جديد' },
    ],
  },
];

export const MoreView: React.FC<Props> = ({ settings, onNavigate, onUpdateSettings }) => {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim();
  const filteredGroups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        items: normalizedQuery
          ? group.items.filter((item) => item.label.includes(normalizedQuery))
          : group.items,
      })).filter((group) => group.items.length > 0),
    [normalizedQuery]
  );

  const toggleTheme = () => {
    onUpdateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <label className="flex-1 h-11 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center gap-2 px-3">
          <Search className="w-4 h-4 text-[#5C6B63] dark:text-[#8DA399] shrink-0" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث في الأقسام"
            className="w-full min-w-0 bg-transparent outline-none text-sm text-[#1B2B25] dark:text-[#F7F2E7] placeholder:text-[#5C6B63]"
          />
        </label>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={settings.theme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
          className="h-11 w-11 shrink-0 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center text-[#0E3B2E] dark:text-[#DFCFA9]"
        >
          {settings.theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      {filteredGroups.map((group) => (
        <section key={group.title}>
          <h2 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] mb-2.5 px-1">
            {group.title}
          </h2>
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={`${item.id}-${item.label}`}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="relative min-w-0 aspect-[1/1.02] rounded-2xl bg-[#102820] border border-[#1E4739] flex flex-col items-center justify-center gap-2 p-2 text-center shadow-sm hover:border-[#63C78B] active:scale-[0.98] transition-all cursor-pointer"
                >
                  {item.badge && (
                    <span className="absolute top-1.5 right-1.5 rounded-full bg-[#B89348] px-1.5 py-0.5 text-[8px] sm:text-[9px] font-bold text-[#08271E]">
                      {item.badge}
                    </span>
                  )}
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-[#63C78B] shrink-0" />
                  <span className="text-[10px] sm:text-xs font-bold text-[#F7F2E7] leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
