import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bird,
  BookCopy,
  BookHeart,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  BookText,
  CalendarDays,
  Check,
  CheckSquare,
  CircleHelp,
  Clock,
  Compass,
  Copy,
  Crown,
  Droplets,
  EyeOff,
  Flower2,
  GraduationCap,
  Hand,
  Heart,
  HeartHandshake,
  HeartPulse,
  HelpCircle,
  LampDesk,
  Library,
  MessageSquareQuote,
  Minus,
  Moon,
  MoonStar,
  MapPin,
  Plus,
  Radio,
  Scale,
  ScrollText,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import {
  ISLAMIC_STORY_SECTIONS,
  IslamicStorySection,
  IslamicStorySectionId,
} from '../data/islamicStoriesLibrary';
import { MORE_ISLAMIC_TOPICS, MoreTopicId } from '../data/moreIslamicContent';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { shareIslamicText } from '../lib/share';
import { readStorage, STORAGE_KEYS, toArabicDigits, writeStorage } from '../lib/storage';
import { AppRoute, AppSettings, StoryItem } from '../types';

interface Props {
  settings: AppSettings;
  onNavigate: (route: AppRoute) => void;
  onUpdateSettings: (next: AppSettings) => void;
}

type MoreTileAction =
  | { kind: 'route'; route: AppRoute }
  | { kind: 'storySection'; sectionId: IslamicStorySectionId }
  | { kind: 'topic'; topicId: MoreTopicId };

type MoreItem = {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  action: MoreTileAction;
};

const MIN_FONT = 16;
const MAX_FONT = 32;

