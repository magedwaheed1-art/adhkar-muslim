import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Loader2,
  Moon,
  Pause,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import juzsRaw from '../data/juzs.json';
import surahsRaw from '../data/surahs.json';
import { formatAudioTime, useAudioPlayer } from '../lib/audioContext';
import {
  cacheAudioSurah,
  deleteCachedAudioSurah,
  normalizeReciterId,
  RECITERS,
  warmCachedSurahsMap,
} from '../lib/quranApi';
import { ReciterId } from '../types';
import {
  AUDIO_COVER_URL,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { JuzInfo, SurahInfo } from '../types';

const surahs = surahsRaw as SurahInfo[];
const juzs = juzsRaw as JuzInfo[];
const RATES = [1, 1.15, 1.25, 1.5];

interface Props {
  onOpenMushafPage?: (page: number) => void;
}

function getSurahForPage(page: number): SurahInfo {
  return surahs.find((s) => page >= s.startPage && page <= s.endPage) || surahs[0];
}

function getJuzForPage(page: number): number {
  let found = 1;
  for (const j of juzs) {
    if (j.page <= page) found = j.id;
    else break;
  }
  return found;
}

export const AudioView: React.FC<Props> = ({ onOpenMushafPage }) => {
  const {
    reciter,
    setReciter,
    mode,
    currentSurah,
    activePage,
    activeJuz,
    activeAyahs,
    activeAyahIdx,
    activeAyahKey,
    ayahsLoading,
    isPlaying,
    isLoading,
    error,
    currentTime,
    duration,
    playbackRate,
    repeatOne,
    sleepMinutesLeft,
    playSurah,
    playPage,
    playJuz,
    playSurahWithHighlight,
    jumpToAyah,
    stepPage,
    togglePlay,
    seek,
    setPlaybackRate,
    toggleRepeat,
    playNext,
    playPrev,
    setSleepTimer,
    savedResume,
    resumeSavedPlayback,
  } = useAudioPlayer();

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'pages' | 'juzs' | 'favs'>('all');
  const [pageInput, setPageInput] = useState('');
  const [favs, setFavs] = useState<number[]>(() =>
    readStorage<number[]>(STORAGE_KEYS.audioFavs, [1, 18, 36, 55, 67])
  );
  const [cachedSet, setCachedSet] = useState<Set<number>>(new Set());
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [downloadPct, setDownloadPct] = useState<number>(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const highlightPanelRef = useRef<HTMLDivElement | null>(null);
  const activeReciterInfo = RECITERS[normalizeReciterId(reciter)];

  // Check manually downloaded surahs for the selected reciter
  useEffect(() => {
    let active = true;
    setCachedSet(new Set());
    warmCachedSurahsMap(
      surahs.map((s) => s.id),
      reciter
    ).then((found) => {
      if (active) setCachedSet(new Set(found));
    });
    return () => {
      active = false;
    };
  }, [reciter]);

  // Auto-scroll highlighted ayah into view inside the live follow panel
  useEffect(() => {
    if (mode !== 'ayahs' || !activeAyahKey) return;
    const container = highlightPanelRef.current;
    if (!container) return;
    const target = container.querySelector(`[data-audio-ayah="${activeAyahKey}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [mode, activeAyahKey]);

  const filteredSurahs = useMemo(() => {
    const q = search.trim();
    const base = tab === 'favs' ? surahs.filter((s) => favs.includes(s.id)) : surahs;
    if (!q) return base;
    return base.filter((s) => s.name.includes(q) || String(s.id) === q);
  }, [search, tab, favs]);

  const filteredPages = useMemo(() => {
    const q = search.trim();
    const all: number[] = [];
    for (let p = 1; p <= 604; p++) all.push(p);
    if (!q) return all;
    return all.filter((p) => {
      if (String(p).includes(q)) return true;
      const s = getSurahForPage(p);
      return s.name.includes(q);
    });
  }, [search]);

  const toggleFav = (id: number) => {
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
    setFavs(next);
    writeStorage(STORAGE_KEYS.audioFavs, next);
  };

  const handleDownload = async (id: number) => {
    if (downloadingId !== null) return;
    setDownloadingId(id);
    setDownloadPct(1);
    setDownloadError(null);
    const ok = await cacheAudioSurah(id, (pct) => setDownloadPct(pct), reciter);
    if (ok) {
      setCachedSet((prev) => new Set(prev).add(id));
    } else {
      setDownloadError('تعذر تحميل السورة الآن، تأكد من الاتصال بالإنترنت وحاول مرة أخرى.');
    }
    setDownloadingId(null);
    setDownloadPct(0);
  };

  const handleDeleteCached = async (id: number) => {
    await deleteCachedAudioSurah(id, reciter);
    setCachedSet((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(pageInput);
    if (num >= 1 && num <= 604) {
      playPage(num);
      setPageInput('');
    }
  };

  const cycleSleep = () => {
    if (!sleepMinutesLeft) setSleepTimer(15);
    else if (sleepMinutesLeft <= 15) setSleepTimer(30);
    else if (sleepMinutesLeft <= 30) setSleepTimer(60);
    else setSleepTimer(null);
  };

  const activeAyah = mode === 'ayahs' && activeAyahIdx >= 0 ? activeAyahs[activeAyahIdx] : null;

  return (
    <div className="space-y-4">
      {/* Main Reciter Player Card — Yasser Salama (Hadr) & Al-Minshawi (Murattal) */}
      <section className="rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] p-5 sm:p-6 space-y-4 shadow-sm">
        {/* Reciter Switcher Pills */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/25 border border-white/10">
          {(Object.keys(RECITERS) as ReciterId[]).map((rId) => {
            const r = RECITERS[rId];
            const active = normalizeReciterId(reciter) === rId;
            return (
              <button
                key={rId}
                type="button"
                translate="no"
                onClick={() => setReciter(rId)}
                className={`notranslate py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all text-center ${
                  active
                    ? 'bg-[#B89348] text-[#08271E] shadow-sm'
                    : 'text-[#F7F2E7]/85 hover:bg-white/10'
                }`}
              >
                <div className="truncate">{r.name}</div>
                <div
                  className={`text-[10px] font-semibold mt-0.5 truncate ${
                    active ? 'text-[#08271E]/80' : 'text-[#DFCFA9]/80'
                  }`}
                >
                  {r.style}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4">
          <img
            src={AUDIO_COVER_URL}
            alt={`${activeReciterInfo.name} - ${activeReciterInfo.style}`}
            referrerPolicy="no-referrer"
            className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl object-cover ring-1 ring-[#DFCFA9]/40 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#DFCFA9]">
              <span>
                {activeReciterInfo.name} · {activeReciterInfo.style}
              </span>
            </div>
            <h2 className="font-quran text-2xl sm:text-3xl font-bold truncate mt-0.5">
              {currentSurah ? currentSurah.name : 'اختر سورة أو صفحة أو جزء'}
            </h2>
            <p className="text-[11px] text-[#F7F2E7]/80 mt-0.5 leading-relaxed">
              {mode === 'ayahs' && activePage ? (
                <>
                  وضع المتابعة بالتظليل · ص {toArabicDigits(activePage)} · جزء{' '}
                  {toArabicDigits(activeJuz || getJuzForPage(activePage))}
                  {activeAyah ? ` · آية ${toArabicDigits(activeAyah.numberInSurah)}` : ''}
                </>
              ) : (
                <>{activeReciterInfo.subtitle}</>
              )}
            </p>
          </div>
        </div>

        {/* Mode Switch Pill Inside Player */}
        {currentSurah && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {!activeReciterInfo.fullSurahOnly && (
                <button
                  type="button"
                  onClick={() =>
                    mode === 'ayahs'
                      ? playSurah(currentSurah.id, activeReciterInfo.id)
                      : playSurahWithHighlight(currentSurah.id)
                  }
                  className={`px-3 min-h-[32px] rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'ayahs'
                      ? 'bg-[#B89348] text-[#08271E]'
                      : 'bg-white/12 text-[#F7F2E7] hover:bg-white/20'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    {mode === 'ayahs'
                      ? 'الانتقال للسورة الكاملة (MP3)'
                      : 'متابعة الآيات بالتظليل أثناء السماع'}
                  </span>
                </button>
              )}
              {activeReciterInfo.fullSurahOnly && (
                <span className="px-3 min-h-[30px] rounded-xl text-[11px] font-semibold inline-flex items-center bg-white/10 text-[#DFCFA9]">
                  تشغيل السورة كاملة · مصحف الحدر السريع الأصلي
                </span>
              )}
            </div>
            {onOpenMushafPage && (activePage || currentSurah.startPage) && (
              <button
                type="button"
                onClick={() => onOpenMushafPage(activePage || currentSurah.startPage)}
                className="text-[11px] font-semibold text-[#DFCFA9] underline cursor-pointer whitespace-nowrap"
              >
                فتح ص {toArabicDigits(activePage || currentSurah.startPage)} بالمصحف
              </button>
            )}
          </div>
        )}

        {/* Resume Saved Position Button (shown when paused/idle and a saved spot exists) */}
        {savedResume && !isPlaying && (
          <button
            type="button"
            onClick={resumeSavedPlayback}
            className="w-full py-2 px-3 rounded-2xl bg-white/10 hover:bg-white/18 border border-[#DFCFA9]/25 text-xs font-bold text-[#DFCFA9] flex items-center justify-between gap-2 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="truncate">
                استكمال الاستماع: {savedResume.surahName} ({RECITERS[normalizeReciterId(savedResume.reciter)].shortName})
              </span>
            </span>
            <span className="text-[11px] tabular-nums text-[#F7F2E7]/85 shrink-0">
              {formatAudioTime(savedResume.currentTime)}
            </span>
          </button>
        )}

        {/* Seek Bar */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => seek(Number(e.target.value))}
            disabled={!currentSurah}
            aria-label="التحكم في موضع التلاوة"
            className="w-full accent-[#DFCFA9] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px] text-[#DFCFA9]/90 tabular-nums">
            <span>{formatAudioTime(currentTime)}</span>
            <span>{formatAudioTime(duration)}</span>
          </div>
        </div>

        {(error || downloadError) && (
          <p className="text-xs text-amber-200 bg-black/25 rounded-xl px-3 py-2 text-center">
            {error || downloadError}
          </p>
        )}

        {/* Controls */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleRepeat}
            aria-label={mode === 'ayahs' ? 'تكرار الآية' : 'تكرار السورة'}
            title={mode === 'ayahs' ? 'تكرار الآية الحالية' : 'تكرار السورة الحالية'}
            className={`w-10 h-10 flex items-center justify-center rounded-full cursor-pointer ${
              repeatOne ? 'bg-[#B89348] text-[#08271E]' : 'hover:bg-white/10 text-[#DFCFA9]'
            }`}
          >
            <Repeat className="w-4.5 h-4.5" />
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={playPrev}
              aria-label={mode === 'ayahs' ? 'الآية السابقة' : 'السورة السابقة'}
              className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
            >
              <SkipForward className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => (currentSurah ? togglePlay() : playSurah(1, activeReciterInfo.id))}
              aria-label={isPlaying ? 'إيقاف مؤقت' : `تشغيل فوري بصوت ${activeReciterInfo.name}`}
              className="w-14 h-14 flex items-center justify-center rounded-full bg-[#B89348] text-[#08271E] hover:bg-[#DFCFA9] shadow-md cursor-pointer active:scale-95 transition-transform"
            >
              {isLoading ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current mr-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={playNext}
              aria-label={mode === 'ayahs' ? 'الآية التالية' : 'السورة التالية'}
              className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
            >
              <SkipBack className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={cycleSleep}
            aria-label="مؤقت النوم"
            className={`px-2.5 min-h-[36px] inline-flex items-center gap-1 rounded-full text-[11px] font-semibold cursor-pointer ${
              sleepMinutesLeft ? 'bg-[#B89348] text-[#08271E]' : 'hover:bg-white/10 text-[#DFCFA9]'
            }`}
          >
            <Moon className="w-4 h-4" />
            {sleepMinutesLeft ? `${toArabicDigits(sleepMinutesLeft)}د` : ''}
          </button>
        </div>

        {/* Speed Selector */}
        <div className="flex items-center justify-center gap-1.5 pt-2 border-t border-white/10">
          <span className="text-[11px] text-[#DFCFA9]/80 ml-1">السرعة:</span>
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setPlaybackRate(r)}
              className={`px-2.5 min-h-[30px] rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                playbackRate === r
                  ? 'bg-[#DFCFA9] text-[#08271E]'
                  : 'bg-white/10 text-[#F7F2E7] hover:bg-white/20'
              }`}
            >
              {r}x
            </button>
          ))}
        </div>
      </section>

      {/* LIVE HIGHLIGHTED AYAH PANEL (shown whenever listening by Page, Juz, or Ayah-Follow Mode) */}
      {mode === 'ayahs' && (
        <section className="rounded-3xl bg-[#FFFDF4] dark:bg-[#102820] border-2 border-[#B89348]/50 overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-[#F7F2E7] dark:bg-[#0D211A] border-b border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9] truncate">
                {currentSurah?.name} · صفحة {toArabicDigits(activePage || 1)} · جزء{' '}
                {toArabicDigits(activeJuz || getJuzForPage(activePage || 1))}
              </div>
              <div className="text-[10px] text-[#5C6B63] dark:text-[#8DA399]">
                الآية التي تُتلى الآن مظلّلة تلقائياً · اضغط على أي آية للانتقال إليها
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => stepPage(-1)}
                disabled={(activePage || 1) <= 1}
                aria-label="الصفحة السابقة"
                className="w-8 h-8 rounded-full bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9]" />
              </button>
              <button
                type="button"
                onClick={() => stepPage(1)}
                disabled={(activePage || 1) >= 604}
                aria-label="الصفحة التالية"
                className="w-8 h-8 rounded-full bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9]" />
              </button>
            </div>
          </div>

          <div
            ref={highlightPanelRef}
            className="p-4 sm:p-5 max-h-[340px] overflow-y-auto text-right leading-[2.35]"
          >
            {ayahsLoading ? (
              <div className="py-10 flex flex-col items-center gap-2 text-[#5C6B63] dark:text-[#8DA399]">
                <Loader2 className="w-5 h-5 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
                <span className="text-xs">جاري تحميل آيات الصفحة للتظليل...</span>
              </div>
            ) : (
              <p className="font-quran text-2xl text-[#111C18] dark:text-[#F7F2E7]" dir="rtl">
                {activeAyahs.map((ayah, idx) => {
                  const key = `${ayah.surah.number}:${ayah.numberInSurah}`;
                  const isCurrent = activeAyahKey === key;
                  return (
                    <React.Fragment key={ayah.number}>
                      {ayah.numberInSurah === 1 && idx > 0 && (
                        <span className="block my-2 text-center text-sm font-bold text-[#93702C] dark:text-[#DFCFA9]">
                          — {ayah.surah.name} —
                        </span>
                      )}
                      <span
                        data-audio-ayah={key}
                        role="button"
                        tabIndex={0}
                        onClick={() => jumpToAyah(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') jumpToAyah(idx);
                        }}
                        className={`rounded-xl px-1.5 py-0.5 cursor-pointer transition-colors ${
                          isCurrent
                            ? 'bg-[#B89348]/28 dark:bg-[#B89348]/35 text-[#08271E] dark:text-[#FFF8E1] ring-1 ring-[#B89348]'
                            : 'hover:bg-[#0E3B2E]/6 dark:hover:bg-white/8'
                        }`}
                      >
                        {ayah.text}{' '}
                        <span className="inline-block text-[0.7em] font-sans font-bold text-[#93702C] dark:text-[#DFCFA9] mx-0.5">
                          ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                        </span>
                      </span>{' '}
                    </React.Fragment>
                  );
                })}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Search + 4 Tabs (السور | الصفحات | الأجزاء | المفضلة) */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#EDE6D4] dark:bg-[#0D211A]">
          {(
            [
              { id: 'all', label: 'السور (١١٤)' },
              { id: 'pages', label: 'الصفحات (٦٠٤)' },
              { id: 'juzs', label: 'الأجزاء (٣٠)' },
              { id: 'favs', label: `المفضلة (${toArabicDigits(favs.length)})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setSearch('');
              }}
              className={`min-h-[38px] px-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#0E3B2E] text-[#F7F2E7] shadow-sm'
                  : 'text-[#5C6B63] dark:text-[#A6B8AF] hover:bg-black/5'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(tab === 'all' || tab === 'favs' || tab === 'pages') && (
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === 'pages'
                    ? 'ابحث برقم الصفحة أو اسم السورة...'
                    : 'ابحث باسم السورة أو رقمها...'
                }
                className="w-full pr-10 pl-4 min-h-[42px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#0E3B2E]"
              />
            </div>
            {tab === 'pages' && (
              <form onSubmit={handlePageJumpSubmit} className="flex gap-1.5 shrink-0">
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  placeholder="ص"
                  className="w-16 px-2 min-h-[42px] rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm text-center font-bold tabular-nums outline-none focus:border-[#0E3B2E]"
                />
                <button
                  type="submit"
                  className="px-3 min-h-[42px] rounded-xl bg-[#0E3B2E] text-[#DFCFA9] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  تشغيل
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* SURAHS LIST (All / Favs) */}
      {(tab === 'all' || tab === 'favs') && (
        <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
          {filteredSurahs.length === 0 ? (
            <p className="text-sm text-center text-[#5C6B63] dark:text-[#8DA399] py-10">
              لا توجد سور مطابقة.
            </p>
          ) : (
            filteredSurahs.map((s) => {
              const active = currentSurah?.id === s.id;
              const cached = cachedSet.has(s.id);
              const isFav = favs.includes(s.id);
              const isDownloading = downloadingId === s.id;
              return (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-3.5 py-3 ${
                    active
                      ? 'bg-[#0E3B2E]/6 dark:bg-[#175943]/30'
                      : 'hover:bg-[#0E3B2E]/3 dark:hover:bg-white/5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      active && mode === 'surah' ? togglePlay() : playSurah(s.id, activeReciterInfo.id)
                    }
                    className="flex-1 flex items-center gap-3 text-right min-w-0 cursor-pointer min-h-[44px]"
                  >
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                        active
                          ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                          : 'bg-[#0E3B2E]/8 dark:bg-[#B89348]/15 text-[#0E3B2E] dark:text-[#DFCFA9]'
                      }`}
                    >
                      {active && isPlaying ? <Pause className="w-4 h-4" /> : toArabicDigits(s.id)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-quran text-lg font-bold text-[#0E3B2E] dark:text-[#F7F2E7] leading-tight truncate">
                        {s.name}
                      </div>
                      <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                        {toArabicDigits(s.ayahs)} آية
                        {cached ? ' · محفوظة دون نت ✓' : ''}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {/* Play Surah in Ayah-Highlight Mode (hidden for full-surah-only reciters) */}
                    {!activeReciterInfo.fullSurahOnly && (
                      <button
                        type="button"
                        onClick={() => playSurahWithHighlight(s.id)}
                        title="استماع مع تظليل الآيات"
                        aria-label="استماع مع تظليل الآيات"
                        className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#B89348]/15 text-[#93702C] dark:text-[#DFCFA9] cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" />
                      </button>
                    )}

                    {/* Offline Hadr MP3 Download with % progress */}
                    {isDownloading ? (
                      <div
                        className="min-w-[44px] h-9 px-1.5 flex items-center justify-center gap-1 rounded-full bg-[#0E3B2E]/10 text-[#0E3B2E] dark:text-[#DFCFA9] text-[10px] font-bold tabular-nums"
                        aria-label="جاري التحميل"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{toArabicDigits(downloadPct)}٪</span>
                      </div>
                    ) : cached ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteCached(s.id)}
                        title="محفوظة دون إنترنت (اضغط لحذف النسخة المحفوظة)"
                        aria-label="حذف السورة المحفوظة"
                        className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-red-500/10 text-emerald-700 dark:text-emerald-400 group cursor-pointer"
                      >
                        <Check className="w-4 h-4 group-hover:hidden" />
                        <Trash2 className="w-3.5 h-3.5 text-red-600 hidden group-hover:block" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDownload(s.id)}
                        disabled={downloadingId !== null}
                        title="تحميل السورة (مصحف الحدر) للاستماع بدون إنترنت"
                        aria-label="تحميل السورة للاستماع بدون إنترنت"
                        className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-4 h-4 text-[#5C6B63] dark:text-[#8DA399]" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleFav(s.id)}
                      aria-label="تفضيل"
                      className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 cursor-pointer"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav
                            ? 'fill-[#B89348] text-[#B89348]'
                            : 'text-[#5C6B63] dark:text-[#8DA399]'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* PAGES GRID (1..604) — Plays exact page with live highlighted ayahs */}
      {tab === 'pages' && (
        <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-3">
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[520px] overflow-y-auto">
            {filteredPages.map((p) => {
              const s = getSurahForPage(p);
              const j = getJuzForPage(p);
              const active = mode === 'ayahs' && activePage === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => playPage(p)}
                  className={`p-2.5 rounded-xl border text-right cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0E3B2E] border-[#0E3B2E] text-[#F7F2E7]'
                      : 'bg-[#F7F2E7] dark:bg-[#091914] border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348]'
                  }`}
                >
                  <div
                    className={`text-sm font-bold tabular-nums ${
                      active ? 'text-[#DFCFA9]' : 'text-[#0E3B2E] dark:text-[#F7F2E7]'
                    }`}
                  >
                    ص {toArabicDigits(p)}
                  </div>
                  <div
                    className={`text-[10px] truncate mt-0.5 ${
                      active ? 'text-[#F7F2E7]/85' : 'text-[#5C6B63] dark:text-[#8DA399]'
                    }`}
                  >
                    {s.name} · ج{toArabicDigits(j)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* JUZS GRID (1..30) — Plays from start of Juz with live highlighted ayahs */}
      {tab === 'juzs' && (
        <section className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {juzs.map((j) => {
            const active = mode === 'ayahs' && activeJuz === j.id;
            return (
              <button
                key={j.id}
                type="button"
                onClick={() => playJuz(j.id)}
                className={`p-3.5 rounded-2xl border text-right cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0E3B2E] border-[#0E3B2E] text-[#F7F2E7]'
                    : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-sm font-bold ${
                      active ? 'text-[#DFCFA9]' : 'text-[#0E3B2E] dark:text-[#F7F2E7]'
                    }`}
                  >
                    الجزء {toArabicDigits(j.id)}
                  </span>
                  {active && isPlaying ? (
                    <Pause className="w-4 h-4 text-[#DFCFA9]" />
                  ) : (
                    <Play
                      className={`w-4 h-4 ${active ? 'text-[#DFCFA9]' : 'text-[#B89348]'}`}
                    />
                  )}
                </div>
                <div
                  className={`text-[11px] mt-1 truncate ${
                    active ? 'text-[#F7F2E7]/85' : 'text-[#5C6B63] dark:text-[#8DA399]'
                  }`}
                >
                  {j.surahName} · ص {toArabicDigits(j.page)}
                </div>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
};
