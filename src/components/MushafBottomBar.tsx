import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDown,
  Download,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Square,
  X,
} from 'lucide-react';
import juzsRaw from '../data/juzs.json';
import surahsRaw from '../data/surahs.json';
import { formatAudioTime } from '../lib/audioContext';
import { normalizeReciterId, RECITERS } from '../lib/quranApi';
import { toArabicDigits } from '../lib/storage';
import { JuzInfo, ReciterId, SurahInfo } from '../types';

const surahs = surahsRaw as SurahInfo[];
const juzs = juzsRaw as JuzInfo[];

export type RepeatScope = 'range' | 'ayah' | 'page';
export type RepeatCount = 1 | 2 | 3 | 5 | 10 | 'forever';
export type AutoScrollSpeed = 'slow' | 'medium' | 'fast';

export interface AyahOption {
  surahNumber: number;
  numberInSurah: number;
}

const REPEAT_COUNTS: { value: RepeatCount; label: string }[] = [
  { value: 1, label: '١' },
  { value: 2, label: '٢' },
  { value: 3, label: '٣' },
  { value: 5, label: '٥' },
  { value: 10, label: '١٠' },
  { value: 'forever', label: '∞' },
];

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

interface Props {
  page: number;
  visible: boolean;
  onChangePage: (page: number) => void;
  // Page ayahs for default From/To range bounds
  pageAyahs: AyahOption[];
  // Audio state
  audioPanelOpen: boolean;
  onPlayButtonPress: () => void;
  onCloseAudioPanel: () => void;
  ayahPlaying: boolean;
  ayahLoading: boolean;
  activeAyahKey: string | null;
  activeAyahLabel: string | null;
  activeError?: string | null;
  canResumeCurrentPage: boolean;
  canStopAudio?: boolean;
  activeRangeLabel: string | null;
  repeatScope: RepeatScope;
  repeatCount: RepeatCount;
  currentRep: number;
  playbackRate: number;
  reciter: ReciterId;
  onChangeReciter: (reciter: ReciterId) => void;
  pageAudioCached: boolean;
  downloadingPageAudio: boolean;
  pageDownloadPct: number;
  onDownloadPageAudio: () => void;
  onPlayFullPage: () => void;
  onPlayFullSurah: (surahNumber: number) => void;
  onPlayRange: (surahNumber: number, startAyah: number, endAyah: number) => void;
  onTogglePlay: () => void;
  onStopAudio: () => void;
  onStepAyah: (delta: -1 | 1) => void;
  onChangeRepeatScope: (scope: RepeatScope) => void;
  onChangeRepeatCount: (count: RepeatCount) => void;
  onChangePlaybackRate: (rate: number) => void;
  audioScrubber?: {
    currentSec: number;
    totalSec: number;
    onSeek: (sec: number) => void;
  } | null;
  // Bookmark
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  // Center Mushaf button (opens index/modes sheet)
  onOpenMushafMenu: () => void;
  // Auto-scroll
  autoScrollEnabled: boolean;
  autoScrollSpeed: AutoScrollSpeed;
  autoScrollProgress: number; // 0..100 (used in single-page scan mode)
  isScanMode: boolean;
  onToggleAutoScroll: () => void;
  onChangeAutoScrollSpeed: (speed: AutoScrollSpeed) => void;
  // Search
  onOpenSearch: () => void;
  // Tasmee (memorization hide/reveal)
  tasmeeOpen: boolean;
  tasmeeHiddenCount: number;
  tasmeeFromKey: string;
  tasmeeToKey: string;
  onToggleTasmee: () => void;
  onCloseTasmeePanel: () => void;
  onChangeTasmeeFrom: (key: string) => void;
  onChangeTasmeeTo: (key: string) => void;
  onApplyTasmeeMask: () => void;
  onRevealAllTasmee: () => void;
  // Live voice recitation
  voiceTasmeeOpen: boolean;
  onToggleVoiceTasmee: () => void;
}

function getSurahAndJuz(page: number) {
  const surah =
    surahs.find((s) => s.startPage === page) ||
    surahs.find((s) => page >= s.startPage && page <= s.endPage) ||
    surahs[0];
  let juz = juzs[0];
  for (const j of juzs) {
    if (j.page <= page) juz = j;
    else break;
  }
  return { surah, juz };
}

function formatSpeedArabic(rate: number): string {
  return `${toArabicDigits(rate)}x`;
}

