import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import juzsRaw from '../data/juzs.json';
import surahsRaw from '../data/surahs.json';
import {
  getInstantHadrAudioSrc,
  getManualCachedAudioUrl,
} from '../lib/offlinePrefetch';
import {
  fetchPageEdition,
  getCachedAudioObjectUrl,
  getInstantSurahAudioSrc,
  getReciterAyahUrl,
  isFullSurahOnlyReciter,
  normalizeReciterId,
  RECITERS,
} from '../lib/quranApi';
import { JuzInfo, QuranAyah, ReciterId, SurahInfo } from '../types';

const surahs = surahsRaw as SurahInfo[];
const juzs = juzsRaw as JuzInfo[];

export type AudioPlayMode = 'surah' | 'ayahs';

export interface SavedAudioResume {
  reciter: ReciterId;
  surahId: number;
  surahName: string;
  currentTime: number;
  duration: number;
  updatedAt: number;
}

interface AudioResumeStore {
  last: SavedAudioResume | null;
  byKey: Record<string, SavedAudioResume>;
}

const AUDIO_RESUME_STORAGE_KEY = 'majed_audio_resume_v1';

function readResumeStore(): AudioResumeStore {
  try {
    const raw = localStorage.getItem(AUDIO_RESUME_STORAGE_KEY);
    if (!raw) return { last: null, byKey: {} };
    const parsed = JSON.parse(raw) as Partial<AudioResumeStore>;
    return {
      last: parsed?.last && Number.isFinite(parsed.last.currentTime) ? parsed.last : null,
      byKey: parsed?.byKey && typeof parsed.byKey === 'object' ? parsed.byKey : {},
    };
  } catch {
    return { last: null, byKey: {} };
  }
}

