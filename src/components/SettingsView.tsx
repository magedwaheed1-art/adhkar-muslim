import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  Cloud,
  Download,
  HardDrive,
  Loader2,
  Moon,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuthSync } from '../lib/authContext';
import {
  hasFloatingDhikrOverlayPermission,
  requestFloatingDhikrOverlayPermission,
  setFloatingDhikrEnabled,
} from '../lib/floatingDhikr';
import {
  getPlatformNotificationPermission,
  isNativeAndroid,
  requestPlatformNotificationPermission,
  scheduleTestAdhanNotification,
  showPlatformNotification,
} from '../lib/platformNotifications';
import { DHIKR_BUBBLE_PREVIEW_EVENT } from './DhikrBubble';
import { MUSHAF_THEME_LIST } from '../lib/mushafTheme';
import { CALCULATION_METHODS, PRAYER_CITIES } from '../lib/prayer';
import {
  cacheMushafRange,
  clearOfflineMediaCaches,
  getCacheStats,
  normalizeReciterId,
  RECITERS,
} from '../lib/quranApi';
import {
  isSpeechSupported,
  SALAWAT_PHRASE,
  SHORT_REMINDER_ADHKAR,
  speakSalawat,
} from '../lib/speech';
import {
  DEFAULT_ADHAN_STORAGE_KEY,
  getAdhanTrack,
  getDefaultAdhanType,
  playDefaultAdhanAudio,
  setDefaultAdhanType,
} from '../lib/adhanAudio';
import {
  exportUserBackup,
  importUserBackup,
  STORAGE_CHANGED_EVENT,
  toArabicDigits,
} from '../lib/storage';
import { AppSettings, ReciterId } from '../types';
import { resetMushafDownloadState } from '../lib/offlinePrefetch';
import { MushafDownloadButton } from './MushafDownloadButton';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenAccount?: () => void;
}

