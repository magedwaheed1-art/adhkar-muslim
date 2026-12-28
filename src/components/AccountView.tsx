import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bookmark,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { RequiresReauthError, useAuthSync } from '../lib/authContext';
import { toArabicDigits } from '../lib/storage';

type AuthMode = 'signin' | 'signup' | 'reset';

function formatSyncTimeArabic(iso: string | null): string {
  if (!iso) return 'لم تتم بعد';
  try {
    const d = new Date(iso);
    return d.toLocaleString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return 'الآن';
  }
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export const AccountView: React.FC = () => {
  const {
    authReady,
    user,
    profile,
    syncStatus,
    lastSyncedAt,
    lastSyncedDevice,
    lastSyncError,
    cloudSummary,
    signUpEmail,
    signInEmail,
    signInGoogle,
    sendPasswordReset,
    resendVerification,
    refreshUserSession,
    updateDisplayName,
    syncNow,
    signOutUser,
    deleteAccount,
  } = useAuthSync();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Signed-in name edit state
  const [editingName, setEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Delete confirmation modal & re-auth state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [needsReauthPassword, setNeedsReauthPassword] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isGoogleUser = useMemo(
    () => Boolean(user?.providerData.some((p) => p.providerId === 'google.com')),
    [user]
  );

  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'مستخدم أذكار للمسلم';

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFeedbackError(null);
    setFeedbackSuccess(null);
  };

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const email = emailInput.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFeedbackError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordReset(email);
        setFeedbackSuccess(
          'تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني. تفقد صندوق الوارد أو الرسائل غير المرغوب فيها.'
        );
      } catch (err) {
        setFeedbackError(err instanceof Error ? err.message : 'تعذر إرسال رابط الاستعادة.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (passwordInput.length < 6) {
      setFeedbackError('يجب أن تتكون كلمة المرور من ٦ أحرف على الأقل.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        await signUpEmail(nameInput, email, passwordInput);
        setFeedbackSuccess('تم إنشاء حسابك وبدأت مزامنة بياناتك تلقائيًا.');
      } else {
        await signInEmail(email, passwordInput);
      }
      setPasswordInput('');
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'تعذر إتمام العملية.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setGoogleBusy(true);
    try {
      await signInGoogle();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSaveName = async () => {
    if (!editNameValue.trim()) return;
    setSavingName(true);
    setFeedbackError(null);
    try {
      await updateDisplayName(editNameValue);
      setEditingName(false);
      setFeedbackSuccess('تم تحديث الاسم بنجاح.');
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'تعذر تحديث الاسم.');
    } finally {
      setSavingName(false);
    }
  };

  const handleConfirmDelete = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setDeleteError(null);
    if (needsReauthPassword && !reauthPassword) {
      setDeleteError('يرجى إدخال كلمة المرور لتأكيد حذف الحساب.');
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(needsReauthPassword ? reauthPassword : undefined);
      setDeleteDialogOpen(false);
      setNeedsReauthPassword(false);
      setReauthPassword('');
    } catch (err) {
      if (err instanceof RequiresReauthError && err.providerType === 'password') {
        setNeedsReauthPassword(true);
        setDeleteError('يرجى إدخال كلمة المرور الحالية لتأكيد هويتك قبل حذف الحساب.');
      } else {
        setDeleteError(err instanceof Error ? err.message : 'تعذر حذف الحساب حاليًا.');
      }
    } finally {
      setDeleting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-[#5C6B63] dark:text-[#8DA399]">
        <Loader2 className="w-7 h-7 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
        <p className="text-sm font-medium">جاري التحقق من حالة الحساب...</p>
      </div>
    );
  }

  // =========================================================================
  // SIGNED-IN VIEW
  // =========================================================================
  if (user) {
    const syncBadge = (() => {
      switch (syncStatus) {
        case 'syncing':
          return {
            label: 'جاري المزامنة...',
            icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />,
            cls: 'bg-[#B89348]/20 text-[#93702C] dark:text-[#DFCFA9] border-[#B89348]/40',
          };
        case 'synced':
          return {
            label: 'متصل ومزامن سحابيًا',
            icon: <CheckCircle2 className="w-3.5 h-3.5" />,
            cls: 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/25',
          };
        case 'offline':
          return {
            label: 'غير متصل — الحفظ محلي',
            icon: <CloudOff className="w-3.5 h-3.5" />,
            cls: 'bg-amber-600/12 text-amber-800 dark:text-amber-300 border-amber-600/25',
          };
        case 'error':
          return {
            label: 'تعذرت المزامنة',
            icon: <AlertTriangle className="w-3.5 h-3.5" />,
            cls: 'bg-red-600/12 text-red-700 dark:text-red-300 border-red-600/25',
          };
        default:
          return {
            label: 'جاهز للمزامنة',
            icon: <Cloud className="w-3.5 h-3.5" />,
            cls: 'bg-[#0E3B2E]/10 text-[#0E3B2E] dark:text-[#DFCFA9] border-[#0E3B2E]/20',
          };
      }
    })();

    return (
      <div className="space-y-5">
        {/* Profile Header Card */}
        <section className="rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] border border-[#B89348]/40 p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover ring-2 ring-[#DFCFA9]/50 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[#B89348]/25 border border-[#DFCFA9]/40 flex items-center justify-center text-xl font-bold text-[#FFFCF5] shrink-0">
                  {displayName.trim().slice(0, 1) || 'م'}
                </div>
              )}

              <div className="min-w-0">
                {!editingName ? (
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-[#FFFCF5] truncate">{displayName}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setEditNameValue(displayName);
                        setEditingName(true);
                        setFeedbackError(null);
                      }}
                      aria-label="تعديل الاسم"
                      className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#DFCFA9] cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="text"
                      value={editNameValue}
                      onChange={(e) => setEditNameValue(e.target.value)}
                      maxLength={80}
                      placeholder="الاسم"
                      className="px-2.5 h-9 rounded-xl bg-[#08271E] border border-[#DFCFA9]/40 text-sm text-[#FFFCF5] outline-none w-44"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={savingName}
                      aria-label="حفظ الاسم"
                      className="w-9 h-9 rounded-xl bg-[#B89348] text-[#08271E] flex items-center justify-center font-bold cursor-pointer disabled:opacity-60"
                    >
                      {savingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      aria-label="إلغاء"
                      className="w-9 h-9 rounded-xl bg-white/10 text-[#FFFCF5] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <p className="text-xs text-[#DFCFA9]/90 truncate mt-0.5 dir-ltr text-right">
                  {user.email}
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold text-[#DFCFA9]">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{isGoogleUser ? 'حساب Google' : 'بريد إلكتروني وكلمة مرور'}</span>
                  </span>

                  {user.emailVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-400/15 text-[11px] font-semibold text-emerald-200">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>بريد موثّق</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        setFeedbackError(null);
                        setFeedbackSuccess(null);
                        try {
                          await resendVerification();
                          setFeedbackSuccess('تم إرسال رسالة توثيق البريد إلى بريدك الإلكتروني.');
                        } catch (err) {
                          setFeedbackError(err instanceof Error ? err.message : 'تعذر إرسال التوثيق.');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#B89348]/25 hover:bg-[#B89348]/35 text-[11px] font-bold text-[#FFFCF5] cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>توثيق البريد الإلكتروني</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {!user.emailVerified && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-[#DFCFA9]/90">
              <span>المزامنة تعمل مباشرةً ويمكنك تأكيد ملكية بريدك في أي وقت.</span>
              <button
                type="button"
                onClick={() => void refreshUserSession()}
                className="shrink-0 underline font-semibold text-[#FFFCF5] cursor-pointer"
              >
                تحديث الحالة
              </button>
            </div>
          )}
        </section>

        {feedbackError && (
          <div className="p-3.5 rounded-2xl bg-red-600/10 border border-red-600/25 text-xs font-semibold text-red-700 dark:text-red-300">
            {feedbackError}
          </div>
        )}
        {feedbackSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-600/10 border border-emerald-600/25 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {feedbackSuccess}
          </div>
        )}

        {/* Cloud Sync Controls Card */}
        <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#0E3B2E]/10 dark:bg-[#B89348]/20 flex items-center justify-center text-[#0E3B2E] dark:text-[#DFCFA9]">
                <Cloud className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  المزامنة السحابية التلقائية
                </h3>
                <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
                  تُحفظ بياناتك وتُسترجع تلقائيًا على أي هاتف أو بعد التحديث
                </p>
              </div>
            </div>

            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${syncBadge.cls}`}>
              {syncBadge.icon}
              <span>{syncBadge.label}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739]">
              <div className="text-[#5C6B63] dark:text-[#8DA399]">آخر مزامنة</div>
              <div className="font-bold text-[#0E3B2E] dark:text-[#F7F2E7] mt-0.5 tabular-nums">
                {formatSyncTimeArabic(lastSyncedAt)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739]">
              <div className="text-[#5C6B63] dark:text-[#8DA399]">الجهاز المتصل</div>
              <div className="font-bold text-[#0E3B2E] dark:text-[#F7F2E7] mt-0.5 flex items-center gap-1.5 truncate">
                <Smartphone className="w-3.5 h-3.5 text-[#93702C] dark:text-[#DFCFA9] shrink-0" />
                <span className="truncate">{lastSyncedDevice || 'هذا الجهاز'}</span>
              </div>
            </div>
          </div>

          {lastSyncError && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
              {lastSyncError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncStatus === 'syncing'}
            className="w-full min-h-[44px] rounded-xl bg-[#0E3B2E] hover:bg-[#134A3A] text-[#FFFCF5] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            <span>{syncStatus === 'syncing' ? 'جاري المزامنة...' : 'مزامنة البيانات الآن'}</span>
          </button>
        </section>

        {/* Synced Progress Overview */}
        <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              ملخص البيانات المحفوظة لك
            </h3>
            <Sparkles className="w-4 h-4 text-[#93702C] dark:text-[#DFCFA9]" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739] text-center">
              <BookOpen className="w-4 h-4 mx-auto text-[#0E3B2E] dark:text-[#DFCFA9] mb-1" />
              <div className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
                صفحة {toArabicDigits(cloudSummary.lastPage)}
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">آخر موضع بالمصحف</div>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739] text-center">
              <Bookmark className="w-4 h-4 mx-auto text-[#93702C] dark:text-[#DFCFA9] mb-1" />
              <div className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
                {toArabicDigits(
                  cloudSummary.bookmarksCount +
                    cloudSummary.ayahBookmarksCount +
                    cloudSummary.ayahNotesCount
                )}
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">فواصل وملاحظات</div>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739] text-center">
              <CheckCircle2 className="w-4 h-4 mx-auto text-emerald-700 dark:text-emerald-400 mb-1" />
              <div className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
                {toArabicDigits(cloudSummary.trackerDaysCount)}
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">أيام التتبع المسجلة</div>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739] text-center">
              <Sparkles className="w-4 h-4 mx-auto text-[#B89348] mb-1" />
              <div className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7] tabular-nums">
                {toArabicDigits(cloudSummary.tasbihLifetime)}
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">مجموع التسبيح</div>
            </div>
          </div>

          <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] leading-relaxed">
            تشمل المزامنة: آخر صفحة في المصحف، علامات الصفحات والآيات والملاحظات، الأذكار المقروءة والمفضلة، عداد السبحة، إعدادات المظهر والصوت والمدينة، سجل التتبع اليومي، التحديات، والحفظ.
          </p>
        </section>

        {/* Sign Out & Delete Account */}
        <section className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-4 sm:p-5 space-y-3">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full min-h-[44px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] bg-[#F7F2E7] dark:bg-[#091914] hover:border-[#B89348] text-[#0E3B2E] dark:text-[#F7F2E7] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>

          <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] text-center">
            تبقى نسخة محلية من بياناتك على هذا الجهاز عند تسجيل الخروج لتكمل استخدام التطبيق بحرية.
          </p>

          <div className="pt-3 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setNeedsReauthPassword(false);
                setReauthPassword('');
                setDeleteDialogOpen(true);
              }}
              className="w-full min-h-[42px] rounded-xl bg-red-600/10 hover:bg-red-600/15 border border-red-600/25 text-red-700 dark:text-red-400 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف الحساب والنسخة السحابية نهائيًا</span>
            </button>
          </div>
        </section>

        {/* Inline Delete Confirmation Dialog */}
        {deleteDialogOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleConfirmDelete}
              className="max-w-md w-full rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-5 sm:p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-600/12 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                    تأكيد حذف الحساب نهائيًا
                  </h4>
                  <p className="text-xs text-[#5C6B63] dark:text-[#C8D3CD] mt-1 leading-relaxed">
                    سيتم حذف حسابك وجميع النسخ الاحتياطية المحفوظة في السحابة نهائيًا ولا يمكن التراجع عن هذا الإجراء.
                  </p>
                </div>
              </div>

              {needsReauthPassword && !isGoogleUser && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                    كلمة المرور للتأكيد
                  </label>
                  <input
                    type="password"
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور الحالية"
                    autoFocus
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#B89348]"
                  />
                </div>
              )}

              {deleteError && (
                <p className="text-xs text-red-700 dark:text-red-300 bg-red-600/10 border border-red-600/20 rounded-xl px-3 py-2">
                  {deleteError}
                </p>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={deleting}
                  className="flex-1 min-h-[42px] rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  <span>{deleting ? 'جاري الحذف...' : 'نعم، احذف الحساب نهائيًا'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteDialogOpen(false)}
                  disabled={deleting}
                  className="px-4 min-h-[42px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-bold text-[#5C6B63] dark:text-[#C8D3CD] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // GUEST / SIGN-IN / SIGN-UP VIEW
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Calm Optional Benefits Card */}
      <section className="rounded-3xl bg-[#0E3B2E] text-[#F7F2E7] border border-[#B89348]/40 p-5 space-y-3.5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#B89348]/20 text-[#DFCFA9] flex items-center justify-center shrink-0">
            <Cloud className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#FFFCF5]">
              احفظ تقدمك وزامنه عبر أجهزتك
            </h2>
            <p className="text-xs text-[#DFCFA9]/90 leading-relaxed mt-1">
              إنشاء الحساب اختياري تمامًا؛ يعمل التطبيق بكامل مميزاته بدون حساب. وعند تسجيل الدخول تُحفظ بياناتك وتُستعاد تلقائيًا عند تغيير الهاتف أو تحديث التطبيق.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/8 text-[#F7F2E7]">
            <BookOpen className="w-4 h-4 text-[#DFCFA9] shrink-0" />
            <span>موضع المصحف والعلامات</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/8 text-[#F7F2E7]">
            <Sparkles className="w-4 h-4 text-[#DFCFA9] shrink-0" />
            <span>الأذكار والسبحة والتتبع</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/8 text-[#F7F2E7]">
            <Smartphone className="w-4 h-4 text-[#DFCFA9] shrink-0" />
            <span>مزامنة فورية بين الهواتف</span>
          </div>
        </div>
      </section>

      {/* Main Auth Card */}
      <section className="rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-5 space-y-4">
        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6]/70 dark:border-[#1E4739]">
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'signin'
                ? 'bg-[#0E3B2E] text-[#FFFCF5] shadow-xs'
                : 'text-[#5C6B63] dark:text-[#8DA399] hover:text-[#0E3B2E]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>تسجيل الدخول</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'signup'
                ? 'bg-[#0E3B2E] text-[#FFFCF5] shadow-xs'
                : 'text-[#5C6B63] dark:text-[#8DA399] hover:text-[#0E3B2E]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>إنشاء حساب</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('reset')}
            className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'reset'
                ? 'bg-[#0E3B2E] text-[#FFFCF5] shadow-xs'
                : 'text-[#5C6B63] dark:text-[#8DA399] hover:text-[#0E3B2E]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>نسيت الكلمة؟</span>
          </button>
        </div>

        {/* Google Sign-In Button */}
        {mode !== 'reset' && (
          <>
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={googleBusy || busy}
              className="w-full min-h-[46px] px-4 rounded-xl bg-white dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] text-[#1B2B25] dark:text-[#F7F2E7] text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer transition-colors disabled:opacity-60 shadow-xs"
            >
              {googleBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleIcon />}
              <span>المتابعة بحساب Google</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-[#5C6B63] dark:text-[#8DA399]">
              <div className="h-px flex-1 bg-[#E5DCC6] dark:bg-[#1E4739]" />
              <span>أو بالبريد الإلكتروني</span>
              <div className="h-px flex-1 bg-[#E5DCC6] dark:bg-[#1E4739]" />
            </div>
          </>
        )}

        {/* Email / Password / Reset Form */}
        <form onSubmit={handleSubmitAuth} className="space-y-3.5" noValidate>
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label
                htmlFor="account-name"
                className="block text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]"
              >
                الاسم (اختياري)
              </label>
              <input
                id="account-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={80}
                placeholder="مثال: عبد الله محمد"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none focus:border-[#B89348]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="account-email"
              className="block text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]"
            >
              البريد الإلكتروني
            </label>
            <input
              id="account-email"
              type="email"
              dir="ltr"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm text-right outline-none focus:border-[#B89348]"
            />
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="account-password"
                  className="block text-xs font-bold text-[#0E3B2E] dark:text-[#DFCFA9]"
                >
                  كلمة المرور
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] font-semibold text-[#93702C] dark:text-[#DFCFA9] hover:underline cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="account-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="٦ أحرف على الأقل"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm text-right outline-none focus:border-[#B89348]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#5C6B63] dark:text-[#8DA399] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {feedbackError && (
            <div className="p-3 rounded-xl bg-red-600/10 border border-red-600/25 text-xs font-semibold text-red-700 dark:text-red-300 leading-relaxed">
              {feedbackError}
            </div>
          )}

          {feedbackSuccess && (
            <div className="p-3 rounded-xl bg-emerald-600/10 border border-emerald-600/25 text-xs font-semibold text-emerald-800 dark:text-emerald-300 leading-relaxed">
              {feedbackSuccess}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full min-h-[46px] rounded-xl bg-[#0E3B2E] hover:bg-[#134A3A] text-[#FFFCF5] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'signin'
                ? 'تسجيل الدخول'
                : mode === 'signup'
                ? 'إنشاء حساب وبدء المزامنة'
                : 'إرسال رابط استعادة كلمة المرور'}
            </span>
          </button>
        </form>
      </section>
    </div>
  );
};