const GROUPS: { title: string; items: MoreItem[] }[] = [
  {
    title: 'القصص الإسلامية',
    items: [
      {
        key: 'story-prophets',
        label: 'قصص الأنبياء',
        icon: Sparkles,
        action: { kind: 'storySection', sectionId: 'prophets' },
      },
      {
        key: 'story-companions',
        label: 'قصص الصحابة',
        icon: Shield,
        action: { kind: 'storySection', sectionId: 'companions' },
      },
      {
        key: 'story-female-companions',
        label: 'قصص الصحابيات',
        icon: Heart,
        action: { kind: 'storySection', sectionId: 'female_companions' },
      },
      {
        key: 'story-quran',
        label: 'قصص القرآن',
        icon: BookOpenCheck,
        action: { kind: 'storySection', sectionId: 'quran_stories' },
      },
      {
        key: 'story-animals',
        label: 'قصص الحيوان',
        icon: Bird,
        action: { kind: 'storySection', sectionId: 'quran_animals' },
      },
      {
        key: 'story-wives',
        label: 'زوجات الأنبياء',
        icon: Users,
        action: { kind: 'storySection', sectionId: 'prophets_wives' },
      },
      {
        key: 'story-caliphs',
        label: 'خلفاء وقادة',
        icon: Crown,
        action: { kind: 'storySection', sectionId: 'caliphs_leaders' },
      },
      {
        key: 'story-wisdom',
        label: 'قصص وعبر',
        icon: ScrollText,
        action: { kind: 'storySection', sectionId: 'wisdom_lessons' },
      },
    ],
  },
  {
    title: 'إسلاميات عامة',
    items: [
      {
        key: 'gen-quran-duas',
        label: 'أدعية من القرآن',
        icon: BookOpen,
        action: { kind: 'topic', topicId: 'quran_duas' },
      },
      {
        key: 'gen-sunnah-duas',
        label: 'أدعية من السنة',
        icon: BookMarked,
        action: { kind: 'topic', topicId: 'sunnah_duas' },
      },
      {
        key: 'gen-ruqyah',
        label: 'الرقية الشرعية',
        icon: ShieldCheck,
        action: { kind: 'route', route: 'ruqyah' },
      },
      {
        key: 'gen-general-duas',
        label: 'أدعية عامة',
        icon: HeartHandshake,
        action: { kind: 'topic', topicId: 'general_duas' },
      },
      {
        key: 'gen-knowledge-duas',
        label: 'أدعية طلب العلم',
        icon: GraduationCap,
        action: { kind: 'topic', topicId: 'knowledge_duas' },
      },
      {
        key: 'gen-deceased-duas',
        label: 'أدعية للميت',
        icon: HeartPulse,
        action: { kind: 'topic', topicId: 'deceased_duas' },
      },
      {
        key: 'gen-istikharah',
        label: 'دعاء الاستخارة',
        icon: HelpCircle,
        action: { kind: 'topic', topicId: 'istikharah_dua' },
      },
      {
        key: 'gen-prayer-guide',
        label: 'تعليم الصلاة',
        icon: LampDesk,
        action: { kind: 'topic', topicId: 'prayer_guide' },
      },
      {
        key: 'gen-wudu-guide',
        label: 'فرائض وسنن الوضوء',
        icon: Droplets,
        action: { kind: 'topic', topicId: 'wudu_guide' },
      },
      {
        key: 'gen-witr-qiyam',
        label: 'الوتر وقيام الليل',
        icon: MoonStar,
        action: { kind: 'topic', topicId: 'witr_qiyam' },
      },
      {
        key: 'gen-nawafil',
        label: 'النوافل',
        icon: Sun,
        action: { kind: 'topic', topicId: 'nawafil' },
      },
      {
        key: 'gen-prophetic-sunan',
        label: 'سنن نبوية',
        icon: Sparkles,
        action: { kind: 'topic', topicId: 'prophetic_sunan' },
      },
    ],
  },
  {
    title: 'المكتبة الشاملة',
    items: [
      {
        key: 'lib-muslim',
        label: 'صحيح مسلم',
        icon: BookCopy,
        action: { kind: 'topic', topicId: 'sahih_muslim' },
      },
      {
        key: 'lib-bukhari',
        label: 'صحيح البخاري',
        icon: BookMarked,
        action: { kind: 'topic', topicId: 'sahih_bukhari' },
      },
      {
        key: 'lib-dreams',
        label: 'تفسير الأحلام',
        icon: Moon,
        action: { kind: 'topic', topicId: 'dream_interpretation' },
      },
      {
        key: 'lib-fiqh',
        label: 'كتاب الفقه',
        icon: Scale,
        action: { kind: 'topic', topicId: 'fiqh_book' },
      },
      {
        key: 'lib-women-fatwas',
        label: 'فتاوى المرأة',
        icon: Heart,
        action: { kind: 'topic', topicId: 'women_fatwas' },
      },
      {
        key: 'lib-ibn-baz',
        label: 'فتاوى ابن باز',
        icon: ScrollText,
        action: { kind: 'topic', topicId: 'ibn_baz_fatwas' },
      },
      {
        key: 'lib-encyclopedia',
        label: 'الموسوعة الإسلامية',
        icon: Library,
        action: { kind: 'topic', topicId: 'islamic_encyclopedia' },
      },
    ],
  },
  {
    title: 'الأحاديث النبوية',
    items: [
      {
        key: 'had-messenger',
        label: 'أحاديث الرسول',
        icon: MessageSquareQuote,
        action: { kind: 'topic', topicId: 'messenger_hadiths' },
      },
      {
        key: 'had-short',
        label: 'أحاديث قصيرة',
        icon: BookText,
        action: { kind: 'topic', topicId: 'short_hadiths' },
      },
      {
        key: 'had-nawawi',
        label: 'الأربعون النووية',
        icon: BookMarked,
        action: { kind: 'route', route: 'hadith' },
      },
      {
        key: 'had-ten',
        label: 'العشرة المبشرون بالجنة',
        icon: Award,
        action: { kind: 'topic', topicId: 'ten_promised_paradise' },
      },
      {
        key: 'had-various',
        label: 'أحاديث منوعة',
        icon: BookHeart,
        action: { kind: 'topic', topicId: 'various_hadiths' },
      },
    ],
  },
  {
    title: 'الأذكار والأدعية',
    items: [
      {
        key: 'adh-duas',
        label: 'مكتبة الأدعية',
        icon: Library,
        action: { kind: 'route', route: 'duas' },
      },
      {
        key: 'adh-tasbih',
        label: 'المسبحة الإلكترونية',
        icon: Flower2,
        action: { kind: 'route', route: 'tasbih' },
      },
      {
        key: 'adh-feelings',
        label: 'بماذا تشعر؟',
        icon: HeartPulse,
        action: { kind: 'route', route: 'instantQa' },
      },
      {
        key: 'adh-muslim',
        label: 'أذكار المسلم',
        icon: ScrollText,
        action: { kind: 'route', route: 'adhkar' },
      },
      {
        key: 'adh-mine',
        label: 'أذكاري',
        icon: Hand,
        action: { kind: 'route', route: 'adhkar' },
      },
      {
        key: 'adh-radio',
        label: 'سكينة',
        icon: MoonStar,
        action: { kind: 'route', route: 'radio' },
      },
    ],
  },
  {
    title: 'القرآن والحديث',
    items: [
      {
        key: 'qur-asma',
        label: 'أسماء الله الحسنى',
        icon: Sparkles,
        action: { kind: 'route', route: 'asma' },
      },
      {
        key: 'qur-mushaf',
        label: 'قرآن',
        icon: BookOpen,
        action: { kind: 'route', route: 'mushaf' },
      },
      {
        key: 'qur-hifz',
        label: 'حفظ',
        icon: EyeOff,
        action: { kind: 'route', route: 'hifz' },
      },
      {
        key: 'qur-khatma',
        label: 'ختمة',
        icon: BookText,
        action: { kind: 'route', route: 'mushaf' },
      },
      {
        key: 'qur-sunan',
        label: 'سنن النبي ﷺ',
        icon: Sun,
        action: { kind: 'route', route: 'friday' },
      },
      {
        key: 'qur-tajweed',
        label: 'تعلّم التجويد',
        icon: GraduationCap,
        action: { kind: 'route', route: 'tajweed' },
      },
      {
        key: 'qur-radio',
        label: 'إذاعة القرآن',
        icon: Radio,
        action: { kind: 'route', route: 'radio' },
      },
    ],
  },
  {
    title: 'العبادات اليومية',
    items: [
      {
        key: 'wor-qibla',
        label: 'بوصلة القبلة',
        icon: Compass,
        action: { kind: 'route', route: 'qibla' },
      },
      {
        key: 'wor-tracker',
        label: 'متعقب العادة',
        icon: CheckSquare,
        action: { kind: 'route', route: 'tracker' },
      },
      {
        key: 'wor-friday',
        label: 'سنن الجمعة',
        icon: Clock,
        action: { kind: 'route', route: 'friday' },
      },
      {
        key: 'wor-ramadan',
        label: 'رمضان',
        icon: Moon,
        action: { kind: 'route', route: 'ramadan' },
      },
      {
        key: 'wor-fasting',
        label: 'سجل الصيام والقضاء',
        icon: CalendarDays,
        action: { kind: 'route', route: 'ramadan' },
      },
      {
        key: 'wor-mosques',
        label: 'أقرب المساجد',
        icon: MapPin,
        action: { kind: 'route', route: 'prayer' },
      },
      {
        key: 'wor-important',
        label: 'أيام مهمة',
        icon: Trophy,
        action: { kind: 'route', route: 'ramadan' },
      },
      {
        key: 'wor-guide',
        label: 'دليل',
        icon: CircleHelp,
        action: { kind: 'route', route: 'settings' },
      },
      {
        key: 'wor-app-landing',
        label: 'صفحة التطبيق ومشاركته',
        icon: Smartphone,
        action: { kind: 'route', route: 'landing' },
      },
    ],
  },
];

