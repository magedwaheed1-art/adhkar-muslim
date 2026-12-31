import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Edit3,
  FileJson,
  HardDrive,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  getInitialTasbihState,
  notifyStorageChanged,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
} from '../lib/storage';
import { Bookmark as BookmarkItem, AyahBookmark, TasbihState } from '../types';

const LOCAL_PROFILE_NAME_KEY = 'majed_local_profile_name_v1';
const LAST_BACKUP_AT_KEY = 'majed_last_local_backup_at_v1';
const BACKUP_CODE_PREFIX = 'ADHKAR-BKP:';
const BACKUP_VERSION = 1;

const BACKUP_DATA_KEYS: { id: string; storageKey: string }[] = [
  { id: 'localName', storageKey: LOCAL_PROFILE_NAME_KEY },
  { id: 'lastPage', storageKey: STORAGE_KEYS.lastPage },
  { id: 'bookmarks', storageKey: STORAGE_KEYS.bookmarks },
  { id: 'ayahBookmarks', storageKey: STORAGE_KEYS.ayahBookmarks },
  { id: 'ayahNotes', storageKey: STORAGE_KEYS.ayahNotes },
  { id: 'ayahHighlights', storageKey: STORAGE_KEYS.ayahHighlights },
  { id: 'tasbih', storageKey: STORAGE_KEYS.tasbih },
  { id: 'adhkarProgress', storageKey: STORAGE_KEYS.adhkarProgress },
  { id: 'adhkarFavs', storageKey: STORAGE_KEYS.adhkarFavs },
  { id: 'tracker', storageKey: STORAGE_KEYS.tracker },
  { id: 'hifzPages', storageKey: STORAGE_KEYS.hifzPages },
  { id: 'prayerAlerts', storageKey: 'majed_per_prayer_alerts_v1' },
  { id: 'muezzin', storageKey: 'majed_prayer_muezzin_v1' },
];

interface LocalBackupPayload {
  app: 'adhkar-muslim';
  version: number;
  exportedAt: string;
  data: Record<string, string>;
}

interface LocalSummaryStats {
  lastPage: number;
  bookmarksCount: number;
  tasbihTotal: number;
  adhkarCompletedCount: number;
}

function readLocalProfileName(): string {
  try {
    return (window.localStorage.getItem(LOCAL_PROFILE_NAME_KEY) || '').trim();
  } catch {
    return '';
  }
}

function saveLocalProfileName(name: string): void {
  try {
    const clean = name.trim();
    if (clean) {
      window.localStorage.setItem(LOCAL_PROFILE_NAME_KEY, clean);
    } else {
      window.localStorage.removeItem(LOCAL_PROFILE_NAME_KEY);
    }
    notifyStorageChanged(LOCAL_PROFILE_NAME_KEY);
  } catch {
    // ignore storage errors
  }
}

function readLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_AT_KEY);
  } catch {
    return null;
  }
}

function formatArabicDateTime(iso: string | null): string {
  if (!iso) return 'لم تُحفظ نسخة بعد';
  try {
    return new Date(iso).toLocaleString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'الآن';
  }
}

function collectLocalSummary(): LocalSummaryStats {
  const lastPageRaw = readStorage<number>(STORAGE_KEYS.lastPage, 1);
  const lastPage =
    typeof lastPageRaw === 'number' && Number.isFinite(lastPageRaw)
      ? Math.min(604, Math.max(1, Math.round(lastPageRaw)))
      : 1;

  const pageBookmarks = readStorage<BookmarkItem[]>(STORAGE_KEYS.bookmarks, []);
  const ayahBookmarks = readStorage<AyahBookmark[]>(STORAGE_KEYS.ayahBookmarks, []);
  const bookmarksCount =
    (Array.isArray(pageBookmarks) ? pageBookmarks.length : 0) +
    (Array.isArray(ayahBookmarks) ? ayahBookmarks.length : 0);

  const tasbih: TasbihState = getInitialTasbihState();
  const tasbihTotal = Number.isFinite(tasbih.totalLifetime) ? Math.max(0, tasbih.totalLifetime) : 0;

  const adhkarProgress = readStorage<{ date?: string; counts?: Record<string, number> } | null>(
    STORAGE_KEYS.adhkarProgress,
    null
  );
  const counts = adhkarProgress?.counts ?? {};
  const adhkarCompletedCount = Object.values(counts).filter((v) => typeof v === 'number' && v > 0).length;

  return { lastPage, bookmarksCount, tasbihTotal, adhkarCompletedCount };
}

