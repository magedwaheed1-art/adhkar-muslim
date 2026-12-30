import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, Radio, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useAudioPlayer } from '../lib/audioContext';

interface RadioStation {
  id: string;
  name: string;
  subtitle: string;
  url: string;
}

let sharedRadioAudio: HTMLAudioElement | null = null;
let sharedRadioStationId = 'cairo-quran';

const DEFAULT_STATIONS: RadioStation[] = [
  {
    id: 'cairo-quran',
    name: 'إذاعة القرآن الكريم من القاهرة',
    subtitle: 'البث المباشر لإذاعة القرآن الكريم ٢٤ ساعة',
    url: 'https://n02.radiojar.com/8s5u5tpdtwzuv',
  },
  {
    id: 'tarateel',
    name: 'إذاعة القرآن الكريم — تراتيل خاشعة',
    subtitle: 'بث مباشر متواصل لتلاوات مختارة على مدار الساعة',
    url: 'https://backup.qurango.net/radio/tarateel',
  },
  {
    id: 'mix',
    name: 'إذاعة القرآن الكريم — تلاوات متنوعة',
    subtitle: 'نخبة من كبار القرّاء في بث إذاعي مباشر',
    url: 'https://qurango.net/radio/mix',
  },
];

export const RadioView: React.FC = () => {
  const { stopAndClose: stopQuranAudio } = useAudioPlayer();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [stations, setStations] = useState<RadioStation[]>(DEFAULT_STATIONS);
  const [selectedId, setSelectedId] = useState<string>(sharedRadioStationId);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStation = stations.find((s) => s.id === selectedId) || stations[0];

  // Try enriching station list with live official radios from MP3Quran API when online
  useEffect(() => {
    let active = true;
    fetch('https://www.mp3quran.net/api/v4/radios?language=ar')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.radios?.length) return;
        const apiList = (json.radios as Array<{ id: number; name: string; url: string }>)
          .filter((r) => r.url && r.url.startsWith('https://'))
          .slice(0, 14)
          .map((r) => ({
            id: `api-${r.id}`,
            name: r.name,
            subtitle: 'بث مباشر · إذاعة القرآن الكريم',
            url: r.url,
          }));
        if (apiList.length > 0) {
          setStations([...DEFAULT_STATIONS, ...apiList]);
          if (apiList.some((station) => station.id === sharedRadioStationId)) {
            setSelectedId(sharedRadioStationId);
          }
        }
      })
      .catch(() => {
        // Keep verified built-in stations smoothly
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const audio = sharedRadioAudio ?? new Audio();
    sharedRadioAudio = audio;
    audio.preload = 'none';
    audio.setAttribute('playsinline', 'true');
    audioRef.current = audio;
    setIsPlaying(!audio.paused && Boolean(audio.src));

    const onPlaying = () => {
      setIsLoading(false);
      setIsPlaying(true);
      setError(null);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    };
    const onWaiting = () => setIsLoading(true);
    const onPause = () => {
      setIsPlaying(false);
      setIsLoading(false);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    };
    const onError = () => {
      setIsPlaying(false);
      setIsLoading(false);
      setError('تعذر الاتصال بالبث المباشر حاليًا، جرّب إعادة الاتصال أو محطة أخرى.');
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
    };

    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, []);

  const startStation = async (station: RadioStation) => {
    const audio = audioRef.current;
    if (!audio) return;
    sharedRadioStationId = station.id;
    setSelectedId(station.id);
    stopQuranAudio();
    setError(null);
    setIsLoading(true);
    audio.pause();
    audio.src = station.url;
    audio.muted = muted;
    audio.load();
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: 'إذاعة القرآن الكريم',
        album: 'أذكار للمسلم',
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('play', () => {
        void audio.play();
      });
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      navigator.mediaSession.setActionHandler('stop', stopRadio);
    }
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setIsLoading(false);
      setError('تعذر تشغيل البث المباشر، تحقق من الاتصال بالإنترنت.');
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
    }
  };

  const stopRadio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.src = '';
    setIsPlaying(false);
    setIsLoading(false);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
      navigator.mediaSession.setActionHandler('stop', null);
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying || isLoading) {
      stopRadio();
    } else {
      void startStation(activeStation);
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  };

  const handleSelectStation = (station: RadioStation) => {
    sharedRadioStationId = station.id;
    setSelectedId(station.id);
    void startStation(station);
  };

  return (
    <div className="space-y-5">
      {/* Main Live Radio Card */}
      <section className="rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] p-6 sm:p-8 text-center space-y-5 shadow-sm relative overflow-hidden">
        <div className="flex items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
              isPlaying
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-white/10 text-[#DFCFA9] border border-white/15'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isPlaying ? 'bg-emerald-400 animate-ping' : 'bg-[#DFCFA9]/60'
              }`}
            />
            <span>{isPlaying ? 'بث مباشر الآن' : 'بث مباشر ٢٤ ساعة'}</span>
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#B89348]/20 border border-[#DFCFA9]/40 flex items-center justify-center text-[#DFCFA9]">
            <Radio className={`w-8 h-8 ${isPlaying ? 'animate-pulse' : ''}`} />
          </div>
          <h2 className="font-quran text-2xl sm:text-3xl font-bold pt-2 leading-snug">
            {activeStation.name}
          </h2>
          <p className="text-xs text-[#DFCFA9]/90">{activeStation.subtitle}</p>
        </div>

        {/* Big Play / Stop Button */}
        <div className="flex items-center justify-center gap-4 pt-1">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
            className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/20 text-[#DFCFA9] flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className={`px-8 min-h-[54px] rounded-2xl font-bold text-base inline-flex items-center gap-2.5 shadow-lg cursor-pointer active:scale-95 transition-transform ${
              isPlaying
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-[#B89348] text-[#08271E] hover:bg-[#DFCFA9]'
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري الاتصال...</span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="w-5 h-5 fill-current" />
                <span>إيقاف الإذاعة</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                <span>تشغيل مباشر</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void startStation(activeStation)}
            aria-label="إعادة تحميل البث"
            title="تحديث البث"
            className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/20 text-[#DFCFA9] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4.5 h-4.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <p className="text-xs text-amber-200 bg-black/25 rounded-xl px-3.5 py-2">
            {error}
          </p>
        )}
      </section>

      {/* Station Switcher */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
          محطات إذاعة القرآن الكريم المتاحة
        </h3>
        <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
          {stations.map((station) => {
            const active = station.id === activeStation.id;
            return (
              <button
                key={station.id}
                type="button"
                onClick={() => handleSelectStation(station)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-right cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0E3B2E]/8 dark:bg-[#175943]/30'
                    : 'hover:bg-[#0E3B2E]/4 dark:hover:bg-white/5'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] truncate">
                    {station.name}
                  </div>
                  <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] truncate mt-0.5">
                    {station.subtitle}
                  </div>
                </div>
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    active && isPlaying
                      ? 'bg-[#B89348] text-[#08271E]'
                      : 'bg-[#0E3B2E]/10 dark:bg-white/10 text-[#0E3B2E] dark:text-[#DFCFA9]'
                  }`}
                >
                  {active && isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current mr-0.5" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
