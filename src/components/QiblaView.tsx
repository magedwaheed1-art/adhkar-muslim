import React, { useEffect, useMemo, useState } from 'react';
import { Compass, MapPin, Navigation } from 'lucide-react';
import { toArabicDigits } from '../lib/storage';
import { AppSettings } from '../types';

const KAABA_LAT = 21.4225;
const KAABA_LNG = 39.8262;

// Fallback city coordinates when GPS isn't granted
const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Cairo: { lat: 30.0444, lng: 31.2357 },
  Alexandria: { lat: 31.2001, lng: 29.9187 },
  Makkah: { lat: 21.4225, lng: 39.8262 },
  Madinah: { lat: 24.4672, lng: 39.6112 },
  Riyadh: { lat: 24.7136, lng: 46.6753 },
  Jeddah: { lat: 21.4858, lng: 39.1925 },
  Dubai: { lat: 25.2048, lng: 55.2708 },
  'Abu Dhabi': { lat: 24.4539, lng: 54.3773 },
  Doha: { lat: 25.2854, lng: 51.531 },
  'Kuwait City': { lat: 29.3759, lng: 47.9774 },
  Amman: { lat: 31.9454, lng: 35.9284 },
  Jerusalem: { lat: 31.7683, lng: 35.2137 },
  Baghdad: { lat: 33.3152, lng: 44.3661 },
  Beirut: { lat: 33.8938, lng: 35.5018 },
  Damascus: { lat: 33.5138, lng: 36.2765 },
  Rabat: { lat: 34.0209, lng: -6.8416 },
  Algiers: { lat: 36.7538, lng: 3.0588 },
  Tunis: { lat: 36.8065, lng: 10.1815 },
  Khartoum: { lat: 15.5007, lng: 32.5599 },
  Istanbul: { lat: 41.0082, lng: 28.9784 },
  London: { lat: 51.5072, lng: -0.1276 },
  Paris: { lat: 48.8566, lng: 2.3522 },
  Berlin: { lat: 52.52, lng: 13.405 },
  'New York': { lat: 40.7128, lng: -74.006 },
};

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}
function toDeg(rad: number) {
  return (rad * 180) / Math.PI;
}