export const MoreView: React.FC<Props> = ({ settings, onNavigate, onUpdateSettings }) => {
  const [query, setQuery] = useState('');
  const [activeTopicId, setActiveTopicId] = useState<MoreTopicId | null>(null);
  const [activeStorySectionId, setActiveStorySectionId] = useState<IslamicStorySectionId | null>(null);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [innerQuery, setInnerQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [favStories, setFavStories] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.storyFavs, [])
  );
  const [fontSize, setFontSize] = useState<number>(() =>
    Math.min(MAX_FONT, Math.max(MIN_FONT, readStorage<number>(STORAGE_KEYS.storyFontSize, 19)))
  );
  const pushedSubViewRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView === 'more-story-section' && activeStoryId) {
        setActiveStoryId(null);
      } else if (
        state?.subView !== 'more-topic' &&
        state?.subView !== 'more-story-section' &&
        state?.subView !== 'more-story-detail' &&
        pushedSubViewRef.current
      ) {
        pushedSubViewRef.current = false;
        setActiveTopicId(null);
        setActiveStorySectionId(null);
        setActiveStoryId(null);
        setInnerQuery('');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeStoryId]);

  const normalizedQuery = query.trim();
  const filteredGroups = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        items: normalizedQuery
          ? group.items.filter(
              (item) => item.label.includes(normalizedQuery) || group.title.includes(normalizedQuery)
            )
          : group.items,
      })).filter((group) => group.items.length > 0),
    [normalizedQuery]
  );

  const activeTopic = activeTopicId ? MORE_ISLAMIC_TOPICS[activeTopicId] : null;
  const activeStorySection: IslamicStorySection | null = useMemo(
    () =>
      activeStorySectionId
        ? ISLAMIC_STORY_SECTIONS.find((s) => s.id === activeStorySectionId) || null
        : null,
    [activeStorySectionId]
  );

  const activeStory: StoryItem | null = useMemo(
    () =>
      activeStorySection && activeStoryId
        ? activeStorySection.stories.find((s) => s.id === activeStoryId) || null
        : null,
    [activeStorySection, activeStoryId]
  );

  const toggleTheme = () => {
    onUpdateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const changeFontSize = (delta: number) => {
    setFontSize((prev) => {
      const next = Math.min(MAX_FONT, Math.max(MIN_FONT, prev + delta));
      writeStorage(STORAGE_KEYS.storyFontSize, next);
      return next;
    });
  };

  const toggleFavStory = (id: string) => {
    setFavStories((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeStorage(STORAGE_KEYS.storyFavs, next);
      return next;
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async (id: string, title: string, text: string) => {
    const res = await shareIslamicText(title, text);
    if (res === 'copied') {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const openTile = (action: MoreTileAction) => {
    if (action.kind === 'route') {
      onNavigate(action.route);
      return;
    }
    setInnerQuery('');
    if (!pushedSubViewRef.current) {
      pushSubViewHistory(
        action.kind === 'topic' ? 'more-topic' : 'more-story-section',
        'more'
      );
      pushedSubViewRef.current = true;
    }
    if (action.kind === 'topic') {
      setActiveTopicId(action.topicId);
      setActiveStorySectionId(null);
      setActiveStoryId(null);
    } else {
      setActiveStorySectionId(action.sectionId);
      setActiveStoryId(null);
      setActiveTopicId(null);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const closeSubView = () => {
    if (pushedSubViewRef.current) {
      pushedSubViewRef.current = false;
      window.history.back();
    } else {
      setActiveTopicId(null);
      setActiveStorySectionId(null);
      setActiveStoryId(null);
      setInnerQuery('');
    }
  };

  // 1) Story Detail Reader View
  if (activeStory && activeStorySection) {
    const isFav = favStories.includes(activeStory.id);
    const paragraphs = activeStory.body.split('\n\n').filter(Boolean);
    const fullShareText = `${activeStory.title}\n\n${activeStory.body}\n\nالعبرة: ${activeStory.lesson}\n(${activeStory.source})`;

    return (
      <div className="space-y-4">
        <div className="sticky top-14 z-20 -mx-4 px-4 py-2.5 bg-[#F7F2E7]/95 dark:bg-[#091914]/95 backdrop-blur-md border-b border-[#E5DCC6]/80 dark:border-[#1B3D31] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveStoryId(null)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى {activeStorySection.title}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] rounded-xl overflow-hidden text-[#0E3B2E] dark:text-[#DFCFA9]">
              <button
                type="button"
                onClick={() => changeFontSize(-2)}
                disabled={fontSize <= MIN_FONT}
                aria-label="تصغير الخط"
                className="w-9 h-9 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-bold tabular-nums">
                {toArabicDigits(fontSize)}
              </span>
              <button
                type="button"
                onClick={() => changeFontSize(2)}
                disabled={fontSize >= MAX_FONT}
                aria-label="تكبير الخط"
                className="w-9 h-9 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => toggleFavStory(activeStory.id)}
              aria-label={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                isFav
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-600 dark:text-red-400'
                  : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63] dark:text-[#DFCFA9]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleShare(activeStory.id, activeStory.title, fullShareText)}
              aria-label="مشاركة القصة"
              className="w-9 h-9 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
            >
              {copiedId === activeStory.id ? (
                <Check className="w-4 h-4 text-emerald-700" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <article className="p-5 sm:p-8 rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-5 shadow-sm">
          <div className="space-y-1.5 pb-4 border-b border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#B89348]/15 text-[#93702C] dark:text-[#DFCFA9] text-xs font-bold">
              {activeStory.category}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7] leading-snug">
              {activeStory.title}
            </h2>
            <p className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
              المصدر: {activeStory.source}
            </p>
          </div>

          <div className="space-y-4">
            {paragraphs.map((p, idx) => (
              <p
                key={idx}
                style={{ fontSize: `${fontSize}px`, lineHeight: 2 }}
                className="text-[#1B2B25] dark:text-[#EDE5D2]"
              >
                {p}
              </p>
            ))}
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] space-y-1.5">
            <div className="text-xs font-bold text-[#DFCFA9]">العبرة من القصة</div>
            <p className="text-sm sm:text-base leading-relaxed">{activeStory.lesson}</p>
          </div>
        </article>
      </div>
    );
  }

  // 2) Story Subsection List View
  if (activeStorySection) {
    const q = innerQuery.trim();
    const visibleStories = q
      ? activeStorySection.stories.filter(
          (s) => s.title.includes(q) || s.category.includes(q) || s.body.includes(q)
        )
      : activeStorySection.stories;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeSubView}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى المزيد</span>
          </button>
          <span className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
            {toArabicDigits(visibleStories.length)} قصة
          </span>
        </div>

        <section className="rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] p-4 sm:p-5 shadow-sm">
          <h2 className="text-base sm:text-lg font-bold text-[#FFFCF5]">
            {activeStorySection.title}
          </h2>
          <p className="text-xs text-[#DFCFA9]/90 mt-1">{activeStorySection.subtitle}</p>
        </section>

        <div className="relative">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
          <input
            type="text"
            value={innerQuery}
            onChange={(e) => setInnerQuery(e.target.value)}
            placeholder={`ابحث في ${activeStorySection.title}...`}
            className="w-full pr-10 pl-4 min-h-[42px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm text-[#1B2B25] dark:text-[#F7F2E7] outline-none focus:border-[#B89348]"
          />
        </div>

        <div className="space-y-2.5">
          {visibleStories.map((story) => {
            const isFav = favStories.includes(story.id);
            return (
              <div
                key={story.id}
                className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors flex items-center gap-2 p-3.5 sm:p-4"
              >
                <button
                  type="button"
                  onClick={() => setActiveStoryId(story.id)}
                  className="flex-1 min-w-0 text-right space-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                      {story.category}
                    </span>
                    <span className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">•</span>
                    <span className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] truncate">
                      {story.source}
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                    {story.title}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFavStory(story.id)}
                  aria-label="المفضلة"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                    isFav ? 'text-red-500' : 'text-[#5C6B63] dark:text-[#8DA399]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3) Curated Islamic Topic / Library / Hadith View
  if (activeTopic) {
    const q = innerQuery.trim();
    const visibleEntries = q
      ? activeTopic.entries.filter(
          (e) =>
            e.title.includes(q) ||
            e.text.includes(q) ||
            (e.note && e.note.includes(q)) ||
            e.source.includes(q)
        )
      : activeTopic.entries;

    return (
      <div className="space-y-4">
        <div className="sticky top-14 z-20 -mx-4 px-4 py-2.5 bg-[#F7F2E7]/95 dark:bg-[#091914]/95 backdrop-blur-md border-b border-[#E5DCC6]/80 dark:border-[#1B3D31] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeSubView}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى المزيد</span>
          </button>

          <div className="inline-flex items-center bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] rounded-xl overflow-hidden text-[#0E3B2E] dark:text-[#DFCFA9]">
            <button
              type="button"
              onClick={() => changeFontSize(-2)}
              disabled={fontSize <= MIN_FONT}
              aria-label="تصغير الخط"
              className="w-9 h-9 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-bold tabular-nums">{toArabicDigits(fontSize)}</span>
            <button
              type="button"
              onClick={() => changeFontSize(2)}
              disabled={fontSize >= MAX_FONT}
              aria-label="تكبير الخط"
              className="w-9 h-9 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <section className="rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] p-4 sm:p-5 shadow-sm">
          <h2 className="text-base sm:text-lg font-bold text-[#FFFCF5]">{activeTopic.title}</h2>
          <p className="text-xs text-[#DFCFA9]/90 mt-1">{activeTopic.subtitle}</p>
        </section>

        <div className="relative">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
          <input
            type="text"
            value={innerQuery}
            onChange={(e) => setInnerQuery(e.target.value)}
            placeholder={`ابحث في ${activeTopic.title}...`}
            className="w-full pr-10 pl-4 min-h-[42px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm text-[#1B2B25] dark:text-[#F7F2E7] outline-none focus:border-[#B89348]"
          />
        </div>

        {visibleEntries.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center text-sm text-[#5C6B63] dark:text-[#8DA399]">
            لا توجد نتائج مطابقة للبحث.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleEntries.map((entry) => {
              const shareText = `${entry.title}\n\n${entry.text}${entry.note ? `\n\n${entry.note}` : ''}\n(${entry.source})`;
              return (
                <article
                  key={entry.id}
                  className="p-4 sm:p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                      {entry.title}
                    </h3>
                    {entry.badge && (
                      <span className="px-2.5 py-0.5 rounded-md bg-[#0E3B2E]/10 dark:bg-[#B89348]/20 text-[11px] font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                        {entry.badge}
                      </span>
                    )}
                  </div>

                  <p
                    style={{ fontSize: `${fontSize}px`, lineHeight: 1.95 }}
                    className="whitespace-pre-line text-[#1B2B25] dark:text-[#EDE5D2]"
                  >
                    {entry.text}
                  </p>

                  {entry.note && (
                    <div className="p-3 rounded-xl bg-[#F7F2E7]/80 dark:bg-[#091914]/70 border border-[#E5DCC6]/70 dark:border-[#1E4739] text-xs sm:text-sm leading-relaxed text-[#5C6B63] dark:text-[#DFCFA9]">
                      {entry.note}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
                    <span className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                      {entry.source}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopy(entry.id, shareText)}
                        aria-label="نسخ"
                        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#5C6B63] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
                      >
                        {copiedId === entry.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === entry.id ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShare(`${entry.id}_s`, entry.title, shareText)}
                        aria-label="مشاركة"
                        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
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
        )}
      </div>
    );
  }

  // 4) Main "المزيد" Grid View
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
                  key={item.key}
                  type="button"
                  onClick={() => openTile(item.action)}
                  className="relative min-w-0 aspect-[1/1.02] rounded-2xl bg-[#102820] border border-[#1E4739] flex flex-col items-center justify-center gap-2 p-2 text-center shadow-sm hover:border-[#63C78B] active:scale-[0.98] transition-all cursor-pointer"
                >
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

      <footer className="pt-4 pb-2 flex flex-col items-center justify-center text-center gap-1.5">
        <div className="inline-flex items-center justify-center px-5 py-2.5 rounded-2xl border border-[#B89348]/55 bg-gradient-to-l from-[#0E3B2E] via-[#102820] to-[#0E3B2E] shadow-sm">
          <span className="font-calligraphy text-base sm:text-lg text-[#DFCFA9] tracking-wide leading-relaxed">
            تطوير وتصميم: ۞ مَـاجِـدْ وَحِـيـدْ ۞
          </span>
        </div>
        <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
          جميع الحقوق محفوظة — تطبيق أذكار المسلم
        </p>
      </footer>
    </div>
  );
};
