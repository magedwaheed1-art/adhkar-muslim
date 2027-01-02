import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark as BookmarkIcon,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  Search,
  Share2,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import juzsRaw from '../data/juzs.json';
import surahsRaw from '../data/surahs.json';
import { useAudioPlayer } from '../lib/audioContext';
import { MUSHAF_THEMES, MUSHAF_THEME_LIST } from '../lib/mushafTheme';
import {
  cacheAudioSurah,
  fetchHadrAyahTimings,
  fetchHadrRefDuration,
  fetchPageEdition,
  findActiveScaledAyah,
  getAudioMetadataDuration,
  getInstantSurahAudioSrc,
  getMushafPageUrl,
  getReciterAyahUrl,
  HadrReciterId,
  isAudioSurahCached,
  isFullSurahOnlyReciter,
  normalizeReciterId,
  RECITERS,
  resolveAyahPage,
  ScaledAyahTiming,
  scaleTimingsToHadr,
  searchQuranByKeyword,
  SearchMatchItem,
} from '../lib/quranApi';
import { shareIslamicText } from '../lib/share';
import {
  deleteAyahNoteItem,
  readStorage,
  saveAyahNoteItem,
  STORAGE_KEYS,
  toArabicDigits,
  toggleAyahBookmarkItem,
  toggleAyahHighlightKey,
  toggleBookmarkItem,
  writeStorage,
} from '../lib/storage';
import {
  arePageAyahsManuallyCached,
  downloadPageAyahsManual,
  getInstantHadrAudioSrc,
  getManualCachedAudioUrl,
} from '../lib/offlinePrefetch';
import {
  AyahRect,
  findPageForAyah,
  getPageAyahRects,
  getPageOrderedAyahRefs,
  loadMushafBounds,
  MUSHAF_IMG_HEIGHT,
  MUSHAF_IMG_WIDTH,
} from '../lib/mushafBounds';
import { fetchGharibForSurahs, parseGharibEntries } from '../lib/muyassarOffline';
import { parseTajweedText, TajweedRuleMeta } from '../lib/tajweed';
import { AppSettings, AyahBookmark, AyahNote, Bookmark, JuzInfo, QuranAyah, ReciterId, SurahInfo } from '../types';
import { MushafPlayScopeModal, PlayScopeType } from './MushafPlayScopeModal';
import {
  AutoScrollSpeed,
  MushafBottomBar,
  RepeatCount,
  RepeatScope,
} from './MushafBottomBar';
import { MushafDownloadButton } from './MushafDownloadButton';
import { MuyassarIndexTab, MuyassarMushafPage } from './MuyassarMushafPage';
import { TajweedMushafPage } from './TajweedMushafPage';
import { LiveVoiceRecitation } from './LiveVoiceRecitation';
import { SurahInfoModal } from './SurahInfoModal';

const surahs = surahsRaw as SurahInfo[];
const juzs = juzsRaw as JuzInfo[];

type MushafMode = 'scan' | 'tajweed' | 'tafsir' | 'muyassar';
const MUSHAF_MODE_STORAGE_KEY = 'majed_mushaf_mode_v1';
const MINOR_TAJWEED_CODES = new Set(['h', 'l', 's']);

interface AyahRef {
  surahNumber: number;
  numberInSurah: number;
}

interface HadrClipSegment {
  surahNumber: number;
  startAyah: number;
  endAyah: number;
}

interface ActiveHadrClip {
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  startSec: number;
  endSec: number;
  stopAtSec: number;
  durationSec: number;
  timings: ScaledAyahTiming[];
  remainingSegments: HadrClipSegment[];
  repeatsDone: number;
  repeatCount: RepeatCount;
  currentClipAyah: number;
  ayahRepsDone: number;
}

const PLAYBACK_RATE_STORAGE_KEY = 'majed_mushaf_playback_rate_v1';
const AUTO_SCROLL_PAGE_MS: Record<AutoScrollSpeed, number> = {
  slow: 45000,
  medium: 25000,
  fast: 12000,
};
const AUTO_SCROLL_PX_PER_SEC: Record<AutoScrollSpeed, number> = {
  slow: 22,
  medium: 42,
  fast: 75,
};

interface Props {
  page: number;
  onChangePage: (page: number) => void;
  settings: AppSettings;
  onUpdateSettings?: (next: AppSettings) => void;
  onBack?: () => void;
}