function buildBackupPayload(): LocalBackupPayload {
  const data: Record<string, string> = {};
  for (const { id, storageKey } of BACKUP_DATA_KEYS) {
    try {
      const value = window.localStorage.getItem(storageKey);
      if (value !== null) {
        data[id] = value;
      }
    } catch {
      // skip unreadable key
    }
  }
  return {
    app: 'adhkar-muslim',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

function encodeBackupCode(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `${BACKUP_CODE_PREFIX}${btoa(binary)}`;
}

function decodeBackupInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith(BACKUP_CODE_PREFIX)) {
    const base64 = trimmed.slice(BACKUP_CODE_PREFIX.length).trim();
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return trimmed;
}

function parseBackupPayload(rawText: string): LocalBackupPayload {
  const jsonText = decodeBackupInput(rawText);
  const parsed = JSON.parse(jsonText) as Partial<LocalBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('ملف أو كود النسخة الاحتياطية غير صالح.');
  }
  return {
    app: 'adhkar-muslim',
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    data: parsed.data as Record<string, string>,
  };
}

export const AccountView: React.FC = () => {
  const [profileName, setProfileName] = useState<string>(() => readLocalProfileName());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState<string>(() => readLocalProfileName());

  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => readLastBackupAt());
  const [refreshTick, setRefreshTick] = useState(0);

  const [activePanel, setActivePanel] = useState<'none' | 'backup' | 'restore'>('none');
  const [generatedCode, setGeneratedCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [restoreText, setRestoreText] = useState('');
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(() => {
    void refreshTick;
    return collectLocalSummary();
  }, [refreshTick]);

  const clearFeedback = () => {
    setFeedbackSuccess(null);
    setFeedbackError(null);
  };

  const handleSaveName = () => {
    clearFeedback();
    saveLocalProfileName(nameDraft);
    const cleaned = nameDraft.trim();
    setProfileName(cleaned);
    setEditingName(false);
    setFeedbackSuccess(
      cleaned ? `تم حفظ الاسم «${cleaned}» محلياً بنجاح.` : 'تم إزالة الاسم المخصص.'
    );
  };

  const markBackupTimestamp = () => {
    const iso = new Date().toISOString();
    try {
      window.localStorage.setItem(LAST_BACKUP_AT_KEY, iso);
    } catch {
      // ignore storage errors
    }
    setLastBackupAt(iso);
  };

  const openBackupPanel = () => {
    clearFeedback();
    const payload = buildBackupPayload();
    const json = JSON.stringify(payload);
    setGeneratedCode(encodeBackupCode(json));
    setCopiedCode(false);
    setActivePanel((prev) => (prev === 'backup' ? 'none' : 'backup'));
  };

  const handleDownloadJson = () => {
    clearFeedback();
    try {
      const payload = buildBackupPayload();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `adhkar-backup-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      markBackupTimestamp();
      setFeedbackSuccess('تم تجهيز وتنزيل ملف النسخة الاحتياطية (JSON) بنجاح.');
    } catch {
      setFeedbackError('تعذر تنزيل الملف على هذا الجهاز. يمكنك نسخ الكود الاحتياطي بدلاً منه.');
    }
  };

  const handleCopyBackupCode = async () => {
    clearFeedback();
    const code = generatedCode || encodeBackupCode(JSON.stringify(buildBackupPayload()));
    setGeneratedCode(code);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code);
      } else {
        const temp = document.createElement('textarea');
        temp.value = code;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.focus();
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedCode(true);
      markBackupTimestamp();
      setFeedbackSuccess('تم نسخ الكود الاحتياطي. احتفظ به في الملاحظات أو رسالة خاصة.');
      window.setTimeout(() => setCopiedCode(false), 2600);
    } catch {
      setFeedbackError('تعذر النسخ التلقائي. يمكنك تحديد الكود أدناه ونسخه يدوياً.');
    }
  };

  const applyBackupPayload = (payload: LocalBackupPayload) => {
    let restoredCount = 0;
    for (const { id, storageKey } of BACKUP_DATA_KEYS) {
      if (Object.prototype.hasOwnProperty.call(payload.data, id)) {
        const val = payload.data[id];
        if (typeof val === 'string') {
          window.localStorage.setItem(storageKey, val);
          notifyStorageChanged(storageKey);
          restoredCount++;
        }
      }
    }
    if (restoredCount === 0) {
      throw new Error('لم يتم العثور على بيانات صالحة داخل هذه النسخة الاحتياطية.');
    }

    const updatedName = readLocalProfileName();
    setProfileName(updatedName);
    setNameDraft(updatedName);
    setRefreshTick((t) => t + 1);
    setRestoreText('');
    setActivePanel('none');
    setFeedbackSuccess('تمت استعادة كافة بياناتك وتقدمك السابق بنجاح.');
  };

  const handleRestoreFromCode = () => {
    clearFeedback();
    if (!restoreText.trim()) {
      setFeedbackError('يرجى لصق الكود الاحتياطي أو رفع ملف النسخة الاحتياطية أولاً.');
      return;
    }
    try {
      const payload = parseBackupPayload(restoreText);
      applyBackupPayload(payload);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'تعذر قراءة الكود. تأكد من لصقه كاملاً دون نقص.'
      );
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    clearFeedback();
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const content = String(reader.result || '');
        const payload = parseBackupPayload(content);
        applyBackupPayload(payload);
      } catch (err) {
        setFeedbackError(
          err instanceof Error ? err.message : 'ملف النسخة الاحتياطية تالف أو غير متوافق.'
        );
      }
    };
    reader.onerror = () => {
      setFeedbackError('تعذر قراءة الملف المختار. حاول مرة أخرى.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const displayName = profileName || 'ضيف كريم';

  return (
    <div className="space-y-4">
      {/* Top Profile Hero Card (Dark Green & Gold) */}
      <section className="rounded-[26px] border border-[#B89348]/45 bg-gradient-to-br from-[#0E3B2E] via-[#0B2E24] to-[#081F18] p-5 text-[#FFFCF5] shadow-[0_14px_38px_rgba(0,0,0,0.28)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#B89348]/50 bg-[#B89348]/15 text-[#DFCFA9]">
              <UserCircle2 className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#DFCFA9]/85">أهلاً بك</p>
              <h2 className="truncate text-lg font-extrabold text-[#FFFCF5] sm:text-xl">
                {displayName}
              </h2>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#C6EAD9]">
                <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#DFCFA9]" />
                <span>حفظ واستعادة محلياً · يعمل بدون إنترنت</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearFeedback();
              setNameDraft(profileName);
              setEditingName((prev) => !prev);
            }}
            aria-label="تعديل الاسم أو اللقب"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-[#B89348]/45 bg-white/5 px-2.5 text-[11px] font-bold text-[#DFCFA9] transition hover:bg-white/10 cursor-pointer"
          >
            {editingName ? <X className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
            <span>{editingName ? 'إلغاء' : 'الاسم'}</span>
          </button>
        </div>

        {/* Optional Local Username / Nickname Editor */}
        {editingName && (
          <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-[#B89348]/35 bg-[#081914]/80 p-3 sm:flex-row">
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={32}
              placeholder="اكتب اسمك أو لقبك (اختياري)..."
              aria-label="اسم المستخدم أو اللقب"
              className="flex-1 min-h-[40px] rounded-xl border border-[#B89348]/35 bg-[#0D241C] px-3 text-sm text-[#FFFCF5] placeholder:text-[#9BAFA3] outline-none focus:border-[#E5C158]"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveName();
              }}
            />
            <button
              type="button"
              onClick={handleSaveName}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#B89348] px-4 text-xs font-extrabold text-[#08271E] transition hover:bg-[#c8a153] cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>حفظ الاسم</span>
            </button>
          </div>
        )}

        {/* Saved Progress Summary Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#B89348]/25 bg-[#081C16]/75 p-3 text-center">
            <BookOpen className="mx-auto mb-1 h-4 w-4 text-[#DFCFA9]" />
            <p className="text-[10px] text-[#B8C8BD]">موضع المصحف</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#FFFCF5] tabular-nums">
              ص {toArabicDigits(stats.lastPage)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#B89348]/25 bg-[#081C16]/75 p-3 text-center">
            <Bookmark className="mx-auto mb-1 h-4 w-4 text-[#DFCFA9]" />
            <p className="text-[10px] text-[#B8C8BD]">العلامات</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#FFFCF5] tabular-nums">
              {toArabicDigits(stats.bookmarksCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#B89348]/25 bg-[#081C16]/75 p-3 text-center">
            <Sparkles className="mx-auto mb-1 h-4 w-4 text-[#DFCFA9]" />
            <p className="text-[10px] text-[#B8C8BD]">عداد السبحة</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#FFFCF5] tabular-nums">
              {toArabicDigits(stats.tasbihTotal)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#B89348]/25 bg-[#081C16]/75 p-3 text-center">
            <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-[#DFCFA9]" />
            <p className="text-[10px] text-[#B8C8BD]">الأذكار المنجزة</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#FFFCF5] tabular-nums">
              {toArabicDigits(stats.adhkarCompletedCount)}
            </p>
          </div>
        </div>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#DFCFA9]/80">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>آخر نسخة احتياطية: {formatArabicDateTime(lastBackupAt)}</span>
        </p>
      </section>

      {/* Feedback Banner */}
      {feedbackSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-950/60 px-4 py-3 text-xs font-bold text-emerald-100"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>{feedbackSuccess}</span>
        </div>
      )}
      {feedbackError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-950/60 px-4 py-3 text-xs font-bold text-rose-100"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{feedbackError}</span>
        </div>
      )}

      {/* Main Action Card: Backup & Restore */}
      <section className="rounded-[24px] border border-[#E5DCC6] bg-[#FFFCF5] p-4 shadow-sm space-y-3 dark:border-[#1E4739] dark:bg-[#102820]">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-[#0E3B2E] dark:text-[#DFCFA9]">
            النسخ الاحتياطي المحلي لبياناتك
          </h3>
          <p className="text-xs leading-relaxed text-[#5C6B63] dark:text-[#A7BCAD]">
            تُحفظ جميع بياناتك داخل جهازك بدون حاجة لإنترنت أو حساب خارجي. احتفظ بنسخة احتياطية لتستعيد تقدمك بسهولة عند تحديث التطبيق أو تغيير الهاتف.
          </p>
        </div>

        {/* Two Primary Buttons */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={openBackupPanel}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold transition active:scale-[0.98] cursor-pointer ${
              activePanel === 'backup'
                ? 'bg-[#B89348] text-[#08271E] ring-2 ring-[#B89348]/40'
                : 'bg-[#0E3B2E] text-[#DFCFA9] hover:bg-[#124839]'
            }`}
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>حفظ نسخة احتياطية من تقدمي</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearFeedback();
              setActivePanel((prev) => (prev === 'restore' ? 'none' : 'restore'));
            }}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-4 text-xs font-extrabold transition active:scale-[0.98] cursor-pointer ${
              activePanel === 'restore'
                ? 'border-[#B89348] bg-[#B89348]/20 text-[#0E3B2E] dark:text-[#DFCFA9]'
                : 'border-[#B89348]/55 bg-[#F7F2E7] text-[#0E3B2E] hover:bg-[#EDE5D2] dark:bg-[#091914] dark:text-[#DFCFA9] dark:hover:bg-[#0D241C]'
            }`}
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>استعادة تقدمي السابق</span>
          </button>
        </div>

        {/* Backup Options Panel */}
        {activePanel === 'backup' && (
          <div className="space-y-3 rounded-2xl border border-[#B89348]/45 bg-[#F7F2E7] p-3.5 dark:bg-[#091914]">
            <p className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
              اختر طريقة حفظ النسخة الاحتياطية:
            </p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0E3B2E] px-3 text-xs font-bold text-[#FFFCF5] transition hover:bg-[#144E3D] cursor-pointer"
              >
                <FileJson className="h-4 w-4 text-[#DFCFA9]" />
                <span>تنزيل كملف JSON</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyBackupCode()}
                className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#B89348] bg-[#B89348]/15 px-3 text-xs font-bold text-[#0E3B2E] transition hover:bg-[#B89348]/25 dark:text-[#DFCFA9] cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                ) : (
                  <ClipboardCopy className="h-4 w-4 text-[#B89348]" />
                )}
                <span>{copiedCode ? 'تم نسخ الكود' : 'نسخ ككود احتياطي'}</span>
              </button>
            </div>

            {generatedCode && (
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#5C6B63] dark:text-[#A7BCAD]">
                  الكود الاحتياطي (يمكنك تحديده ونسخه يدوياً):
                </label>
                <textarea
                  readOnly
                  dir="ltr"
                  rows={3}
                  value={generatedCode}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-xl border border-[#E5DCC6] bg-[#FFFCF5] p-2.5 font-mono text-[10px] leading-relaxed text-[#0E3B2E] outline-none dark:border-[#1E4739] dark:bg-[#0D241C] dark:text-[#DFCFA9]"
                />
              </div>
            )}
          </div>
        )}

        {/* Restore Options Panel */}
        {activePanel === 'restore' && (
          <div className="space-y-3 rounded-2xl border border-[#B89348]/45 bg-[#F7F2E7] p-3.5 dark:bg-[#091914]">
            <p className="text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
              ارفع ملف النسخة الاحتياطية (.json) أو الصق الكود الاحتياطي بالأسفل:
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#B89348] bg-[#FFFCF5] px-3 text-xs font-bold text-[#0E3B2E] transition hover:bg-[#EDE5D2] dark:bg-[#0D241C] dark:text-[#DFCFA9] dark:hover:bg-[#133328] cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#B89348]" />
              <span>اختيار ملف النسخة الاحتياطية (JSON)</span>
            </button>

            <div className="space-y-1.5">
              <label
                htmlFor="restore-backup-code"
                className="block text-[11px] font-semibold text-[#5C6B63] dark:text-[#A7BCAD]"
              >
                أو الصق الكود الاحتياطي هنا:
              </label>
              <textarea
                id="restore-backup-code"
                dir="ltr"
                rows={3}
                value={restoreText}
                onChange={(e) => setRestoreText(e.target.value)}
                placeholder="ADHKAR-BKP:... أو محتوى ملف JSON"
                className="w-full rounded-xl border border-[#E5DCC6] bg-[#FFFCF5] p-2.5 font-mono text-[11px] leading-relaxed text-[#0E3B2E] outline-none focus:border-[#B89348] dark:border-[#1E4739] dark:bg-[#0D241C] dark:text-[#DFCFA9]"
              />
            </div>

            <button
              type="button"
              onClick={handleRestoreFromCode}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E3B2E] px-4 text-xs font-extrabold text-[#DFCFA9] transition hover:bg-[#124839] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>استعادة البيانات الآن</span>
            </button>
          </div>
        )}
      </section>

      {/* What gets included note */}
      <section className="rounded-2xl border border-[#E5DCC6] bg-[#FFFCF5] p-4 dark:border-[#1E4739] dark:bg-[#102820]">
        <p className="text-[11px] leading-relaxed text-[#5C6B63] dark:text-[#8DA399]">
          تشمل النسخة الاحتياطية: الاسم المحلي، آخر صفحة في المصحف، العلامات المرجعية والملاحظات، عداد السبحة، إنجاز الأذكار والمتابعة اليومية، صفحات الحفظ، وإعدادات تنبيه الصلوات.
        </p>
      </section>
    </div>
  );
};
