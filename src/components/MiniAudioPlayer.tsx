import React from 'react';
import { Loader2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { formatAudioTime, useAudioPlayer } from '../lib/audioContext';
import { normalizeReciterId, RECITERS } from '../lib/quranApi';
import { AppRoute } from '../types';

interface Props {
  onNavigate: (route: AppRoute) => void;
  currentRoute: AppRoute;
}

export const MiniAudioPlayer: React.FC<Props> = ({ onNavigate, currentRoute }) => {
  const {
    reciter,
    mode,
    currentSurah,
    activePage,
    activeAyahs,
    activeAyahIdx,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    playbackRate,
    togglePlay,
    playNext,
    playPrev,
    stopAndClose,
  } = useAudioPlayer();

  // On the full Audio page, hide the mini player to avoid duplication
  if (!currentSurah || currentRoute === 'audio') return null;

  const activeReciterInfo = RECITERS[normalizeReciterId(reciter)];
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const activeAyah = mode === 'ayahs' && activeAyahIdx >= 0 ? activeAyahs[activeAyahIdx] : null;

  return (
    <div className="fixed bottom-16 lg:bottom-4 left-3 right-3 lg:right-72 lg:left-6 z-30">
      <div className="max-w-2xl mx-auto rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] shadow-lg overflow-hidden border border-[#B89348]/30">
        <div className="h-[2px] w-full bg-white/15">
          <div
            className="h-full bg-[#DFCFA9] transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => onNavigate('audio')}
            className="min-w-0 flex-1 text-right cursor-pointer"
          >
            <div className="text-xs font-semibold truncate">
              {currentSurah.name}
              {activeAyah ? ` · آية ${activeAyah.numberInSurah}` : ''}
              {activePage && mode === 'ayahs' ? ` · ص ${activePage}` : ''}
            </div>
            <div className="text-[11px] text-[#DFCFA9]/85 truncate tabular-nums notranslate" translate="no">
              {activeReciterInfo.name} · {activeReciterInfo.style} · {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
              {playbackRate !== 1 ? ` · ${playbackRate}x` : ''}
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={playPrev}
              aria-label="السورة السابقة"
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-[#B89348] text-[#08271E] hover:bg-[#DFCFA9] cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current mr-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={playNext}
              aria-label="السورة التالية"
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={stopAndClose}
              aria-label="إغلاق المشغل"
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 text-[#DFCFA9]/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