export const MushafView: React.FC<Props> = ({
  page,
  onChangePage,
  settings,
  onUpdateSettings,
  onBack,
}) => {
  const {
    mode: globalAudioMode,
    currentSurah: playingSurah,
    isPlaying: surahPlaying,
    isLoading: surahLoading,
    currentTime: surahCurrentTime,
    duration: surahDuration,
    error: surahError,
    playSurah,
    togglePlay: toggleSurahPlay,
    seek: seekSurah,
    setPlaybackRate: setSurahPlaybackRate,
    setReciter: setGlobalReciter,
    stopAndClose: stopSurahPlayer,
  } = useAudioPlayer();
  const [mode, setModeState] = useState<MushafMode>(() => {
    const saved = readStorage<string>(MUSHAF_MODE_STORAGE_KEY, 'scan');
    if (saved === 'tajweed' || saved === 'tafsir' || saved === 'muyassar' || saved === 'scan') {
      return saved;
    }
    return 'scan';
  });
  const setMode = useCallback((nextMode: MushafMode) => {
    setModeState(nextMode);
    writeStorage(MUSHAF_MODE_STORAGE_KEY, nextMode);
  }, []);
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [showBars, setShowBars] = useState(false);
  const [showIndex, setShowIndex] = useState(false);
  const [showAudioPanel, setShowAudioPanel] = useState(false);
  const [bookmarkToast, setBookmarkToast] = useState<string | null>(null);
  const [indexTab, setIndexTab] = useState<
    'surahs' | 'juzs' | 'search' | 'bookmarks' | 'jump' | 'appearance'
  >('surahs');
  const [searchQuery, setSearchQuery] = useState('');
  const [jumpInput, setJumpInput] = useState(String(page));

  // Real Quran keyword search (#9)
  const [ayahQuery, setAyahQuery] = useState('');
  const [ayahResults, setAyahResults] = useState<SearchMatchItem[]>([]);
  const [ayahSearching, setAyahSearching] = useState(false);
  const [ayahSearchError, setAyahSearchError] = useState<string | null>(null);
  const [hasSearchedAyah, setHasSearchedAyah] = useState(false);
  const [resolvingKey, setResolvingKey] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() =>
    readStorage<Bookmark[]>(STORAGE_KEYS.bookmarks, [])
  );
  const [ayahBookmarks, setAyahBookmarks] = useState<AyahBookmark[]>(() =>
    readStorage<AyahBookmark[]>(STORAGE_KEYS.ayahBookmarks, [])
  );
  const [highlightedAyahs, setHighlightedAyahs] = useState<Set<string>>(
    () => new Set(readStorage<string[]>(STORAGE_KEYS.ayahHighlights, []))
  );
  const [ayahNotes, setAyahNotes] = useState<Record<string, AyahNote>>(() =>
    readStorage<Record<string, AyahNote>>(STORAGE_KEYS.ayahNotes, {})
  );
  const [showEnglishTranslation, setShowEnglishTranslation] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.mushafEnglishTranslation, false)
  );
  // Lazy-loaded text data for Tajweed / Tafsir / Muyassar modes
  const [tajweedAyahs, setTajweedAyahs] = useState<QuranAyah[]>([]);
  const [uthmaniAyahs, setUthmaniAyahs] = useState<QuranAyah[]>([]);
  const [tafsirAyahs, setTafsirAyahs] = useState<QuranAyah[]>([]);
  const [jalalaynAyahs, setJalalaynAyahs] = useState<QuranAyah[]>([]);
  const [muyassarGharibMap, setMuyassarGharibMap] = useState<Map<string, string>>(new Map());
  const [dataReloadTick, setDataReloadTick] = useState(0);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [showMinorTajweed, setShowMinorTajweed] = useState(false);
  const [selectedRule, setSelectedRule] = useState<{ rule: TajweedRuleMeta; snippet: string } | null>(null);
  const [inspectedAyahRef, setInspectedAyahRef] = useState<AyahRef | null>(null);
  const [rulingsAyah, setRulingsAyah] = useState<AyahRef | null>(null);
  const [rulingsLoading, setRulingsLoading] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'tafsir' | 'tajweed'>('tafsir');
  const [hiddenScanAyahs, setHiddenScanAyahs] = useState<Set<string>>(new Set());
  const [showTasmeePanel, setShowTasmeePanel] = useState(false);
  const [tasmeeFromKey, setTasmeeFromKey] = useState('');
  const [tasmeeToKey, setTasmeeToKey] = useState('');
  const [tasmeeMaskActive, setTasmeeMaskActive] = useState(false);
  const [showVoiceTasmee, setShowVoiceTasmee] = useState(false);
  const [voiceTasmeeStartKey, setVoiceTasmeeStartKey] = useState('');
  const [showSurahInfo, setShowSurahInfo] = useState(false);
  const surahLongPressTimerRef = useRef<number | null>(null);
  const surahLongPressTriggeredRef = useRef(false);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState<string | null>(null);
  const [inspectorNotice, setInspectorNotice] = useState<string | null>(null);
  const pendingSelectAyahKeyRef = useRef<string | null>(null);
  const inspectorAttemptedPageRef = useRef<number | null>(null);

  // Offline Madinah 1405H PNG ayah bounding boxes for highlight & hidden-ayah reveal
  const [boundsLoaded, setBoundsLoaded] = useState(false);
  const [selectedAyahRefs, setSelectedAyahRefs] = useState<AyahRef[]>([]);
  const [showPlayScopeModal, setShowPlayScopeModal] = useState(false);

  const selectedAyahKeysSet = useMemo(
    () => new Set(selectedAyahRefs.map((a) => `${a.surahNumber}:${a.numberInSurah}`)),
    [selectedAyahRefs]
  );

  const buildHadrSegmentsFromRefs = (refs: AyahRef[]): HadrClipSegment[] => {
    const bySurah = new Map<number, number[]>();
    refs.forEach((r) => {
      const list = bySurah.get(r.surahNumber) || [];
      list.push(r.numberInSurah);
      bySurah.set(r.surahNumber, list);
    });
    return Array.from(bySurah.entries())
      .sort(([a], [b]) => a - b)
      .map(([surahNumber, ayahs]) => ({
        surahNumber,
        startAyah: Math.min(...ayahs),
        endAyah: Math.max(...ayahs),
      }));
  };

  const buildHadrSegmentsFromQueue = (list: AyahRef[]): HadrClipSegment[] => {
    const segments: HadrClipSegment[] = [];
    for (const item of list) {
      const last = segments[segments.length - 1];
      if (last && last.surahNumber === item.surahNumber && item.numberInSurah >= last.endAyah) {
        last.endAyah = item.numberInSurah;
      } else {
        segments.push({
          surahNumber: item.surahNumber,
          startAyah: item.numberInSurah,
          endAyah: item.numberInSurah,
        });
      }
    }
    return segments;
  };

  const handleSelectionPlayClick = async () => {
    if (selectedAyahRefs.length === 1) {
      setShowPlayScopeModal(true);
      return;
    }
    if (selectedAyahRefs.length >= 2) {
      if (isFullSurahOnlyReciter(reciterRef.current)) {
        const segments = buildHadrSegmentsFromRefs(selectedAyahRefs);
        if (segments.length) {
          void playYasserHadrSegments(segments);
          setSelectedAyahRefs([]);
        }
        return;
      }
      const queue = await resolveCurrentQueue();
      if (!queue.length) return;
      const indices = selectedAyahRefs
        .map((ref) =>
          queue.findIndex(
            (q) => q.surahNumber === ref.surahNumber && q.numberInSurah === ref.numberInSurah
          )
        )
        .filter((idx) => idx !== -1)
        .sort((a, b) => a - b);
      const segs = buildHadrSegmentsFromRefs(selectedAyahRefs);
      if (segs.length >= 1) {
        const first = segs[0];
        handlePlayRange(first.surahNumber, first.startAyah, first.endAyah);
        setSelectedAyahRefs([]);
      }
    }
  };

  const handleScopeSelect = async (
    scope: PlayScopeType,
    customStart?: number,
    customEnd?: number,
    repeat?: number
  ) => {
    setShowPlayScopeModal(false);
    const targetRef = selectedAyahRefs[0];
    if (!targetRef) return;

    if (repeat) {
      handleChangeRepeatCount(repeat as any);
    }

    if (scope === 'tafsir') {
      setRulingsAyah(null);
      setInspectorTab('tafsir');
      setInspectedAyahRef(targetRef);
      setSelectedAyahRefs([]);
      return;
    }
    if (scope === 'tajweed') {
      setRulingsAyah(targetRef);
      setSelectedAyahRefs([]);
      return;
    }
    if (scope === 'hide') {
      const key = `${targetRef.surahNumber}:${targetRef.numberInSurah}`;
      setHiddenScanAyahs((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      setSelectedAyahRefs([]);
      return;
    }

    if (isFullSurahOnlyReciter(reciterRef.current)) {
      const sMeta = surahs.find((s) => s.id === targetRef.surahNumber) || currentSurahInfo;
      const activeRepeat = (repeat ?? repeatCountRef.current) as RepeatCount;
      if (scope === 'ayah') {
        void playYasserHadrSegments(
          [
            {
              surahNumber: targetRef.surahNumber,
              startAyah: targetRef.numberInSurah,
              endAyah: targetRef.numberInSurah,
            },
          ],
          activeRepeat
        );
      } else if (scope === 'page') {
        const queue = await resolveCurrentQueue();
        const segs = buildHadrSegmentsFromQueue(queue);
        if (segs.length) void playYasserHadrSegments(segs, activeRepeat);
      } else if (scope === 'surah') {
        startFullSurahPlayback(targetRef.surahNumber);
      } else if (scope === 'surah_from_here' || scope === 'juz' || scope === 'hizb') {
        void playYasserHadrSegments(
          [
            {
              surahNumber: targetRef.surahNumber,
              startAyah: targetRef.numberInSurah,
              endAyah: sMeta.ayahs,
            },
          ],
          activeRepeat
        );
      } else if (scope === 'full_from_here') {
        const segs: HadrClipSegment[] = [
          {
            surahNumber: targetRef.surahNumber,
            startAyah: targetRef.numberInSurah,
            endAyah: sMeta.ayahs,
          },
        ];
        for (let id = targetRef.surahNumber + 1; id <= 114; id++) {
          const nextS = surahs.find((x) => x.id === id);
          if (nextS) segs.push({ surahNumber: id, startAyah: 1, endAyah: nextS.ayahs });
        }
        void playYasserHadrSegments(segs, activeRepeat);
      } else if (scope === 'custom' && customStart !== undefined && customEnd !== undefined) {
        const lo = Math.max(1, Math.min(customStart, customEnd));
        const hi = Math.min(sMeta.ayahs, Math.max(customStart, customEnd));
        void playYasserHadrSegments(
          [{ surahNumber: targetRef.surahNumber, startAyah: lo, endAyah: hi }],
          activeRepeat
        );
      }
      setSelectedAyahRefs([]);
      return;
    }

    const queue = await resolveCurrentQueue();
    const targetIdx = queue.findIndex(
      (q) => q.surahNumber === targetRef.surahNumber && q.numberInSurah === targetRef.numberInSurah
    );

    const surahMeta = surahs.find((s) => s.id === targetRef.surahNumber) || currentSurahInfo;

    if (scope === 'ayah') {
      playSingleAyahOnly(targetRef);
    } else if (scope === 'page') {
      handlePlayFullPage();
    } else if (scope === 'surah') {
      handlePlayRange(targetRef.surahNumber, 1, surahMeta.ayahs);
    } else if (scope === 'surah_from_here' || scope === 'juz' || scope === 'hizb' || scope === 'full_from_here') {
      handlePlayRange(targetRef.surahNumber, targetRef.numberInSurah, surahMeta.ayahs);
    } else if (scope === 'custom' && customStart !== undefined && customEnd !== undefined) {
      handlePlayRange(targetRef.surahNumber, customStart, customEnd);
    }
    setSelectedAyahRefs([]);
  };

  // Ayah-by-ayah audio playback + reciter choice + manual offline download + repeat + speed
  const [pageAyahsMeta, setPageAyahsMeta] = useState<QuranAyah[]>([]);
  const [activeAyahKey, setActiveAyahKey] = useState<string | null>(null);
  const [ayahPlaying, setAyahPlaying] = useState(false);
  const [ayahLoading, setAyahLoading] = useState(false);
  const [ayahError, setAyahError] = useState<string | null>(null);
  const [repeatScope, setRepeatScope] = useState<RepeatScope>('ayah');
  const [repeatCount, setRepeatCount] = useState<RepeatCount>(1);
  const [currentRep, setCurrentRep] = useState(1);
  const [playbackRate, setPlaybackRateState] = useState<number>(() => {
    const saved = Number(readStorage<number>(PLAYBACK_RATE_STORAGE_KEY, 1));
    return Number.isFinite(saved) && saved >= 0.75 && saved <= 2 ? saved : 1;
  });

  // Manual page audio download state (#62)
  const [pageAudioCached, setPageAudioCached] = useState(false);
  const [downloadingPageAudio, setDownloadingPageAudio] = useState(false);
  const [pageDownloadPct, setPageDownloadPct] = useState(0);

  // Auto-scroll / Auto-page-turn
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(false);
  const [verticalRange, setVerticalRange] = useState<{ start: number; end: number }>(() => ({
    start: Math.max(1, page),
    end: Math.min(604, page + 4),
  }));
  const verticalScrollRef = useRef<HTMLDivElement | null>(null);
  const isVerticalSyncRef = useRef(false);
  const verticalPageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<AutoScrollSpeed>('medium');
  const [autoScrollProgress, setAutoScrollProgress] = useState(0);
  const userTouchingRef = useRef(false);

  const reciter: ReciterId = normalizeReciterId(settings.reciter);
  const reciterRef = useRef<ReciterId>(reciter);
  reciterRef.current = reciter;
  const isFullSurahReciter = isFullSurahOnlyReciter(reciter);

  const ayahAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeHadrClipRef = useRef<ActiveHadrClip | null>(null);
  const hadrClipReqIdRef = useRef(0);
  const [hadrClipDisplay, setHadrClipDisplay] = useState<{
    surahNumber: number;
    surahName: string;
    startAyah: number;
    endAyah: number;
    startSec: number;
    stopAtSec: number;
    currentTimeSec: number;
  } | null>(null);

  const stopYasserHadrClip = useCallback(() => {
    hadrClipReqIdRef.current += 1;
    activeHadrClipRef.current = null;
    if (ayahAudioRef.current) {
      ayahAudioRef.current.pause();
    }
    setHadrClipDisplay(null);
    setActiveAyahKey(null);
    setAyahPlaying(false);
    setAyahLoading(false);
  }, []);

  const playYasserHadrSegments = useCallback(
    async (
      segments: HadrClipSegment[],
      customRepeatCount?: RepeatCount,
      repeatsDone = 0
    ) => {
      const head = segments[0];
      if (!head) return;
      const tail = segments.slice(1);
      const reqId = ++hadrClipReqIdRef.current;

      stopSurahPlayer();
      if (!ayahAudioRef.current) {
        ayahAudioRef.current = new Audio();
      }
      const audio = ayahAudioRef.current;
      audio.pause();

      const surahMeta = surahs.find((s) => s.id === head.surahNumber) || surahs[0];
      const startAyah = Math.max(1, Math.min(head.startAyah, head.endAyah));
      const endAyah = Math.min(surahMeta.ayahs, Math.max(head.startAyah, head.endAyah));
      const repeatLimit = customRepeatCount ?? repeatCountRef.current;

      const startPage = findPageForAyah(head.surahNumber, startAyah);
      if (startPage !== null && startPage !== pageRef.current) {
        onChangePageRef.current(startPage);
      }

      setActiveRangeLabel(
        startAyah === endAyah
          ? `${surahMeta.name} · آية ${toArabicDigits(startAyah)}`
          : `${surahMeta.name} · ${toArabicDigits(startAyah)} ← ${toArabicDigits(endAyah)}`
      );
      setCurrentRep(repeatsDone + 1);
      setHadrClipDisplay({
        surahNumber: head.surahNumber,
        surahName: surahMeta.name,
        startAyah,
        endAyah,
        startSec: 0,
        stopAtSec: 0,
        currentTimeSec: 0,
      });
      setActiveAyahKey(`${head.surahNumber}:${startAyah}`);
      setAyahError(null);
      setAyahLoading(true);
      setAyahPlaying(false);

      const activeHadrRec: HadrReciterId = 'yasser-salama';
      const hadrUrl = getInstantSurahAudioSrc(head.surahNumber, activeHadrRec);

      const loadHadrDuration = async (): Promise<number> => {
        const sameSrc =
          audio.src === hadrUrl &&
          audio.readyState >= 1 &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0;
        if (sameSrc) return audio.duration;

        return new Promise<number>((resolve, reject) => {
          let done = false;
          const cleanup = () => {
            window.clearTimeout(timer);
            audio.removeEventListener('loadedmetadata', onMeta);
            audio.removeEventListener('error', onErr);
          };
          const onMeta = () => {
            if (done) return;
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
              done = true;
              cleanup();
              resolve(audio.duration);
            }
          };
          const onErr = () => {
            if (done) return;
            done = true;
            cleanup();
            reject(new Error('تعذر تحميل ملف الحدر السريع للسورة.'));
          };
          const timer = window.setTimeout(() => {
            if (done) return;
            done = true;
            cleanup();
            reject(new Error('انتهى وقت تحميل ملف الحدر السريع.'));
          }, 15000);

          audio.addEventListener('loadedmetadata', onMeta);
          audio.addEventListener('error', onErr);
          audio.preload = 'auto';
          audio.src = hadrUrl;
          audio.load();
        });
      };

      const isAborted = () => hadrClipReqIdRef.current !== reqId;

      try {
        // Load ayah timings, reference duration, and true fast Hadr duration in parallel for active Hadr reciter
        const rawTimingsPromise = fetchHadrAyahTimings(activeHadrRec, head.surahNumber);
        const refDurPromise = rawTimingsPromise.then((raw) => {
          const fallbackEndMs = raw[raw.length - 1]?.endMs;
          return fetchHadrRefDuration(activeHadrRec, head.surahNumber, fallbackEndMs);
        });
        const [rawTimings, refDurationSec, hadrDurationSec] = await Promise.all([
          rawTimingsPromise,
          refDurPromise,
          loadHadrDuration(),
        ]);

        if (isAborted()) return;

        // Scale timings by (fastHadrDuration / murattalRefDuration)
        const { ayahs: scaledTimings } = scaleTimingsToHadr(
          rawTimings,
          hadrDurationSec,
          refDurationSec
        );
        const firstTiming =
          scaledTimings.find((t) => t.ayah >= startAyah) || scaledTimings[0];
        const lastTiming =
          [...scaledTimings].reverse().find((t) => t.ayah <= endAyah) ||
          scaledTimings[scaledTimings.length - 1];

        const clipStartSec = Math.max(0, firstTiming.startSec);
        const clipEndSec = Math.min(hadrDurationSec, lastTiming.endSec);
        const stopAtSec = Math.min(hadrDurationSec, clipEndSec + 0.35);

        const clipState: ActiveHadrClip = {
          surahNumber: head.surahNumber,
          surahName: surahMeta.name,
          startAyah,
          endAyah,
          startSec: clipStartSec,
          endSec: clipEndSec,
          stopAtSec,
          durationSec: hadrDurationSec,
          timings: scaledTimings,
          remainingSegments: tail,
          repeatsDone,
          repeatCount: repeatLimit,
          currentClipAyah: startAyah,
          ayahRepsDone: 0,
        };
        activeHadrClipRef.current = clipState;

        setHadrClipDisplay({
          surahNumber: head.surahNumber,
          surahName: surahMeta.name,
          startAyah,
          endAyah,
          startSec: clipStartSec,
          stopAtSec,
          currentTimeSec: clipStartSec,
        });

        // Seek to scaled start time of first selected ayah BEFORE calling play()
        if (Math.abs(audio.currentTime - clipStartSec) > 0.05) {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              window.clearTimeout(seekTimer);
              audio.removeEventListener('seeked', finish);
              resolve();
            };
            const seekTimer = window.setTimeout(finish, 1800);
            audio.addEventListener('seeked', finish);
            audio.currentTime = clipStartSec;
          });
        }

        if (isAborted()) return;

        audio.playbackRate = playbackRateRef.current;
        await audio.play();
        if (isAborted()) {
          audio.pause();
          return;
        }
        setAyahPlaying(true);
        setActiveAyahKey(`${head.surahNumber}:${startAyah}`);
        try {
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            navigator.mediaSession.metadata = new MediaMetadata({
              title:
                startAyah === endAyah
                  ? `${surahMeta.name} · آية ${startAyah}`
                  : `${surahMeta.name} · الآيات ${startAyah}-${endAyah}`,
              artist: RECITERS[activeHadrRec].name,
              album: `أذكار للمسلم · ${RECITERS[activeHadrRec].style}`,
            });
            navigator.mediaSession.playbackState = 'playing';
            navigator.mediaSession.setActionHandler('play', () => {
              audio.play().catch(() => {});
            });
            navigator.mediaSession.setActionHandler('pause', () => {
              audio.pause();
            });
          }
        } catch {
          // ignore unsupported MediaSession
        }
      } catch (err) {
        if (isAborted()) return;
        activeHadrClipRef.current = null;
        setHadrClipDisplay(null);
        setActiveAyahKey(null);
        setAyahPlaying(false);
        setAyahError(
          err instanceof Error
            ? err.message
            : `تعذر تشغيل الآيات المحددة بصوت ${RECITERS[activeHadrRec].name}.`
        );
      } finally {
        if (hadrClipReqIdRef.current === reqId) {
          setAyahLoading(false);
        }
      }
    },
    [stopSurahPlayer]
  );

  const startFullSurahPlayback = useCallback(
    (surahNumber: number) => {
      stopYasserHadrClip();
      singleAyahOnlyRef.current = false;
      activeRangeRef.current = null;
      setActiveRangeLabel(null);
      playSurah(surahNumber, reciterRef.current);
    },
    [playSurah, stopYasserHadrClip]
  );
  const repeatScopeRef = useRef<RepeatScope>(repeatScope);
  repeatScopeRef.current = repeatScope;
  const repeatCountRef = useRef<RepeatCount>(repeatCount);
  repeatCountRef.current = repeatCount;
  const playbackRateRef = useRef<number>(playbackRate);
  playbackRateRef.current = playbackRate;
  const completedRepsRef = useRef(0);
  const activeAyahIdxRef = useRef(-1);
  const activeAyahPageRef = useRef<number | null>(null);
  const activeQueueRef = useRef<AyahRef[]>([]);
  const activeRangeRef = useRef<{
    startIdx: number;
    endIdx: number;
    page: number;
    crossPage?: boolean;
    queue?: AyahRef[];
  } | null>(null);
  const [activeRangeLabel, setActiveRangeLabel] = useState<string | null>(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const onChangePageRef = useRef(onChangePage);
  onChangePageRef.current = onChangePage;
  const playYasserHadrSegmentsRef = useRef(playYasserHadrSegments);
  playYasserHadrSegmentsRef.current = playYasserHadrSegments;
  const autoPlayTargetRef = useRef<'first' | 'last' | null>(null);
  const singleAyahOnlyRef = useRef(false);

  const scanWrapperRef = useRef<HTMLDivElement | null>(null);
  const indexScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeSurahBtnRef = useRef<HTMLButtonElement | null>(null);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchMovedRef = useRef(false);
  const scanLongPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const pendingScanLongPressHitRef = useRef<AyahRef | null>(null);
  const mouseDownPointRef = useRef<{ x: number; y: number } | null>(null);
  const [pressingScanAyahKey, setPressingScanAyahKey] = useState<string | null>(null);

  const currentSurahInfo = useMemo(() => {
    const startingSurah = surahs.find((s) => s.startPage === page);
    if (startingSurah) return startingSurah;
    return surahs.find((s) => page >= s.startPage && page <= s.endPage) || surahs[0];
  }, [page]);

  const currentJuzInfo = useMemo(() => {
    let found = juzs[0];
    for (const j of juzs) {
      if (j.page <= page) found = j;
      else break;
    }
    return found;
  }, [page]);

  // Auto-scroll surah list directly to the currently open surah whenever the index opens on the Surahs tab
  useEffect(() => {
    if (!showIndex || indexTab !== 'surahs' || searchQuery.trim() !== '') return;
    const rafId = window.requestAnimationFrame(() => {
      const container = indexScrollContainerRef.current;
      const target = activeSurahBtnRef.current;
      if (!container || !target) return;
      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const nextTop =
        container.scrollTop + (tRect.top - cRect.top) - (cRect.height / 2 - tRect.height / 2);
      container.scrollTop = Math.max(0, nextTop);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [showIndex, indexTab, currentSurahInfo.id, searchQuery]);

  const isBookmarked = bookmarks.some((b) => b.page === page);

  // Load offline Madinah 1405H PNG ayah bounding boxes once
  useEffect(() => {
    let active = true;
    loadMushafBounds()
      .then(() => {
        if (active) setBoundsLoaded(true);
      })
      .catch(() => {
        // non-fatal; will fall back to API metadata
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setJumpInput(String(page));
    setImgLoading(true);
    setImgError(false);
    setSelectedRule(null);
    setInspectedAyahRef(null);
    setRulingsAyah(null);
    setInspectorTab('tafsir');
    inspectorAttemptedPageRef.current = null;
    setInspectorError(null);
    setInspectorNotice(null);
    setAutoScrollProgress(0);
    if (activeRangeRef.current && !activeRangeRef.current.crossPage && activeRangeRef.current.page !== page) {
      activeRangeRef.current = null;
      setActiveRangeLabel(null);
    }

    // Preload adjacent Madinah 1405H pages for seamless turning
    if (page < 604) {
      const nextImg = new Image();
      nextImg.src = getMushafPageUrl(page + 1, settings.mushafQuality);
    }
    if (page > 1) {
      const prevImg = new Image();
      prevImg.src = getMushafPageUrl(page - 1, settings.mushafQuality);
    }
  }, [page, settings.mushafQuality]);

  useEffect(() => {
    if (mode === 'scan') return;
    let active = true;
    setDataLoading(true);
    setDataError(null);

    const load = async () => {
      try {
        if (mode === 'tajweed') {
          const data = await fetchPageEdition(page, 'quran-tajweed');
          if (active) setTajweedAyahs(data);
        } else if (mode === 'tafsir') {
          const [uth, taf, jal] = await Promise.all([
            fetchPageEdition(page, 'quran-uthmani'),
            fetchPageEdition(page, 'ar.muyassar'),
            fetchPageEdition(page, 'ar.jalalayn').catch(() => [] as QuranAyah[]),
          ]);
          if (active) {
            setUthmaniAyahs(uth);
            setTafsirAyahs(taf);
            setJalalaynAyahs(jal);
          }
        } else if (mode === 'muyassar') {
          const [uth, taf] = await Promise.all([
            fetchPageEdition(page, 'quran-uthmani'),
            fetchPageEdition(page, 'ar.muyassar').catch(() => [] as QuranAyah[]),
          ]);
          const surahNums = Array.from(new Set(uth.map((a) => a.surah.number)));
          const gharib = await fetchGharibForSurahs(surahNums).catch(() => new Map<string, string>());
          if (active) {
            setUthmaniAyahs(uth);
            setTafsirAyahs(taf);
            setMuyassarGharibMap(gharib);
          }
        }
      } catch (err) {
        if (active) setDataError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الصفحة');
      } finally {
        if (active) setDataLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [page, mode, dataReloadTick]);

  // If jumped here from an Ayah bookmark or search match, highlight and open its inspector once page ayahs load
  useEffect(() => {
    const pendingKey = pendingSelectAyahKeyRef.current;
    if (!pendingKey) return;
    if (mode !== 'tajweed' && mode !== 'muyassar' && mode !== 'scan') return;
    const pool =
      mode === 'tajweed'
        ? tajweedAyahs
        : uthmaniAyahs[0]?.page === page
        ? uthmaniAyahs
        : pageAyahsMeta;
    if (pool.length === 0 || pool[0]?.page !== page) return;
    const found = pool.find(
      (a) => `${a.surah.number}:${a.numberInSurah}` === pendingKey
    );
    pendingSelectAyahKeyRef.current = null;
    if (found) {
      setInspectorTab('tafsir');
      setInspectedAyahRef({ surahNumber: found.surah.number, numberInSurah: found.numberInSurah });
      setShowBars(true);
    }
  }, [mode, page, tajweedAyahs, uthmaniAyahs, pageAyahsMeta]);

  // Lazy-load Al-Muyassar + Al-Jalalayn + Gharib word meanings when the Ayah Inspector drawer is opened
  useEffect(() => {
    if (!inspectedAyahRef) return;
    const ayahKey = `${inspectedAyahRef.surahNumber}:${inspectedAyahRef.numberInSurah}`;
    const hasTafsirForPage = tafsirAyahs.length > 0 && tafsirAyahs[0]?.page === page;
    const hasJalalaynForPage = jalalaynAyahs.length > 0 && jalalaynAyahs[0]?.page === page;
    const hasUthmaniForPage = uthmaniAyahs.length > 0 && uthmaniAyahs[0]?.page === page;
    const hasGharib = muyassarGharibMap.has(ayahKey);

    if (
      hasTafsirForPage &&
      hasUthmaniForPage &&
      (hasJalalaynForPage || inspectorAttemptedPageRef.current === page) &&
      hasGharib
    ) {
      return;
    }

    if (inspectorAttemptedPageRef.current === page && hasTafsirForPage && hasUthmaniForPage) {
      return;
    }

    inspectorAttemptedPageRef.current = page;
    let active = true;
    const needMain = !hasUthmaniForPage || !hasTafsirForPage;
    if (needMain) {
      setInspectorLoading(true);
      setInspectorError(null);
    }

    Promise.all([
      hasUthmaniForPage ? Promise.resolve(uthmaniAyahs) : fetchPageEdition(page, 'quran-uthmani'),
      hasTafsirForPage ? Promise.resolve(tafsirAyahs) : fetchPageEdition(page, 'ar.muyassar'),
      hasJalalaynForPage
        ? Promise.resolve(jalalaynAyahs)
        : fetchPageEdition(page, 'ar.jalalayn').catch(() => [] as QuranAyah[]),
      hasGharib
        ? Promise.resolve(null)
        : fetchGharibForSurahs([inspectedAyahRef.surahNumber]).catch(() => null),
    ])
      .then(([uth, taf, jal, gharib]) => {
        if (!active) return;
        setUthmaniAyahs(uth);
        setTafsirAyahs(taf);
        setJalalaynAyahs(jal);
        if (gharib && gharib.size > 0) {
          setMuyassarGharibMap((prev) => {
            const next = new Map(prev);
            gharib.forEach((v, k) => next.set(k, v));
            return next;
          });
        }
      })
      .catch(() => {
        if (active && needMain) {
          setInspectorError('تعذر تحميل التفسير ومعاني الكلمات. تأكد من الاتصال بالإنترنت.');
        }
      })
      .finally(() => {
        if (active && needMain) setInspectorLoading(false);
      });
    return () => {
      active = false;
    };
  }, [inspectedAyahRef, page, tafsirAyahs, jalalaynAyahs, uthmaniAyahs, muyassarGharibMap]);

  // Lazy-load Tajweed markup when Long-Press -> "التجويد" modal OR Ayah Inspector Tajweed tab is opened
  useEffect(() => {
    const needsTajweed = Boolean(rulingsAyah) || (Boolean(inspectedAyahRef) && inspectorTab === 'tajweed');
    if (!needsTajweed) return;
    const hasTajweedForPage = tajweedAyahs.length > 0 && tajweedAyahs[0]?.page === page;
    if (hasTajweedForPage) return;

    let active = true;
    setRulingsLoading(true);
    fetchPageEdition(page, 'quran-tajweed')
      .then((data) => {
        if (active) setTajweedAyahs(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRulingsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rulingsAyah, inspectedAyahRef, inspectorTab, page, tajweedAyahs]);

  // Fetch page ayah text metadata (NO automatic audio caching #62)
  useEffect(() => {
    let active = true;
    fetchPageEdition(page, 'quran-uthmani')
      .then((data) => {
        if (!active) return;
        setPageAyahsMeta(data);
        setUthmaniAyahs((prev) => (prev.length && prev[0]?.page === page ? prev : data));
      })
      .catch(() => {
        if (active) setPageAyahsMeta([]);
      });
    return () => {
      active = false;
    };
  }, [page]);

  // Build audio queue for current page (uses local offline bounds immediately, or API meta)
  const pageAyahRects = useMemo<AyahRect[]>(
    () => (boundsLoaded ? getPageAyahRects(page) : []),
    [boundsLoaded, page]
  );

  const currentPageQueue = useMemo<AyahRef[]>(() => {
    if (boundsLoaded) {
      const fromBounds = getPageOrderedAyahRefs(page);
      if (fromBounds.length > 0) return fromBounds;
    }
    if (pageAyahsMeta.length > 0 && pageAyahsMeta[0]?.page === page) {
      return pageAyahsMeta.map((a) => ({
        surahNumber: a.surah.number,
        numberInSurah: a.numberInSurah,
      }));
    }
    return [];
  }, [boundsLoaded, page, pageAyahsMeta]);
  activeQueueRef.current = currentPageQueue;
  const voiceTasmeeAyahs = useMemo(
    () => (pageAyahsMeta[0]?.page === page ? pageAyahsMeta : []),
    [page, pageAyahsMeta]
  );

  // Keep Tasmee From/To defaults synced strictly to the current page's ayahs
  useEffect(() => {
    if (!currentPageQueue.length) {
      setTasmeeFromKey('');
      setTasmeeToKey('');
      return;
    }
    const firstKey = `${currentPageQueue[0].surahNumber}:${currentPageQueue[0].numberInSurah}`;
    const lastKey = `${currentPageQueue[currentPageQueue.length - 1].surahNumber}:${
      currentPageQueue[currentPageQueue.length - 1].numberInSurah
    }`;
    setTasmeeFromKey(firstKey);
    setTasmeeToKey(lastKey);
  }, [page, currentPageQueue]);

  const applyTasmeeMask = useCallback(
    (fromKeyOverride?: string, toKeyOverride?: string) => {
      if (!currentPageQueue.length) return;
      const keys = currentPageQueue.map((a) => `${a.surahNumber}:${a.numberInSurah}`);
      const targetFrom = fromKeyOverride ?? tasmeeFromKey;
      const targetTo = toKeyOverride ?? tasmeeToKey;
      const rawFromIdx = keys.indexOf(targetFrom);
      const rawToIdx = keys.indexOf(targetTo);
      const fromIdx = rawFromIdx >= 0 ? rawFromIdx : 0;
      const toIdx = rawToIdx >= 0 ? Math.max(fromIdx, rawToIdx) : keys.length - 1;
      const nextRange = keys.slice(fromIdx, toIdx + 1);
      setHiddenScanAyahs((prev) => {
        const next = new Set(prev);
        keys.forEach((k) => next.delete(k));
        nextRange.forEach((k) => next.add(k));
        return next;
      });
      setTasmeeMaskActive(true);
    },
    [currentPageQueue, tasmeeFromKey, tasmeeToKey]
  );

  const revealAllTasmeeAyahs = useCallback(() => {
    setHiddenScanAyahs(new Set());
    setTasmeeMaskActive(false);
  }, []);

  const closeTasmeeAndReveal = useCallback(() => {
    setShowTasmeePanel(false);
    setHiddenScanAyahs(new Set());
    setTasmeeMaskActive(false);
  }, []);

  const handleToggleTasmee = useCallback(() => {
    if (showTasmeePanel || hiddenScanAyahs.size > 0) {
      closeTasmeeAndReveal();
      return;
    }
    setShowAudioPanel(false);
    if (currentPageQueue.length > 0) {
      const firstKey = `${currentPageQueue[0].surahNumber}:${currentPageQueue[0].numberInSurah}`;
      const lastKey = `${currentPageQueue[currentPageQueue.length - 1].surahNumber}:${
        currentPageQueue[currentPageQueue.length - 1].numberInSurah
      }`;
      setTasmeeFromKey(firstKey);
      setTasmeeToKey(lastKey);
    }
    setShowTasmeePanel(true);
  }, [showTasmeePanel, hiddenScanAyahs.size, closeTasmeeAndReveal, currentPageQueue]);

  const handleToggleVoiceTasmee = (startAyahKey = '') => {
    if (showVoiceTasmee) {
      setShowVoiceTasmee(false);
      return;
    }
    setVoiceTasmeeStartKey(startAyahKey);
    setShowAudioPanel(false);
    setShowTasmeePanel(false);
    setShowVoiceTasmee(true);
  };

  const handleChangeTasmeeFrom = useCallback(
    (nextFromKey: string) => {
      const keys = currentPageQueue.map((a) => `${a.surahNumber}:${a.numberInSurah}`);
      const nextFromIdx = keys.indexOf(nextFromKey);
      const curToIdx = keys.indexOf(tasmeeToKey);
      const safeToKey =
        nextFromIdx >= 0 && curToIdx >= nextFromIdx
          ? tasmeeToKey
          : nextFromKey;
      setTasmeeFromKey(nextFromKey);
      if (safeToKey !== tasmeeToKey) setTasmeeToKey(safeToKey);
      if (tasmeeMaskActive) {
        applyTasmeeMask(nextFromKey, safeToKey);
      }
    },
    [currentPageQueue, tasmeeToKey, tasmeeMaskActive, applyTasmeeMask]
  );

  const handleChangeTasmeeTo = useCallback(
    (nextToKey: string) => {
      const keys = currentPageQueue.map((a) => `${a.surahNumber}:${a.numberInSurah}`);
      const curFromIdx = keys.indexOf(tasmeeFromKey);
      const nextToIdx = keys.indexOf(nextToKey);
      const safeToKey =
        nextToIdx >= 0 && curFromIdx >= 0 && nextToIdx < curFromIdx
          ? tasmeeFromKey
          : nextToKey;
      setTasmeeToKey(safeToKey);
      if (tasmeeMaskActive) {
        applyTasmeeMask(tasmeeFromKey, safeToKey);
      }
    },
    [currentPageQueue, tasmeeFromKey, tasmeeMaskActive, applyTasmeeMask]
  );

  // Check whether current page's ayahs (or full surah for full-surah-only reciters) are already cached
  useEffect(() => {
    let active = true;
    if (isFullSurahOnlyReciter(reciter)) {
      isAudioSurahCached(currentSurahInfo.id, reciter).then((cached) => {
        if (active) setPageAudioCached(cached);
      });
      return () => {
        active = false;
      };
    }
    if (!currentPageQueue.length) {
      setPageAudioCached(false);
      return;
    }
    arePageAyahsManuallyCached(reciter, currentPageQueue).then((cached) => {
      if (active) setPageAudioCached(cached);
    });
    return () => {
      active = false;
    };
  }, [reciter, currentPageQueue, currentSurahInfo.id]);

  // Toggle green bottom bar strictly on user screen tap (starts hidden for full-screen reading)
  const toggleBars = () => {
    if (touchMovedRef.current) return;
    if (showAudioPanel) {
      setShowAudioPanel(false);
      return;
    }
    setShowBars((prev) => !prev);
  };

  // Keep vertical page window synced when user jumps via surah list or bottom scrubber
  useEffect(() => {
    if (!autoScrollEnabled || mode !== 'scan') return;
    if (isVerticalSyncRef.current) {
      isVerticalSyncRef.current = false;
      return;
    }
    setVerticalRange({
      start: Math.max(1, page),
      end: Math.min(604, page + 4),
    });
    if (verticalScrollRef.current) {
      verticalScrollRef.current.scrollTop = 0;
    }
  }, [autoScrollEnabled, mode, page]);

  // Continuous smooth vertical auto-scroll (uses stacked container in scan mode, window scroll in text modes)
  useEffect(() => {
    if (!autoScrollEnabled || showIndex) return;

    if (mode === 'scan') {
      let rafId = 0;
      let lastTime = performance.now();
      const pxPerSec = AUTO_SCROLL_PX_PER_SEC[autoScrollSpeed];

      const step = (now: number) => {
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        const container = verticalScrollRef.current;
        if (container && !userTouchingRef.current) {
          const maxScroll = container.scrollHeight - container.clientHeight;
          if (container.scrollTop < maxScroll - 2) {
            container.scrollTop += pxPerSec * dt;
            const pct = maxScroll > 0 ? Math.min(100, (container.scrollTop / maxScroll) * 100) : 0;
            setAutoScrollProgress(pct);
          } else if (verticalRange.end < 604) {
            setVerticalRange((prev) => ({
              start: prev.start,
              end: Math.min(604, prev.end + 4),
            }));
          } else {
            setAutoScrollEnabled(false);
            setAutoScrollProgress(0);
            return;
          }
        }
        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
      return () => cancelAnimationFrame(rafId);
    }

    // Continuous smooth vertical auto-scroll in scrollable modes
    let rafId = 0;
    let lastTime = performance.now();
    const pxPerSec = AUTO_SCROLL_PX_PER_SEC[autoScrollSpeed];

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      if (!userTouchingRef.current) {
        const maxScroll =
          document.documentElement.scrollHeight - window.innerHeight;
        if (window.scrollY < maxScroll - 2) {
          window.scrollBy({ top: pxPerSec * dt, behavior: 'auto' });
        } else {
          setAutoScrollEnabled(false);
          return;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoScrollEnabled, autoScrollSpeed, mode, showIndex, verticalRange.end]);

  const handleVerticalScroll = useCallback(() => {
    const container = verticalScrollRef.current;
    if (!container) return;

    const maxScroll = container.scrollHeight - container.clientHeight;
    if (maxScroll > 0) {
      setAutoScrollProgress(Math.min(100, Math.max(0, (container.scrollTop / maxScroll) * 100)));
    }

    // Append next pages smoothly as user approaches bottom
    if (container.scrollHeight - container.scrollTop - container.clientHeight < 900) {
      setVerticalRange((prev) =>
        prev.end < 604 ? { start: prev.start, end: Math.min(604, prev.end + 4) } : prev
      );
    }

    // Sync active page indicator with the page currently centered near top third
    const anchorY = container.scrollTop + container.clientHeight * 0.35;
    let visiblePage = pageRef.current;
    for (let p = verticalRange.start; p <= verticalRange.end; p++) {
      const el = verticalPageRefs.current[p];
      if (!el) continue;
      if (el.offsetTop <= anchorY) {
        visiblePage = p;
      } else {
        break;
      }
    }
    if (visiblePage !== pageRef.current) {
      isVerticalSyncRef.current = true;
      onChangePage(visiblePage);
    }
  }, [verticalRange.start, verticalRange.end, onChangePage]);

  const playRefAtIndex = useCallback(
    async (list: AyahRef[], idx: number) => {
      const ayah = list[idx];
      if (!ayah) return;

      const activeRec = reciterRef.current;
      if (isFullSurahOnlyReciter(activeRec)) {
        startFullSurahPlayback(ayah.surahNumber);
        return;
      }

      singleAyahOnlyRef.current = false;
      stopSurahPlayer();
      if (!ayahAudioRef.current) {
        ayahAudioRef.current = new Audio();
      }
      const audio = ayahAudioRef.current;
      const key = `${ayah.surahNumber}:${ayah.numberInSurah}`;
      const remoteUrl = getReciterAyahUrl(activeRec, ayah.surahNumber, ayah.numberInSurah);
      // Use manually downloaded Blob URL if available, otherwise stream remote MP3 without auto-saving (#62)
      const playableSrc = getInstantHadrAudioSrc(remoteUrl);

      activeAyahIdxRef.current = idx;
      const targetPage = findPageForAyah(ayah.surahNumber, ayah.numberInSurah);
      if (targetPage !== null && targetPage !== pageRef.current) {
        onChangePageRef.current(targetPage);
        activeAyahPageRef.current = targetPage;
      } else {
        activeAyahPageRef.current = pageRef.current;
      }
      if (repeatScopeRef.current === 'ayah') {
        completedRepsRef.current = 0;
        setCurrentRep(1);
      }
      setActiveAyahKey(key);
      setAyahError(null);
      setAyahLoading(true);

      audio.src = playableSrc;
      audio.playbackRate = playbackRateRef.current;
      audio.load();

      try {
        await audio.play();
        setAyahPlaying(true);
      } catch {
        // Offline fallback: read-only check of manually downloaded audio (never writes to cache)
        const cachedFallback = await getManualCachedAudioUrl(remoteUrl);
        if (cachedFallback && cachedFallback !== playableSrc) {
          try {
            audio.src = cachedFallback;
            audio.playbackRate = playbackRateRef.current;
            audio.load();
            await audio.play();
            setAyahPlaying(true);
          } catch {
            setAyahPlaying(false);
            setAyahError(`تعذر تشغيل صوت ${RECITERS[activeRec].name}.`);
          }
        } else {
          setAyahPlaying(false);
          setAyahError(`تعذر تشغيل صوت ${RECITERS[activeRec].name}. حمّل الصفحة أولًا للعمل دون نت.`);
        }
      } finally {
        setAyahLoading(false);
      }

      // Smoothly bring the reciting ayah into view in scrollable modes
      const el = document.querySelector(`[data-ayah-key="${key}"]`);
      if (el instanceof HTMLElement && !(el instanceof SVGElement)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    },
    [stopSurahPlayer, startFullSurahPlayback]
  );
  const playRefAtIndexRef = useRef(playRefAtIndex);
  playRefAtIndexRef.current = playRefAtIndex;

  // Auto-start first/last ayah of newly turned page when stepping or auto-advancing
  useEffect(() => {
    const target = autoPlayTargetRef.current;
    if (!target) return;
    if (!currentPageQueue.length) return;
    autoPlayTargetRef.current = null;
    const idx = target === 'last' ? currentPageQueue.length - 1 : 0;
    playRefAtIndex(currentPageQueue, idx);
  }, [currentPageQueue, playRefAtIndex]);

  // Attach listeners for ayah audio element
  useEffect(() => {
    if (!ayahAudioRef.current) {
      ayahAudioRef.current = new Audio();
    }
    const audio = ayahAudioRef.current;

    const syncHadrClipProgress = () => {
      const clip = activeHadrClipRef.current;
      if (!clip) return;
      const t = audio.currentTime;
      const liveRepeatLimit = repeatCountRef.current;
      clip.repeatCount = liveRepeatLimit;

      const perAyahRepeatActive =
        repeatScopeRef.current === 'ayah' &&
        clip.startAyah < clip.endAyah &&
        (liveRepeatLimit === 'forever' || liveRepeatLimit > 1);

      const matchedAyah = findActiveScaledAyah(
        clip.timings,
        t,
        clip.startAyah,
        clip.endAyah
      );

      if (!perAyahRepeatActive && matchedAyah !== null) {
        clip.currentClipAyah = matchedAyah;
      }

      const displayAyah = perAyahRepeatActive ? clip.currentClipAyah : matchedAyah;
      if (displayAyah !== null) {
        const nextKey = `${clip.surahNumber}:${displayAyah}`;
        setActiveAyahKey((prev) => (prev === nextKey ? prev : nextKey));

        // Flip Mushaf page automatically whenever active ayah moves onto another page
        const ayahPage = findPageForAyah(clip.surahNumber, displayAyah);
        if (ayahPage !== null && ayahPage !== pageRef.current) {
          onChangePageRef.current(ayahPage);
        }
      }

      setHadrClipDisplay((prev) =>
        prev
          ? { ...prev, currentTimeSec: t }
          : {
              surahNumber: clip.surahNumber,
              surahName: clip.surahName,
              startAyah: clip.startAyah,
              endAyah: clip.endAyah,
              startSec: clip.startSec,
              stopAtSec: clip.stopAtSec,
              currentTimeSec: t,
            }
      );

      // Single-ayah repeat inside a multi-ayah Hadr clip
      if (perAyahRepeatActive && !audio.paused && !audio.seeking) {
        const trackedTiming = clip.timings.find((x) => x.ayah === clip.currentClipAyah);
        if (trackedTiming) {
          const ayahStopSec =
            clip.currentClipAyah >= clip.endAyah
              ? clip.stopAtSec
              : Math.min(clip.durationSec, trackedTiming.endSec + 0.14);

          if (t >= ayahStopSec) {
            const shouldRepeatAyah =
              liveRepeatLimit === 'forever' || clip.ayahRepsDone + 1 < liveRepeatLimit;
            if (shouldRepeatAyah) {
              clip.ayahRepsDone += 1;
              setCurrentRep(clip.ayahRepsDone + 1);
              audio.currentTime = Math.max(clip.startSec, trackedTiming.startSec);
              const p = findPageForAyah(clip.surahNumber, clip.currentClipAyah);
              if (p !== null && p !== pageRef.current) onChangePageRef.current(p);
              return;
            }
            clip.ayahRepsDone = 0;
            setCurrentRep(1);
            const nextAyahTiming = clip.timings.find(
              (x) => x.ayah > clip.currentClipAyah && x.ayah <= clip.endAyah
            );
            if (nextAyahTiming) {
              clip.currentClipAyah = nextAyahTiming.ayah;
              setActiveAyahKey(`${clip.surahNumber}:${nextAyahTiming.ayah}`);
              const np = findPageForAyah(clip.surahNumber, nextAyahTiming.ayah);
              if (np !== null && np !== pageRef.current) onChangePageRef.current(np);
              if (audio.currentTime < nextAyahTiming.startSec - 0.12) {
                audio.currentTime = nextAyahTiming.startSec;
              }
              return;
            }
            // Last ayah in clip finished all its repeats -> stop cleanly
            audio.pause();
            activeHadrClipRef.current = null;
            setHadrClipDisplay(null);
            setActiveAyahKey(null);
            setAyahPlaying(false);
            return;
          }
        }
      }

      if (!audio.paused && !audio.seeking && t >= clip.stopAtSec) {
        audio.pause();
        const shouldRepeat =
          liveRepeatLimit === 'forever' || clip.repeatsDone + 1 < liveRepeatLimit;
        if (shouldRepeat) {
          clip.repeatsDone += 1;
          clip.currentClipAyah = clip.startAyah;
          clip.ayahRepsDone = 0;
          setCurrentRep(clip.repeatsDone + 1);
          setActiveAyahKey(`${clip.surahNumber}:${clip.startAyah}`);
          const startP = findPageForAyah(clip.surahNumber, clip.startAyah);
          if (startP !== null && startP !== pageRef.current) {
            onChangePageRef.current(startP);
          }
          audio.currentTime = clip.startSec;
          audio.playbackRate = playbackRateRef.current;
          audio.play().catch(() => {});
        } else if (clip.remainingSegments.length > 0) {
          const rem = [...clip.remainingSegments];
          activeHadrClipRef.current = null;
          setCurrentRep(1);
          void playYasserHadrSegmentsRef.current(rem, liveRepeatLimit, 0);
        } else {
          activeHadrClipRef.current = null;
          setHadrClipDisplay(null);
          setActiveAyahKey(null);
          setCurrentRep(1);
          setAyahPlaying(false);
        }
      }
    };

    const onWaiting = () => setAyahLoading(true);
    const onPlaying = () => {
      setAyahLoading(false);
      setAyahPlaying(true);
      setAyahError(null);
      syncHadrClipProgress();
    };
    const onPause = () => setAyahPlaying(false);
    const onTimeUpdate = () => syncHadrClipProgress();
    const onError = () => {
      if (activeHadrClipRef.current) {
        activeHadrClipRef.current = null;
        setHadrClipDisplay(null);
        setActiveAyahKey(null);
      }
      setAyahLoading(false);
      setAyahPlaying(false);
      setAyahError('تعذر تحميل تلاوة الآية، تحقق من الاتصال.');
    };
    const onEnded = () => {
      const clip = activeHadrClipRef.current;
      if (clip) {
        const liveRepeatLimit = repeatCountRef.current;
        const shouldRepeat =
          liveRepeatLimit === 'forever' || clip.repeatsDone + 1 < liveRepeatLimit;
        if (shouldRepeat) {
          clip.repeatsDone += 1;
          clip.currentClipAyah = clip.startAyah;
          clip.ayahRepsDone = 0;
          setCurrentRep(clip.repeatsDone + 1);
          setActiveAyahKey(`${clip.surahNumber}:${clip.startAyah}`);
          const startP = findPageForAyah(clip.surahNumber, clip.startAyah);
          if (startP !== null && startP !== pageRef.current) {
            onChangePageRef.current(startP);
          }
          audio.currentTime = clip.startSec;
          audio.playbackRate = playbackRateRef.current;
          audio.play().catch(() => {});
        } else if (clip.remainingSegments.length > 0) {
          const rem = [...clip.remainingSegments];
          activeHadrClipRef.current = null;
          setCurrentRep(1);
          void playYasserHadrSegmentsRef.current(rem, liveRepeatLimit, 0);
        } else {
          activeHadrClipRef.current = null;
          setHadrClipDisplay(null);
          setActiveAyahKey(null);
          setCurrentRep(1);
          setAyahPlaying(false);
        }
        return;
      }

      if (singleAyahOnlyRef.current) {
        singleAyahOnlyRef.current = false;
        completedRepsRef.current = 0;
        setCurrentRep(1);
        setAyahPlaying(false);
        return;
      }

      const scope = repeatScopeRef.current;
      const count = repeatCountRef.current;
      const activeRangeObj = activeRangeRef.current;
      const range =
        activeRangeObj && (activeRangeObj.crossPage || activeRangeObj.page === pageRef.current)
          ? activeRangeObj
          : null;
      const list = range?.queue?.length ? range.queue : activeQueueRef.current;
      const curIdx = activeAyahIdxRef.current;
      const nextIdx = curIdx + 1;

      // 1. Single-ayah repeat applies both inside a range and across the full page
      if (scope === 'ayah') {
        if (count === 'forever') {
          audio.currentTime = 0;
          audio.playbackRate = playbackRateRef.current;
          audio.play().catch(() => {});
          return;
        }
        if (completedRepsRef.current + 1 < count) {
          completedRepsRef.current += 1;
          setCurrentRep(completedRepsRef.current + 1);
          audio.currentTime = 0;
          audio.playbackRate = playbackRateRef.current;
          audio.play().catch(() => {});
          return;
        }
        completedRepsRef.current = 0;
        setCurrentRep(1);
        if (range) {
          if (nextIdx <= range.endIdx && nextIdx < list.length) {
            playRefAtIndexRef.current(list, nextIdx);
          } else {
            // Stop strictly at selected end ayah
            setAyahPlaying(false);
          }
          return;
        }
        if (nextIdx < list.length) {
          playRefAtIndexRef.current(list, nextIdx);
        } else if (pageRef.current < 604) {
          autoPlayTargetRef.current = 'first';
          onChangePageRef.current(pageRef.current + 1);
        } else {
          setAyahPlaying(false);
        }
        return;
      }

      // 2. Range playback mode (من آية .. إلى آية): play strictly within [startIdx, endIdx], repeat if requested, then STOP
      if (range) {
        if (nextIdx <= range.endIdx && nextIdx < list.length) {
          playRefAtIndexRef.current(list, nextIdx);
          return;
        }
        if (count === 'forever') {
          completedRepsRef.current += 1;
          setCurrentRep(completedRepsRef.current + 1);
          playRefAtIndexRef.current(list, range.startIdx);
          return;
        }
        if (completedRepsRef.current + 1 < count) {
          completedRepsRef.current += 1;
          setCurrentRep(completedRepsRef.current + 1);
          playRefAtIndexRef.current(list, range.startIdx);
          return;
        }
        // Finished all range repeats -> STOP cleanly at end ayah!
        completedRepsRef.current = 0;
        setCurrentRep(1);
        setAyahPlaying(false);
        return;
      }

      // 3. Full page mode (no range restriction)
      if (nextIdx < list.length) {
        playRefAtIndexRef.current(list, nextIdx);
        return;
      }
      if (count === 'forever') {
        if (list.length > 0) {
          completedRepsRef.current += 1;
          setCurrentRep(completedRepsRef.current + 1);
          playRefAtIndexRef.current(list, 0);
        }
        return;
      }
      if (completedRepsRef.current + 1 < count && list.length > 0) {
        completedRepsRef.current += 1;
        setCurrentRep(completedRepsRef.current + 1);
        playRefAtIndexRef.current(list, 0);
        return;
      }
      // Finished all page loops -> seamlessly flip to next page and continue
      completedRepsRef.current = 0;
      setCurrentRep(1);
      if (pageRef.current < 604) {
        autoPlayTargetRef.current = 'first';
        onChangePageRef.current(pageRef.current + 1);
      } else {
        setAyahPlaying(false);
      }
    };

    const pollTimer = window.setInterval(() => {
      if (activeHadrClipRef.current && !audio.paused) {
        syncHadrClipProgress();
      }
    }, 75);

    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    return () => {
      window.clearInterval(pollTimer);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
    };
  }, []);

  const playSingleAyahOnly = useCallback(
    async (target: AyahRef) => {
      if (isFullSurahOnlyReciter(reciterRef.current)) {
        void playYasserHadrSegments([
          {
            surahNumber: target.surahNumber,
            startAyah: target.numberInSurah,
            endAyah: target.numberInSurah,
          },
        ]);
        return;
      }
      stopSurahPlayer();
      if (!ayahAudioRef.current) {
        ayahAudioRef.current = new Audio();
      }
      const audio = ayahAudioRef.current;
      const key = `${target.surahNumber}:${target.numberInSurah}`;

      // Toggle pause/resume if this single ayah is already loaded & playing
      if (singleAyahOnlyRef.current && activeAyahKey === key) {
        if (!audio.paused) {
          audio.pause();
          return;
        }
        try {
          await audio.play();
          setAyahPlaying(true);
          return;
        } catch {
          // fall through to reload
        }
      }

      singleAyahOnlyRef.current = true;
      activeRangeRef.current = null;
      setActiveRangeLabel(null);
      completedRepsRef.current = 0;
      setCurrentRep(1);

      const activeRec = reciterRef.current;
      const remoteUrl = getReciterAyahUrl(activeRec, target.surahNumber, target.numberInSurah);
      const playableSrc = getInstantHadrAudioSrc(remoteUrl);

      setActiveAyahKey(key);
      setAyahError(null);
      setAyahLoading(true);

      audio.src = playableSrc;
      audio.playbackRate = playbackRateRef.current;
      audio.load();

      try {
        await audio.play();
        setAyahPlaying(true);
      } catch {
        const cachedFallback = await getManualCachedAudioUrl(remoteUrl);
        if (cachedFallback && cachedFallback !== playableSrc) {
          try {
            audio.src = cachedFallback;
            audio.playbackRate = playbackRateRef.current;
            audio.load();
            await audio.play();
            setAyahPlaying(true);
            return;
          } catch {
            // fall through
          }
        }
        singleAyahOnlyRef.current = false;
        setAyahPlaying(false);
        setAyahError(`تعذر تشغيل صوت ${RECITERS[activeRec].name}.`);
      } finally {
        setAyahLoading(false);
      }
    },
    [activeAyahKey, stopSurahPlayer, startFullSurahPlayback]
  );

  const handleChangePlaybackRate = (rate: number) => {
    setPlaybackRateState(rate);
    playbackRateRef.current = rate;
    writeStorage(PLAYBACK_RATE_STORAGE_KEY, rate);
    if (ayahAudioRef.current) {
      ayahAudioRef.current.playbackRate = rate;
    }
    setSurahPlaybackRate(rate);
  };

  const handleChangeRepeatScope = (scope: RepeatScope) => {
    setRepeatScope(scope);
    repeatScopeRef.current = scope;
    completedRepsRef.current = 0;
    setCurrentRep(1);
    if (activeHadrClipRef.current) {
      activeHadrClipRef.current.repeatsDone = 0;
      activeHadrClipRef.current.ayahRepsDone = 0;
    }
  };

  const handleChangeRepeatCount = (count: RepeatCount) => {
    setRepeatCount(count);
    repeatCountRef.current = count;
    completedRepsRef.current = 0;
    setCurrentRep(1);
    if (activeHadrClipRef.current) {
      activeHadrClipRef.current.repeatCount = count;
      activeHadrClipRef.current.repeatsDone = 0;
      activeHadrClipRef.current.ayahRepsDone = 0;
    }
  };

  const resolveCurrentQueue = async (): Promise<AyahRef[]> => {
    let queue = currentPageQueue;
    if (!queue.length) {
      const fromBounds = getPageOrderedAyahRefs(page);
      if (fromBounds.length) queue = fromBounds;
    }
    if (!queue.length) {
      try {
        const list = await fetchPageEdition(page, 'quran-uthmani');
        setPageAyahsMeta(list);
        queue = list.map((a) => ({ surahNumber: a.surah.number, numberInSurah: a.numberInSurah }));
      } catch {
        setAyahError('تعذر جلب بيانات آيات الصفحة للتشغيل.');
        return [];
      }
    }
    return queue;
  };

  const handleStopAllAudio = () => {
    stopYasserHadrClip();
    stopSurahPlayer();
    singleAyahOnlyRef.current = false;
    activeRangeRef.current = null;
    setActiveRangeLabel(null);
    completedRepsRef.current = 0;
    setCurrentRep(1);
    setAyahError(null);
  };

  const handlePlayFullPage = async () => {
    const queue = await resolveCurrentQueue();
    if (isFullSurahOnlyReciter(reciterRef.current)) {
      if (repeatScopeRef.current === 'range') {
        setRepeatScope('page');
        repeatScopeRef.current = 'page';
      }
      if (!queue.length) {
        startFullSurahPlayback(currentSurahInfo.id);
        return;
      }
      const segs = buildHadrSegmentsFromQueue(queue);
      if (segs.length) {
        void playYasserHadrSegments(segs, repeatCountRef.current, 0);
      }
      return;
    }
    activeRangeRef.current = null;
    setActiveRangeLabel(null);
    if (repeatScopeRef.current === 'range') {
      setRepeatScope('page');
      repeatScopeRef.current = 'page';
    }
    if (!queue.length) return;
    completedRepsRef.current = 0;
    setCurrentRep(1);
    playRefAtIndex(queue, 0);
  };

  const handlePlayFullSurah = (surahNumber: number) => {
    const surahMeta = surahs.find((s) => s.id === surahNumber) || currentSurahInfo;
    if (repeatScopeRef.current === 'page') {
      setRepeatScope('range');
      repeatScopeRef.current = 'range';
    }
    if (isFullSurahOnlyReciter(reciterRef.current)) {
      void playYasserHadrSegments(
        [{ surahNumber: surahMeta.id, startAyah: 1, endAyah: surahMeta.ayahs }],
        repeatCountRef.current,
        0
      );
      return;
    }
    handlePlayRange(surahMeta.id, 1, surahMeta.ayahs);
  };

  const handlePlayRange = (surahNumber: number, startAyah: number, endAyah: number) => {
    const surahMeta = surahs.find((s) => s.id === surahNumber) || currentSurahInfo;
    const lo = Math.max(1, Math.min(startAyah, endAyah));
    const hi = Math.min(surahMeta.ayahs, Math.max(startAyah, endAyah));

    if (repeatScopeRef.current === 'page') {
      setRepeatScope('range');
      repeatScopeRef.current = 'range';
    }
    completedRepsRef.current = 0;
    setCurrentRep(1);

    if (isFullSurahOnlyReciter(reciterRef.current)) {
      activeRangeRef.current = null;
      void playYasserHadrSegments(
        [{ surahNumber: surahMeta.id, startAyah: lo, endAyah: hi }],
        repeatCountRef.current,
        0
      );
      return;
    }

    const rangeQueue: AyahRef[] = [];
    for (let a = lo; a <= hi; a++) {
      rangeQueue.push({ surahNumber: surahMeta.id, numberInSurah: a });
    }
    if (!rangeQueue.length) return;

    activeRangeRef.current = {
      startIdx: 0,
      endIdx: rangeQueue.length - 1,
      page,
      crossPage: true,
      queue: rangeQueue,
    };
    setActiveRangeLabel(
      lo === hi
        ? `${surahMeta.name} · آية ${toArabicDigits(lo)}`
        : `${surahMeta.name} · ${toArabicDigits(lo)} ← ${toArabicDigits(hi)}`
    );
    playRefAtIndex(rangeQueue, 0);
  };

  const handleToggleAyahPlay = async () => {
    if (isFullSurahOnlyReciter(reciterRef.current)) {
      if (activeHadrClipRef.current && ayahAudioRef.current) {
        if (ayahAudioRef.current.paused) {
          ayahAudioRef.current.play().catch(() => {});
        } else {
          ayahAudioRef.current.pause();
        }
        return;
      }
      if (playingSurah && globalAudioMode === 'surah') {
        toggleSurahPlay();
      } else {
        await handlePlayFullPage();
      }
      return;
    }
    const audio = ayahAudioRef.current;
    if (ayahPlaying && audio) {
      audio.pause();
      return;
    }
    // Resume from EXACT same position if paused on the current range or page
    if (activeAyahKey && audio && audio.src && (activeRangeRef.current?.crossPage || activeAyahPageRef.current === page)) {
      stopSurahPlayer();
      audio.playbackRate = playbackRateRef.current;
      try {
        await audio.play();
        setAyahPlaying(true);
      } catch {
        const list = activeRangeRef.current?.queue?.length ? activeRangeRef.current.queue : currentPageQueue;
        const idx = Math.max(0, activeAyahIdxRef.current);
        if (list[idx]) playRefAtIndex(list, idx);
      }
      return;
    }
    await handlePlayFullPage();
  };

  // Step previous (-1) or next (+1) actual ayah from the player controls
  const handleStepAyah = async (delta: -1 | 1) => {
    if (isFullSurahOnlyReciter(reciterRef.current)) {
      const clip = activeHadrClipRef.current;
      if (clip && ayahAudioRef.current) {
        const subset = clip.timings.filter(
          (t) => t.ayah >= clip.startAyah && t.ayah <= clip.endAyah
        );
        if (!subset.length) return;
        const curKeyNum =
          activeAyahKey && activeAyahKey.startsWith(`${clip.surahNumber}:`)
            ? Number(activeAyahKey.split(':')[1])
            : null;
        const detected =
          curKeyNum && Number.isFinite(curKeyNum)
            ? curKeyNum
            : findActiveScaledAyah(
                clip.timings,
                ayahAudioRef.current.currentTime,
                clip.startAyah,
                clip.endAyah
              ) ?? clip.currentClipAyah;
        const curIdx = subset.findIndex((t) => t.ayah === detected);
        const baseIdx = curIdx === -1 ? (delta === 1 ? -1 : subset.length) : curIdx;
        const nextIdx = baseIdx + delta;

        if (nextIdx >= 0 && nextIdx < subset.length) {
          const targetTiming = subset[nextIdx];
          const targetTime = Math.max(clip.startSec, targetTiming.startSec);
          clip.currentClipAyah = targetTiming.ayah;
          clip.ayahRepsDone = 0;
          setCurrentRep(1);
          ayahAudioRef.current.currentTime = targetTime;
          setActiveAyahKey(`${clip.surahNumber}:${targetTiming.ayah}`);
          setHadrClipDisplay((prev) =>
            prev ? { ...prev, currentTimeSec: targetTime } : prev
          );
          const targetPage = findPageForAyah(clip.surahNumber, targetTiming.ayah);
          if (targetPage !== null && targetPage !== pageRef.current) {
            onChangePageRef.current(targetPage);
          }
          return;
        }

        // Single-ayah clip: step into adjacent ayah of the same surah seamlessly
        if (clip.startAyah === clip.endAyah) {
          const sMeta = surahs.find((s) => s.id === clip.surahNumber) || currentSurahInfo;
          const nextAyah = clip.startAyah + delta;
          if (nextAyah >= 1 && nextAyah <= sMeta.ayahs) {
            void playYasserHadrSegments(
              [{ surahNumber: clip.surahNumber, startAyah: nextAyah, endAyah: nextAyah }],
              repeatCountRef.current,
              0
            );
          }
          return;
        }

        // Multi-ayah clip boundary: clamp to first/last ayah of selected range
        const clampTiming = delta === -1 ? subset[0] : subset[subset.length - 1];
        const clampTime = Math.max(clip.startSec, clampTiming.startSec);
        clip.currentClipAyah = clampTiming.ayah;
        clip.ayahRepsDone = 0;
        setCurrentRep(1);
        ayahAudioRef.current.currentTime = clampTime;
        setActiveAyahKey(`${clip.surahNumber}:${clampTiming.ayah}`);
        setHadrClipDisplay((prev) =>
          prev ? { ...prev, currentTimeSec: clampTime } : prev
        );
        const clampPage = findPageForAyah(clip.surahNumber, clampTiming.ayah);
        if (clampPage !== null && clampPage !== pageRef.current) {
          onChangePageRef.current(clampPage);
        }
        return;
      }

      if (playingSurah && globalAudioMode === 'surah') {
        try {
          const rawTimings = await fetchHadrAyahTimings('yasser-salama', playingSurah.id);
          const fallbackEndMs = rawTimings[rawTimings.length - 1]?.endMs;
          const refDur = await fetchHadrRefDuration('yasser-salama', playingSurah.id, fallbackEndMs);
          const actualDur =
            surahDuration > 0
              ? surahDuration
              : await getAudioMetadataDuration(
                  getInstantSurahAudioSrc(playingSurah.id, 'yasser-salama')
                ).catch(() => refDur);
          const { ayahs: scaled } = scaleTimingsToHadr(rawTimings, actualDur, refDur);
          const curAyah =
            findActiveScaledAyah(scaled, surahCurrentTime, 1, playingSurah.ayahs) ?? 1;
          const nextAyah = Math.max(1, Math.min(playingSurah.ayahs, curAyah + delta));
          const target = scaled.find((x) => x.ayah === nextAyah);
          if (target) {
            seekSurah(target.startSec);
            setActiveAyahKey(`${playingSurah.id}:${nextAyah}`);
            const targetPage = findPageForAyah(playingSurah.id, nextAyah);
            if (targetPage !== null && targetPage !== pageRef.current) {
              onChangePageRef.current(targetPage);
            }
          }
        } catch {
          // ignore timing fetch failure
        }
        return;
      }

      // Idle: start Hadr playback from first/selected ayah on current page
      const queue = await resolveCurrentQueue();
      if (queue.length) {
        const ref = delta === -1 ? queue[queue.length - 1] : queue[0];
        const sMeta = surahs.find((s) => s.id === ref.surahNumber) || currentSurahInfo;
        void playYasserHadrSegments(
          [{ surahNumber: ref.surahNumber, startAyah: ref.numberInSurah, endAyah: sMeta.ayahs }],
          repeatCountRef.current,
          0
        );
      }
      return;
    }

    const customQueue = activeRangeRef.current?.queue;
    let queue = customQueue?.length ? customQueue : activeQueueRef.current;
    if (!queue.length) {
      try {
        const list = await fetchPageEdition(page, 'quran-uthmani');
        setPageAyahsMeta(list);
        queue = list.map((a) => ({ surahNumber: a.surah.number, numberInSurah: a.numberInSurah }));
      } catch {
        setAyahError('تعذر تحميل آيات الصفحة للتنقل.');
        return;
      }
    }
    if (!queue.length) return;

    let currentIdx = activeAyahKey
      ? queue.findIndex((item) => `${item.surahNumber}:${item.numberInSurah}` === activeAyahKey)
      : -1;
    if (currentIdx === -1) {
      currentIdx = delta === 1 ? -1 : queue.length;
    }

    const nextIdx = currentIdx + delta;
    if (nextIdx >= 0 && nextIdx < queue.length) {
      playRefAtIndex(queue, nextIdx);
    } else if (!customQueue?.length && nextIdx >= queue.length && page < 604) {
      autoPlayTargetRef.current = 'first';
      onChangePage(page + 1);
    } else if (!customQueue?.length && nextIdx < 0 && page > 1) {
      autoPlayTargetRef.current = 'last';
      onChangePage(page - 1);
    }
  };

  const goPrev = () => {
    if (page > 1) onChangePage(page - 1);
  };
  const goNext = () => {
    if (page < 604) onChangePage(page + 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchMovedRef.current = false;
    userTouchingRef.current = true;
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartX.current);
    const dy = Math.abs(e.touches[0].clientY - touchStartY.current);
    if (dx > 12 || dy > 12) touchMovedRef.current = true;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    userTouchingRef.current = false;
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    touchStartY.current = null;
    if (Math.abs(dx) < 55) return;
    if (dx > 0) goNext();
    else goPrev();
  };

  const handleToggleBookmark = () => {
    const next = toggleBookmarkItem(page, currentSurahInfo.name);
    setBookmarks(next);
    const saved = next.some((b) => b.page === page);
    setBookmarkToast(saved ? `تم حفظ علامة على صفحة ${toArabicDigits(page)}` : 'تمت إزالة علامة الصفحة');
    window.setTimeout(() => setBookmarkToast(null), 1800);
  };

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        s.name.includes(q) ||
        s.simpleName.toLowerCase().includes(q.toLowerCase()) ||
        String(s.id) === q
    );
  }, [searchQuery]);

  const parsePageNumberInput = (raw: string): number => {
    const normalized = raw
      .trim()
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[^\d]/g, '');
    return normalized ? Number(normalized) : NaN;
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parsePageNumberInput(jumpInput);
    if (Number.isInteger(num) && num >= 1 && num <= 604) {
      onChangePage(num);
      setShowIndex(false);
    }
  };

  const handleAyahSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = ayahQuery.trim();
    if (!q) return;
    setAyahSearching(true);
    setAyahSearchError(null);
    setHasSearchedAyah(true);
    try {
      const results = await searchQuranByKeyword(q);
      setAyahResults(results);
    } catch (err) {
      setAyahSearchError(err instanceof Error ? err.message : 'تعذر البحث في المصحف');
      setAyahResults([]);
    } finally {
      setAyahSearching(false);
    }
  };

  const handleSelectSearchResult = async (item: SearchMatchItem) => {
    const key = `${item.surahNumber}:${item.numberInSurah}`;
    setResolvingKey(key);
    try {
      let targetPage = item.page;
      if (!targetPage) {
        await loadMushafBounds().catch(() => {});
        targetPage = findPageForAyah(item.surahNumber, item.numberInSurah) ?? undefined;
      }
      if (!targetPage) {
        targetPage = await resolveAyahPage(item.surahNumber, item.numberInSurah);
      }
      pendingSelectAyahKeyRef.current = key;
      onChangePage(targetPage);
      if (targetPage === page) {
        setInspectorTab('tafsir');
        setInspectedAyahRef({
          surahNumber: item.surahNumber,
          numberInSurah: item.numberInSurah,
        });
      }
      setShowIndex(false);
    } catch {
      // Fallback to surah start page if offline
      const s = surahs.find((x) => x.id === item.surahNumber);
      if (s) {
        onChangePage(s.startPage);
        setShowIndex(false);
      }
    } finally {
      setResolvingKey(null);
    }
  };

  const imgUrl = getMushafPageUrl(page, settings.mushafQuality);
  const mushafTheme = MUSHAF_THEMES[settings.mushafTheme] || MUSHAF_THEMES.cream;
  const tajweedColorsEnabled = settings.tajweedColorsEnabled !== false;
  const mushafFontScale = settings.mushafFontScale || 1;
  const khatmaTargetDays = settings.khatmaTargetDays || 30;
  const khatmaDailyPages = Math.max(1, Math.ceil(604 / khatmaTargetDays));
  const khatmaPercent = Math.min(100, Math.round((page / 604) * 100));
  const khatmaRemainingPages = Math.max(0, 604 - page);
  const khatmaEstimatedDays = Math.ceil(khatmaRemainingPages / khatmaDailyPages);
  const totalBookmarksCount = bookmarks.length + ayahBookmarks.length;

  const selectedAyahKey = inspectedAyahRef
    ? `${inspectedAyahRef.surahNumber}:${inspectedAyahRef.numberInSurah}`
    : null;

  const selectedAyahObj = useMemo(() => {
    if (!selectedAyahKey) return null;
    return (
      tajweedAyahs.find((a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey) ||
      uthmaniAyahs.find((a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey) ||
      pageAyahsMeta.find((a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey) ||
      null
    );
  }, [selectedAyahKey, tajweedAyahs, uthmaniAyahs, pageAyahsMeta]);

  const selectedCleanAyah = useMemo(() => {
    if (!inspectedAyahRef || !selectedAyahKey) return null;
    const surahMeta = surahs.find((s) => s.id === inspectedAyahRef.surahNumber) || currentSurahInfo;
    const uth = uthmaniAyahs.find(
      (a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey
    );
    const meta = pageAyahsMeta.find(
      (a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey
    );
    const taf = tafsirAyahs.find(
      (a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey
    );
    const jal = jalalaynAyahs.find(
      (a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey
    );
    return {
      surahName: selectedAyahObj?.surah.name || surahMeta.name,
      surahNumber: inspectedAyahRef.surahNumber,
      numberInSurah: inspectedAyahRef.numberInSurah,
      text:
        uth?.text ||
        meta?.text ||
        selectedAyahObj?.text ||
        `الآية ${toArabicDigits(inspectedAyahRef.numberInSurah)} من ${surahMeta.name}`,
      tafsir: taf?.page === page ? taf.text : null,
      jalalayn: jal?.page === page ? jal.text : null,
      gharibItems: parseGharibEntries(muyassarGharibMap.get(selectedAyahKey) || ''),
      isSaved: ayahBookmarks.some((b) => b.key === selectedAyahKey),
    };
  }, [
    inspectedAyahRef,
    selectedAyahKey,
    selectedAyahObj,
    currentSurahInfo,
    uthmaniAyahs,
    pageAyahsMeta,
    tafsirAyahs,
    jalalaynAyahs,
    muyassarGharibMap,
    page,
    ayahBookmarks,
  ]);

  const handleToggleAyahBookmark = () => {
    if (!selectedAyahKey || !selectedCleanAyah) return;
    const snippet = selectedCleanAyah.text.split(/\s+/).slice(0, 7).join(' ');
    const next = toggleAyahBookmarkItem({
      key: selectedAyahKey,
      page,
      surahNumber: selectedCleanAyah.surahNumber,
      surahName: selectedCleanAyah.surahName,
      numberInSurah: selectedCleanAyah.numberInSurah,
      snippet,
    });
    setAyahBookmarks(next);
    const nowSaved = next.some((b) => b.key === selectedAyahKey);
    setInspectorNotice(nowSaved ? 'تم حفظ علامة الآية' : 'تمت إزالة علامة الآية');
    window.setTimeout(() => setInspectorNotice(null), 1800);
  };

  const handleShareSelectedAyah = async () => {
    if (!selectedCleanAyah) return;
    const lines = [
      `﴿ ${selectedCleanAyah.text} ﴾`,
      `[${selectedCleanAyah.surahName}: ${toArabicDigits(selectedCleanAyah.numberInSurah)}]`,
    ];
    if (selectedCleanAyah.tafsir) {
      lines.push('', `التفسير الميسر: ${selectedCleanAyah.tafsir}`);
    }
    const result = await shareIslamicText(
      `${selectedCleanAyah.surahName} - آية ${toArabicDigits(selectedCleanAyah.numberInSurah)}`,
      lines.join('\n')
    );
    if (result === 'copied') {
      setInspectorNotice('تم نسخ الآية وتفسيرها للمشاركة');
      window.setTimeout(() => setInspectorNotice(null), 2000);
    }
  };

  // Manual download of current page (or full surah for full-surah-only reciters)
  const handleDownloadCurrentPageAudio = async () => {
    if (downloadingPageAudio) return;
    if (isFullSurahOnlyReciter(reciter)) {
      setDownloadingPageAudio(true);
      setPageDownloadPct(1);
      const ok = await cacheAudioSurah(
        currentSurahInfo.id,
        (pct) => setPageDownloadPct(pct),
        reciter
      );
      setDownloadingPageAudio(false);
      setPageDownloadPct(0);
      if (ok) {
        setPageAudioCached(true);
        setBookmarkToast(`تم تحميل ${currentSurahInfo.name} بصوت ${RECITERS[reciter].shortName} دون نت`);
        window.setTimeout(() => setBookmarkToast(null), 2200);
      } else {
        setAyahError('تعذر تحميل السورة حاليًا، تحقق من الاتصال بالإنترنت.');
      }
      return;
    }
    const queue = await resolveCurrentQueue();
    if (!queue.length) return;
    setDownloadingPageAudio(true);
    setPageDownloadPct(1);
    const ok = await downloadPageAyahsManual(reciter, queue, (done, total) => {
      setPageDownloadPct(Math.round((done / total) * 100));
    });
    setDownloadingPageAudio(false);
    setPageDownloadPct(0);
    if (ok) {
      setPageAudioCached(true);
      setBookmarkToast(`تم تحميل صفحة ${toArabicDigits(page)} بصوت ${RECITERS[reciter].shortName} دون نت`);
      window.setTimeout(() => setBookmarkToast(null), 2200);
    } else {
      setAyahError('تعذر تحميل تلاوة الصفحة حاليًا، تحقق من الاتصال بالإنترنت.');
    }
  };

  const findAyahAtClientPoint = (clientX: number, clientY: number): AyahRef | null => {
    const wrapper = scanWrapperRef.current;
    if (!wrapper || !pageAyahRects.length) return null;
    const box = wrapper.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const imgX = ((clientX - box.left) / box.width) * MUSHAF_IMG_WIDTH;
    const imgY = ((clientY - box.top) / box.height) * MUSHAF_IMG_HEIGHT;
    const pad = 12;
    const hit = pageAyahRects.find(
      (r) =>
        imgX >= r.x1 - pad &&
        imgX <= r.x2 + pad &&
        imgY >= r.y1 - pad &&
        imgY <= r.y2 + pad
    );
    if (!hit) return null;
    return { surahNumber: hit.surahNumber, numberInSurah: hit.numberInSurah };
  };

  const hiddenMaskFill =
    settings.mushafTheme === 'night'
      ? '#0F211B'
      : settings.mushafTheme === 'sepia'
      ? '#F4EAD5'
      : settings.mushafTheme === 'white'
      ? '#FFFFFF'
      : '#FBF7EC';

  const currentPageHiddenCount = useMemo(() => {
    if (!hiddenScanAyahs.size || !currentPageQueue.length) return 0;
    return currentPageQueue.filter((a) =>
      hiddenScanAyahs.has(`${a.surahNumber}:${a.numberInSurah}`)
    ).length;
  }, [hiddenScanAyahs, currentPageQueue]);

  // Extract Tajweed rulings list for the ayah selected via Long Press -> "التجويد" (#60)
  const rulingsBreakdown = useMemo(() => {
    if (!rulingsAyah) return null;
    const key = `${rulingsAyah.surahNumber}:${rulingsAyah.numberInSurah}`;
    const ayahObj = tajweedAyahs.find((a) => `${a.surah.number}:${a.numberInSurah}` === key);
    const surahMeta = surahs.find((s) => s.id === rulingsAyah.surahNumber) || currentSurahInfo;
    if (!ayahObj) {
      return { surahName: surahMeta.name, numberInSurah: rulingsAyah.numberInSurah, items: [] };
    }
    const segs = parseTajweedText(ayahObj.text);
    const grouped = new Map<string, { rule: TajweedRuleMeta; snippets: string[] }>();
    segs.forEach((seg) => {
      if (!seg.rule) return;
      const existing = grouped.get(seg.rule.code);
      if (existing) {
        if (existing.snippets.length < 4 && !existing.snippets.includes(seg.text)) {
          existing.snippets.push(seg.text);
        }
      } else {
        grouped.set(seg.rule.code, { rule: seg.rule, snippets: [seg.text] });
      }
    });
    return {
      surahName: ayahObj.surah.name,
      numberInSurah: rulingsAyah.numberInSurah,
      items: Array.from(grouped.values()),
    };
  }, [rulingsAyah, tajweedAyahs, currentSurahInfo]);

  // Inline Tajweed breakdown + segments for the currently inspected ayah (Muyassar / Tajweed / Scan)
  const inspectedTajweed = useMemo(() => {
    if (!inspectedAyahRef || !selectedAyahKey) return null;
    const ayahObj = tajweedAyahs.find(
      (a) => `${a.surah.number}:${a.numberInSurah}` === selectedAyahKey
    );
    if (!ayahObj) return null;
    const segs = parseTajweedText(ayahObj.text);
    const grouped = new Map<string, { rule: TajweedRuleMeta; snippets: string[] }>();
    segs.forEach((seg) => {
      if (!seg.rule) return;
      if (!showMinorTajweed && MINOR_TAJWEED_CODES.has(seg.rule.code)) return;
      const existing = grouped.get(seg.rule.code);
      if (existing) {
        if (existing.snippets.length < 4 && !existing.snippets.includes(seg.text)) {
          existing.snippets.push(seg.text);
        }
      } else {
        grouped.set(seg.rule.code, { rule: seg.rule, snippets: [seg.text] });
      }
    });
    return {
      segments: segs,
      items: Array.from(grouped.values()),
    };
  }, [inspectedAyahRef, selectedAyahKey, tajweedAyahs, showMinorTajweed]);

  const clearScanLongPress = () => {
    if (scanLongPressTimerRef.current !== null) {
      window.clearTimeout(scanLongPressTimerRef.current);
      scanLongPressTimerRef.current = null;
    }
    pendingScanLongPressHitRef.current = null;
    setPressingScanAyahKey(null);
  };

  const commitScanLongPressHit = (hit: AyahRef) => {
    setSelectedAyahRefs((prev) => {
      const key = `${hit.surahNumber}:${hit.numberInSurah}`;
      const exists = prev.some((r) => `${r.surahNumber}:${r.numberInSurah}` === key);
      if (exists) {
        return prev.filter((r) => `${r.surahNumber}:${r.numberInSurah}` !== key);
      }
      return [...prev, hit];
    });
  };

  const handleScanTouchStart = (e: React.TouchEvent) => {
    longPressTriggeredRef.current = false;
    clearScanLongPress();
    handleTouchStart(e);
    if (e.touches.length !== 1) {
      return;
    }
    const { clientX, clientY } = e.touches[0];
    scanLongPressTimerRef.current = window.setTimeout(() => {
      scanLongPressTimerRef.current = null;
      if (touchMovedRef.current) return;
      const hit = findAyahAtClientPoint(clientX, clientY);
      if (!hit) return;
      longPressTriggeredRef.current = true;
      pendingScanLongPressHitRef.current = hit;
      setPressingScanAyahKey(`${hit.surahNumber}:${hit.numberInSurah}`);
      try {
        navigator.vibrate?.(12);
      } catch {
        // ignore
      }
    }, 450);
  };

  const handleScanTouchMove = (e: React.TouchEvent) => {
    handleTouchMove(e);
    if (touchMovedRef.current) {
      clearScanLongPress();
    }
  };

  const handleScanTouchEnd = (e: React.TouchEvent) => {
    if (scanLongPressTimerRef.current !== null) {
      window.clearTimeout(scanLongPressTimerRef.current);
      scanLongPressTimerRef.current = null;
    }
    const pendingHit = pendingScanLongPressHitRef.current;
    pendingScanLongPressHitRef.current = null;
    setPressingScanAyahKey(null);
    if (pendingHit) {
      commitScanLongPressHit(pendingHit);
    }
    handleTouchEnd(e);
  };

  const handleScanMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || longPressTriggeredRef.current) return;
    clearScanLongPress();
    const { clientX, clientY } = e;
    mouseDownPointRef.current = { x: clientX, y: clientY };
    scanLongPressTimerRef.current = window.setTimeout(() => {
      scanLongPressTimerRef.current = null;
      if (!mouseDownPointRef.current) return;
      const hit = findAyahAtClientPoint(clientX, clientY);
      if (!hit) return;
      longPressTriggeredRef.current = true;
      pendingScanLongPressHitRef.current = hit;
      setPressingScanAyahKey(`${hit.surahNumber}:${hit.numberInSurah}`);
    }, 450);
  };

  const handleScanMouseMove = (e: React.MouseEvent) => {
    const start = mouseDownPointRef.current;
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 12 || Math.abs(e.clientY - start.y) > 12) {
      mouseDownPointRef.current = null;
      clearScanLongPress();
    }
  };

  const handleScanMouseUp = () => {
    mouseDownPointRef.current = null;
    if (scanLongPressTimerRef.current !== null) {
      window.clearTimeout(scanLongPressTimerRef.current);
      scanLongPressTimerRef.current = null;
    }
    const pendingHit = pendingScanLongPressHitRef.current;
    pendingScanLongPressHitRef.current = null;
    setPressingScanAyahKey(null);
    if (pendingHit) {
      commitScanLongPressHit(pendingHit);
    }
  };

  const updateMushafSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    if (!onUpdateSettings) return;
    const next: AppSettings = { ...settings, [key]: value };
    if (key === 'khatmaTargetDays') {
      next.dailyWirdPages = Math.max(1, Math.ceil(604 / (value as number)));
    }
    onUpdateSettings(next);
  };

  const activeAyahNumberLabel = useMemo(() => {
    if (!activeAyahKey) return null;
    const [, ayahNumStr] = activeAyahKey.split(':');
    const n = Number(ayahNumStr);
    return Number.isFinite(n) && n > 0 ? toArabicDigits(n) : null;
  }, [activeAyahKey]);

  const isFullViewportMode = mode === 'scan' || mode === 'tajweed' || mode === 'muyassar';

  return (
    <div
      className={
        isFullViewportMode
          ? `fixed inset-0 z-40 h-[100dvh] flex flex-col overflow-hidden overscroll-none ${mushafTheme.outerBg}`
          : 'flex flex-col min-h-screen w-full bg-[#FFFDF8] dark:bg-[#0D211A]'
      }
    >
      {/* Slim interactive top strip for 'scan' and 'tajweed' (Muyassar renders its own matching strip) */}
      {(mode === 'scan' || mode === 'tajweed') && (
        <div
          className={`w-full flex items-center justify-between px-3.5 py-1 text-[11px] font-semibold shrink-0 ${
            mushafTheme.id === 'night' ? 'text-[#DFCFA9]' : 'text-[#0E3B2E]'
          } ${mushafTheme.outerBg}`}
        >
          <button
            type="button"
            onClick={() => {
              setShowAudioPanel(false);
              setIndexTab('juzs');
              setShowIndex(true);
            }}
            className="cursor-pointer hover:opacity-80"
          >
            الجزء {toArabicDigits(currentJuzInfo.id)}
          </button>
          <button
            type="button"
            onClick={() => {
              if (surahLongPressTriggeredRef.current) {
                surahLongPressTriggeredRef.current = false;
                return;
              }
              setShowAudioPanel(false);
              setSearchQuery('');
              setIndexTab('surahs');
              setShowIndex(true);
            }}
            onPointerDown={() => {
              if (surahLongPressTimerRef.current !== null) {
                window.clearTimeout(surahLongPressTimerRef.current);
              }
              surahLongPressTriggeredRef.current = false;
              surahLongPressTimerRef.current = window.setTimeout(() => {
                surahLongPressTriggeredRef.current = true;
                setShowSurahInfo(true);
              }, 500);
            }}
            onPointerUp={() => {
              if (surahLongPressTimerRef.current !== null) {
                window.clearTimeout(surahLongPressTimerRef.current);
                surahLongPressTimerRef.current = null;
              }
            }}
            onPointerLeave={() => {
              if (surahLongPressTimerRef.current !== null) {
                window.clearTimeout(surahLongPressTimerRef.current);
                surahLongPressTimerRef.current = null;
              }
            }}
            onPointerCancel={() => {
              if (surahLongPressTimerRef.current !== null) {
                window.clearTimeout(surahLongPressTimerRef.current);
                surahLongPressTimerRef.current = null;
              }
            }}
            aria-label="اختيار السورة والانتقال إليها"
            title="اضغط مطولًا لعرض معلومات السورة"
            className={`font-quran inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-sm font-bold cursor-pointer transition hover:opacity-90 active:scale-[0.98] ${
              mushafTheme.id === 'night'
                ? 'border-[#DFCFA9]/30 bg-white/5 text-[#DFCFA9]'
                : 'border-[#0E3B2E]/20 bg-[#0E3B2E]/5 text-[#0E3B2E]'
            }`}
          >
            <span>
              {currentSurahInfo.name.startsWith('سورة') ? currentSurahInfo.name : `سورة ${currentSurahInfo.name}`}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAudioPanel(false);
              setIndexTab('jump');
              setShowIndex(true);
            }}
            className="cursor-pointer hover:opacity-80"
          >
            صفحة {toArabicDigits(page)}
          </button>
        </div>
      )}

      {mode === 'scan' && autoScrollEnabled ? (
        <div
          ref={verticalScrollRef}
          onScroll={handleVerticalScroll}
          onTouchStart={() => {
            userTouchingRef.current = true;
          }}
          onTouchEnd={() => {
            userTouchingRef.current = false;
          }}
          onTouchCancel={() => {
            userTouchingRef.current = false;
          }}
          onMouseDown={() => {
            userTouchingRef.current = true;
          }}
          onMouseUp={() => {
            userTouchingRef.current = false;
          }}
          onClick={() => toggleBars()}
          className={`flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain px-2 pt-1 pb-24 ${mushafTheme.outerBg}`}
        >
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-3">
            {verticalRange.start > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const prevPage = Math.max(1, verticalRange.start - 1);
                  setVerticalRange((prev) => ({
                    start: prevPage,
                    end: prev.end,
                  }));
                }}
                className={`rounded-full border px-4 py-1 text-[11px] font-bold cursor-pointer transition ${
                  mushafTheme.id === 'night'
                    ? 'border-[#DFCFA9]/35 bg-white/10 text-[#DFCFA9]'
                    : 'border-[#0E3B2E]/25 bg-[#0E3B2E]/8 text-[#0E3B2E]'
                }`}
              >
                عرض الصفحة السابقة ({toArabicDigits(verticalRange.start - 1)})
              </button>
            )}

            {Array.from(
              { length: verticalRange.end - verticalRange.start + 1 },
              (_, idx) => verticalRange.start + idx
            ).map((p) => (
              <div
                key={`vpage-${p}`}
                ref={(el) => {
                  verticalPageRefs.current[p] = el;
                }}
                className="w-full"
              >
                <div className="relative mx-auto w-full max-w-2xl">
                  <img
                    src={getMushafPageUrl(p, settings.mushafQuality)}
                    alt={`صفحة ${p} من مصحف المدينة المنورة 1405هـ`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    draggable={false}
                    style={mushafTheme.imgFilter ? { filter: mushafTheme.imgFilter } : undefined}
                    className="mushaf-no-callout block w-full rounded-lg shadow-sm select-none"
                  />
                  {hiddenScanAyahs.size > 0 && boundsLoaded && (
                    <svg
                      viewBox={`0 0 ${MUSHAF_IMG_WIDTH} ${MUSHAF_IMG_HEIGHT}`}
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full"
                    >
                      {getPageAyahRects(p).map((rect, idx) => {
                        const key = `${rect.surahNumber}:${rect.numberInSurah}`;
                        if (!hiddenScanAyahs.has(key)) return null;
                        const padX = 5;
                        const padY = 4;
                        const x = Math.max(0, rect.x1 - padX);
                        const y = Math.max(0, rect.y1 - padY);
                        const w = Math.min(MUSHAF_IMG_WIDTH - x, rect.x2 - rect.x1 + padX * 2);
                        const h = Math.min(MUSHAF_IMG_HEIGHT - y, rect.y2 - rect.y1 + padY * 2);
                        return (
                          <rect
                            key={`v-mask-${p}-${key}-${idx}`}
                            x={x}
                            y={y}
                            width={w}
                            height={h}
                            rx={12}
                            ry={12}
                            fill={hiddenMaskFill}
                            stroke="#B89348"
                            strokeWidth={2.5}
                            strokeDasharray="6 4"
                            className="cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              setHiddenScanAyahs((prev) => {
                                const next = new Set(prev);
                                next.delete(key);
                                return next;
                              });
                            }}
                          />
                        );
                      })}
                    </svg>
                  )}
                </div>
                <div
                  className={`mt-1 flex items-center justify-center gap-2 text-[10px] font-bold tabular-nums ${
                    mushafTheme.id === 'night' ? 'text-[#DFCFA9]/75' : 'text-[#0E3B2E]/70'
                  }`}
                >
                  <span>صفحة {toArabicDigits(p)}</span>
                  <span>·</span>
                  <span>{p % 2 === 1 ? 'صفحة يمين ◀' : '▶ صفحة شمال'}</span>
                </div>
              </div>
            ))}

            {verticalRange.end < 604 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setVerticalRange((prev) => ({
                    start: prev.start,
                    end: Math.min(604, prev.end + 4),
                  }));
                }}
                className={`mt-1 rounded-full border px-4 py-1.5 text-[11px] font-bold cursor-pointer transition ${
                  mushafTheme.id === 'night'
                    ? 'border-[#DFCFA9]/35 bg-white/10 text-[#DFCFA9]'
                    : 'border-[#0E3B2E]/25 bg-[#0E3B2E]/8 text-[#0E3B2E]'
                }`}
              >
                تحميل المزيد من الصفحات
              </button>
            )}
          </div>
        </div>
      ) : mode === 'scan' ? (
        <div
          className={`mushaf-no-callout flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden touch-pan-x pb-0 ${mushafTheme.outerBg}`}
          onTouchStart={handleScanTouchStart}
          onTouchMove={handleScanTouchMove}
          onTouchEnd={handleScanTouchEnd}
          onTouchCancel={clearScanLongPress}
          onMouseDown={handleScanMouseDown}
          onMouseMove={handleScanMouseMove}
          onMouseUp={handleScanMouseUp}
          onMouseLeave={() => {
            mouseDownPointRef.current = null;
            clearScanLongPress();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            if (longPressTriggeredRef.current) {
              longPressTriggeredRef.current = false;
              return;
            }
            if (touchMovedRef.current) return;
            const hit = findAyahAtClientPoint(e.clientX, e.clientY);
            if (hit) {
              const key = `${hit.surahNumber}:${hit.numberInSurah}`;
              if (hiddenScanAyahs.has(key)) {
                // Tapping on a hidden ayah reveals it!
                setHiddenScanAyahs((prev) => {
                  const next = new Set(prev);
                  next.delete(key);
                  return next;
                });
                return;
              }
            }
            toggleBars();
          }}
        >
          {imgLoading && !imgError && (
            <div className="flex flex-col items-center justify-center gap-2 text-[#5C6B63]">
              <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E]" />
              <span className="text-xs">جاري تحميل صفحة {toArabicDigits(page)}...</span>
            </div>
          )}

          {imgError ? (
            <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm font-semibold text-[#0E3B2E]">
                تعذر تحميل صورة الصفحة {toArabicDigits(page)}
              </p>
              <p className="text-xs text-[#5C6B63] max-w-xs">
                تأكد من الاتصال بالإنترنت عند فتح الصفحة لأول مرة. بعد تحميلها ستُحفظ دون إنترنت.
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setImgError(false);
                  setImgLoading(true);
                }}
                className="px-4 min-h-[40px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : (
            <div
              ref={scanWrapperRef}
              className={`relative h-full max-w-full max-h-full aspect-[1024/1656] ${
                imgLoading ? 'hidden' : 'block'
              }`}
            >
              <img
                key={imgUrl}
                src={imgUrl}
                alt={`صفحة ${page} من مصحف المدينة المنورة 1405هـ — ${currentSurahInfo.name}`}
                referrerPolicy="no-referrer"
                draggable={false}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                style={mushafTheme.imgFilter ? { filter: mushafTheme.imgFilter } : undefined}
                onLoad={() => setImgLoading(false)}
                onError={() => {
                  setImgLoading(false);
                  setImgError(true);
                }}
                className="mushaf-no-callout w-full h-full object-fill select-none transition-[filter] duration-200 block"
              />

              {/* Hidden-Ayah Mask & User Bookmark SVG Layer (no active recitation highlight) */}
              {pageAyahRects.length > 0 && (
                <svg
                  viewBox={`0 0 ${MUSHAF_IMG_WIDTH} ${MUSHAF_IMG_HEIGHT}`}
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  {pageAyahRects.map((rect, idx) => {
                    const key = `${rect.surahNumber}:${rect.numberInSurah}`;
                    const isSelected = selectedAyahKeysSet.has(key) || pressingScanAyahKey === key;
                    const isHidden = hiddenScanAyahs.has(key);
                    const isHighlighted = highlightedAyahs.has(key);
                    const padX = 5;
                    const padY = 4;
                    const x = Math.max(0, rect.x1 - padX);
                    const y = Math.max(0, rect.y1 - padY);
                    const w = Math.min(MUSHAF_IMG_WIDTH - x, rect.x2 - rect.x1 + padX * 2);
                    const h = Math.min(MUSHAF_IMG_HEIGHT - y, rect.y2 - rect.y1 + padY * 2);
                    return (
                      <rect
                        key={`${key}-${idx}`}
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx={12}
                        ry={12}
                        fill={
                          isHidden
                            ? hiddenMaskFill
                            : isSelected
                            ? 'rgba(234, 88, 12, 0.28)'
                            : isHighlighted
                            ? 'rgba(234, 179, 8, 0.28)'
                            : 'transparent'
                        }
                        stroke={
                          isHidden
                            ? '#B89348'
                            : isSelected
                            ? '#EA580C'
                            : isHighlighted
                            ? 'rgba(184, 147, 72, 0.65)'
                            : 'none'
                        }
                        strokeWidth={isHidden ? 2.5 : isSelected ? 2.5 : isHighlighted ? 1.5 : 0}
                        strokeDasharray={isHidden ? '6 4' : undefined}
                        className="transition-colors duration-150"
                      />
                    );
                  })}

                  {/* Subtle gold reveal hint centered inside the widest rect of each hidden ayah */}
                  {hiddenScanAyahs.size > 0 &&
                    Array.from(
                      pageAyahRects.reduce((map, rect) => {
                        const key = `${rect.surahNumber}:${rect.numberInSurah}`;
                        if (!hiddenScanAyahs.has(key)) return map;
                        const prev = map.get(key);
                        const w = rect.x2 - rect.x1;
                        if (!prev || w > prev.x2 - prev.x1) {
                          map.set(key, rect);
                        }
                        return map;
                      }, new Map<string, AyahRect>())
                    ).map(([key, rect]) => {
                      const w = rect.x2 - rect.x1;
                      const h = rect.y2 - rect.y1;
                      if (w < 130 || h < 24) return null;
                      const cx = (rect.x1 + rect.x2) / 2;
                      const cy = (rect.y1 + rect.y2) / 2;
                      return (
                        <text
                          key={`hint-${key}`}
                          x={cx}
                          y={cy + 6}
                          textAnchor="middle"
                          fill="#93702C"
                          fillOpacity={0.78}
                          fontSize={Math.min(20, Math.max(14, Math.round(h * 0.34)))}
                          fontWeight="700"
                          fontFamily="sans-serif"
                        >
                          اضغط لإظهار الآية
                        </text>
                      );
                    })}

                  {/* Orange Circles on Selected Ayahs */}
                  {selectedAyahRefs.map((ref) => {
                    const rects = pageAyahRects.filter(
                      (r) => r.surahNumber === ref.surahNumber && r.numberInSurah === ref.numberInSurah
                    );
                    if (!rects.length) return null;
                    const lastRect = rects[rects.length - 1];
                    const cx = Math.max(22, Math.min(MUSHAF_IMG_WIDTH - 22, lastRect.x1 + 18));
                    const cy = (lastRect.y1 + lastRect.y2) / 2;
                    return (
                      <g key={`sel-circle-${ref.surahNumber}:${ref.numberInSurah}`}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={16}
                          fill="#EA580C"
                          stroke="#FFFFFF"
                          strokeWidth={2.5}
                        />
                        <text
                          x={cx}
                          y={cy + 4.5}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={12}
                          fontWeight="bold"
                          fontFamily="sans-serif"
                        >
                          {toArabicDigits(ref.numberInSurah)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          )}
        </div>
      ) : mode === 'tajweed' || mode === 'muyassar' ? (
        /* Full-Viewport Non-Scrolling Tajweed & Muyassar Mushaf Pages with swipe left/right */
        <div
          className={`flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden touch-pan-x ${
            mode === 'tajweed' ? 'px-1.5 pb-1.5 pt-0.5' : 'p-0'
          } ${mushafTheme.outerBg}`}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={toggleBars}
        >
          {dataLoading && (
            <div className="flex flex-col items-center justify-center gap-2 text-[#5C6B63] dark:text-[#8DA399]">
              <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
              <span className="text-xs">جاري تحميل بيانات الصفحة {toArabicDigits(page)}...</span>
            </div>
          )}

          {!dataLoading && dataError && (
            <div className="max-w-md mx-auto p-6 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-3">
              <p className="text-sm font-semibold text-[#0E3B2E] dark:text-[#F7F2E7]">{dataError}</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDataReloadTick((t) => t + 1);
                }}
                className="px-4 min-h-[38px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-bold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {!dataLoading && !dataError && mode === 'tajweed' && (
            <TajweedMushafPage
              page={page}
              juzName={`الجزء ${toArabicDigits(currentJuzInfo.id)}`}
              surahName={currentSurahInfo.name}
              ayahs={tajweedAyahs}
              filterMode="all"
              showMinorRules={showMinorTajweed}
              colorsEnabled={tajweedColorsEnabled}
              mushafTheme={settings.mushafTheme}
              fontScale={mushafFontScale}
              fitToViewport={true}
              selectedAyahKeys={
                selectedAyahKey
                  ? new Set([...selectedAyahKeysSet, selectedAyahKey])
                  : selectedAyahKeysSet
              }
              hiddenAyahKeys={hiddenScanAyahs}
              highlightedAyahKeys={highlightedAyahs}
              onSelectRule={(rule, snippet) => setSelectedRule({ rule, snippet })}
              onAyahLongPress={(ayah) => {
                const key = `${ayah.surah.number}:${ayah.numberInSurah}`;
                setRulingsAyah(null);
                setInspectorTab('tafsir');
                setInspectedAyahRef((prev) =>
                  prev && `${prev.surahNumber}:${prev.numberInSurah}` === key
                    ? null
                    : { surahNumber: ayah.surah.number, numberInSurah: ayah.numberInSurah }
                );
              }}
              onToggleBars={toggleBars}
              onAyahClick={(ayah) => {
                const key = `${ayah.surah.number}:${ayah.numberInSurah}`;
                if (hiddenScanAyahs.has(key)) {
                  setHiddenScanAyahs((prev) => {
                    const next = new Set(prev);
                    next.delete(key);
                    return next;
                  });
                } else {
                  toggleBars();
                }
              }}
            />
          )}

          {!dataLoading && !dataError && mode === 'muyassar' && (
            <MuyassarMushafPage
              page={page}
              juzName={`الجزء ${toArabicDigits(currentJuzInfo.id)}`}
              surahInfo={currentSurahInfo}
              ayahs={uthmaniAyahs}
              tafsirAyahs={tafsirAyahs}
              gharibMap={muyassarGharibMap}
              mushafTheme={settings.mushafTheme}
              isBookmarked={isBookmarked}
              selectedAyahKey={selectedAyahKey}
              onToggleBookmark={handleToggleBookmark}
              onChangePage={onChangePage}
              onOpenIndex={() => {
                setSearchQuery('');
                setIndexTab('surahs');
                setShowIndex(true);
              }}
              onOpenIndexTab={(tab: MuyassarIndexTab) => {
                setShowAudioPanel(false);
                setSearchQuery('');
                setIndexTab(tab);
                setShowIndex(true);
              }}
              onSelectAyah={(ref) => {
                setRulingsAyah(null);
                setInspectorTab('tafsir');
                setInspectedAyahRef(ref);
              }}
              onPlayAyah={(surahNum, ayahNum) => {
                handlePlayRange(surahNum, ayahNum, ayahNum);
              }}
              onToggleBars={toggleBars}
            />
          )}
        </div>
      ) : (
        /* Dedicated Tafsir Reading Tab */
        <div
          className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 py-4 pb-16"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={toggleBars}
        >
          {dataLoading && (
            <div className="py-16 flex flex-col items-center gap-2 text-[#5C6B63] dark:text-[#8DA399]">
              <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
              <span className="text-xs">جاري تحميل بيانات الصفحة {toArabicDigits(page)}...</span>
            </div>
          )}

          {!dataLoading && dataError && (
            <div className="max-w-md mx-auto p-6 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center space-y-3">
              <p className="text-sm font-semibold text-[#0E3B2E] dark:text-[#F7F2E7]">{dataError}</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDataReloadTick((t) => t + 1);
                }}
                className="px-4 min-h-[38px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-bold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {!dataLoading && !dataError && mode === 'tafsir' && (
            <div className="space-y-3">
              <div className="px-4 py-2.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-xs text-[#5C6B63] dark:text-[#C8D3CD]">
                التفسير الميسر ومعاني الكلمات (الجلالين) — صفحة {toArabicDigits(page)}
              </div>
              {uthmaniAyahs.map((ayah, idx) => {
                const taf = tafsirAyahs[idx];
                const jal = jalalaynAyahs[idx];
                const ayahKey = `${ayah.surah.number}:${ayah.numberInSurah}`;
                return (
                  <article
                    key={ayah.number}
                    data-ayah-key={ayahKey}
                    className="p-5 rounded-2xl border space-y-3 transition-colors bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739]"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                      <span>
                        {ayah.surah.name} · آية {toArabicDigits(ayah.numberInSurah)}
                      </span>
                    </div>
                    <p
                      onClick={(e) => {
                        if (!hiddenScanAyahs.has(ayahKey)) return;
                        e.stopPropagation();
                        setHiddenScanAyahs((prev) => {
                          const next = new Set(prev);
                          next.delete(ayahKey);
                          return next;
                        });
                      }}
                      className={`font-quran leading-[2] text-[#0E3B2E] dark:text-[#F7F2E7] transition-all ${
                        hiddenScanAyahs.has(ayahKey)
                          ? 'relative cursor-pointer rounded-xl border border-dashed border-[#B89348] bg-[#FBF7EC] dark:bg-[#0F211B] px-3 py-2 select-none'
                          : ''
                      }`}
                      style={{ fontSize: `${Math.round(24 * mushafFontScale)}px` }}
                    >
                      {hiddenScanAyahs.has(ayahKey) ? (
                        <span className="inline-flex items-center gap-2 text-sm font-sans font-bold text-[#93702C] dark:text-[#DFCFA9]">
                          <EyeOff className="w-4 h-4 shrink-0" />
                          <span>اضغط لإظهار الآية {toArabicDigits(ayah.numberInSurah)}</span>
                        </span>
                      ) : (
                        ayah.text
                      )}
                    </p>
                    <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-2">
                      <div>
                        <div className="text-[11px] font-bold text-[#0E3B2E] dark:text-[#DFCFA9] mb-0.5">
                          التفسير الميسر
                        </div>
                        <p className="text-sm leading-[1.95] text-[#1B2B25] dark:text-[#EDE5D2]">
                          {taf?.text || 'التفسير غير متوفر لهذه الآية.'}
                        </p>
                      </div>
                      {jal?.text && (
                        <div className="pt-2 border-t border-[#E5DCC6]/40 dark:border-[#1E4739]/60">
                          <div className="text-[11px] font-bold text-[#93702C] dark:text-[#DFCFA9] mb-0.5">
                            معاني الكلمات وتفسير الجلالين
                          </div>
                          <p className="text-xs leading-[1.9] text-[#45564E] dark:text-[#C8D3CD]">
                            {jal.text}
                          </p>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tiny toast if Hadr audio fails or bookmark toggled */}
      {(ayahError || bookmarkToast) && (
        <div
          onClick={() => {
            setAyahError(null);
            setBookmarkToast(null);
          }}
          className={`fixed ${
            showBars
              ? showAudioPanel
                ? 'bottom-[248px]'
                : showTasmeePanel
                ? 'bottom-[198px]'
                : 'bottom-[78px]'
              : 'bottom-4'
          } left-1/2 -translate-x-1/2 z-[56] px-3.5 py-1.5 rounded-full text-white text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap ${
            ayahError ? 'bg-red-900/95' : 'bg-[#0E3B2E]/95 border border-[#B89348]/70'
          }`}
        >
          {ayahError || bookmarkToast}
        </div>
      )}

      {/* Reveal All Hidden Ayahs pill when memorization test hides ayahs on current page */}
      {currentPageHiddenCount > 0 && (
        <div
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[56] pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={revealAllTasmeeAyahs}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0E3B2E] text-[#DFCFA9] border border-[#B89348] text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>إظهار الآيات المخفية ({toArabicDigits(currentPageHiddenCount)})</span>
          </button>
        </div>
      )}

      {/* Slim Wahy-Style Emerald Bottom Bar + Compact Unified Quran Player Menu (sole audio player) */}
      <MushafBottomBar
        page={page}
        visible={showBars}
        onChangePage={onChangePage}
        pageAyahs={currentPageQueue}
        audioPanelOpen={showAudioPanel}
        onPlayButtonPress={() => {
          setShowTasmeePanel(false);
          setShowVoiceTasmee(false);
          setShowAudioPanel((open) => !open);
        }}
        onCloseAudioPanel={() => setShowAudioPanel(false)}
        ayahPlaying={isFullSurahReciter ? (hadrClipDisplay ? ayahPlaying : surahPlaying) : ayahPlaying}
        ayahLoading={isFullSurahReciter ? (hadrClipDisplay ? ayahLoading : surahLoading) : ayahLoading}
        activeAyahKey={
          isFullSurahReciter
            ? hadrClipDisplay
              ? activeAyahKey
              : playingSurah
              ? `surah:${playingSurah.id}`
              : activeAyahKey
            : activeAyahKey
        }
        activeAyahLabel={activeAyahNumberLabel}
        activeError={isFullSurahReciter ? ayahError || surahError : ayahError}
        canResumeCurrentPage={
          isFullSurahReciter
            ? Boolean(hadrClipDisplay || (playingSurah && globalAudioMode === 'surah'))
            : Boolean(
                activeAyahKey &&
                  ayahAudioRef.current?.src &&
                  (activeRangeRef.current?.crossPage || activeAyahPageRef.current === page)
              )
        }
        canStopAudio={Boolean(
          ayahPlaying ||
            hadrClipDisplay ||
            activeAyahKey ||
            (playingSurah && globalAudioMode === 'surah')
        )}
        activeRangeLabel={activeRangeLabel}
        repeatScope={repeatScope}
        repeatCount={repeatCount}
        currentRep={currentRep}
        playbackRate={playbackRate}
        reciter={reciter}
        onChangeReciter={(r) => {
          handleStopAllAudio();
          updateMushafSetting('reciter', r);
          setGlobalReciter(r);
        }}
        pageAudioCached={pageAudioCached}
        downloadingPageAudio={downloadingPageAudio}
        pageDownloadPct={pageDownloadPct}
        onDownloadPageAudio={() => void handleDownloadCurrentPageAudio()}
        onPlayFullPage={() => void handlePlayFullPage()}
        onPlayFullSurah={(surahNum) => handlePlayFullSurah(surahNum)}
        onPlayRange={(surahNum, startAyah, endAyah) =>
          handlePlayRange(surahNum, startAyah, endAyah)
        }
        onTogglePlay={() => void handleToggleAyahPlay()}
        onStopAudio={handleStopAllAudio}
        onStepAyah={(delta) => void handleStepAyah(delta)}
        onChangeRepeatScope={handleChangeRepeatScope}
        onChangeRepeatCount={handleChangeRepeatCount}
        onChangePlaybackRate={handleChangePlaybackRate}
        audioScrubber={
          isFullSurahReciter && hadrClipDisplay
            ? {
                currentSec: Math.max(
                  0,
                  hadrClipDisplay.currentTimeSec - hadrClipDisplay.startSec
                ),
                totalSec: Math.max(
                  1,
                  hadrClipDisplay.stopAtSec - hadrClipDisplay.startSec
                ),
                onSeek: (offsetSec: number) => {
                  if (!ayahAudioRef.current) return;
                  const target = Math.max(
                    hadrClipDisplay.startSec,
                    Math.min(
                      hadrClipDisplay.stopAtSec,
                      hadrClipDisplay.startSec + offsetSec
                    )
                  );
                  ayahAudioRef.current.currentTime = target;
                  setHadrClipDisplay((prev) =>
                    prev ? { ...prev, currentTimeSec: target } : prev
                  );
                },
              }
            : isFullSurahReciter && playingSurah && globalAudioMode === 'surah'
            ? {
                currentSec: surahCurrentTime,
                totalSec: surahDuration,
                onSeek: seekSurah,
              }
            : null
        }
        isBookmarked={isBookmarked}
        onToggleBookmark={handleToggleBookmark}
        onOpenMushafMenu={() => {
          setShowAudioPanel(false);
          setShowVoiceTasmee(false);
          setSearchQuery('');
          setIndexTab('surahs');
          setShowIndex(true);
        }}
        autoScrollEnabled={autoScrollEnabled}
        autoScrollSpeed={autoScrollSpeed}
        autoScrollProgress={autoScrollProgress}
        isScanMode={mode === 'scan'}
        onToggleAutoScroll={() => {
          setShowAudioPanel(false);
          setAutoScrollEnabled((prev) => {
            const next = !prev;
            if (next) {
              setVerticalRange({
                start: Math.max(1, pageRef.current),
                end: Math.min(604, pageRef.current + 4),
              });
            }
            setAutoScrollProgress(0);
            return next;
          });
        }}
        onChangeAutoScrollSpeed={setAutoScrollSpeed}
        onOpenSearch={() => {
          setShowAudioPanel(false);
          setShowTasmeePanel(false);
          setShowVoiceTasmee(false);
          setIndexTab('search');
          setShowIndex(true);
        }}
        tasmeeOpen={showTasmeePanel}
        tasmeeHiddenCount={currentPageHiddenCount}
        tasmeeFromKey={tasmeeFromKey}
        tasmeeToKey={tasmeeToKey}
        onToggleTasmee={handleToggleTasmee}
        onCloseTasmeePanel={closeTasmeeAndReveal}
        onChangeTasmeeFrom={handleChangeTasmeeFrom}
        onChangeTasmeeTo={handleChangeTasmeeTo}
        onApplyTasmeeMask={() => applyTasmeeMask()}
        onRevealAllTasmee={revealAllTasmeeAyahs}
        voiceTasmeeOpen={showVoiceTasmee}
        onToggleVoiceTasmee={() => handleToggleVoiceTasmee()}
      />
      {showVoiceTasmee && (
        <LiveVoiceRecitation
          page={page}
          ayahs={voiceTasmeeAyahs}
          startAyahKey={voiceTasmeeStartKey}
          onClose={() => setShowVoiceTasmee(false)}
        />
      )}
      {showSurahInfo && (
        <SurahInfoModal
          surah={currentSurahInfo}
          previousSurah={surahs.find((surah) => surah.id === currentSurahInfo.id - 1)}
          onClose={() => setShowSurahInfo(false)}
        />
      )}

      {/* Selected Ayah Inspector Bottom Sheet (Tafsir + Word Meanings + Tajweed + Bookmark + Share + Play) */}
      {selectedCleanAyah && (mode === 'muyassar' || mode === 'tajweed' || mode === 'scan') && (
        <div
          className={`fixed inset-x-0 ${
            showBars
              ? showAudioPanel
                ? 'bottom-[248px]'
                : 'bottom-[74px]'
              : 'bottom-4'
          } z-[55] max-w-2xl mx-auto px-2 pb-1 pointer-events-auto`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border-2 border-[#B89348]/70 shadow-2xl overflow-hidden flex flex-col max-h-[52vh]">
            {/* Inspector Header */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#0E3B2E] text-[#F7F2E7] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-quran text-base font-bold text-[#DFCFA9] truncate">
                  {selectedCleanAyah.surahName}
                </span>
                <span className="text-[11px] text-[#F7F2E7]/90 whitespace-nowrap tabular-nums">
                  · آية {toArabicDigits(selectedCleanAyah.numberInSurah)}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handlePlayRange(
                      selectedCleanAyah.surahNumber,
                      selectedCleanAyah.numberInSurah,
                      selectedCleanAyah.numberInSurah
                    )
                  }
                  aria-label="تشغيل الآية"
                  className="w-8 h-8 rounded-full bg-[#B89348] text-[#08271E] hover:opacity-90 flex items-center justify-center cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleAyahBookmark}
                  aria-label={selectedCleanAyah.isSaved ? 'إزالة علامة الآية' : 'حفظ علامة للآية'}
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    selectedCleanAyah.isSaved
                      ? 'bg-[#B89348] text-[#08271E]'
                      : 'bg-white/15 hover:bg-white/25 text-[#F7F2E7]'
                  }`}
                >
                  <BookmarkIcon
                    className={`w-3.5 h-3.5 ${selectedCleanAyah.isSaved ? 'fill-current' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareSelectedAyah()}
                  aria-label="مشاركة الآية وتفسيرها"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[#F7F2E7] flex items-center justify-center cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedAyahRef(null)}
                  aria-label="إغلاق التفسير"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[#F7F2E7] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sub-tabs: Tafsir & Word Meanings vs Tajweed Rules */}
            <div className="grid grid-cols-2 gap-1 px-3 py-1.5 bg-[#F7F2E7] dark:bg-[#091914] border-b border-[#E5DCC6] dark:border-[#1E4739] shrink-0">
              <button
                type="button"
                onClick={() => setInspectorTab('tafsir')}
                className={`min-h-[32px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  inspectorTab === 'tafsir'
                    ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                    : 'text-[#5C6B63] dark:text-[#C8D3CD] hover:bg-black/5'
                }`}
              >
                التفسير والمعاني
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('tajweed')}
                className={`min-h-[32px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  inspectorTab === 'tajweed'
                    ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                    : 'text-[#5C6B63] dark:text-[#C8D3CD] hover:bg-black/5'
                }`}
              >
                أحكام التجويد
              </button>
            </div>

            {inspectorNotice && (
              <div className="px-3.5 py-1 bg-[#B89348]/20 text-[#0E3B2E] dark:text-[#DFCFA9] text-[11px] font-semibold text-center shrink-0">
                {inspectorNotice}
              </div>
            )}

            {/* Inspector Scrollable Body */}
            <div className="p-3.5 overflow-y-auto space-y-3 text-right">
              {inspectorTab === 'tafsir' ? (
                <>
                  <p
                    className="font-quran leading-[1.9] text-[#0E3B2E] dark:text-[#F7F2E7] pb-2 border-b border-[#E5DCC6] dark:border-[#1E4739]"
                    style={{ fontSize: `${Math.round(20 * mushafFontScale)}px` }}
                  >
                    {selectedCleanAyah.text}
                  </p>

                  {inspectorLoading && (
                    <div className="flex items-center justify-center gap-2 py-4 text-xs text-[#5C6B63] dark:text-[#8DA399]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
                      <span>جاري تحميل التفسير ومعاني الكلمات...</span>
                    </div>
                  )}

                  {!inspectorLoading && inspectorError && (
                    <p className="text-xs text-red-700 dark:text-red-400 text-center py-2">
                      {inspectorError}
                    </p>
                  )}

                  {!inspectorLoading && !inspectorError && (
                    <>
                      {selectedCleanAyah.gharibItems.length > 0 && (
                        <div className="space-y-1.5 pb-2 border-b border-[#E5DCC6]/70 dark:border-[#1E4739]">
                          <div className="text-[11px] font-bold text-[#93702C] dark:text-[#DFCFA9]">
                            معاني الكلمات (غريب القرآن)
                          </div>
                          <div className="space-y-1.5">
                            {selectedCleanAyah.gharibItems.map((entry, idx) => (
                              <div
                                key={idx}
                                className="text-[12.5px] leading-[1.75] text-[#1B2B25] dark:text-[#EDE5D2]"
                              >
                                {entry.word && (
                                  <span className="font-quran font-bold text-[#0E3B2E] dark:text-[#DFCFA9] ml-1.5">
                                    ﴿{entry.word}﴾:
                                  </span>
                                )}
                                <span>{entry.meaning}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                          التفسير الميسر
                        </div>
                        <p className="text-[13px] leading-[1.85] text-[#1B2B25] dark:text-[#EDE5D2]">
                          {selectedCleanAyah.tafsir || 'التفسير غير متوفر لهذه الآية حالياً.'}
                        </p>
                      </div>

                      {selectedCleanAyah.jalalayn && (
                        <div className="space-y-1 pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
                          <div className="text-[11px] font-bold text-[#93702C] dark:text-[#DFCFA9]">
                            تفسير الجلالين
                          </div>
                          <p className="text-xs leading-[1.85] text-[#45564E] dark:text-[#C8D3CD]">
                            {selectedCleanAyah.jalalayn}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  {rulingsLoading ? (
                    <div className="py-6 flex flex-col items-center justify-center gap-2 text-xs text-[#5C6B63] dark:text-[#8DA399]">
                      <Loader2 className="w-5 h-5 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
                      <span>جاري استخراج أحكام التجويد للآية...</span>
                    </div>
                  ) : !inspectedTajweed ? (
                    <p className="text-xs text-center text-[#5C6B63] dark:text-[#8DA399] py-6">
                      تعذر تحميل أحكام التجويد لهذه الآية حالياً. تأكد من الاتصال بالإنترنت.
                    </p>
                  ) : (
                    <>
                      <p
                        className="font-quran leading-[2] text-[#0E3B2E] dark:text-[#F7F2E7] pb-2 border-b border-[#E5DCC6] dark:border-[#1E4739]"
                        style={{ fontSize: `${Math.round(21 * mushafFontScale)}px` }}
                      >
                        {inspectedTajweed.segments.map((seg, idx) => {
                          const rule =
                            seg.rule &&
                            (!MINOR_TAJWEED_CODES.has(seg.rule.code) || showMinorTajweed)
                              ? seg.rule
                              : null;
                          if (!rule || !tajweedColorsEnabled) {
                            return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                          }
                          return (
                            <span
                              key={idx}
                              style={{ color: rule.color }}
                              className="font-semibold"
                            >
                              {seg.text}
                            </span>
                          );
                        })}
                      </p>

                      {inspectedTajweed.items.length === 0 ? (
                        <p className="text-xs text-center text-[#5C6B63] dark:text-[#8DA399] py-3">
                          لا توجد أحكام تجويد مسجلة لهذه الآية.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {inspectedTajweed.items.map((item) => (
                            <div
                              key={item.rule.code}
                              className="p-3 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: item.rule.color }}
                                  />
                                  <span className="text-xs font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                                    {item.rule.name}
                                  </span>
                                </div>
                                {item.rule.harakat && (
                                  <span className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                                    {item.rule.harakat}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {item.snippets.map((snip, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className="px-2 py-0.5 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] font-quran text-lg"
                                    style={{ color: item.rule.color }}
                                  >
                                    {snip}
                                  </span>
                                ))}
                              </div>
                              <p className="text-xs leading-relaxed text-[#45564E] dark:text-[#C8D3CD]">
                                {item.rule.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Selected Tajweed Rule Bottom Sheet */}
      {selectedRule && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          onClick={() => setSelectedRule(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-6 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedRule.rule.color }} />
                <h3 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  {selectedRule.rule.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRule(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className="text-center py-3 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] font-quran text-4xl"
              style={{ color: selectedRule.rule.color }}
            >
              {selectedRule.snippet}
            </div>
            <p className="text-sm leading-relaxed text-[#1B2B25] dark:text-[#EDE5D2]">
              {selectedRule.rule.description}
            </p>
            {selectedRule.rule.harakat && (
              <div className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                المقدار: {selectedRule.rule.harakat}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ayah Tajweed Rulings Modal triggered from Long-Press -> "حكم الآية" (#60) */}
      {rulingsAyah && (
        <div
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setRulingsAyah(null)}
        >
          <div
            className="w-full max-w-md max-h-[75vh] flex flex-col rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border-2 border-[#B89348]/70 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#0E3B2E] text-[#F7F2E7] shrink-0">
              <div className="font-quran text-base font-bold text-[#DFCFA9]">
                أحكام التجويد · {rulingsBreakdown?.surahName || currentSurahInfo.name} · آية{' '}
                {toArabicDigits(rulingsAyah.numberInSurah)}
              </div>
              <button
                type="button"
                onClick={() => setRulingsAyah(null)}
                aria-label="إغلاق الأحكام"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {rulingsLoading ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#5C6B63] dark:text-[#8DA399]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
                  <span>جاري استخراج أحكام التجويد للآية...</span>
                </div>
              ) : !rulingsBreakdown || rulingsBreakdown.items.length === 0 ? (
                <p className="text-sm text-center text-[#5C6B63] dark:text-[#8DA399] py-6">
                  لا توجد أحكام تجويد مسجلة لهذه الآية أو تعذر التحميل حاليًا.
                </p>
              ) : (
                rulingsBreakdown.items.map((item) => (
                  <div
                    key={item.rule.code}
                    className="p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: item.rule.color }}
                        />
                        <span className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                          {item.rule.name}
                        </span>
                      </div>
                      {item.rule.harakat && (
                        <span className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                          {item.rule.harakat}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {item.snippets.map((snip, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-0.5 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] font-quran text-xl"
                          style={{ color: item.rule.color }}
                        >
                          {snip}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs leading-relaxed text-[#45564E] dark:text-[#C8D3CD]">
                      {item.rule.description}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Index / Quran Ayah Search / Jump / Appearance & Khatma Modal */}
      {showIndex && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm"
          onClick={() => setShowIndex(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E5DCC6] dark:border-[#1E4739]">
              <div className="flex items-center gap-2 min-w-0">
                {onBack && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowIndex(false);
                      onBack();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer shrink-0 hover:opacity-90"
                    aria-label="العودة للرئيسية"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>الرئيسية</span>
                  </button>
                )}
                <h3 className="text-sm sm:text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7] truncate">
                  فهرس وبحث المصحف الشريف
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIndex(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Reading Mode Switcher inside center Mushaf modal */}
            <div className="px-3 pt-2.5 pb-1.5 border-b border-[#E5DCC6]/50 dark:border-[#1E4739]">
              <div className="grid grid-cols-4 gap-1 bg-[#F7F2E7] dark:bg-[#091914] p-1 rounded-xl border border-[#E5DCC6]/70 dark:border-[#1E4739]">
                {(
                  [
                    { id: 'scan', label: 'سورة' },
                    { id: 'tajweed', label: 'تجويد' },
                    { id: 'tafsir', label: 'تفسير' },
                    { id: 'muyassar', label: 'المصحف الميسّر' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMode(t.id);
                      setShowIndex(false);
                    }}
                    className={`min-h-[34px] px-1 rounded-lg text-[10.5px] sm:text-[11px] font-bold cursor-pointer whitespace-nowrap truncate ${
                      mode === t.id
                        ? 'bg-[#B89348] text-[#08271E] shadow-xs'
                        : 'text-[#0E3B2E] dark:text-[#DFCFA9] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1 p-2 border-b border-[#E5DCC6]/70 dark:border-[#1E4739]">
              {(
                [
                  { id: 'surahs', label: 'السور' },
                  { id: 'juzs', label: 'الأجزاء' },
                  { id: 'search', label: 'بحث' },
                  { id: 'bookmarks', label: `فواصل (${toArabicDigits(totalBookmarksCount)})` },
                  { id: 'jump', label: 'صفحة' },
                  { id: 'appearance', label: 'المظهر' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setIndexTab(t.id)}
                  className={`min-h-[36px] rounded-xl text-[10px] sm:text-[11px] font-semibold cursor-pointer whitespace-nowrap px-0.5 ${
                    indexTab === t.id
                      ? 'bg-[#0E3B2E] text-[#F7F2E7]'
                      : 'text-[#5C6B63] dark:text-[#A6B8AF] hover:bg-black/5'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div
              ref={indexScrollContainerRef}
              className="flex-1 overflow-y-auto p-4 space-y-3"
            >
              {/* Compact Khatma Progress Strip */}
              <div className="p-3 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9]">
                  <span className="inline-flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[#B89348]" />
                    <span>
                      تقدم الختمة: {toArabicDigits(page)} من ٦٠٤ ({toArabicDigits(khatmaPercent)}٪)
                    </span>
                  </span>
                  <span className="text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
                    الهدف {toArabicDigits(khatmaDailyPages)} ص/يوم
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E5DCC6] dark:bg-[#1E4739] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0E3B2E] dark:bg-[#B89348] transition-all"
                    style={{ width: `${khatmaPercent}%` }}
                  />
                </div>
              </div>

              <MushafDownloadButton quality={settings.mushafQuality} variant="compact" />

              {indexTab === 'surahs' && (
                <div className="space-y-2">
                  <div className="relative mb-3">
                    <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث باسم السورة أو رقمها..."
                      className="w-full pr-9 pl-3 min-h-[42px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#0E3B2E]"
                    />
                  </div>
                  <div className="divide-y divide-[#E5DCC6]/60 dark:divide-[#1E4739]">
                    {filteredSurahs.map((s) => {
                      const isCurrentSurah = s.id === currentSurahInfo.id;
                      return (
                        <button
                          key={s.id}
                          ref={isCurrentSurah ? activeSurahBtnRef : null}
                          type="button"
                          aria-current={isCurrentSurah ? 'true' : undefined}
                          onClick={() => {
                            onChangePage(s.startPage);
                            setShowIndex(false);
                          }}
                          className={`w-full flex items-center justify-between py-3 px-2 rounded-xl text-right cursor-pointer transition-colors ${
                            isCurrentSurah
                              ? 'bg-[#B89348]/20 dark:bg-[#B89348]/20 ring-1 ring-[#B89348]/70'
                              : 'hover:bg-[#0E3B2E]/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center tabular-nums ${
                                isCurrentSurah
                                  ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                                  : 'bg-[#0E3B2E]/8 dark:bg-[#B89348]/15 text-[#0E3B2E] dark:text-[#DFCFA9]'
                              }`}
                            >
                              {toArabicDigits(s.id)}
                            </span>
                            <div>
                              <div className="font-quran text-lg font-bold text-[#0E3B2E] dark:text-[#F7F2E7] leading-tight">
                                {s.name}
                              </div>
                              <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                                {s.revelation} · {toArabicDigits(s.ayahs)} آيات
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#5C6B63] dark:text-[#DFCFA9] tabular-nums">
                            ص {toArabicDigits(s.startPage)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {indexTab === 'juzs' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {juzs.map((j) => {
                    const isCurrentJuz = j.id === currentJuzInfo.id;
                    return (
                      <button
                        key={j.id}
                        type="button"
                        aria-current={isCurrentJuz ? 'true' : undefined}
                        onClick={() => {
                          onChangePage(j.page);
                          setShowIndex(false);
                        }}
                        className={`p-3 rounded-xl border text-right cursor-pointer transition-colors ${
                          isCurrentJuz
                            ? 'bg-[#B89348]/20 border-[#B89348] ring-1 ring-[#B89348]'
                            : 'bg-[#F7F2E7] dark:bg-[#091914] border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348]'
                        }`}
                      >
                        <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                          الجزء {toArabicDigits(j.id)}
                        </div>
                        <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] mt-0.5 truncate">
                          {j.surahName} · ص {toArabicDigits(j.page)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Keyword Search Across All Ayahs (#9) */}
              {indexTab === 'search' && (
                <div className="space-y-3">
                  <form onSubmit={handleAyahSearchSubmit} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#5C6B63]" />
                      <input
                        type="text"
                        value={ayahQuery}
                        onChange={(e) => setAyahQuery(e.target.value)}
                        placeholder="اكتب كلمة للبحث في آيات القرآن..."
                        className="w-full pr-9 pl-3 min-h-[44px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#0E3B2E]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={ayahSearching}
                      className="px-4 min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {ayahSearching ? 'جاري...' : 'بحث'}
                    </button>
                  </form>

                  {ayahSearchError && (
                    <p className="text-xs text-red-700 dark:text-red-400 text-center py-4">
                      {ayahSearchError}
                    </p>
                  )}

                  {!ayahSearching && hasSearchedAyah && !ayahSearchError && ayahResults.length === 0 && (
                    <p className="text-sm text-center text-[#5C6B63] py-8">
                      لم يُعثر على آيات مطابقة لـ «{ayahQuery}». جرّب كلمة أخرى دون تشكيل.
                    </p>
                  )}

                  <div className="space-y-2">
                    {ayahResults.map((item) => {
                      const key = `${item.surahNumber}:${item.numberInSurah}`;
                      const busy = resolvingKey === key;
                      return (
                        <button
                          key={item.number}
                          type="button"
                          onClick={() => handleSelectSearchResult(item)}
                          className="w-full text-right p-3.5 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px] text-[#93702C] dark:text-[#DFCFA9] font-semibold">
                            <span>
                              {item.surahName} · آية {toArabicDigits(item.numberInSurah)}
                            </span>
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <span>فتح الصفحة</span>
                            )}
                          </div>
                          <p className="font-quran text-lg leading-[1.85] text-[#0E3B2E] dark:text-[#F7F2E7]">
                            {item.text}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {indexTab === 'bookmarks' && (
                <div className="space-y-4">
                  {/* Saved Ayah Bookmarks (#39) */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                      علامات الآيات ({toArabicDigits(ayahBookmarks.length)})
                    </div>
                    {ayahBookmarks.length === 0 ? (
                      <p className="text-xs text-[#5C6B63] dark:text-[#8DA399] py-3 px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914]">
                        لا توجد آيات محفوظة بعد. اضغط على أي آية في «المصحف الميسّر» أو «تجويد» ثم أيقونة الفاصل.
                      </p>
                    ) : (
                      ayahBookmarks.map((ab) => (
                        <div
                          key={ab.key}
                          className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              pendingSelectAyahKeyRef.current = ab.key;
                              onChangePage(ab.page);
                              if (ab.page === page) {
                                setInspectorTab('tafsir');
                                setInspectedAyahRef({
                                  surahNumber: ab.surahNumber,
                                  numberInSurah: ab.numberInSurah,
                                });
                              }
                              setShowIndex(false);
                            }}
                            className="flex-1 text-right cursor-pointer min-w-0"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                              <span className="font-quran text-sm text-[#0E3B2E] dark:text-[#F7F2E7]">
                                {ab.surahName}
                              </span>
                              <span>· آية {toArabicDigits(ab.numberInSurah)}</span>
                              <span className="text-[#5C6B63] dark:text-[#8DA399]">
                                (ص {toArabicDigits(ab.page)})
                              </span>
                            </div>
                            <div className="font-quran text-sm text-[#1B2B25] dark:text-[#EDE5D2] truncate mt-0.5">
                              {ab.snippet}...
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAyahBookmarks(
                                toggleAyahBookmarkItem({
                                  key: ab.key,
                                  page: ab.page,
                                  surahNumber: ab.surahNumber,
                                  surahName: ab.surahName,
                                  numberInSurah: ab.numberInSurah,
                                  snippet: ab.snippet,
                                })
                              )
                            }
                            aria-label="حذف علامة الآية"
                            className="w-8 h-8 rounded-full flex items-center justify-center text-red-700 dark:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Saved Ayah Notes */}
                  {Object.keys(ayahNotes).length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                        ملحوظات الآيات ({toArabicDigits(Object.keys(ayahNotes).length)})
                      </div>
                      {Object.values(ayahNotes)
                        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                        .map((note) => (
                          <div
                            key={note.key}
                            className="flex items-start justify-between gap-2 p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739]"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onChangePage(note.page);
                                setShowIndex(false);
                              }}
                              className="flex-1 text-right cursor-pointer min-w-0"
                            >
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                                <span className="font-quran text-sm text-[#0E3B2E] dark:text-[#F7F2E7]">
                                  {note.surahName}
                                </span>
                                <span>· آية {toArabicDigits(note.numberInSurah)}</span>
                                <span className="text-[#5C6B63] dark:text-[#8DA399]">
                                  (ص {toArabicDigits(note.page)})
                                </span>
                              </div>
                              <div className="text-xs text-[#1B2B25] dark:text-[#EDE5D2] mt-1 line-clamp-2">
                                {note.text}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setAyahNotes(deleteAyahNoteItem(note.key))}
                              aria-label="حذف الملحوظة"
                              className="w-8 h-8 rounded-full flex items-center justify-center text-red-700 dark:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {/* Saved Page Bookmarks */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                      علامات الصفحات ({toArabicDigits(bookmarks.length)})
                    </div>
                    {bookmarks.length === 0 ? (
                      <p className="text-xs text-[#5C6B63] dark:text-[#8DA399] py-3 px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914]">
                        لا توجد فواصل صفحات محفوظة بعد. اضغط على أيقونة الفاصل أعلى الصفحة لحفظها.
                      </p>
                    ) : (
                      bookmarks.map((b) => (
                        <div
                          key={b.page}
                          className="flex items-center justify-between p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onChangePage(b.page);
                              setShowIndex(false);
                            }}
                            className="flex-1 text-right cursor-pointer"
                          >
                            <div className="font-quran text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                              {b.surahName}
                            </div>
                            <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                              صفحة {toArabicDigits(b.page)}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookmarks(toggleBookmarkItem(b.page, b.surahName))}
                            aria-label="حذف فاصل الصفحة"
                            className="w-8 h-8 rounded-full flex items-center justify-center text-red-700 dark:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {indexTab === 'jump' && (
                <form onSubmit={handleJumpSubmit} className="space-y-4 py-4">
                  <label className="block text-sm font-semibold text-[#0E3B2E] dark:text-[#F7F2E7]">
                    أدخل رقم الصفحة (١ إلى ٦٠٤):
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder="١ - ٦٠٤"
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-lg font-bold text-center tabular-nums outline-none focus:border-[#0E3B2E]"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-sm font-semibold cursor-pointer"
                  >
                    انتقال إلى الصفحة
                  </button>
                </form>
              )}

              {/* Appearance, Tajweed Colors, Font Size & Khatma Plan (#39) */}
              {indexTab === 'appearance' && (
                <div className="space-y-4">
                  {/* Tajweed Colors Toggle */}
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739]">
                    <div>
                      <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                        ألوان وأسماء أحكام التجويد
                      </div>
                      <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                        تشغيل أو إطفاء التلوين في تبويب «تجويد» والتفصيل
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!onUpdateSettings}
                      onClick={() =>
                        updateMushafSetting('tajweedColorsEnabled', !tajweedColorsEnabled)
                      }
                      className={`px-3.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                        tajweedColorsEnabled
                          ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                          : 'bg-black/10 dark:bg-white/10 text-[#5C6B63] dark:text-[#C8D3CD]'
                      }`}
                    >
                      {tajweedColorsEnabled ? 'مفعّلة' : 'متوقفة'}
                    </button>
                  </div>

                  {/* Minor Tajweed Rules Toggle */}
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739]">
                    <div>
                      <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                        أحكام التجويد الفرعية
                      </div>
                      <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                        إظهار همزة الوصل واللام الشمسية في صفحة التجويد
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMinorTajweed((v) => !v)}
                      className={`px-3.5 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                        showMinorTajweed
                          ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                          : 'bg-black/10 dark:bg-white/10 text-[#5C6B63] dark:text-[#C8D3CD]'
                      }`}
                    >
                      {showMinorTajweed ? 'مفعّلة' : 'متوقفة'}
                    </button>
                  </div>

                  {/* Mushaf Page Color Theme */}
                  <div className="p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] space-y-2.5">
                    <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                      لون صفحة المصحف
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {MUSHAF_THEME_LIST.map((t) => {
                        const active = settings.mushafTheme === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={!onUpdateSettings}
                            onClick={() => updateMushafSetting('mushafTheme', t.id)}
                            className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer ${
                              active
                                ? 'border-[#B89348] bg-[#B89348]/12 ring-1 ring-[#B89348]'
                                : 'border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348]/60'
                            }`}
                          >
                            <span
                              className="w-8 h-8 rounded-full border border-black/15 flex items-center justify-center shadow-inner"
                              style={{ backgroundColor: t.swatch }}
                            >
                              {active && (
                                <Check
                                  className={`w-4 h-4 ${
                                    t.id === 'night' ? 'text-[#DFCFA9]' : 'text-[#0E3B2E]'
                                  }`}
                                />
                              )}
                            </span>
                            <span className="text-[11px] font-semibold text-[#0E3B2E] dark:text-[#F7F2E7]">
                              {t.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Font Scale */}
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739]">
                    <div>
                      <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                        حجم خط المصحف
                      </div>
                      <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                        ينطبق على صفحات التجويد والمصحف الميسّر والتفسير
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!onUpdateSettings || mushafFontScale <= 0.85}
                        onClick={() =>
                          updateMushafSetting(
                            'mushafFontScale',
                            Math.max(0.85, Number((mushafFontScale - 0.1).toFixed(2)))
                          )
                        }
                        aria-label="تصغير الخط"
                        className="w-9 h-9 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="min-w-[44px] text-center text-xs font-bold tabular-nums text-[#0E3B2E] dark:text-[#DFCFA9]">
                        {toArabicDigits(Math.round(mushafFontScale * 100))}٪
                      </span>
                      <button
                        type="button"
                        disabled={!onUpdateSettings || mushafFontScale >= 1.45}
                        onClick={() =>
                          updateMushafSetting(
                            'mushafFontScale',
                            Math.min(1.45, Number((mushafFontScale + 0.1).toFixed(2)))
                          )
                        }
                        aria-label="تكبير الخط"
                        className="w-9 h-9 rounded-xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Khatma Plan */}
                  <div className="p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                        خطة الختمة والهدف اليومي
                      </span>
                      <span className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
                        {toArabicDigits(khatmaDailyPages)} صفحة/يوم
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[7, 15, 30, 60, 90].map((days) => {
                        const active = khatmaTargetDays === days;
                        return (
                          <button
                            key={days}
                            type="button"
                            disabled={!onUpdateSettings}
                            onClick={() => updateMushafSetting('khatmaTargetDays', days)}
                            className={`min-h-[36px] rounded-xl text-[11px] font-bold cursor-pointer tabular-nums ${
                              active
                                ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                                : 'bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63] dark:text-[#C8D3CD]'
                            }`}
                          >
                            {toArabicDigits(days)} يوم
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] leading-relaxed">
                      المتبقي: {toArabicDigits(khatmaRemainingPages)} صفحة · المتوقع للختم وفق هدفك
                      اليومي: {toArabicDigits(khatmaEstimatedDays)} يومًا.
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Selection Action Bar */}
      {selectedAyahRefs.length > 0 && (
        <div className="fixed bottom-16 inset-x-0 z-[65] flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto px-3.5 py-2 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] border border-[#B89348] shadow-2xl flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-bold text-[#DFCFA9]">
              تم تحديد {toArabicDigits(selectedAyahRefs.length)} آية
            </span>
            <div className="flex items-center gap-1.5">
              {selectedAyahRefs.length === 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedAyahRefs[0];
                      setRulingsAyah(null);
                      setInspectorTab('tafsir');
                      setInspectedAyahRef(target);
                      setSelectedAyahRefs([]);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[#F7F2E7] text-xs font-semibold cursor-pointer"
                  >
                    التفسير
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedAyahRefs[0];
                      handleToggleVoiceTasmee(`${target.surahNumber}:${target.numberInSurah}`);
                      setSelectedAyahRefs([]);
                    }}
                    aria-label={showVoiceTasmee ? 'إغلاق التسميع بالصوت' : 'تسميع بالصوت'}
                    aria-pressed={showVoiceTasmee}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                      showVoiceTasmee
                        ? 'bg-[#B89348] text-[#08271E]'
                        : 'bg-white/15 hover:bg-white/25 text-[#F7F2E7]'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>تسميع بالصوت</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedAyahRefs[0];
                      setRulingsAyah(target);
                      setSelectedAyahRefs([]);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[#F7F2E7] text-xs font-semibold cursor-pointer"
                  >
                    التجويد
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => void handleSelectionPlayClick()}
                className="px-3.5 py-1.5 rounded-xl bg-[#B89348] text-[#08271E] text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>تشغيل</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedAyahRefs([])}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[#F7F2E7] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Play Scope Modal ("الاستماع إلى؟") */}
      {showPlayScopeModal && selectedAyahRefs.length > 0 && (() => {
        const target = selectedAyahRefs[0];
        const sInfo = surahs.find((s) => s.id === target.surahNumber) || currentSurahInfo;
        return (
          <MushafPlayScopeModal
            surahName={sInfo.name}
            surahNumber={target.surahNumber}
            ayahNumber={target.numberInSurah}
            page={page}
            juzName={`الجزء ${toArabicDigits(currentJuzInfo.id)}`}
            maxAyahInSurah={sInfo.ayahs}
            onSelectScope={handleScopeSelect}
            onClose={() => setShowPlayScopeModal(false)}
          />
        );
      })()}
    </div>
  );
};
