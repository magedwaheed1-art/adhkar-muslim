import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const BUBBLE_ADHKAR = [
  'سُبْحَانَ اللَّهِ',
  'الْحَمْدُ لِلَّهِ',
  'اللَّهُ أَكْبَرُ',
  'لَا إِلَهَ إِلَّا اللَّهُ',
  'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
  'سُبْحَانَ اللَّهِ الْعَظِيمِ',
  'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ',
  'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
  'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
  'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ',
  'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ',
  'رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ',
];

export const DHIKR_BUBBLE_PREVIEW_EVENT = 'majed:preview-dhikr-bubble';
const BUBBLE_INTERVAL_MS = 30000;
const BUBBLE_VISIBLE_MS = 5500;

interface Props {
  enabled: boolean;
}

export const DhikrBubble: React.FC<Props> = ({ enabled }) => {
  const [visible, setVisible] = useState(false);
  const [phrase, setPhrase] = useState(BUBBLE_ADHKAR[0]);
  const cursorRef = useRef(0);
  const hideTimeoutRef = useRef<number | null>(null);

  const clearHide = () => {
    if (hideTimeoutRef.current !== null) {
      window.clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
  };

  const showNextBubble = useCallback(() => {
    clearHide();
    const nextPhrase = BUBBLE_ADHKAR[cursorRef.current % BUBBLE_ADHKAR.length];
    cursorRef.current = (cursorRef.current + 1) % BUBBLE_ADHKAR.length;
    setPhrase(nextPhrase);
    setVisible(true);
    hideTimeoutRef.current = window.setTimeout(() => {
      setVisible(false);
    }, BUBBLE_VISIBLE_MS);

    // If app is minimized/backgrounded and system permission is granted, send a clean floating banner notification
    if (
      typeof document !== 'undefined' &&
      document.hidden &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      navigator.serviceWorker
        ?.getRegistration()
        .then((reg) => {
          if (reg) {
            return reg.showNotification('أذكار للمسلم — فقاعة الذكر', {
              body: nextPhrase,
              icon: '/pwa-192x192.png',
              tag: 'majed-dhikr-bubble',
              dir: 'rtl',
              lang: 'ar',
            });
          }
          new Notification('أذكار للمسلم — فقاعة الذكر', {
            body: nextPhrase,
            icon: '/pwa-192x192.png',
            tag: 'majed-dhikr-bubble',
          });
        })
        .catch(() => {});
    }
  }, []);

  // Listen for manual preview trigger from SettingsView
  useEffect(() => {
    const onPreview = () => showNextBubble();
    window.addEventListener(DHIKR_BUBBLE_PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(DHIKR_BUBBLE_PREVIEW_EVENT, onPreview);
  }, [showNextBubble]);

  // Show every 30 seconds when enabled
  useEffect(() => {
    if (!enabled) {
      setVisible(false);
      clearHide();
      return;
    }
    const interval = window.setInterval(() => {
      showNextBubble();
    }, BUBBLE_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
      clearHide();
    };
  }, [enabled, showNextBubble]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] pointer-events-auto"
    >
      <div
        onClick={() => {
          clearHide();
          setVisible(false);
        }}
        className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#0E3B2E]/96 backdrop-blur-md border border-[#DFCFA9]/60 shadow-2xl text-[#FFFCF5] cursor-pointer transition-all"
      >
        <span className="w-2 h-2 rounded-full bg-[#E6B85C] shrink-0 animate-pulse" />
        <span className="font-quran text-base sm:text-lg font-bold whitespace-nowrap tracking-wide">
          {phrase}
        </span>
        <button
          type="button"
          aria-label="إغلاق فقاعة الذكر"
          onClick={(e) => {
            e.stopPropagation();
            clearHide();
            setVisible(false);
          }}
          className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center shrink-0 text-[#DFCFA9] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
