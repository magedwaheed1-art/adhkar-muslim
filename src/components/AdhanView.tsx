import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Star,
  Trash2,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  ADHAN_TRACKS,
  AdhanTrack,
  AdhanType,
  deleteAdhanOffline,
  downloadAdhanOffline,
  formatAdhanTime,
  formatBytesArabic,
  getAdhanCacheStatus,
  getAdhanPlaybackSrc,
  getDefaultAdhanType,
  setDefaultAdhanType,
} from '../lib/adhanAudio';

type CacheState = Record<AdhanType, { cached: boolean; bytes: number }>;

export const AdhanView: React.FC = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [defaultAdhan, setDefaultAdhan] = useState<AdhanType>(() => getDefaultAdhanType());
  const [activeTrack, setActiveTrack] = useState<AdhanType | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [durations, setDurations] = useState<Record<AdhanType, number>>({
    full: 154,
    short: 16.8,
  });
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [expandedText, setExpandedText] = useState<boolean>(false);

  const [cacheState, setCacheState] = useState<CacheState>({
    full: { cached: false, bytes: 0 },
    short: { cached: false, bytes: 0 },
  });
  const [downloadProgress, setDownloadProgress] = useState<Partial<Record<AdhanType, number>>>({});
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const activeTrackRef = useRef<AdhanType | null>(null);
  activeTrackRef.current = activeTrack;

  const showTempMessage = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  // Load current offline cache status
  useEffect(() => {
    let mounted = true;
    getAdhanCacheStatus().then((status) => {
      if (mounted) setCacheState(status);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Create isolated standalone HTMLAudioElement so Quran/Radio AudioContext stays untouched
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };
    const handleLoadedMetadata = () => {
      const current = activeTrackRef.current;
      if (current && Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurations((prev) => ({ ...prev, [current]: audio.duration }));
      }
    };
    const handleWaiting = () => setIsBuffering(true);
    const handleCanPlay = () => setIsBuffering(false);
    const handlePlaying = () => {
      setIsBuffering(false);
      setIsPlaying(true);
      setPlaybackError(null);
    };
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const handleError = () => {
      setIsBuffering(false);
      setIsPlaying(false);
      setPlaybackError('تعذر تشغيل هذا التسجيل المضمّن. أعد المحاولة بعد التحقق من إعدادات الصوت.');
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audioRef.current = null;
    };
  }, []);

  const handleTogglePlay = async (track: AdhanTrack) => {
    const audio = audioRef.current;
    if (!audio) return;
    setPlaybackError(null);

    if (activeTrack === track.id) {
      if (isPlaying) {
        audio.pause();
      } else {
        try {
          setIsBuffering(true);
          await audio.play();
        } catch {
          setIsBuffering(false);
          setPlaybackError('تعذر بدء التشغيل. حاول الضغط مرة أخرى.');
        }
      }
      return;
    }

    // Switch cleanly to the other track
    audio.pause();
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveTrack(track.id);
    activeTrackRef.current = track.id;
    setIsBuffering(true);

    try {
      const src = await getAdhanPlaybackSrc(track.id);
      if (activeTrackRef.current !== track.id) return;
      audio.src = src;
      audio.currentTime = 0;
      await audio.play();
    } catch {
      if (activeTrackRef.current === track.id) {
        setIsBuffering(false);
        setIsPlaying(false);
        setPlaybackError('تعذر تشغيل هذا التسجيل المضمّن. أعد المحاولة بعد التحقق من إعدادات الصوت.');
      }
    }
  };

  const handleResetTrack = (trackId: AdhanType) => {
    const audio = audioRef.current;
    if (!audio || activeTrack !== trackId) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleSeek = (trackId: AdhanType, value: number) => {
    const audio = audioRef.current;
    if (!audio || activeTrack !== trackId) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const handleSelectDefault = (type: AdhanType) => {
    setDefaultAdhan(type);
    setDefaultAdhanType(type);
    const title = ADHAN_TRACKS.find((track) => track.id === type)?.title ?? 'الأذان';
    showTempMessage(`تم تعيين «${title}» كأذان افتراضي`);
  };

  const handleDownloadOne = async (type: AdhanType) => {
    setDownloadError(null);
    setDownloadProgress((prev) => ({ ...prev, [type]: 0 }));
    try {
      const bytes = await downloadAdhanOffline(type, (pct) => {
        setDownloadProgress((prev) => ({ ...prev, [type]: pct }));
      });
      setCacheState((prev) => ({
        ...prev,
        [type]: { cached: true, bytes },
      }));
      showTempMessage('تم حفظ التسجيل بنجاح للعمل بدون إنترنت');
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'تعذر تحميل التسجيل. حاول مجددًا.'
      );
    } finally {
      setDownloadProgress((prev) => {
        const next = { ...prev };
        delete next[type];
        return next;
      });
    }
  };

  const handleDownloadAll = async () => {
    setDownloadError(null);
    setIsDownloadingAll(true);
    const failures: string[] = [];
    try {
      for (const track of ADHAN_TRACKS) {
        if (cacheState[track.id].cached) continue;
        setDownloadProgress((prev) => ({ ...prev, [track.id]: 0 }));
        try {
          const bytes = await downloadAdhanOffline(track.id, (pct) => {
            setDownloadProgress((prev) => ({ ...prev, [track.id]: pct }));
          });
          setCacheState((prev) => ({
            ...prev,
            [track.id]: { cached: true, bytes },
          }));
        } catch (err) {
          const detail = err instanceof Error ? err.message : 'تعذر تحميل التسجيل';
          failures.push(`${track.title}: ${detail}`);
        } finally {
          setDownloadProgress((prev) => {
            const next = { ...prev };
            delete next[track.id];
            return next;
          });
        }
      }
      if (failures.length) {
        setDownloadError(`تعذر تحميل بعض التسجيلات: ${failures.join(' · ')}`);
      } else {
        showTempMessage('تم حفظ جميع تسجيلات الأذان للعمل بدون إنترنت');
      }
    } finally {
      setIsDownloadingAll(false);
      setDownloadProgress({});
    }
  };

  const handleDeleteOne = async (type: AdhanType) => {
    await deleteAdhanOffline(type);
    setCacheState((prev) => ({
      ...prev,
      [type]: { cached: false, bytes: 0 },
    }));
    showTempMessage('تم حذف التسجيل من الذاكرة المحلية');
  };

  const allCached = ADHAN_TRACKS.every((track) => cacheState[track.id].cached);
  const totalCachedBytes = Object.values(cacheState).reduce((total, track) => total + track.bytes, 0);
  const defaultLabel = ADHAN_TRACKS.find((track) => track.id === defaultAdhan)?.title ?? 'الأذان الكامل';

  return (
    <div className="space-y-4">
      {/* Compact Hero Header */}
      <section className="rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] border border-[#B89348]/40 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#B89348]/20 border border-[#DFCFA9]/30 text-[#DFCFA9] flex items-center justify-center shrink-0">
              <Volume2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-quran text-xl sm:text-2xl font-bold text-[#FFFCF5] leading-tight">
                الأذان الشرعي
              </h2>
              <p className="text-xs text-[#DFCFA9]/90 mt-1">
                اختر الأذان الكامل أو المختصر، وكلاهما مضمّن للاستماع والإشعارات دون إنترنت
              </p>
              <div className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-lg bg-[#08271E]/80 border border-[#DFCFA9]/25 text-[11px] font-semibold text-[#DFCFA9]">
                <Star className="w-3.5 h-3.5 text-[#B89348]" />
                <span>الافتراضي الحالي: {defaultLabel}</span>
              </div>
            </div>
          </div>

          <div className="shrink-0">
            {allCached ? (
              <div className="inline-flex items-center gap-2 px-3.5 min-h-[42px] rounded-xl bg-[#175943] border border-[#DFCFA9]/30 text-xs font-bold text-[#FFFCF5]">
                <CheckCircle2 className="w-4 h-4 text-[#DFCFA9] shrink-0" />
                <span>محفوظ بالكامل بدون نت ({formatBytesArabic(totalCachedBytes)})</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDownloadAll}
                disabled={isDownloadingAll}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#B89348] hover:bg-[#C9A355] disabled:opacity-70 text-[#08271E] text-xs font-bold cursor-pointer transition-colors"
              >
                {isDownloadingAll ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isDownloadingAll ? 'جاري التحميل...' : 'تحميل جميع التسجيلات للعمل دون إنترنت'}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Feedback banners */}
      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0E3B2E]/10 dark:bg-[#175943]/40 border border-[#0E3B2E]/20 dark:border-[#B89348]/40 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9]"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {(downloadError || playbackError) && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {downloadError || playbackError}
        </div>
      )}

      {/* Adhan player cards */}
      <section className="space-y-4">
        {ADHAN_TRACKS.map((track) => {
          const isThisActive = activeTrack === track.id;
          const isThisPlaying = isThisActive && isPlaying;
          const isThisBuffering = isThisActive && isBuffering;
          const isDefault = defaultAdhan === track.id;
          const cachedInfo = cacheState[track.id];
          const progressPct = downloadProgress[track.id];
          const isDownloading = progressPct !== undefined;
          const trackDuration = durations[track.id] || track.durationSec;
          const trackElapsed = isThisActive
            ? trackDuration > 0 ? Math.min(currentTime, trackDuration) : currentTime
            : 0;

          return (
            <article
              key={track.id}
              data-adhan-card={track.id}
              className={`rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border p-4 sm:p-5 transition-colors shadow-xs ${
                isDefault
                  ? 'border-[#B89348] ring-1 ring-[#B89348]/35'
                  : 'border-[#E5DCC6] dark:border-[#1E4739]'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#0E3B2E] dark:text-[#FFFCF5]">
                      {track.title}
                    </h3>
                    {isDefault && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#B89348]/20 text-[#7A5B1F] dark:text-[#DFCFA9] text-[11px] font-bold">
                        <Star className="w-3 h-3 fill-current" />
                        <span>الافتراضي</span>
                      </span>
                    )}
                    {cachedInfo.cached && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px] font-semibold">
                        <WifiOff className="w-3 h-3" />
                        <span>محفوظ بدون نت</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] mt-1">
                    {track.reciter}
                  </p>
                  <p className="text-xs text-[#5C6B63] dark:text-[#8DA399] mt-0.5">
                    {track.subtitle} · {track.approxSizeLabel}
                  </p>
                </div>

                {/* Big Play / Pause Button */}
                <button
                  type="button"
                  onClick={() => handleTogglePlay(track)}
                  aria-label={isThisPlaying ? `إيقاف مؤقت ${track.title}` : `تشغيل ${track.title}`}
                  data-adhan-play={track.id}
                  className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 shadow-xs ${
                    isThisPlaying
                      ? 'bg-[#B89348] text-[#08271E] hover:bg-[#C9A355]'
                      : 'bg-[#0E3B2E] text-[#F7F2E7] hover:bg-[#14503E] dark:bg-[#175943] dark:hover:bg-[#1D6B51]'
                  }`}
                >
                  {isThisBuffering ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : isThisPlaying ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current mr-[-2px]" />
                  )}
                </button>
              </div>

              {/* Authentic Text Box */}
              <div className="mt-3.5 rounded-xl bg-[#F7F2E7] dark:bg-[#0D211A] border border-[#E5DCC6]/80 dark:border-[#1B3D31] px-3.5 py-2.5">
                {track.id === 'short' ? (
                  <p className="font-quran text-lg sm:text-xl leading-[1.9] text-[#0E3B2E] dark:text-[#F7F2E7] text-center">
                    «{track.shortPreview}»
                  </p>
                ) : (
                  <div>
                    <p
                      className={`font-quran text-base sm:text-lg leading-[1.95] text-[#0E3B2E] dark:text-[#F7F2E7] ${
                        expandedText ? 'whitespace-pre-line text-center' : 'truncate text-center'
                      }`}
                    >
                      {expandedText ? track.fullText : `«${track.shortPreview}»`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setExpandedText((v) => !v)}
                      className="mx-auto mt-1.5 flex items-center gap-1 text-[11px] font-bold text-[#93702C] dark:text-[#DFCFA9] hover:underline cursor-pointer"
                    >
                      <span>{expandedText ? 'إخفاء النص' : 'عرض نص الأذان كاملًا'}</span>
                      {expandedText ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Seek Progress Bar */}
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    dir="ltr"
                    min={0}
                    max={Math.max(1, trackDuration)}
                    step={0.1}
                    value={trackElapsed}
                    disabled={!isThisActive}
                    onChange={(e) => handleSeek(track.id, Number(e.target.value))}
                    aria-label={`شريط تقدم ${track.title}`}
                    className="flex-1 h-1.5 rounded-full accent-[#0E3B2E] dark:accent-[#B89348] bg-[#E5DCC6] dark:bg-[#1E4739] cursor-pointer disabled:opacity-50"
                  />
                  {isThisActive && trackElapsed > 0 && (
                    <button
                      type="button"
                      onClick={() => handleResetTrack(track.id)}
                      aria-label={`إعادة تشغيل ${track.title} من البداية`}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#5C6B63] dark:text-[#8DA399] hover:bg-[#0E3B2E]/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] font-medium tabular-nums text-[#5C6B63] dark:text-[#8DA399]" dir="ltr">
                  <span>{formatAdhanTime(trackElapsed)}</span>
                  <span>{trackDuration > 0 ? formatAdhanTime(trackDuration) : '--:--'}</span>
                </div>
              </div>

              {/* Download Progress Bar (when downloading) */}
              {isDownloading && (
                <div className="mt-3 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-[#E5DCC6] dark:bg-[#1E4739] overflow-hidden">
                    <div
                      className="h-full bg-[#B89348] transition-all duration-150"
                      style={{ width: `${Math.max(4, progressPct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-medium text-[#5C6B63] dark:text-[#8DA399] tabular-nums text-left">
                    {progressPct}%
                  </div>
                </div>
              )}

              {/* Bottom Actions: Default + Offline */}
              <div className="mt-4 pt-3.5 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectDefault(track.id)}
                  data-adhan-default={track.id}
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors border ${
                    isDefault
                      ? 'bg-[#B89348]/20 border-[#B89348] text-[#7A5B1F] dark:text-[#DFCFA9]'
                      : 'bg-[#F7F2E7] dark:bg-[#0D211A] border-[#E5DCC6] dark:border-[#1E4739] text-[#0E3B2E] dark:text-[#F7F2E7] hover:border-[#B89348]'
                  }`}
                >
                  {isDefault ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>الأذان الافتراضي</span>
                    </>
                  ) : (
                    <>
                      <Star className="w-4 h-4 shrink-0" />
                      <span>تعيين كافتراضي</span>
                    </>
                  )}
                </button>

                {track.bundledOffline ? (
                  <div
                    data-adhan-bundled={track.id}
                    className="min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200"
                  >
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                    <span>مضمّن للعمل دون إنترنت · {formatBytesArabic(track.approxSizeBytes)}</span>
                  </div>
                ) : cachedInfo.cached ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(track.id)}
                    data-adhan-delete={track.id}
                    className="min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:border-red-800/50 dark:hover:text-red-300"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>محفوظ ({formatBytesArabic(cachedInfo.bytes)}) · حذف</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDownloadOne(track.id)}
                    disabled={isDownloading || isDownloadingAll}
                    data-adhan-download={track.id}
                    className="min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors bg-[#0E3B2E]/8 dark:bg-[#B89348]/15 border border-[#0E3B2E]/15 dark:border-[#B89348]/30 text-[#0E3B2E] dark:text-[#DFCFA9] hover:bg-[#0E3B2E]/14 dark:hover:bg-[#B89348]/25 disabled:opacity-60"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Download className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {isDownloading
                        ? `جاري التحميل ${progressPct}%`
                        : `تحميل للعمل بدون نت (${track.approxSizeLabel})`}
                    </span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* Info Footer Note */}
      <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-4 text-xs leading-[1.9] text-[#5C6B63] dark:text-[#9DB0A6]">
        <p className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9] mb-1">
          ملاحظة عن التسجيلات والعمل بدون إنترنت
        </p>
        <p>
          تسجيل الأذان الكامل والمختصر مضمّنان داخل التطبيق، ويعملان دون إنترنت. يُستخدم اختيارك في تنبيهات الأذان على Android والويب.
        </p>
      </section>
    </div>
  );
};
