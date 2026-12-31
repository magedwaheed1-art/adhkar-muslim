import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bird,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronLeft,
  Crown,
  Heart,
  Minus,
  Plus,
  ScrollText,
  Search,
  Share2,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ISLAMIC_STORY_SECTIONS,
  IslamicStorySection,
  IslamicStorySectionId,
} from '../data/islamicStoriesLibrary';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import { shareIslamicText } from '../lib/share';
import { readStorage, STORAGE_KEYS, toArabicDigits, writeStorage } from '../lib/storage';
import { StoryItem } from '../types';

interface Props {
  title: string;
  subtitle: string;
  stories: StoryItem[];
  favStorageKey: string;
}

const MIN_FONT = 18;
const MAX_FONT = 36;
const DEFAULT_FONT = 22;

const SECTION_ICONS: Record<IslamicStorySectionId, React.ComponentType<{ className?: string }>> = {
  prophets: Sparkles,
  companions: Shield,
  female_companions: Heart,
  quran_stories: BookOpenCheck,
  quran_animals: Bird,
  prophets_wives: Users,
  caliphs_leaders: Crown,
  wisdom_lessons: ScrollText,
};

export const StoriesView: React.FC<Props> = ({
  title,
  subtitle,
  stories,
  favStorageKey,
}) => {
  const isHubMode = favStorageKey === STORAGE_KEYS.storyFavs;
  const [selectedSectionId, setSelectedSectionId] = useState<IslamicStorySectionId | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'favs'>('all');
  const [query, setQuery] = useState('');
  const [favs, setFavs] = useState<string[]>(() => readStorage<string[]>(favStorageKey, []));
  const [fontSize, setFontSize] = useState<number>(() =>
    Math.min(MAX_FONT, Math.max(MIN_FONT, readStorage<number>(STORAGE_KEYS.storyFontSize, DEFAULT_FONT)))
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const pushedStoryRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView === 'story-section' && selectedId) {
        setSelectedId(null);
      } else if (state?.subView !== 'story-detail' && state?.subView !== 'story-section' && pushedStoryRef.current) {
        pushedStoryRef.current = false;
        setSelectedId(null);
        setSelectedSectionId(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectedId]);

  const allAvailableStories = useMemo(() => {
    if (!isHubMode) return stories;
    const seen = new Set<string>();
    const combined: StoryItem[] = [];
    for (const sec of ISLAMIC_STORY_SECTIONS) {
      for (const s of sec.stories) {
        if (!seen.has(s.id)) {
          seen.add(s.id);
          combined.push(s);
        }
      }
    }
    return combined;
  }, [isHubMode, stories]);

  const activeSection: IslamicStorySection | null = useMemo(
    () =>
      isHubMode && selectedSectionId
        ? ISLAMIC_STORY_SECTIONS.find((sec) => sec.id === selectedSectionId) || null
        : null,
    [isHubMode, selectedSectionId]
  );

  const openSection = (sectionId: IslamicStorySectionId) => {
    if (!pushedStoryRef.current) {
      pushSubViewHistory('story-section', 'islamicStories');
      pushedStoryRef.current = true;
    }
    setSelectedSectionId(sectionId);
    setTab('all');
    setQuery('');
  };

  const closeSection = () => {
    if (pushedStoryRef.current) {
      pushedStoryRef.current = false;
      window.history.back();
    } else {
      setSelectedSectionId(null);
    }
    setTab('all');
    setQuery('');
  };

  const openStory = (id: string) => {
    if (!pushedStoryRef.current) {
      pushSubViewHistory('story-detail', 'islamicStories');
      pushedStoryRef.current = true;
    }
    setSelectedId(id);
  };

  const closeStory = () => {
    if (pushedStoryRef.current && !activeSection) {
      pushedStoryRef.current = false;
      window.history.back();
    } else {
      setSelectedId(null);
    }
  };

  const selectedStory = useMemo(
    () => allAvailableStories.find((s) => s.id === selectedId) || null,
    [allAvailableStories, selectedId]
  );

  const toggleFav = (id: string) => {
    setFavs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeStorage(favStorageKey, next);
      return next;
    });
  };

  const changeFontSize = (delta: number) => {
    setFontSize((prev) => {
      const next = Math.min(MAX_FONT, Math.max(MIN_FONT, prev + delta));
      writeStorage(STORAGE_KEYS.storyFontSize, next);
      return next;
    });
  };

  const handleShareStory = async (story: StoryItem) => {
    const text = `${story.title}\n\n${story.body}\n\nالعبرة: ${story.lesson}\n(${story.source})`;
    const res = await shareIslamicText(story.title, text);
    if (res === 'copied') {
      setCopiedKey(story.id);
      window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const activeStoriesPool = useMemo(() => {
    if (!isHubMode) return stories;
    if (activeSection) return activeSection.stories;
    return allAvailableStories;
  }, [isHubMode, stories, activeSection, allAvailableStories]);

  const filtered = useMemo(() => {
    const q = query.trim();
    return activeStoriesPool.filter((s) => {
      if (tab === 'favs' && !favs.includes(s.id)) return false;
      if (!q) return true;
      return s.title.includes(q) || s.category.includes(q) || s.body.includes(q);
    });
  }, [activeStoriesPool, tab, favs, query]);

  if (selectedStory) {
    const isFav = favs.includes(selectedStory.id);
    const paragraphs = selectedStory.body.split('\n\n').filter(Boolean);

    return (
      <div className="space-y-4">
        {/* Reader Controls */}
        <div className="sticky top-14 z-20 -mx-4 px-4 py-2.5 bg-[#F7F2E7]/95 dark:bg-[#091914]/95 backdrop-blur-md border-b border-[#E5DCC6]/80 dark:border-[#1B3D31] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeStory}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للقصص</span>
          </button>

          <div className="flex items-center gap-1.5">
            {/* Font size controls */}
            <div className="inline-flex items-center bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => changeFontSize(-2)}
                disabled={fontSize <= MIN_FONT}
                aria-label="تصغير الخط"
                className="w-9 h-9 flex items-center justify-center hover:bg-black/5 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-bold tabular-nums text-[#0E3B2E] dark:text-[#DFCFA9]">
                {toArabicDigits(fontSize)}
              </span>
              <button
                type="button"
                onClick={() => changeFontSize(2)}
                disabled={fontSize >= MAX_FONT}
                aria-label="تكبير الخط"
                className="w-9 h-9 flex items-center justify-center hover:bg-black/5 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => toggleFav(selectedStory.id)}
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
              onClick={() => void handleShareStory(selectedStory)}
              aria-label="مشاركة القصة"
              className="inline-flex items-center gap-1 px-3 h-9 rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
            >
              {copiedKey === selectedStory.id ? (
                <>
                  <Check className="w-4 h-4 text-[#DFCFA9]" />
                  <span>تم النسخ</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>مشاركة</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Full Story Reading Card */}
        <article className="p-6 sm:p-8 rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-6">
          <div className="space-y-2 pb-4 border-b border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
              <span>{selectedStory.category}</span>
              <span className="text-[#5C6B63] dark:text-[#8DA399] font-normal">
                {selectedStory.source}
              </span>
            </div>
            <h2 className="font-quran text-2xl sm:text-3xl font-bold text-[#0E3B2E] dark:text-[#FFFCF5] leading-relaxed">
              {selectedStory.title}
            </h2>
          </div>

          <div className="space-y-5">
            {paragraphs.map((p, idx) => (
              <p
                key={idx}
                className="font-quran text-[#1B2B25] dark:text-[#EDE5D2] leading-[2.05]"
                style={{ fontSize: `${fontSize}px` }}
              >
                {p}
              </p>
            ))}
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-[#0E3B2E]/6 dark:bg-[#175943]/30 border border-[#B89348]/40 space-y-1.5">
            <div className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
              العبرة من القصة
            </div>
            <p
              className="font-quran text-[#0E3B2E] dark:text-[#F7F2E7] leading-[1.9]"
              style={{ fontSize: `${Math.max(17, fontSize - 2)}px` }}
            >
              {selectedStory.lesson}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => toggleFav(selectedStory.id)}
              className={`inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs font-bold border cursor-pointer ${
                isFav
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'border-[#E5DCC6] dark:border-[#1E4739] text-[#0E3B2E] dark:text-[#DFCFA9]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              <span>{isFav ? 'محفوظة في المفضلة' : 'حفظ في المفضلة'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareStory(selectedStory)}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-bold cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>مشاركة القصة</span>
            </button>
          </div>
        </article>
      </div>
    );
  }

  const showSectionsGrid = isHubMode && !activeSection && tab === 'all' && !query.trim();
  const headerTitle = activeSection ? activeSection.title : isHubMode ? 'القصص الإسلامية' : title;
  const headerSubtitle = activeSection
    ? activeSection.subtitle
    : isHubMode
    ? 'مكتبة شاملة من القصص الإسلامية الصحيحة — اختر القسم أو ابحث في جميع القصص'
    : subtitle;

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[#0E3B2E] border border-[#B89348]/45 text-[#F7F2E7] flex items-center justify-between gap-3 shadow-sm">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            {activeSection && (
              <button
                type="button"
                onClick={closeSection}
                aria-label="العودة لأقسام القصص الإسلامية"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#DFCFA9] cursor-pointer shrink-0"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-quran text-2xl font-bold text-[#FFFCF5] truncate">{headerTitle}</h2>
          </div>
          <p className="text-xs text-[#DFCFA9]">{headerSubtitle}</p>
        </div>
        <span className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B89348]/40 bg-[#B89348]/18 text-[#DFCFA9]">
          <BookOpen className="w-5 h-5" />
        </span>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#EDE5D2]/70 dark:bg-[#0D211A] border border-[#E5DCC6] dark:border-[#1E4739] sm:w-56 shrink-0">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'all' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
            }`}
          >
            الكل ({toArabicDigits(activeStoriesPool.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('favs')}
            className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'favs' ? 'bg-[#0E3B2E] text-[#F7F2E7]' : 'text-[#5C6B63] dark:text-[#A6B8AF]'
            }`}
          >
            المفضلة ({toArabicDigits(favs.length)})
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في عناوين القصص..."
            className="w-full pr-10 pl-4 min-h-[46px] rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#B89348]"
          />
        </div>
      </div>

      {showSectionsGrid ? (
        /* Organized 8 Sub-Sections Grid inside القصص الإسلامية */
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ISLAMIC_STORY_SECTIONS.map((sec) => {
            const Icon = SECTION_ICONS[sec.id];
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => openSection(sec.id)}
                className="group relative rounded-2xl bg-[#0E3B2E] dark:bg-[#102820] border border-[#B89348]/45 hover:border-[#E5C158] p-4 flex flex-col justify-between gap-3 text-right shadow-sm active:scale-[0.98] transition-all cursor-pointer min-h-[126px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#B89348]/40 bg-[#B89348]/18 text-[#DFCFA9] group-hover:scale-105 transition-transform">
                    <Icon className="w-5 h-5" />
                  </span>
                  <ChevronLeft className="w-4 h-4 text-[#DFCFA9]/70" />
                </div>

                <div>
                  <h3 className="text-sm font-extrabold text-[#F7F2E7] leading-snug">
                    {sec.title}
                  </h3>
                  <p className="mt-1 text-[11px] font-semibold text-[#DFCFA9]/85 tabular-nums">
                    {toArabicDigits(sec.stories.length)} قصص موثقة
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center text-sm text-[#5C6B63] dark:text-[#8DA399]">
          {tab === 'favs'
            ? 'لا توجد قصص محفوظة في المفضلة بعد. افتح أي قصة واضغط على القلب لحفظها.'
            : 'لم يُعثر على قصص مطابقة لبحثك.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filtered.map((story) => {
            const isFav = favs.includes(story.id);
            return (
              <div
                key={story.id}
                role="button"
                tabIndex={0}
                onClick={() => openStory(story.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') openStory(story.id);
                }}
                className="flex flex-col justify-between p-4 sm:p-5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors cursor-pointer space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                      {story.category}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFav(story.id);
                      }}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                      className={`w-8 h-8 -mt-1 -ml-1 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0 ${
                        isFav ? 'text-red-600 dark:text-red-400' : 'text-[#5C6B63] dark:text-[#8DA399]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <h3 className="font-quran text-xl font-bold text-[#0E3B2E] dark:text-[#FFFCF5] leading-snug">
                    {story.title}
                  </h3>
                  <p className="text-xs text-[#5C6B63] dark:text-[#8DA399] line-clamp-2 leading-relaxed">
                    {story.body.split('\n\n')[0]}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] text-[11px]">
                  <span className="text-[#5C6B63] dark:text-[#8DA399] truncate">{story.source}</span>
                  <span className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9] whitespace-nowrap">
                    اقرأ القصة ←
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