function writeResumeStore(store: AudioResumeStore): void {
  try {
    localStorage.setItem(AUDIO_RESUME_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

interface AudioContextValue {
  reciter: ReciterId;
  setReciter: (reciter: ReciterId) => void;
  mode: AudioPlayMode;
  currentSurah: SurahInfo | null;
  activePage: number | null;
  activeJuz: number | null;
  activeAyahs: QuranAyah[];
  activeAyahIdx: number;
  activeAyahKey: string | null;
  ayahsLoading: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  playbackRate: number;
  repeatOne: boolean;
  sleepMinutesLeft: number | null;
  savedResume: SavedAudioResume | null;
  getSavedTimeForSurah: (surahId: number, targetReciter?: ReciterId) => number;
  resumeSavedPlayback: () => void;
  playSurah: (surahNumber: number, overrideReciter?: ReciterId, startAtSec?: number) => void;
  playPage: (pageNumber: number, targetSurahId?: number) => void;
  playJuz: (juzNumber: number) => void;
  playSurahWithHighlight: (surahNumber: number) => void;
  jumpToAyah: (idx: number) => void;
  stepPage: (delta: -1 | 1) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  toggleRepeat: () => void;
  playNext: () => void;
  playPrev: () => void;
  setSleepTimer: (minutes: number | null) => void;
  stopAndClose: () => void;
}

const AudioPlayerContext = createContext<AudioContextValue | null>(null);

function resolveJuzForPage(page: number): number {
  let found = 1;
  for (const j of juzs) {
    if (j.page <= page) found = j.id;
    else break;
  }
  return found;
}

function resolveSurahForPage(page: number): SurahInfo {
  return surahs.find((s) => page >= s.startPage && page <= s.endPage) || surahs[0];
}

export function AudioPlayerProvider({
  reciter = 'yasser-salama',
  onChangeReciter,
  children,
}: {
  reciter?: ReciterId;
  onChangeReciter?: (next: ReciterId) => void;
  children: React.ReactNode;
}) {
  const safeReciter = normalizeReciterId(reciter);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [mode, setMode] = useState<AudioPlayMode>('surah');
  const [currentSurah, setCurrentSurah] = useState<SurahInfo | null>(null);
  const [activePage, setActivePage] = useState<number | null>(null);
  const [activeJuz, setActiveJuz] = useState<number | null>(null);
  const [activeAyahs, setActiveAyahs] = useState<QuranAyah[]>([]);
  const [activeAyahIdx, setActiveAyahIdx] = useState<number>(-1);
  const [activeAyahKey, setActiveAyahKey] = useState<string | null>(null);
  const [ayahsLoading, setAyahsLoading] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setRateState] = useState(1);
  const [repeatOne, setRepeatOne] = useState(false);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [savedResume, setSavedResume] = useState<SavedAudioResume | null>(() => {
    const store = readResumeStore();
    return store.last && store.last.currentTime >= 2 ? store.last : null;
  });
  const lastSavedTickRef = useRef<number>(0);

  const reciterRef = useRef<ReciterId>(safeReciter);
  reciterRef.current = safeReciter;
  const modeRef = useRef<AudioPlayMode>(mode);
  modeRef.current = mode;
  const repeatRef = useRef(repeatOne);
  repeatRef.current = repeatOne;
  const currentSurahRef = useRef(currentSurah);
  currentSurahRef.current = currentSurah;
  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;
  const activePageRef = useRef<number | null>(activePage);
  activePageRef.current = activePage;
  const activeAyahsRef = useRef<QuranAyah[]>(activeAyahs);
  activeAyahsRef.current = activeAyahs;
  const activeAyahIdxRef = useRef<number>(activeAyahIdx);
  activeAyahIdxRef.current = activeAyahIdx;

  const onEndedActionRef = useRef<() => void>(() => {});
  const audioCleanupRef = useRef<(() => void) | null>(null);

  const persistSurahPosition = useCallback(
    (audio: HTMLAudioElement, force = false) => {
      if (modeRef.current !== 'surah') return;
      const cur = currentSurahRef.current;
      if (!cur) return;
      const t = audio.currentTime;
      const d = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (!Number.isFinite(t) || t < 2) return;
      const now = Date.now();
      if (!force && now - lastSavedTickRef.current < 2000) return;
      lastSavedTickRef.current = now;
      const entry: SavedAudioResume = {
        reciter: reciterRef.current,
        surahId: cur.id,
        surahName: cur.name,
        currentTime: Math.max(0, Math.floor(t)),
        duration: d > 0 ? Math.floor(d) : 0,
        updatedAt: now,
      };
      const store = readResumeStore();
      store.last = entry;
      store.byKey[`${entry.reciter}:${entry.surahId}`] = entry;
      writeResumeStore(store);
      setSavedResume(entry);
    },
    []
  );

  const clearSavedPositionForSurah = useCallback((rec: ReciterId, surahId: number) => {
    const store = readResumeStore();
    delete store.byKey[`${rec}:${surahId}`];
    if (store.last && store.last.reciter === rec && store.last.surahId === surahId) {
      store.last = null;
      setSavedResume(null);
    }
    writeResumeStore(store);
  }, []);

  const getSavedTimeForSurah = useCallback(
    (surahId: number, targetReciter?: ReciterId): number => {
      const rec = normalizeReciterId(targetReciter || reciterRef.current);
      const store = readResumeStore();
      const hit = store.byKey[`${rec}:${surahId}`];
      if (!hit || hit.currentTime < 2) return 0;
      if (hit.duration > 0 && hit.currentTime >= hit.duration - 2) return 0;
      return hit.currentTime;
    },
    []
  );

  const attachAudioInstance = useCallback(
    (audio: HTMLAudioElement) => {
      if (audioCleanupRef.current) {
        audioCleanupRef.current();
        audioCleanupRef.current = null;
      }
      audioRef.current = audio;

      const onTimeUpdate = () => {
        setCurrentTime(audio.currentTime);
        persistSurahPosition(audio, false);
        try {
          if (
            typeof navigator !== 'undefined' &&
            'mediaSession' in navigator &&
            typeof navigator.mediaSession.setPositionState === 'function' &&
            Number.isFinite(audio.duration) &&
            audio.duration > 0
          ) {
            navigator.mediaSession.setPositionState({
              duration: audio.duration,
              playbackRate: audio.playbackRate || 1,
              position: Math.min(audio.duration, Math.max(0, audio.currentTime)),
            });
          }
        } catch {
          // ignore unsupported positionState
        }
      };
      const onLoadedMetadata = () => setDuration(audio.duration || 0);
      const onWaiting = () => setIsLoading(true);
      const onCanPlay = () => setIsLoading(false);
      const onPlaying = () => {
        setIsLoading(false);
        setIsPlaying(true);
        setError(null);
      };
      const onPause = () => {
        setIsPlaying(false);
        persistSurahPosition(audio, true);
      };
      const onError = () => {
        setIsLoading(false);
        setIsPlaying(false);
        setError('تعذر تحميل الملف الصوتي. تأكد من اتصالك بالإنترنت.');
      };
    const onEnded = () => {
      onEndedActionRef.current();
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    audioCleanupRef.current = () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
    };

    return audio;
  }, [persistSurahPosition]);

  const ensureAudio = useCallback(
    (directUrl?: string) => {
      if (directUrl !== undefined) {
        const fresh = new Audio(directUrl);
        return attachAudioInstance(fresh);
      }
      if (!audioRef.current) {
        const created = new Audio();
        created.preload = 'auto';
        return attachAudioInstance(created);
      }
      return audioRef.current;
    },
    [attachAudioInstance]
  );

  // Play a specific ayah inside an ayah list without auto-saving to cache (#62)
  const playAyahFromList = useCallback((list: QuranAyah[], idx: number) => {
    const ayah = list[idx];
    if (!ayah) return;
    const activeRec = reciterRef.current;
    if (isFullSurahOnlyReciter(activeRec)) {
      const targetInfo = surahs.find((s) => s.id === ayah.surah.number) || resolveSurahForPage(ayah.page);
      const src = getInstantSurahAudioSrc(targetInfo.id, activeRec);
      const freshAudio = ensureAudio(src);
      setMode('surah');
      setCurrentSurah(targetInfo);
      setActivePage(targetInfo.startPage);
      setActiveJuz(resolveJuzForPage(targetInfo.startPage));
      setActiveAyahs([]);
      setActiveAyahIdx(-1);
      setActiveAyahKey(null);
      setError(null);
      setIsLoading(true);
      setCurrentTime(0);
      setDuration(0);
      freshAudio.playbackRate = rateRef.current;
      freshAudio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setError(`تعذر تشغيل السورة بصوت ${RECITERS[activeRec].name}.`);
        })
        .finally(() => setIsLoading(false));
      return;
    }
    const audio = ensureAudio();
    const key = `${ayah.surah.number}:${ayah.numberInSurah}`;
    const remoteUrl = getReciterAyahUrl(activeRec, ayah.surah.number, ayah.numberInSurah);
    const src = getInstantHadrAudioSrc(remoteUrl);

    setMode('ayahs');
    setActiveAyahIdx(idx);
    setActiveAyahKey(key);
    setCurrentSurah(surahs.find((s) => s.id === ayah.surah.number) || resolveSurahForPage(ayah.page));
    setActivePage(ayah.page);
    setActiveJuz(resolveJuzForPage(ayah.page));
    setError(null);
    setIsLoading(true);
    setCurrentTime(0);
    setDuration(0);

    audio.src = src;
    audio.playbackRate = rateRef.current;
    audio.load();
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
      })
      .catch(async () => {
        // Offline fallback: read-only check of manually downloaded ayahs
        const cachedFallback = await getManualCachedAudioUrl(remoteUrl);
        if (cachedFallback && cachedFallback !== src) {
          try {
            audio.src = cachedFallback;
            audio.playbackRate = rateRef.current;
            audio.load();
            await audio.play();
            setIsPlaying(true);
            return;
          } catch {
            // fall through to error
          }
        }
        setIsPlaying(false);
        setError(`تعذر تشغيل الآية بصوت ${RECITERS[activeRec].name}.`);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  /** Play full Surah using active reciter directly via new Audio(url) with optional resume offset */
  const playSurah = useCallback(
    (surahNumber: number, overrideReciter?: ReciterId, startAtSec = 0) => {
      const info = surahs.find((s) => s.id === surahNumber);
      if (!info) return;
      const activeRec = normalizeReciterId(overrideReciter || reciterRef.current);
      const src = getInstantSurahAudioSrc(surahNumber, activeRec);
      const audio = ensureAudio(src);
      const safeStart = Number.isFinite(startAtSec) && startAtSec > 0 ? startAtSec : 0;

      if (overrideReciter && overrideReciter !== reciterRef.current) {
        reciterRef.current = activeRec;
      }

      setMode('surah');
      setCurrentSurah(info);
      setActivePage(info.startPage);
      setActiveJuz(resolveJuzForPage(info.startPage));
      setActiveAyahs([]);
      setActiveAyahIdx(-1);
      setActiveAyahKey(null);
      setError(null);
      setIsLoading(true);
      setCurrentTime(safeStart);
      setDuration(0);

      const applySeekIfNeeded = () => {
        if (safeStart <= 0) return;
        const seekNow = () => {
          try {
            const target =
              Number.isFinite(audio.duration) && audio.duration > 0
                ? Math.min(safeStart, Math.max(0, audio.duration - 1))
                : safeStart;
            audio.currentTime = target;
            setCurrentTime(target);
          } catch {
            // ignore seek failure before metadata
          }
        };
        if (audio.readyState >= 1) {
          seekNow();
        } else {
          audio.addEventListener('loadedmetadata', seekNow, { once: true });
        }
      };

      applySeekIfNeeded();
      audio.playbackRate = rateRef.current;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch(async () => {
          // Offline fallback: read-only check of manually downloaded Surah MP3
          const cachedUrl = await getCachedAudioObjectUrl(surahNumber, activeRec);
          if (cachedUrl && cachedUrl !== src) {
            try {
              const offlineAudio = ensureAudio(cachedUrl);
              if (safeStart > 0) {
                const seekOffline = () => {
                  try {
                    offlineAudio.currentTime = safeStart;
                  } catch {
                    // ignore
                  }
                };
                offlineAudio.addEventListener('loadedmetadata', seekOffline, { once: true });
              }
              offlineAudio.playbackRate = rateRef.current;
              await offlineAudio.play();
              setIsPlaying(true);
              return;
            } catch {
              // fall through
            }
          }
          setIsPlaying(false);
          setError('تعذر تشغيل التلاوة حاليًا، تحقق من الاتصال بالإنترنت أو حمّل السورة يدويًا.');
        })
        .finally(() => {
          setIsLoading(false);
        });
    },
    [ensureAudio]
  );

  const resumeSavedPlayback = useCallback(() => {
    const store = readResumeStore();
    const target = store.last;
    if (!target) return;
    if (target.reciter !== reciterRef.current) {
      reciterRef.current = target.reciter;
      onChangeReciter?.(target.reciter);
    }
    playSurah(target.surahId, target.reciter, target.currentTime);
  }, [onChangeReciter, playSurah]);

  /** Load a Mushaf page (1..604) and recite its ayahs sequentially with live highlighting */
  const playPage = useCallback(
    (pageNumber: number, targetSurahId?: number) => {
      const p = Math.min(604, Math.max(1, pageNumber));
      const info = targetSurahId
        ? surahs.find((s) => s.id === targetSurahId) || resolveSurahForPage(p)
        : resolveSurahForPage(p);

      // Full-surah-only reciters (e.g. ياسر سلامة (حدر)) always play the full surah from start
      if (isFullSurahOnlyReciter(reciterRef.current)) {
        playSurah(info.id, reciterRef.current);
        return;
      }

      // Prime audio element synchronously on tap gesture
      ensureAudio();

      setMode('ayahs');
      setCurrentSurah(info);
      setActivePage(p);
      setActiveJuz(resolveJuzForPage(p));
      setError(null);
      setAyahsLoading(true);
      setIsLoading(true);

      fetchPageEdition(p, 'quran-uthmani')
        .then((ayahs) => {
          if (!ayahs.length) {
            setError('تعذر تحميل آيات هذه الصفحة.');
            setIsLoading(false);
            return;
          }
          setActiveAyahs(ayahs);
          const startIdx = targetSurahId
            ? Math.max(
                0,
                ayahs.findIndex((a) => a.surah.number === targetSurahId && a.numberInSurah === 1)
              )
            : 0;
          playAyahFromList(ayahs, startIdx);
        })
        .catch(() => {
          setIsPlaying(false);
          setIsLoading(false);
          setError('تعذر تحميل نص آيات الصفحة. تحقق من الاتصال أو افتحها مرة واحدة لحفظها.');
        })
        .finally(() => {
          setAyahsLoading(false);
        });
    },
    [playAyahFromList, playSurah]
  );

  const playJuz = useCallback(
    (juzNumber: number) => {
      const j = juzs.find((x) => x.id === juzNumber) || juzs[0];
      if (isFullSurahOnlyReciter(reciterRef.current)) {
        playSurah(j.surahNumber, reciterRef.current);
        return;
      }
      playPage(j.page);
    },
    [playPage, playSurah]
  );

  const playSurahWithHighlight = useCallback(
    (surahNumber: number) => {
      const s = surahs.find((x) => x.id === surahNumber);
      if (!s) return;
      if (isFullSurahOnlyReciter(reciterRef.current)) {
        playSurah(s.id, reciterRef.current);
        return;
      }
      playPage(s.startPage, s.id);
    },
    [playPage, playSurah]
  );

  const jumpToAyah = useCallback(
    (idx: number) => {
      const list = activeAyahsRef.current;
      if (idx >= 0 && idx < list.length) {
        playAyahFromList(list, idx);
      }
    },
    [playAyahFromList]
  );

  const stepPage = useCallback(
    (delta: -1 | 1) => {
      const cur = activePageRef.current || 1;
      const next = cur + delta;
      if (next >= 1 && next <= 604) {
        playPage(next);
      }
    },
    [playPage]
  );

  useEffect(() => {
    onEndedActionRef.current = () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (modeRef.current === 'ayahs') {
        const list = activeAyahsRef.current;
        const idx = activeAyahIdxRef.current;
        if (repeatRef.current && idx >= 0 && list[idx]) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
          return;
        }
        if (idx + 1 < list.length) {
          playAyahFromList(list, idx + 1);
        } else {
          const curPage = activePageRef.current || 1;
          if (curPage < 604) {
            playPage(curPage + 1);
          } else {
            setIsPlaying(false);
          }
        }
        return;
      }

      const cur = currentSurahRef.current;
      if (!cur) return;
      if (repeatRef.current) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        clearSavedPositionForSurah(reciterRef.current, cur.id);
        if (cur.id < 114) {
          playSurah(cur.id + 1);
        } else {
          setIsPlaying(false);
        }
      }
    };
  }, [clearSavedPositionForSurah, playAyahFromList, playPage, playSurah]);

  useEffect(() => {
    return () => {
      if (audioCleanupRef.current) {
        audioCleanupRef.current();
        audioCleanupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!sleepEndAt) {
      setSleepMinutesLeft(null);
      return;
    }
    const tick = () => {
      const diffMs = sleepEndAt - Date.now();
      if (diffMs <= 0) {
        audioRef.current?.pause();
        setIsPlaying(false);
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
      } else {
        setSleepMinutesLeft(Math.ceil(diffMs / 60000));
      }
    };
    tick();
    const timer = window.setInterval(tick, 15000);
    return () => window.clearInterval(timer);
  }, [sleepEndAt]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentSurah) return;
    if (audio.paused) {
      audio.play().catch(() => {
        setError('تعذر متابعة التشغيل، تحقق من الاتصال.');
      });
    } else {
      audio.pause();
    }
  }, [currentSurah]);

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || 0));
      setCurrentTime(audio.currentTime);
      persistSurahPosition(audio, true);
    },
    [persistSurahPosition]
  );

  const setPlaybackRate = useCallback((rate: number) => {
    setRateState(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const toggleRepeat = useCallback(() => setRepeatOne((r) => !r), []);

  const playNext = useCallback(() => {
    if (modeRef.current === 'ayahs') {
      const list = activeAyahsRef.current;
      const idx = activeAyahIdxRef.current;
      if (idx + 1 < list.length) {
        playAyahFromList(list, idx + 1);
      } else if ((activePageRef.current || 1) < 604) {
        playPage((activePageRef.current || 1) + 1);
      }
      return;
    }
    if (!currentSurah) return;
    playSurah(currentSurah.id >= 114 ? 1 : currentSurah.id + 1);
  }, [currentSurah, playAyahFromList, playPage, playSurah]);

  const playPrev = useCallback(() => {
    if (modeRef.current === 'ayahs') {
      const list = activeAyahsRef.current;
      const idx = activeAyahIdxRef.current;
      if (idx > 0) {
        playAyahFromList(list, idx - 1);
      } else if ((activePageRef.current || 1) > 1) {
        playPage((activePageRef.current || 1) - 1);
      }
      return;
    }
    if (!currentSurah) return;
    playSurah(currentSurah.id <= 1 ? 114 : currentSurah.id - 1);
  }, [currentSurah, playAyahFromList, playPage, playSurah]);

  const setSleepTimer = useCallback((minutes: number | null) => {
    if (!minutes) {
      setSleepEndAt(null);
      setSleepMinutesLeft(null);
    } else {
      setSleepEndAt(Date.now() + minutes * 60000);
    }
  }, []);

  const stopAndClose = useCallback(() => {
    if (audioRef.current) {
      persistSurahPosition(audioRef.current, true);
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setCurrentSurah(null);
    setActivePage(null);
    setActiveJuz(null);
    setActiveAyahs([]);
    setActiveAyahIdx(-1);
    setActiveAyahKey(null);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
    setSleepEndAt(null);
  }, [persistSurahPosition]);

  // Persist position on page hide / unload so user can always resume from exact spot
  useEffect(() => {
    const handleHide = () => {
      if (audioRef.current) persistSurahPosition(audioRef.current, true);
    };
    window.addEventListener('pagehide', handleHide);
    window.addEventListener('beforeunload', handleHide);
    return () => {
      window.removeEventListener('pagehide', handleHide);
      window.removeEventListener('beforeunload', handleHide);
    };
  }, [persistSurahPosition]);

  // Media Session API for background playback & lock-screen controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!currentSurah) {
      ms.playbackState = 'none';
      return;
    }
    try {
      const recInfo = RECITERS[safeReciter];
      const activeAyah =
        mode === 'ayahs' && activeAyahIdx >= 0 ? activeAyahs[activeAyahIdx] : null;
      ms.metadata = new MediaMetadata({
        title: activeAyah
          ? `${currentSurah.name} · آية ${activeAyah.numberInSurah}`
          : currentSurah.name,
        artist: recInfo.name,
        album: `أذكار للمسلم · ${recInfo.style}`,
      });
      ms.playbackState = isPlaying ? 'playing' : 'paused';
      ms.setActionHandler('play', () => {
        audioRef.current?.play().catch(() => {});
      });
      ms.setActionHandler('pause', () => {
        audioRef.current?.pause();
      });
      ms.setActionHandler('previoustrack', () => playPrev());
      ms.setActionHandler('nexttrack', () => playNext());
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seek(details.seekTime);
      });
      ms.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 10;
        if (audioRef.current) seek(audioRef.current.currentTime - offset);
      });
      ms.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || 10;
        if (audioRef.current) seek(audioRef.current.currentTime + offset);
      });
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [activeAyahIdx, activeAyahs, currentSurah, isPlaying, mode, playNext, playPrev, safeReciter, seek]);

  const setReciter = useCallback(
    (next: ReciterId) => {
      if (next === reciterRef.current) return;
      reciterRef.current = next;
      onChangeReciter?.(next);
      // If currently playing or loaded, switch stream to the newly chosen reciter smoothly
      if (currentSurahRef.current && (modeRef.current === 'surah' || isFullSurahOnlyReciter(next))) {
        playSurah(currentSurahRef.current.id, next);
      } else if (modeRef.current === 'ayahs' && activeAyahsRef.current.length && activeAyahIdxRef.current >= 0) {
        playAyahFromList(activeAyahsRef.current, activeAyahIdxRef.current);
      }
    },
    [onChangeReciter, playAyahFromList, playSurah]
  );

  return (
    <AudioPlayerContext.Provider
      value={{
        reciter: safeReciter,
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
        savedResume,
        getSavedTimeForSurah,
        resumeSavedPlayback,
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
        stopAndClose,
      }}
    >
      {children}
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer() {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) throw new Error('useAudioPlayer must be used inside AudioPlayerProvider');
  return ctx;
}

export function formatAudioTime(sec: number): string {
  if (!sec || Number.isNaN(sec)) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