export const SettingsView: React.FC<Props> = ({ settings, onUpdateSettings, onOpenAccount }) => {
  const { user, profile } = useAuthSync();
  const [notifPerm, setNotifPerm] = useState<string>('checking');
  const [notifMessage, setNotifMessage] = useState<string | null>(null);
  const [cacheStats, setCacheStats] = useState({ mushafPages: 0, audioTracks: 0 });
  const [cachingProgress, setCachingProgress] = useState<{ done: number; total: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [overlayPromptOpen, setOverlayPromptOpen] = useState(false);
  const [defaultAdhan, setDefaultAdhan] = useState(() => getDefaultAdhanType());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCacheStats = async () => {
    setCacheStats(await getCacheStats());
  };

  useEffect(() => {
    refreshCacheStats();
  }, []);

  useEffect(() => {
    const onStorageChanged = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key === DEFAULT_ADHAN_STORAGE_KEY) setDefaultAdhan(getDefaultAdhanType());
    };
    window.addEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
    return () => window.removeEventListener(STORAGE_CHANGED_EVENT, onStorageChanged);
  }, []);

  useEffect(() => {
    void getPlatformNotificationPermission()
      .then(setNotifPerm)
      .catch((error) => {
        console.error('Could not read notification permission.', error);
        setNotifPerm('unsupported');
      });
  }, []);

  const updateNotif = (partial: Partial<AppSettings['notifications']>) => {
    onUpdateSettings({
      ...settings,
      notifications: { ...settings.notifications, ...partial },
    });
  };

  const selectDefaultAdhan = (type: 'full' | 'short') => {
    setDefaultAdhan(type);
    setDefaultAdhanType(type);
  };

  const requestNotificationPermission = async () => {
    try {
      const granted = await requestPlatformNotificationPermission();
      const permission = await getPlatformNotificationPermission();
      setNotifPerm(permission);
      if (granted) {
        updateNotif({ enabled: true });
        setNotifMessage('تم تفعيل الإشعارات بنجاح.');
        await showPlatformNotification(
          'أذكار للمسلم',
          'تم تفعيل الإشعارات والتذكيرات اليومية بنجاح.'
        );
      } else {
        updateNotif({ enabled: false });
        setNotifMessage('لم يتم منح إذن الإشعارات.');
      }
      return granted;
    } catch (error) {
      console.error('Could not request notification permission.', error);
      setNotifMessage('تعذر طلب إذن الإشعارات.');
      return false;
    }
  };

    const enableFloatingDhikr = async (enabled: boolean) => {
    try {
      if (enabled) {
        const notificationsGranted = await requestNotificationPermission();
        if (!notificationsGranted) {
          setNotifMessage('يرجى السماح بالإشعارات أولاً لتعمل الفقاعة العائمة في الخلفية.');
          return;
        }
        const overlayPermission = await hasFloatingDhikrOverlayPermission();
        if (!overlayPermission) {
          setOverlayPromptOpen(true);
          await requestFloatingDhikrOverlayPermission();
          return;
        }
      }
      await setFloatingDhikrEnabled(enabled, settings.dhikrBubbleIntervalMs);
      onUpdateSettings({ ...settings, dhikrBubbleEnabled: enabled });
      setNotifMessage(enabled ? 'تم تفعيل فقاعة الذكر العائمة بنجاح.' : 'تم إيقاف فقاعة الذكر العائمة.');
    } catch (error) {
      console.error('Could not update the native floating dhikr service.', error);
      setNotifMessage('تعذر تشغيل فقاعة الذكر العائمة. تأكد من تفعيل إذن الظهور فوق التطبيقات.');
    }
  };


  const sendTestNotification = async () => {
    try {
      if ((await getPlatformNotificationPermission()) !== 'granted') {
        await requestNotificationPermission();
        return;
      }
      if (isNativeAndroid()) {
        await scheduleTestAdhanNotification(
          'أذكار للمسلم — اختبار الأذان',
          'هذا اختبار لصوت الأذان المجدول.'
        );
        setNotifMessage('سيصل اختبار الأذان بعد ١٠ ثوانٍ؛ يمكنك قفل الشاشة للتحقق.');
      } else {
        await showPlatformNotification('أذكار للمسلم — تذكير بالذكر', SHORT_REMINDER_ADHKAR[0]);
        setNotifMessage('تم إرسال إشعار الذكر التجريبي.');
      }
    } catch (error) {
      console.error('Could not send a test notification.', error);
      setNotifMessage('تعذر إرسال الإشعار على هذا الجهاز حاليًا.');
    }
  };

  const handleTestSalawatVoice = () => {
    if (!isSpeechSupported()) {
      setNotifMessage('هذا المتصفح لا يدعم نطق النص بالصوت.');
      return;
    }
    const ok = speakSalawat(settings.notifications.salawatVolume, SALAWAT_PHRASE);
    setNotifMessage(
      ok
        ? 'جاري نطق: «اللهم صل وسلم على نبينا محمد».'
        : 'تعذر تشغيل الصوت، تأكد من دعم الصوت العربي على الجهاز.'
    );
  };

  const handleTestAdhanVoice = async () => {
    const played = await playDefaultAdhanAudio(settings.notifications.adhanVolume);
    setNotifMessage(
      played
        ? 'جاري تشغيل تسجيل الأذان البشري المضمّن.'
        : 'تعذر تشغيل الصوت على هذا الجهاز.'
    );
  };

  const handleCacheJuzAmma = async () => {
    setCachingProgress({ done: 0, total: 23 });
    await cacheMushafRange(582, 604, settings.mushafQuality, (done, total) => {
      setCachingProgress({ done, total });
    });
    setCachingProgress(null);
    await refreshCacheStats();
    setStatusMsg('تم حفظ صفحات جزء عمّ (٥٨٢–٦٠٤) للقراءة دون إنترنت.');
  };

  const handleClearCache = async () => {
    await clearOfflineMediaCaches();
    resetMushafDownloadState();
    await refreshCacheStats();
    setStatusMsg('تم مسح الصفحات والصوتيات المخزنة مؤقتًا بنجاح.');
  };

  const handleExport = () => {
    const json = exportUserBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `majed-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('تم تنزيل نسخة احتياطية من تقدمك وإعداداتك.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importUserBackup(String(reader.result || ''));
      setStatusMsg(
        ok
          ? 'تمت استعادة النسخة الاحتياطية. أعد فتح التطبيق لرؤية البيانات المحدثة.'
          : 'ملف النسخة الاحتياطية غير صالح.'
      );
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <PWAInstallButton variant="card" />

      {/* Appearance & Reading */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
          المظهر والقراءة
        </h2>
        <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739]">
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {settings.theme === 'dark' ? (
                <Moon className="w-5 h-5 text-[#DFCFA9]" />
              ) : (
                <Sun className="w-5 h-5 text-[#93702C]" />
              )}
              <div>
                <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">المظهر</div>
                <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                  {settings.theme === 'dark' ? 'الوضع الليلي الهادئ' : 'الوضع الفاتح (بيج كريمي)'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="px-3.5 min-h-[38px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
            >
              تبديل
            </button>
          </div>

          {/* Keep Screen On (Wake Lock API) (#41) */}
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-[#93702C] dark:text-[#DFCFA9] shrink-0" />
              <div>
                <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  خلي الشاشة شغالة
                </div>
                <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                  الشاشة تظل مضاءة تلقائياً في المصحف والسماع دائماً. شغّل هذا الخيار لإبقائها مضاءة في باقي صفحات التطبيق أيضاً.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  keepScreenOn: !settings.keepScreenOn,
                })
              }
              className={`px-3.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                settings.keepScreenOn
                  ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                  : 'bg-[#EDE6D4] dark:bg-[#091914] text-[#5C6B63] dark:text-[#A6B8AF] border border-[#E5DCC6] dark:border-[#1E4739]'
              }`}
            >
              {settings.keepScreenOn ? 'مفعّل' : 'مغلق'}
            </button>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                دقة صفحات المصحف
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                الدقة المتوسطة أخف وأسرع في التحميل على الهاتف
              </div>
            </div>
            <select
              value={settings.mushafQuality}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  mushafQuality: e.target.value as 'standard' | 'high',
                })
              }
              className="px-3 min-h-[38px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold outline-none"
            >
              <option value="standard">متوسطة (خفيفة)</option>
              <option value="high">عالية</option>
            </select>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                ألوان أحكام التجويد
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                تلوين الحروف ووضع اسم الحكم فوقها في صفحة التجويد
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  tajweedColorsEnabled: !settings.tajweedColorsEnabled,
                })
              }
              className={`px-3.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                settings.tajweedColorsEnabled
                  ? 'bg-[#0E3B2E] text-[#DFCFA9]'
                  : 'bg-[#EDE5D2] dark:bg-[#091914] text-[#5C6B63]'
              }`}
            >
              {settings.tajweedColorsEnabled ? 'مفعّل' : 'موقوف'}
            </button>
          </div>

          <div className="p-4 space-y-2.5">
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
                    onClick={() => onUpdateSettings({ ...settings, mushafTheme: t.id })}
                    className={`flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-xl border text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'border-[#B89348] ring-2 ring-[#B89348]/40 bg-[#0E3B2E]/5 dark:bg-[#B89348]/15 text-[#0E3B2E] dark:text-[#DFCFA9]'
                        : 'border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63] dark:text-[#A6B8AF]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full border border-[#B89348]/60 shadow-xs"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                حجم خط المصحف
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                التحكم في حجم الخط في صفحات التجويد والإخفاء
              </div>
            </div>
            <div className="flex items-center gap-1.5 bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] rounded-xl p-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    mushafFontScale: Math.max(0.85, Number((settings.mushafFontScale - 0.1).toFixed(2))),
                  })
                }
                className="w-8 h-8 rounded-lg bg-[#FFFCF5] dark:bg-[#102820] text-sm font-bold cursor-pointer"
              >
                -
              </button>
              <span className="min-w-[44px] text-center text-xs font-bold tabular-nums">
                {toArabicDigits(Math.round(settings.mushafFontScale * 100))}%
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    mushafFontScale: Math.min(1.45, Number((settings.mushafFontScale + 0.1).toFixed(2))),
                  })
                }
                className="w-8 h-8 rounded-lg bg-[#FFFCF5] dark:bg-[#102820] text-sm font-bold cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                خطة الختمة (عدد الأيام)
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                الورد المطلوب يوميًا: {toArabicDigits(Math.ceil(604 / (settings.khatmaTargetDays || 30)))} صفحة
              </div>
            </div>
            <select
              value={settings.khatmaTargetDays}
              onChange={(e) => {
                const days = Number(e.target.value) || 30;
                onUpdateSettings({
                  ...settings,
                  khatmaTargetDays: days,
                  dailyWirdPages: Math.ceil(604 / days),
                });
              }}
              className="px-3 min-h-[38px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold outline-none"
            >
              <option value={7}>٧ أيام</option>
              <option value={15}>١٥ يومًا</option>
              <option value={30}>٣٠ يومًا (شهر)</option>
              <option value={60}>٦٠ يومًا (شهران)</option>
              <option value={90}>٩٠ يومًا (٣ أشهر)</option>
            </select>
          </div>

          <div className="p-4 space-y-2.5">
            <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              القارئ الافتراضي للتلاوة والمصحف
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(RECITERS) as ReciterId[]).map((rId) => {
                const r = RECITERS[rId];
                const active = normalizeReciterId(settings.reciter) === rId;
                return (
                  <button
                    key={rId}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, reciter: rId })}
                    className={`p-2.5 rounded-xl border text-right cursor-pointer transition-colors ${
                      active
                        ? 'border-[#B89348] bg-[#0E3B2E] text-[#F7F2E7]'
                        : 'border-[#E5DCC6] dark:border-[#1E4739] bg-[#F7F2E7] dark:bg-[#091914] text-[#1B2B25] dark:text-[#EDE5D2]'
                    }`}
                  >
                    <div className="text-xs font-bold truncate notranslate" translate="no">{r.name}</div>
                    <div
                      className={`text-[10px] mt-0.5 truncate ${
                        active ? 'text-[#DFCFA9]' : 'text-[#5C6B63] dark:text-[#8DA399]'
                      }`}
                    >
                      {r.style}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                هدف الورد القرآني اليومي
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                عدد الصفحات اليومية في التتبع
              </div>
            </div>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.dailyWirdPages}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  dailyWirdPages: Math.max(1, Math.min(60, Number(e.target.value) || 4)),
                })
              }
              className="w-20 min-h-[38px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-center text-sm font-bold tabular-nums outline-none"
            />
          </div>
        </div>
      </section>

      {/* City & Prayer Calculation */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
          المدينة وطريقة حساب الصلاة
        </h2>
        <div className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
          <select
            value={`${settings.city}|${settings.country}`}
            onChange={(e) => {
              const found = PRAYER_CITIES.find((c) => `${c.city}|${c.country}` === e.target.value);
              if (!found) return;
              onUpdateSettings({
                ...settings,
                useGps: false,
                coords: null,
                city: found.city,
                country: found.country,
                cityLabel: found.label,
                calculationMethod: found.defaultMethod,
              });
            }}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none"
          >
            {PRAYER_CITIES.map((c) => (
              <option key={`${c.city}|${c.country}`} value={`${c.city}|${c.country}`}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={settings.calculationMethod}
            onChange={(e) =>
              onUpdateSettings({ ...settings, calculationMethod: Number(e.target.value) })
            }
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs outline-none"
          >
            {CALCULATION_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Real Notifications */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
          الإشعارات والتنبيهات
        </h2>
        <div className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
              <div>
                <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  إذن إشعارات المتصفح
                </div>
                <div className="text-xs text-[#5C6B63] dark:text-[#8DA399]">
                  {notifPerm === 'granted'
                    ? 'مسموح'
                    : notifPerm === 'denied'
                    ? 'مرفوض من إعدادات المتصفح'
                    : notifPerm === 'unsupported'
                    ? 'غير مدعوم في هذا المتصفح'
                    : 'لم يُطلب بعد'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                <button
                  type="button"
                  onClick={requestNotificationPermission}
                  className="px-3.5 min-h-[38px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
                >
                  تفعيل
                </button>
              )}
              <button
                type="button"
                onClick={sendTestNotification}
                className="px-3 min-h-[38px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
              >
                اختبار
              </button>
            </div>
          </div>

          {notifMessage && (
            <p className="text-xs text-[#0E3B2E] dark:text-[#DFCFA9] bg-[#0E3B2E]/6 dark:bg-[#175943]/30 rounded-xl px-3 py-2">
              {notifMessage}
            </p>
          )}

          <div className="space-y-3 pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] text-sm">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>التذكير بأوقات الصلاة</span>
              <input
                type="checkbox"
                checked={settings.notifications.prayers}
                onChange={(e) => updateNotif({ prayers: e.target.checked })}
                className="accent-[#0E3B2E] w-4 h-4"
              />
            </label>

            {/* Selected Adhan audio toggle + volume + test */}
            <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                    صوت الأذان للإشعارات
                  </div>
                  <select
                    value={defaultAdhan}
                    onChange={(event) =>
                      selectDefaultAdhan(event.target.value === 'short' ? 'short' : 'full')
                    }
                    aria-label="اختيار صوت الأذان للإشعارات"
                    className="mt-1 max-w-full rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] bg-transparent px-2 py-1 text-[11px] text-[#5C6B63] dark:text-[#DFCFA9]"
                  >
                    <option value="full">الأذان الكامل — تسجيل بشري</option>
                    <option value="short">أذان مختصر (الله أكبر الله أكبر فقط)</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleTestAdhanVoice}
                  className="inline-flex items-center gap-1 px-2.5 min-h-[30px] rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>تجربة الأذان</span>
                </button>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>تشغيل الأذان عند دخول وقت الصلاة</span>
                <input
                  type="checkbox"
                  checked={settings.notifications.adhanEnabled}
                  onChange={(e) => updateNotif({ adhanEnabled: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4"
                />
              </label>
              <p className="text-[11px] leading-relaxed text-[#5C6B63] dark:text-[#B3C7BC]">
                يستخدم Android تسجيل الأذان البشري المضمّن في التطبيق، ويعمل دون إنترنت.
              </p>

              <div className="flex items-center gap-3">
                {settings.notifications.adhanVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[#5C6B63] shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9] shrink-0" />
                )}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.notifications.adhanVolume}
                  onChange={(e) => updateNotif({ adhanVolume: Number(e.target.value) })}
                  aria-label="مستوى صوت الأذان"
                  className="flex-1 accent-[#0E3B2E]"
                />
                <span className="text-xs font-semibold tabular-nums w-10 text-left">
                  {toArabicDigits(Math.round(settings.notifications.adhanVolume * 100))}%
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.notifications.morningAdhkar}
                  onChange={(e) => updateNotif({ morningAdhkar: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4"
                />
                <span>أذكار الصباح</span>
              </label>
              <input
                type="time"
                value={settings.notifications.morningTime}
                onChange={(e) => updateNotif({ morningTime: e.target.value })}
                className="px-2 py-1 rounded-lg bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.notifications.eveningAdhkar}
                  onChange={(e) => updateNotif({ eveningAdhkar: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4"
                />
                <span>أذكار المساء</span>
              </label>
              <input
                type="time"
                value={settings.notifications.eveningTime}
                onChange={(e) => updateNotif({ eveningTime: e.target.value })}
                className="px-2 py-1 rounded-lg bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.notifications.wird}
                  onChange={(e) => updateNotif({ wird: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4"
                />
                <span>ورد القرآن اليومي</span>
              </label>
              <input
                type="time"
                value={settings.notifications.wirdTime}
                onChange={(e) => updateNotif({ wirdTime: e.target.value })}
                className="px-2 py-1 rounded-lg bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs tabular-nums"
              />
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>تذكير سورة الكهف يوم الجمعة</span>
              <input
                type="checkbox"
                checked={settings.notifications.fridayKahf}
                onChange={(e) => updateNotif({ fridayKahf: e.target.checked })}
                className="accent-[#0E3B2E] w-4 h-4"
              />
            </label>

            {/* Fasting Reminders (#5) */}
            <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-3">
              <div className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                تذكيرات الصيام
              </div>
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm">صيام الأيام القمرية (١٣، ١٤، ١٥)</div>
                  <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                    إشعار يوم ١٢ من كل شهر هجري الساعة ٨:٠٠ مساءً
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifications.whiteDaysFasting}
                  onChange={(e) => updateNotif({ whiteDaysFasting: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4 mt-1 shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm">صيام الإثنين والخميس</div>
                  <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                    إشعار كل يوم أحد وأربعاء الساعة ٨:٠٠ مساءً
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifications.monThuFasting}
                  onChange={(e) => updateNotif({ monThuFasting: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4 mt-1 shrink-0"
                />
              </label>
            </div>

            {/* Floating Dhikr Bubble + Overlay Permission Request */}
            <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>فقاعة الذكر العائمة</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOverlayPromptOpen(true);
                      void requestFloatingDhikrOverlayPermission().catch((error) => {
                        console.error('Could not open overlay permission settings.', error);
                        setNotifMessage('تعذر فتح إعداد إذن الظهور فوق التطبيقات.');
                      });
                    }}
                    className="px-2.5 min-h-[30px] rounded-lg bg-[#0E3B2E] text-[#DFCFA9] text-[11px] font-bold cursor-pointer"
                  >
                    إذن الظهور فوق التطبيقات
                  </button>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent(DHIKR_BUBBLE_PREVIEW_EVENT))}
                    className="px-2.5 min-h-[30px] rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                  >
                    معاينة الآن
                  </button>
                </div>
              </div>
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm">تشغيل فقاعة الذكر العائمة</div>
                  <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] leading-relaxed">
                    تظهر بذكر قصير وتتلاشى خلال ثانيتين، ثم تختفي حتى موعد الظهور التالي.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.dhikrBubbleEnabled}
                  onChange={(e) => void enableFloatingDhikr(e.target.checked)}
                  className="accent-[#0E3B2E] w-4 h-4 mt-1 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 text-sm">
                <span>مدة الاختفاء بين مرات الظهور</span>
                <select
                  value={settings.dhikrBubbleIntervalMs}
                  onChange={(event) =>
                    onUpdateSettings({
                      ...settings,
                      dhikrBubbleIntervalMs: Number(event.target.value),
                    })
                  }
                  className="min-h-9 rounded-lg border border-[#E5DCC6] bg-[#FFFCF5] px-2 text-xs font-semibold text-[#0E3B2E] dark:border-[#1E4739] dark:bg-[#091914] dark:text-[#DFCFA9]"
                >
                  <option value={3000}>٣ ثوانٍ</option>
                  <option value={30000}>٣٠ ثانية</option>
                  <option value={60000}>دقيقة واحدة</option>
                  <option value={300000}>٥ دقائق</option>
                  <option value={900000}>١٥ دقيقة</option>
                </select>
              </label>

              {overlayPromptOpen && (
                <div className="p-3.5 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#B89348]/70 space-y-2.5">
                  <div className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                    طلب إذن الظهور فوق التطبيقات والتنبيهات العائمة
                  </div>
                  <p className="text-[11px] text-[#5C6B63] dark:text-[#C8D3CD] leading-relaxed">
                    لتظهر فقاعة الذكر فوق التطبيقات الأخرى وعلى شاشة الهاتف الرئيسية:
                    منح إذن الإشعارات هنا، وفي إعدادات الهاتف فعّل خيار «الظهور أمام التطبيقات الأخرى» لتطبيق أذكار للمسلم.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          const notificationsGranted = await requestNotificationPermission();
                          if (!notificationsGranted) return;
                          await enableFloatingDhikr(true);
                          if (await hasFloatingDhikrOverlayPermission()) setOverlayPromptOpen(false);
                        })().catch((error) => {
                          console.error('Could not enable floating dhikr after permissions.', error);
                          setNotifMessage('تعذر تفعيل الفقاعة. تحقق من أذونات التطبيق.');
                        });
                      }}
                      className="px-3.5 min-h-[36px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-bold cursor-pointer"
                    >
                      السماح بالظهور والتنبيهات الآن
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverlayPromptOpen(false)}
                      className="px-3 min-h-[36px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#5C6B63] dark:text-[#C8D3CD] cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Periodic Short Dhikr Reminder (#12) */}
            <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-3">
              <div className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                تذكير بالذكر القصير على الهاتف
              </div>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>تفعيل تذكير الذكر المتجدد</span>
                <input
                  type="checkbox"
                  checked={settings.notifications.dhikrReminderEnabled}
                  onChange={(e) => updateNotif({ dhikrReminderEnabled: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#5C6B63] dark:text-[#8DA399]">تكرار الذكر كل</span>
                <select
                  value={settings.notifications.dhikrIntervalMinutes}
                  onChange={(e) =>
                    updateNotif({
                      dhikrIntervalMinutes: Number(e.target.value) as 15 | 30 | 60 | 120,
                    })
                  }
                  className="px-3 min-h-[36px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold outline-none"
                >
                  <option value={15}>ربع ساعة (١٥ دقيقة)</option>
                  <option value={30}>نصف ساعة (٣٠ دقيقة)</option>
                  <option value={60}>ساعة</option>
                  <option value={120}>ساعتان</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs">إيقاف التذكير والصوت وقت النوم</span>
                  <input
                    type="checkbox"
                    checked={settings.notifications.quietHoursEnabled}
                    onChange={(e) => updateNotif({ quietHoursEnabled: e.target.checked })}
                    className="accent-[#0E3B2E] w-4 h-4"
                  />
                </label>
                {settings.notifications.quietHoursEnabled && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#5C6B63] dark:text-[#8DA399]">من</span>
                      <input
                        type="time"
                        value={settings.notifications.quietStart}
                        onChange={(e) => updateNotif({ quietStart: e.target.value })}
                        className="px-2 py-1 rounded-lg bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#5C6B63] dark:text-[#8DA399]">إلى</span>
                      <input
                        type="time"
                        value={settings.notifications.quietEnd}
                        onChange={(e) => updateNotif({ quietEnd: e.target.value })}
                        className="px-2 py-1 rounded-lg bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Voice Salawat Reminder (#13) */}
            <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9]">
                  نطق الصلاة على النبي بالصوت
                </div>
                <button
                  type="button"
                  onClick={handleTestSalawatVoice}
                  className="inline-flex items-center gap-1 px-2.5 min-h-[30px] rounded-lg border border-[#E5DCC6] dark:border-[#1E4739] text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>تجربة الصوت</span>
                </button>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>تفعيل «اللهم صل وسلم على نبينا محمد»</span>
                <input
                  type="checkbox"
                  checked={settings.notifications.salawatVoiceEnabled}
                  onChange={(e) => updateNotif({ salawatVoiceEnabled: e.target.checked })}
                  className="accent-[#0E3B2E] w-4 h-4"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#5C6B63] dark:text-[#8DA399]">توقيت النطق</span>
                <select
                  value={settings.notifications.salawatMode}
                  onChange={(e) =>
                    updateNotif({
                      salawatMode: e.target.value as 'with-dhikr' | 'separate',
                    })
                  }
                  className="px-3 min-h-[36px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold outline-none"
                >
                  <option value="with-dhikr">مع تذكير الذكر</option>
                  <option value="separate">منفصل بفاصل خاص</option>
                </select>
              </div>

              {settings.notifications.salawatMode === 'separate' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#5C6B63] dark:text-[#8DA399]">كل</span>
                  <select
                    value={settings.notifications.salawatIntervalMinutes}
                    onChange={(e) =>
                      updateNotif({
                        salawatIntervalMinutes: Number(e.target.value) as 15 | 30 | 60 | 120,
                      })
                    }
                    className="px-3 min-h-[36px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold outline-none"
                  >
                    <option value={15}>ربع ساعة (١٥ دقيقة)</option>
                    <option value={30}>نصف ساعة (٣٠ دقيقة)</option>
                    <option value={60}>ساعة</option>
                    <option value={120}>ساعتان</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-3">
                {settings.notifications.salawatVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[#5C6B63] shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#0E3B2E] dark:text-[#DFCFA9] shrink-0" />
                )}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.notifications.salawatVolume}
                  onChange={(e) => updateNotif({ salawatVolume: Number(e.target.value) })}
                  aria-label="مستوى صوت الصلاة على النبي"
                  className="flex-1 accent-[#0E3B2E]"
                />
                <span className="text-xs font-semibold tabular-nums w-10 text-left">
                  {toArabicDigits(Math.round(settings.notifications.salawatVolume * 100))}%
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] leading-relaxed">
            ملاحظة: في تطبيقات الويب (PWA)، تعمل التذكيرات المجدولة ونطق الصوت بدقة أثناء فتح التطبيق أو بقائه نشطًا في المتصفح؛ وتحدّ سياسات أنظمة الهواتف (خصوصًا iOS) من المؤقتات والصوت التلقائي عند إغلاق التطبيق بالكامل.
          </p>
        </div>
      </section>

      {/* Offline Storage Manager & Cloud Account */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] px-1">
          الحساب والمزامنة والنسخ الاحتياطي
        </h2>
        {onOpenAccount && (
          <button
            type="button"
            onClick={onOpenAccount}
            className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] transition-colors text-right cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#0E3B2E]/10 dark:bg-[#B89348]/20 flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] truncate">
                  {user
                    ? `المزامنة السحابية مفعّلة (${profile?.displayName || user.email || 'حسابي'})`
                    : 'حسابي والمزامنة السحابية التلقائية'}
                </div>
                <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] truncate mt-0.5">
                  {user
                    ? 'إدارة الحساب، المزامنة اليدوية، أو تسجيل الخروج'
                    : 'سجّل دخولك اختياريًا لحفظ صفحاتك وأذكارك وإعداداتك عبر أجهزتك'}
                </div>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-[#5C6B63] dark:text-[#8DA399] shrink-0" />
          </button>
        )}
        <div className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
          <div className="flex items-center gap-3">
            <HardDrive className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
            <div className="text-xs text-[#5C6B63] dark:text-[#C8D3CD] tabular-nums">
              صفحات المصحف المحفوظة: <strong>{toArabicDigits(cacheStats.mushafPages)}</strong> · السور الصوتية المحفوظة:{' '}
              <strong>{toArabicDigits(cacheStats.audioTracks)}</strong>
            </div>
          </div>

          <MushafDownloadButton
            quality={settings.mushafQuality}
            variant="card"
            onCompleted={() => {
              void refreshCacheStats();
            }}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCacheJuzAmma}
              disabled={Boolean(cachingProgress)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {cachingProgress ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="tabular-nums">
                    جاري حفظ جزء عمّ ({toArabicDigits(cachingProgress.done)}/{toArabicDigits(cachingProgress.total)})
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>حفظ جزء عمّ دون إنترنت</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-red-700 dark:text-red-400 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>مسح الذاكرة المؤقتة</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>تصدير نسخة احتياطية</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>استعادة نسخة</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImport}
              className="hidden"
            />
          </div>

          {statusMsg && (
            <p className="text-xs text-[#0E3B2E] dark:text-[#DFCFA9] bg-[#0E3B2E]/6 rounded-xl px-3 py-2">
              {statusMsg}
            </p>
          )}
        </div>
      </section>

      {/* Sources attribution */}
      <section className="p-4 rounded-2xl bg-[#FFFCF5]/60 dark:bg-[#102820]/60 border border-[#E5DCC6]/60 dark:border-[#1E4739] text-[11px] leading-relaxed text-[#5C6B63] dark:text-[#8DA399] space-y-1">
        <div className="font-semibold text-[#0E3B2E] dark:text-[#DFCFA9]">المصادر المعتمدة</div>
        <p>• المصحف الشريف: صفحات مصحف المدينة المنورة طبعة ١٤٠٥هـ (رواية حفص) — ٦٠٤ صفحات أصلية.</p>
        <p>• التفسير الميسر وأحكام التجويد: عبر خدمة Al-Quran Cloud.</p>
        <p>• الأذكار: حصن المسلم للشيخ سعيد بن علي بن وهف القحطاني.</p>
        <p>• الأحاديث والرقية: الأربعون النووية وصحيحا البخاري ومسلم.</p>
        <p>• الصوتيات: الشيخ ياسر سلامة (مصحف الحدر السريع الأصلي ١١٤ سورة عبر suratmp3.com مع توقيتات الآيات من MP3Quran)، والشيخ محمد صديق المنشاوي (المرتل عبر EveryAyah و MP3Quran).</p>
        <p>• مواقيت الصلاة وإمساكية رمضان: خدمة AlAdhan.</p>
        <p>• متن تحفة الأطفال (٦١ بيتًا): ويكي مصدر العربية.</p>
      </section>

      {/* Required Signature at the very bottom of Settings in very small calm gold */}
      <footer className="pt-4 pb-2 text-center">
        <span className="font-quran text-[10px] text-[#B89348] tracking-wide">
          ماجد
        </span>
      </footer>
    </div>
  );
};