export const MushafBottomBar: React.FC<Props> = ({
  page,
  visible,
  onChangePage,
  pageAyahs,
  audioPanelOpen,
  onPlayButtonPress,
  onCloseAudioPanel,
  ayahPlaying,
  ayahLoading,
  activeAyahKey,
  activeAyahLabel,
  activeError,
  canResumeCurrentPage,
  canStopAudio = false,
  activeRangeLabel,
  repeatScope,
  repeatCount,
  currentRep,
  playbackRate,
  reciter,
  onChangeReciter,
  pageAudioCached,
  downloadingPageAudio,
  pageDownloadPct,
  onDownloadPageAudio,
  onPlayFullPage,
  onPlayFullSurah,
  onPlayRange,
  onTogglePlay,
  onStopAudio,
  onStepAyah,
  onChangeRepeatScope,
  onChangeRepeatCount,
  onChangePlaybackRate,
  audioScrubber,
  isBookmarked,
  onToggleBookmark,
  onOpenMushafMenu,
  autoScrollEnabled,
  autoScrollSpeed,
  autoScrollProgress,
  isScanMode,
  onToggleAutoScroll,
  onChangeAutoScrollSpeed,
  tasmeeOpen,
  tasmeeHiddenCount,
  tasmeeFromKey,
  tasmeeToKey,
  onToggleTasmee,
  onCloseTasmeePanel,
  onChangeTasmeeFrom,
  onChangeTasmeeTo,
  onApplyTasmeeMask,
  onRevealAllTasmee,
  voiceTasmeeOpen,
  onToggleVoiceTasmee,
}) => {
  const [draggingPage, setDraggingPage] = useState<number | null>(null);
  const pagePrimaryInfo = useMemo(() => getSurahAndJuz(page), [page]);

  // Distinct surahs visible on the current page (preserving reading order)
  const surahsOnPage = useMemo<SurahInfo[]>(() => {
    const ids: number[] = [];
    for (const a of pageAyahs) {
      if (!ids.includes(a.surahNumber)) ids.push(a.surahNumber);
    }
    if (!ids.length) ids.push(pagePrimaryInfo.surah.id);
    return ids
      .map((id) => surahs.find((s) => s.id === id))
      .filter((s): s is SurahInfo => Boolean(s));
  }, [pageAyahs, pagePrimaryInfo.surah.id]);

  const [selectedSurahId, setSelectedSurahId] = useState<number>(() => surahsOnPage[0].id);
  const [startAyah, setStartAyah] = useState<number>(1);
  const [endAyah, setEndAyah] = useState<number>(1);

  const selectedSurahMeta = useMemo(
    () => surahs.find((s) => s.id === selectedSurahId) || surahsOnPage[0],
    [selectedSurahId, surahsOnPage]
  );

  // Sync selected surah when navigating to a new page
  useEffect(() => {
    const nextSurah = surahsOnPage[0]?.id || pagePrimaryInfo.surah.id;
    setSelectedSurahId(nextSurah);
  }, [page, surahsOnPage, pagePrimaryInfo.surah.id]);

  // Reset From/To default bounds cleanly to visible ayahs of the selected surah on current page
  useEffect(() => {
    const ayahsOfSurahOnPage = pageAyahs.filter((a) => a.surahNumber === selectedSurahMeta.id);
    if (ayahsOfSurahOnPage.length > 0) {
      const first = ayahsOfSurahOnPage[0].numberInSurah;
      const last = ayahsOfSurahOnPage[ayahsOfSurahOnPage.length - 1].numberInSurah;
      setStartAyah(first);
      setEndAyah(Math.max(first, last));
    } else {
      setStartAyah(1);
      setEndAyah(selectedSurahMeta.ayahs);
    }
  }, [page, selectedSurahMeta.id, selectedSurahMeta.ayahs, pageAyahs]);

  const ayahNumbersList = useMemo(
    () => Array.from({ length: selectedSurahMeta.ayahs }, (_, i) => i + 1),
    [selectedSurahMeta.ayahs]
  );

  const safeStartAyah = Math.max(1, Math.min(startAyah, selectedSurahMeta.ayahs));
  const safeEndAyah = Math.max(safeStartAyah, Math.min(endAyah, selectedSurahMeta.ayahs));

  // Ordered options strictly matching the ayahs visible on the current page (for Tasmee)
  const tasmeeAyahOptions = useMemo(() => {
    const multiSurah = surahsOnPage.length > 1;
    return pageAyahs.map((a) => {
      const key = `${a.surahNumber}:${a.numberInSurah}`;
      const surahName = surahs.find((s) => s.id === a.surahNumber)?.name || '';
      const shortSurah = surahName.replace(/^سورة\s+/, '');
      return {
        key,
        surahNumber: a.surahNumber,
        numberInSurah: a.numberInSurah,
        label: multiSurah ? `${shortSurah} · ${toArabicDigits(a.numberInSurah)}` : toArabicDigits(a.numberInSurah),
      };
    });
  }, [pageAyahs, surahsOnPage.length]);

  const tasmeeFromIdx = useMemo(() => {
    const idx = tasmeeAyahOptions.findIndex((o) => o.key === tasmeeFromKey);
    return idx >= 0 ? idx : 0;
  }, [tasmeeAyahOptions, tasmeeFromKey]);

  const tasmeeToIdx = useMemo(() => {
    const idx = tasmeeAyahOptions.findIndex((o) => o.key === tasmeeToKey);
    if (idx >= 0) return Math.max(tasmeeFromIdx, idx);
    return Math.max(tasmeeFromIdx, tasmeeAyahOptions.length - 1);
  }, [tasmeeAyahOptions, tasmeeToKey, tasmeeFromIdx]);

  const safeTasmeeFromKey = tasmeeAyahOptions[tasmeeFromIdx]?.key || '';
  const safeTasmeeToKey = tasmeeAyahOptions[tasmeeToIdx]?.key || '';

  const displayPage = draggingPage ?? page;
  const progressPct = ((displayPage - 1) / 603) * 100;
  const previewInfo = useMemo(() => getSurahAndJuz(displayPage), [displayPage]);

  const decreaseSpeed = () => {
    const idx = PLAYBACK_SPEEDS.findIndex((s) => s >= playbackRate - 0.001);
    const nextIdx = idx <= 0 ? 0 : idx - 1;
    onChangePlaybackRate(PLAYBACK_SPEEDS[nextIdx]);
  };

  const increaseSpeed = () => {
    const idx = PLAYBACK_SPEEDS.findIndex((s) => s >= playbackRate - 0.001);
    const base = idx === -1 ? PLAYBACK_SPEEDS.length - 1 : idx;
    const nextIdx = Math.min(PLAYBACK_SPEEDS.length - 1, base + 1);
    onChangePlaybackRate(PLAYBACK_SPEEDS[nextIdx]);
  };

  const commitPage = (nextPage: number) => {
    if (draggingPage === null && nextPage === page) return;
    const clamped = Math.min(604, Math.max(1, nextPage));
    setDraggingPage(null);
    if (clamped !== page) {
      onChangePage(clamped);
    }
  };

  const speedLabel =
    autoScrollSpeed === 'slow' ? 'بطيء' : autoScrollSpeed === 'fast' ? 'سريع' : 'متوسط';

  const normalizedReciter = normalizeReciterId(reciter);

  return (
    <div
      className={`fixed bottom-0 inset-x-0 z-50 transition-all duration-200 ${
        visible
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : 'translate-y-[calc(100%+24px)] opacity-0 pointer-events-none'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Dragging Page Preview Bubble */}
      {draggingPage !== null && (
        <div className="flex justify-center mb-1.5 pointer-events-none">
          <div className="px-3 py-1 rounded-full bg-[#08271E]/95 border border-[#B89348] text-[#F7F2E7] shadow-lg flex items-center gap-2 text-[11px] font-bold tabular-nums">
            <span className="font-quran text-sm text-[#DFCFA9]">{previewInfo.surah.name}</span>
            <span>·</span>
            <span>ص {toArabicDigits(displayPage)}</span>
            <span className="text-[#DFCFA9]/80">· ج {toArabicDigits(previewInfo.juz.id)}</span>
          </div>
        </div>
      )}

      {/* Auto-Scroll Speed Strip when Auto-Scroll is active */}
      {autoScrollEnabled && (
        <div className="bg-[#0A2F24]/95 backdrop-blur-sm border-t border-[#B89348]/40 px-3 py-1 flex items-center justify-between gap-2 max-w-4xl mx-auto rounded-t-xl">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#DFCFA9] min-w-0">
            <ChevronsDown className="w-3.5 h-3.5 shrink-0 animate-bounce" />
            <span className="truncate">
              {isScanMode ? 'تمرير عمودي مستمر' : 'تمرير تلقائي'} · {speedLabel}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                { id: 'slow', label: 'بطيء' },
                { id: 'medium', label: 'متوسط' },
                { id: 'fast', label: 'سريع' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeAutoScrollSpeed(opt.id)}
                className={`px-2 h-5 rounded-md text-[10px] font-bold cursor-pointer ${
                  autoScrollSpeed === opt.id
                    ? 'bg-[#B89348] text-[#08271E]'
                    : 'bg-white/10 text-[#F7F2E7]/85 hover:bg-white/20'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onToggleAutoScroll}
              aria-label="إيقاف التمرير التلقائي"
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-white/15 text-[#DFCFA9] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Tasmee (Memorization Masking) Bar inside Mushaf screen */}
      {tasmeeOpen && (
        <div
          role="region"
          aria-label="إعدادات إخفاء الآيات للتسميع"
          className="mx-auto max-w-lg sm:rounded-t-2xl bg-[#08271E]/96 backdrop-blur-md border-t border-x border-[#B89348]/55 text-[#F7F2E7] shadow-2xl"
        >
          <div className="px-3 py-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <EyeOff className="w-3.5 h-3.5 text-[#DFCFA9] shrink-0" />
                <span className="text-[11px] font-bold text-[#DFCFA9] truncate">
                  وضع التسميع واختبار الحفظ
                </span>
                {tasmeeHiddenCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#B89348]/25 border border-[#B89348]/50 text-[#DFCFA9] text-[9.5px] font-bold tabular-nums whitespace-nowrap">
                    مخفية: {toArabicDigits(tasmeeHiddenCount)}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onCloseTasmeePanel}
                aria-label="إظهار جميع الآيات وإغلاق وضع التسميع"
                className="w-6 h-6 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-[#DFCFA9] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {tasmeeAyahOptions.length === 0 ? (
              <div className="text-center text-[11px] text-[#DFCFA9]/80 py-1">
                جاري تحميل آيات الصفحة الحالية...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center gap-1.5 bg-white/8 border border-[#B89348]/35 rounded-lg px-2 h-8 text-[10.5px]">
                    <span className="text-[#DFCFA9] font-semibold whitespace-nowrap">
                      إخفاء من آية:
                    </span>
                    <select
                      aria-label="إخفاء من آية"
                      value={safeTasmeeFromKey}
                      onChange={(e) => onChangeTasmeeFrom(e.target.value)}
                      className="flex-1 min-w-0 bg-transparent text-[#F7F2E7] font-bold text-[11px] outline-none cursor-pointer tabular-nums"
                    >
                      {tasmeeAyahOptions.map((opt) => (
                        <option
                          key={`tasmee-from-${opt.key}`}
                          value={opt.key}
                          className="bg-[#0E3B2E] text-[#F7F2E7]"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5 bg-white/8 border border-[#B89348]/35 rounded-lg px-2 h-8 text-[10.5px]">
                    <span className="text-[#DFCFA9] font-semibold whitespace-nowrap">
                      إلى آية:
                    </span>
                    <select
                      aria-label="إلى آية"
                      value={safeTasmeeToKey}
                      onChange={(e) => onChangeTasmeeTo(e.target.value)}
                      className="flex-1 min-w-0 bg-transparent text-[#F7F2E7] font-bold text-[11px] outline-none cursor-pointer tabular-nums"
                    >
                      {tasmeeAyahOptions.map((opt, idx) => (
                        <option
                          key={`tasmee-to-${opt.key}`}
                          value={opt.key}
                          disabled={idx < tasmeeFromIdx}
                          className="bg-[#0E3B2E] text-[#F7F2E7] disabled:text-white/40"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onApplyTasmeeMask}
                    className="flex-1 h-7 rounded-lg bg-[#B89348] hover:bg-[#c8a153] text-[#08271E] text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all whitespace-nowrap px-2"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>{tasmeeHiddenCount > 0 ? 'تحديث الإخفاء' : 'إخفاء الآيات'}</span>
                  </button>

                  {tasmeeHiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={onRevealAllTasmee}
                      className="h-7 px-3 rounded-lg bg-white/12 hover:bg-white/20 text-[#DFCFA9] border border-[#B89348]/40 text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>إظهار الكل</span>
                    </button>
                  )}
                </div>

                <p className="text-[9.5px] text-[#DFCFA9]/80 text-center leading-tight">
                  اضغط على أي آية مخفية لإظهارها مؤقتاً، أو اضغط «تسميع» لإغلاق الوضع وإظهار الكل
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Compact, Elegant Unified Quran Player Menu (all reciters) */}
      {audioPanelOpen && (
        <div
          role="dialog"
          aria-label="مشغل القرآن الكريم"
          className="mx-auto max-w-lg sm:rounded-t-2xl bg-[#08271E]/96 backdrop-blur-md border-t border-x border-[#B89348]/55 text-[#F7F2E7] shadow-2xl"
        >
          <div className="px-2.5 py-2 space-y-1.5">
            {/* Row 1: Compact Status Header + Download + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-[#DFCFA9] truncate" translate="no">
                  {RECITERS[normalizedReciter].shortName}
                  {activeAyahLabel ? ` · آية ${activeAyahLabel}` : ` · ${selectedSurahMeta.name}`}
                </div>
                {(activeRangeLabel || repeatCount !== 1 || activeError) && (
                  <div
                    className={`text-[9.5px] tabular-nums truncate ${
                      activeError ? 'text-amber-300 font-semibold' : 'text-[#F7F2E7]/80'
                    }`}
                  >
                    {activeError ? (
                      activeError
                    ) : (
                      <>
                        {activeRangeLabel ? `المقطع: ${activeRangeLabel}` : ''}
                        {activeRangeLabel && repeatCount !== 1 ? ' · ' : ''}
                        {repeatCount !== 1
                          ? `تكرار ${
                              repeatScope === 'range'
                                ? 'المقطع'
                                : repeatScope === 'page'
                                ? 'الصفحة'
                                : 'الآية'
                            }: ${
                              repeatCount === 'forever'
                                ? '∞'
                                : `${toArabicDigits(currentRep)}/${toArabicDigits(repeatCount)}`
                            }`
                          : ''}
                      </>
                    )}
                  </div>
                )}
              </div>

              {pageAyahs.length > 0 && (
                <button
                  type="button"
                  disabled={downloadingPageAudio}
                  onClick={onDownloadPageAudio}
                  className={`h-6 px-2 rounded-full text-[9.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
                    pageAudioCached
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-white/12 hover:bg-white/20 text-[#DFCFA9]'
                  }`}
                >
                  {downloadingPageAudio ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span className="tabular-nums">{toArabicDigits(pageDownloadPct)}٪</span>
                    </>
                  ) : pageAudioCached ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>تم التحميل</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3 h-3" />
                      <span>تحميل</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onCloseAudioPanel}
                aria-label="إغلاق مشغل القرآن"
                className="w-6 h-6 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-[#DFCFA9] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Row 2: Single Reciter Dropdown (dark green & gold) */}
            <div className="relative">
              <select
                aria-label="اختيار القارئ"
                translate="no"
                value={normalizedReciter}
                onChange={(e) => onChangeReciter(e.target.value as ReciterId)}
                className="notranslate w-full h-8 appearance-none rounded-lg border border-[#B89348]/55 bg-[#0E3B2E] pr-3 pl-8 text-[11px] font-bold text-[#DFCFA9] outline-none transition hover:border-[#B89348] focus:border-[#E5C158] cursor-pointer"
              >
                {(Object.keys(RECITERS) as ReciterId[]).map((rId) => (
                  <option
                    key={rId}
                    value={rId}
                    className="bg-[#08271E] text-[#F7F2E7] font-semibold"
                  >
                    {RECITERS[rId].shortName}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#DFCFA9]"
              />
            </div>

            {/* Row 3: Ayah Range Selector (من آية .. إلى آية) across the surah */}
            <div
              className={`grid gap-1.5 ${
                surahsOnPage.length > 1 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {surahsOnPage.length > 1 && (
                <label className="flex items-center gap-1 bg-white/8 border border-white/12 rounded-lg px-2 h-7 text-[10.5px]">
                  <span className="text-[#DFCFA9] font-semibold whitespace-nowrap">سورة:</span>
                  <select
                    aria-label="اختيار السورة"
                    value={selectedSurahMeta.id}
                    onChange={(e) => setSelectedSurahId(Number(e.target.value))}
                    className="flex-1 min-w-0 bg-transparent text-[#F7F2E7] font-bold text-[10.5px] outline-none cursor-pointer"
                  >
                    {surahsOnPage.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#0E3B2E] text-[#F7F2E7]">
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-center gap-1 bg-white/8 border border-white/12 rounded-lg px-2 h-7 text-[10.5px]">
                <span className="text-[#DFCFA9] font-semibold whitespace-nowrap">من آية:</span>
                <select
                  aria-label="من آية"
                  value={safeStartAyah}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setStartAyah(nextStart);
                    if (safeEndAyah < nextStart) setEndAyah(nextStart);
                  }}
                  className="flex-1 min-w-0 bg-transparent text-[#F7F2E7] font-bold text-[10.5px] outline-none cursor-pointer tabular-nums"
                >
                  {ayahNumbersList.map((num) => (
                    <option
                      key={`from-${selectedSurahMeta.id}:${num}`}
                      value={num}
                      className="bg-[#0E3B2E] text-[#F7F2E7]"
                    >
                      {toArabicDigits(num)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1 bg-white/8 border border-white/12 rounded-lg px-2 h-7 text-[10.5px]">
                <span className="text-[#DFCFA9] font-semibold whitespace-nowrap">إلى آية:</span>
                <select
                  aria-label="إلى آية"
                  value={safeEndAyah}
                  onChange={(e) => {
                    const nextEnd = Number(e.target.value);
                    setEndAyah(Math.max(safeStartAyah, nextEnd));
                  }}
                  className="flex-1 min-w-0 bg-transparent text-[#F7F2E7] font-bold text-[10.5px] outline-none cursor-pointer tabular-nums"
                >
                  {ayahNumbersList.map((num) => (
                    <option
                      key={`to-${selectedSurahMeta.id}:${num}`}
                      value={num}
                      disabled={num < safeStartAyah}
                      className="bg-[#0E3B2E] text-[#F7F2E7] disabled:text-white/40"
                    >
                      {toArabicDigits(num)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Row 4: Range Play | Full Page | Full Surah | Resume */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPlayRange(selectedSurahMeta.id, safeStartAyah, safeEndAyah)}
                className="flex-1 h-7 rounded-lg bg-[#B89348] hover:bg-[#c8a153] text-[#08271E] text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] transition-all whitespace-nowrap px-2"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>تشغيل المقطع</span>
              </button>

              <button
                type="button"
                onClick={onPlayFullPage}
                className="h-7 px-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-[#F7F2E7] border border-[#B89348]/40 text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3 h-3 text-[#DFCFA9]" />
                <span>الصفحة</span>
              </button>

              <button
                type="button"
                onClick={() => onPlayFullSurah(selectedSurahMeta.id)}
                className="h-7 px-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-[#F7F2E7] border border-white/15 text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>السورة</span>
              </button>

              {canResumeCurrentPage && !ayahPlaying && (
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="h-7 px-2 rounded-lg bg-[#175943] text-[#DFCFA9] text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>استكمال</span>
                </button>
              )}
            </div>

            {/* Row 5: Inline Audio Progress Scrubber (only while Hadr/Surah stream is loaded) */}
            {audioScrubber && audioScrubber.totalSec > 0 && (
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[9.5px] text-[#DFCFA9] tabular-nums shrink-0 min-w-[32px] text-right">
                  {formatAudioTime(audioScrubber.currentSec)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, audioScrubber.totalSec)}
                  step={0.25}
                  value={Math.max(0, Math.min(audioScrubber.currentSec, audioScrubber.totalSec))}
                  onChange={(e) => audioScrubber.onSeek(Number(e.target.value))}
                  aria-label="شريط تقدم التلاوة"
                  className="flex-1 accent-[#B89348] cursor-pointer h-1"
                />
                <span className="text-[9.5px] text-[#F7F2E7]/75 tabular-nums shrink-0 min-w-[32px] text-left">
                  {formatAudioTime(audioScrubber.totalSec)}
                </span>
              </div>
            )}

            {/* Row 6: Prev Ayah | Play/Pause | Next Ayah | Stop + Speed */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onStepAyah(-1)}
                  aria-label="الآية السابقة"
                  title="الآية السابقة"
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-[#DFCFA9] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={ayahPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  title={ayahPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  className="w-8 h-7 rounded-full bg-[#B89348] hover:bg-[#c8a153] text-[#08271E] flex items-center justify-center cursor-pointer"
                >
                  {ayahLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : ayahPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current mr-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onStepAyah(1)}
                  aria-label="الآية التالية"
                  title="الآية التالية"
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-[#DFCFA9] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {canStopAudio && (
                  <button
                    type="button"
                    onClick={onStopAudio}
                    aria-label="إيقاف التلاوة"
                    title="إيقاف التلاوة"
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-white/10 hover:bg-red-500/75 text-[#F7F2E7] cursor-pointer transition-colors"
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-0.5 bg-white/10 rounded-full px-1 py-0.5">
                <button
                  type="button"
                  onClick={decreaseSpeed}
                  disabled={playbackRate <= PLAYBACK_SPEEDS[0]}
                  aria-label="إبطاء التلاوة"
                  className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                >
                  <Minus className="w-2.5 h-2.5" />
                </button>
                <span className="inline-flex items-center gap-0.5 px-1 text-[9.5px] font-bold text-[#DFCFA9] tabular-nums min-w-[34px] justify-center">
                  <Gauge className="w-2.5 h-2.5" />
                  {formatSpeedArabic(playbackRate)}
                </span>
                <button
                  type="button"
                  onClick={increaseSpeed}
                  disabled={playbackRate >= PLAYBACK_SPEEDS[PLAYBACK_SPEEDS.length - 1]}
                  aria-label="تسريع التلاوة"
                  className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>

            {/* Row 7: Repeat Scope (المقطع / آية / صفحة) + Repeat Count (١..١٠..∞) */}
            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/10 flex-wrap">
              <div className="flex items-center gap-1">
                <Repeat className="w-3 h-3 text-[#DFCFA9] shrink-0" />
                <div className="flex items-center bg-white/10 p-0.5 rounded-md">
                  {(
                    [
                      { id: 'range', label: 'المقطع' },
                      { id: 'ayah', label: 'آية' },
                      { id: 'page', label: 'صفحة' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeRepeatScope(opt.id)}
                      className={`px-1.5 h-5 rounded text-[9.5px] font-bold cursor-pointer whitespace-nowrap ${
                        repeatScope === opt.id
                          ? 'bg-[#B89348] text-[#08271E]'
                          : 'text-[#F7F2E7]/85 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-0.5" aria-label="عدد مرات التكرار">
                {REPEAT_COUNTS.map((opt) => {
                  const active = repeatCount === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => onChangeRepeatCount(opt.value)}
                      className={`min-w-[23px] h-5 px-1 rounded text-[9.5px] font-bold cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#B89348] text-[#08271E]'
                          : 'bg-white/10 text-[#F7F2E7] hover:bg-white/20'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Auto-Page-Turn Progress Hairline (scan mode only) */}
      {autoScrollEnabled && isScanMode && (
        <div className="h-[2px] w-full bg-[#08271E]/60 overflow-hidden">
          <div
            className="h-full bg-[#DFCFA9] transition-[width] duration-150"
            style={{ width: `${autoScrollProgress}%` }}
          />
        </div>
      )}

      {/* Slimmer Thin Interactive Mushaf Progress Scrubber Strip (RTL: right = page 1, left = page 604) */}
      <div className="relative bg-[#0A2F24]/95 border-t border-[#B89348]/35 px-3 py-0.5 flex items-center gap-2">
        <span className="text-[9.5px] font-bold text-[#DFCFA9] tabular-nums whitespace-nowrap shrink-0">
          {toArabicDigits(displayPage)}
        </span>
        <span
          aria-label={
            displayPage % 2 === 1 ? 'صفحة يمين في المصحف الورقي' : 'صفحة شمال في المصحف الورقي'
          }
          className="text-[9.5px] font-bold text-[#DFCFA9]/95 whitespace-nowrap shrink-0"
        >
          {displayPage % 2 === 1 ? 'صفحة يمين ◀' : '▶ صفحة شمال'}
        </span>

        <div className="relative flex-1 h-4 flex items-center">
          {/* Background Track */}
          <div className="absolute inset-x-0 h-[3px] rounded-full bg-white/20 overflow-hidden pointer-events-none">
            <div
              className="h-full bg-gradient-to-l from-[#B89348] to-[#DFCFA9] rounded-full mr-0"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Visual Draggable Thumb */}
          <div
            aria-hidden="true"
            className="absolute top-1/2 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full bg-[#DFCFA9] border-[1.5px] border-[#0E3B2E] shadow pointer-events-none transition-transform"
            style={{
              right: `${progressPct}%`,
              transform: `translate(50%, -50%) scale(${draggingPage !== null ? 1.25 : 1})`,
            }}
          />

          {/* Accessible Native RTL Range Slider */}
          <input
            type="range"
            min={1}
            max={604}
            value={displayPage}
            dir="rtl"
            aria-label="التنقل بين صفحات المصحف"
            onChange={(e) => setDraggingPage(Number(e.target.value))}
            onMouseUp={(e) => commitPage(Number((e.target as HTMLInputElement).value))}
            onTouchEnd={(e) => commitPage(Number((e.target as HTMLInputElement).value))}
            onKeyUp={(e) => commitPage(Number((e.target as HTMLInputElement).value))}
            onBlur={(e) => commitPage(Number((e.target as HTMLInputElement).value))}
            className="relative z-10 w-full h-4 opacity-0 cursor-pointer"
          />
        </div>

        <span className="text-[9.5px] font-semibold text-[#F7F2E7]/75 tabular-nums whitespace-nowrap shrink-0">
          ٦٠٤
        </span>
      </div>

      {/* Slimmer Main Wahy-Style Emerald Green Bottom Bar */}
      <nav
        aria-label="أدوات المصحف الشريف"
        className="relative bg-[#0E3B2E] text-[#F7F2E7] pb-[max(0.2rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.2)]"
      >
        <div className="max-w-xl mx-auto h-[46px] px-2 grid grid-cols-6 items-center relative">
          {/* 1. زر التشغيل الرئيسي — يفتح قائمة مشغل القرآن مباشرة */}
          <button
            type="button"
            onClick={onPlayButtonPress}
            aria-label={audioPanelOpen ? 'إغلاق مشغل القرآن' : 'فتح مشغل القرآن'}
            aria-expanded={audioPanelOpen}
            className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer transition-colors ${
              ayahPlaying || activeAyahKey || audioPanelOpen
                ? 'text-[#DFCFA9]'
                : 'text-[#F7F2E7]/90 hover:text-[#DFCFA9]'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                ayahPlaying
                  ? 'bg-[#B89348] text-[#08271E]'
                  : audioPanelOpen || activeAyahKey
                  ? 'bg-[#B89348]/25 text-[#DFCFA9] ring-1 ring-[#B89348]/60'
                  : ''
              }`}
            >
              {ayahLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : ayahPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current mr-0.5" />
              )}
            </div>
            <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
              تشغيل
            </span>
          </button>

          {/* 2. علامة مرجعية */}
          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label={isBookmarked ? 'إزالة العلامة' : 'علامة مرجعية'}
            className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer transition-colors ${
              isBookmarked ? 'text-[#DFCFA9]' : 'text-[#F7F2E7]/90 hover:text-[#DFCFA9]'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                isBookmarked ? 'bg-[#B89348]/22' : ''
              }`}
            >
              <BookmarkIcon className={`w-4 h-4 ${isBookmarked ? 'fill-current text-[#DFCFA9]' : ''}`} />
            </div>
            <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
              علامة
            </span>
          </button>

          {/* 3. زرار المصحف في النص */}
          <div className="flex flex-col items-center justify-end h-full pb-0.5 relative">
            <button
              type="button"
              onClick={onOpenMushafMenu}
              aria-label="فهرس المصحف وأوضاع القراءة"
              className="absolute -top-3 w-11 h-11 rounded-full bg-gradient-to-b from-[#175943] to-[#0E3B2E] border-2 border-[#B89348] shadow-[0_4px_12px_rgba(0,0,0,0.35)] flex items-center justify-center text-[#DFCFA9] active:scale-95 transition-transform cursor-pointer"
            >
              <BookOpen className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenMushafMenu}
              className="text-[9px] font-bold text-[#DFCFA9] leading-none whitespace-nowrap cursor-pointer"
            >
              المصحف
            </button>
          </div>

          {/* 4. التسميع بالصوت */}
          <button
            type="button"
            onClick={onToggleVoiceTasmee}
            aria-label={voiceTasmeeOpen ? 'إغلاق التسميع بالصوت' : 'فتح التسميع بالصوت'}
            aria-pressed={voiceTasmeeOpen}
            className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer transition-colors ${
              voiceTasmeeOpen ? 'text-[#DFCFA9]' : 'text-[#F7F2E7]/90 hover:text-[#DFCFA9]'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                voiceTasmeeOpen ? 'bg-[#B89348] text-[#08271E]' : ''
              }`}
            >
              <Mic className="w-4 h-4" />
            </div>
            <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
              صوت
            </span>
          </button>

          {/* 5. تسميع (إخفاء الآيات لاختبار الحفظ) */}
          <button
            type="button"
            onClick={onToggleTasmee}
            aria-label={tasmeeOpen || tasmeeHiddenCount > 0 ? 'إغلاق وضع التسميع وإظهار الآيات' : 'فتح وضع التسميع'}
            aria-pressed={tasmeeOpen || tasmeeHiddenCount > 0}
            className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer transition-colors ${
              tasmeeOpen || tasmeeHiddenCount > 0
                ? 'text-[#DFCFA9]'
                : 'text-[#F7F2E7]/90 hover:text-[#DFCFA9]'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                tasmeeOpen || tasmeeHiddenCount > 0
                  ? 'bg-[#B89348] text-[#08271E]'
                  : ''
              }`}
            >
              <EyeOff className="w-4 h-4" />
            </div>
            <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
              تسميع
            </span>
          </button>

          {/* 6. تمرير تلقائي */}
          <button
            type="button"
            onClick={onToggleAutoScroll}
            aria-label={autoScrollEnabled ? 'إيقاف التمرير التلقائي' : 'تشغيل التمرير التلقائي'}
            className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer transition-colors ${
              autoScrollEnabled ? 'text-[#DFCFA9]' : 'text-[#F7F2E7]/90 hover:text-[#DFCFA9]'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                autoScrollEnabled ? 'bg-[#B89348] text-[#08271E]' : ''
              }`}
            >
              <ChevronsDown className="w-4 h-4" />
            </div>
            <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
              تمرير
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};