function calcQiblaBearing(lat: number, lng: number): number {
  const φ1 = toRad(lat);
  const φ2 = toRad(KAABA_LAT);
  const Δλ = toRad(KAABA_LNG - lng);
  const y = Math.sin(Δλ);
  const x = Math.cos(φ1) * Math.tan(φ2) - Math.sin(φ1) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function calcDistanceKm(lat: number, lng: number): number {
  const R = 6371;
  const dLat = toRad(KAABA_LAT - lat);
  const dLng = toRad(KAABA_LNG - lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat)) * Math.cos(toRad(KAABA_LAT)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

interface Props {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

interface DeviceOrientationEventWithIOS extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

export const QiblaView: React.FC<Props> = ({ settings, onUpdateSettings }) => {
  const [heading, setHeading] = useState<number | null>(null);
  const [compassActive, setCompassActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const coords = useMemo(() => {
    if (settings.coords) return settings.coords;
    return CITY_COORDS[settings.city] || CITY_COORDS.Cairo;
  }, [settings.coords, settings.city]);

  const qiblaAngle = useMemo(
    () => calcQiblaBearing(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  );
  const distanceKm = useMemo(
    () => calcDistanceKm(coords.lat, coords.lng),
    [coords.lat, coords.lng]
  );

  // Relative angle of Qibla arrow on screen
  const needleRotation = heading !== null ? (qiblaAngle - heading + 360) % 360 : qiblaAngle;
  const aligned =
    heading !== null && (needleRotation < 8 || needleRotation > 352);

  useEffect(() => {
    if (!compassActive) return;
    const onOrientation = (e: Event) => {
      const ev = e as DeviceOrientationEventWithIOS;
      if (typeof ev.webkitCompassHeading === 'number') {
        setHeading(ev.webkitCompassHeading);
      } else if (typeof ev.alpha === 'number') {
        // Android / standard absolute orientation fallback
        setHeading((360 - ev.alpha) % 360);
      }
    };

    const eventName =
      'ondeviceorientationabsolute' in window
        ? 'deviceorientationabsolute'
        : 'deviceorientation';

    window.addEventListener(eventName, onOrientation, true);
    return () => window.removeEventListener(eventName, onOrientation, true);
  }, [compassActive]);

  const handleEnableCompass = async () => {
    try {
      const doe = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof doe?.requestPermission === 'function') {
        const res = await doe.requestPermission();
        if (res !== 'granted') {
          setStatusMsg('تم رفض إذن مستشعر الاتجاه. يمكنك ضبط الاتجاه يدويًا بناءً على الزاوية الموضحة.');
          return;
        }
      }
      setCompassActive(true);
      setStatusMsg('البوصلة مفعّلة. حرّك الهاتف أفقيًا حتى يتجه السهم الذهبي للأعلى.');
    } catch {
      setCompassActive(true);
      setStatusMsg('إن لم تتحرك البوصلة على هذا الجهاز فالمستشعر غير مدعوم في المتصفح.');
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg('المتصفح لا يدعم تحديد الموقع الجغرافي.');
      return;
    }
    setStatusMsg('جاري تحديد موقعك بدقة...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onUpdateSettings({
          ...settings,
          useGps: true,
          coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        });
        setStatusMsg('تم تحديث موقعك وحساب اتجاه القبلة بدقة.');
      },
      () => {
        setStatusMsg('تعذر تحديد الموقع الجغرافي. تأكد من السماح بالإذن أو اختر مدينتك من الإعدادات.');
      },
      { timeout: 10000 }
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <section className="p-5 rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#DFCFA9]">
            <MapPin className="w-3.5 h-3.5" />
            <span>{settings.useGps && settings.coords ? 'موقعك الحالي (GPS)' : settings.cityLabel}</span>
          </div>
          <h2 className="font-quran text-2xl font-bold mt-1">بوصلة القبلة</h2>
          <p className="text-xs text-[#F7F2E7]/85 mt-1 tabular-nums">
            زاوية القبلة: {toArabicDigits(Math.round(qiblaAngle))}° من الشمال · البُعد عن الكعبة: {toArabicDigits(distanceKm)} كم
          </p>
        </div>
        <Compass className="w-10 h-10 text-[#DFCFA9] shrink-0" />
      </section>

      {/* Live Compass Dial */}
      <section className="p-6 sm:p-8 rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex flex-col items-center gap-6">
        <div
          className={`text-xs font-bold px-3.5 py-1.5 rounded-full transition-colors ${
            aligned
              ? 'bg-[#0E3B2E] text-[#DFCFA9]'
              : 'bg-[#EDE6D4] dark:bg-[#091914] text-[#5C6B63] dark:text-[#C8D3CD]'
          }`}
        >
          {aligned
            ? 'أنت الآن في اتجاه القبلة تمامًا'
            : heading !== null
            ? 'لف الهاتف حتى يشير السهم الذهبي إلى الأعلى'
            : 'اضغط على تفعيل البوصلة لتحريكها مع الهاتف'}
        </div>

        <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full border-4 border-[#E5DCC6] dark:border-[#1E4739] bg-[#F7F2E7] dark:bg-[#091914] shadow-inner flex items-center justify-center">
          {/* Dial rotating with North heading */}
          <div
            className="absolute inset-0 transition-transform duration-150 ease-out"
            style={{ transform: heading !== null ? `rotate(${-heading}deg)` : 'rotate(0deg)' }}
          >
            <span className="absolute top-2.5 left-1/2 -translate-x-1/2 text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
              ش
            </span>
            <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 text-xs font-medium text-[#5C6B63]">
              ج
            </span>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#5C6B63]">
              ق
            </span>
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#5C6B63]">
              غ
            </span>
          </div>

          {/* Qibla Golden Arrow */}
          <div
            className="absolute inset-0 flex items-center justify-center transition-transform duration-150 ease-out"
            style={{ transform: `rotate(${needleRotation}deg)` }}
          >
            <div className="relative h-full w-10 flex flex-col items-center pt-7">
              <div className="w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-b-[30px] border-b-[#B89348]" />
              <div className="w-1.5 flex-1 max-h-24 bg-[#B89348] rounded-b-full" />
              {/* Kaaba marker near tip */}
              <div className="absolute top-14 w-4 h-4 rounded-sm bg-[#08271E] border border-[#DFCFA9]" />
            </div>
          </div>

          {/* Center Pivot */}
          <div
            className={`relative z-10 w-10 h-10 rounded-full border-2 flex items-center justify-center ${
              aligned
                ? 'bg-[#0E3B2E] border-[#DFCFA9]'
                : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#B89348]'
            }`}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-[#B89348]" />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="w-full max-w-sm grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleEnableCompass}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>{compassActive ? 'البوصلة نشطة' : 'تفعيل البوصلة'}</span>
          </button>

          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-[#0E3B2E] dark:text-[#DFCFA9] text-xs font-semibold cursor-pointer"
          >
            <Navigation className="w-4 h-4" />
            <span>تحديث موقعي</span>
          </button>
        </div>

        {statusMsg && (
          <p className="text-xs text-center text-[#5C6B63] dark:text-[#C8D3CD] max-w-sm leading-relaxed">
            {statusMsg}
          </p>
        )}
      </section>

      <p className="text-[11px] text-center text-[#5C6B63] dark:text-[#8DA399] leading-relaxed">
        ضع الهاتف بشكل أفقي بعيدًا عن الأجسام المعدنية والمغناطيس للحصول على أدق قراءة. الزاوية محسوبة رياضيًا بالنسبة لإحداثيات الكعبة المشرفة (٢١.٤٢٢٥° شمالًا، ٣٩.٨٢٦٢° شرقًا).
      </p>
    </div>
  );
};
