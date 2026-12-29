import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BookOpen, Compass, Smartphone, Volume2 } from 'lucide-react';
import { APP_ICON_URL } from '../lib/storage';
import { PWAInstallButton } from './PWAInstallButton';

const APK_DOWNLOAD_URL =
  'https://github.com/magedwaheed1-art/adhkar-muslim/releases/latest/download/adhkar-muslim.apk';

const FEATURES = [
  { label: 'المصحف الشريف كامل', icon: BookOpen },
  { label: 'أذان عبد الباسط', icon: Volume2 },
  { label: 'ويدجت الشاشة الرئيسية', icon: Smartphone },
  { label: 'سبحة واتجاه القبلة', icon: Compass },
];

export const AppDownloadCard: React.FC = () => {
  const [isBrowserTab, setIsBrowserTab] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)');
    const updateVisibility = () => {
      const isIOSStandalone =
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsBrowserTab(
        !Capacitor.isNativePlatform() && !standalone.matches && !isIOSStandalone
      );
    };

    updateVisibility();
    standalone.addEventListener('change', updateVisibility);
    return () => standalone.removeEventListener('change', updateVisibility);
  }, []);

  if (!isBrowserTab) return null;

  return (
    <section
      aria-label="تحميل تطبيق ماجد"
      className="relative isolate overflow-hidden rounded-[28px] border border-[#DFCFA9]/35 bg-gradient-to-br from-[#0B3B2D] via-[#104735] to-[#145340] p-4 text-[#FFFCF5] shadow-[0_16px_42px_rgba(11,59,45,0.2)] sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.075]"
        style={{
          backgroundImage:
            'linear-gradient(45deg, transparent 47%, #DFCFA9 48%, #DFCFA9 50%, transparent 51%), linear-gradient(-45deg, transparent 47%, #DFCFA9 48%, #DFCFA9 50%, transparent 51%)',
          backgroundSize: '30px 30px',
        }}
      />
      <div className="absolute -left-16 -top-20 -z-10 h-56 w-56 rounded-full bg-[#DFCFA9]/10 blur-3xl" />

      <div className="flex items-center gap-3">
        <img
          src={APP_ICON_URL}
          alt="أيقونة تطبيق ماجد"
          referrerPolicy="no-referrer"
          className="h-14 w-14 shrink-0 rounded-2xl border border-[#DFCFA9]/60 object-cover shadow-lg sm:h-16 sm:w-16"
        />
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#DFCFA9]">رفيقك اليومي للعبادة</p>
          <h2 className="font-quran text-lg font-bold leading-tight text-white sm:text-2xl">
            تطبيق ماجد — أذكار للمسلم
          </h2>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FEATURES.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-14 items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.09] px-2.5 py-2 text-[11px] font-semibold leading-snug text-white/95 shadow-inner backdrop-blur-md sm:gap-2.5 sm:px-3 sm:text-xs"
          >
            <Icon className="h-4 w-4 shrink-0 text-[#DFCFA9]" aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <a
          href={APK_DOWNLOAD_URL}
          download="adhkar-muslim.apk"
          className="inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-gradient-to-b from-[#F0D99E] to-[#D5B66E] px-4 py-3 text-center text-sm font-extrabold leading-snug text-[#17372B] shadow-[0_5px_18px_rgba(213,182,110,0.26)] transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0D99E] sm:text-base"
        >
          تحميل التطبيق مباشرة للأندرويد (APK)
        </a>
        <PWAInstallButton variant="download" />
      </div>
    </section>
  );
};
