import React, { useEffect, useRef, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';

interface Props {
  variant?: 'button' | 'card' | 'download';
}

export const PWAInstallButton: React.FC<Props> = ({ variant = 'button' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const pushedGuideRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'pwa-guide' && pushedGuideRef.current) {
        pushedGuideRef.current = false;
        setShowGuide(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (isInstalled) return null;

  const openGuide = () => {
    if (!pushedGuideRef.current) {
      pushSubViewHistory('pwa-guide', 'home');
      pushedGuideRef.current = true;
    }
    setShowGuide(true);
  };

  const closeGuide = () => {
    if (pushedGuideRef.current) {
      window.history.back();
    } else {
      setShowGuide(false);
    }
  };

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(false);
      }
      return;
    }
    openGuide();
  };

  const buttonLabel =
    variant === 'download'
      ? 'أو التثبيت السريع عبر المتصفح'
      : isIOS
        ? 'تثبيت على آيفون'
        : 'تثبيت التطبيق';
  const cardTitle = 'تثبيت تطبيق أذكار للمسلم على الهاتف';
  const cardSubtitle = isInstallable
    ? 'اضغط للتثبيت المباشر على الشاشة الرئيسية والعمل دون إنترنت'
    : 'أضف التطبيق على الشاشة الرئيسية كـتطبيق مستقل يعمل دون إنترنت';

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#0E3B2E] text-[#F7F2E7] hover:bg-[#175943] active:scale-[0.99] transition-all shadow-sm cursor-pointer"
        >
          <div className="flex items-center gap-3 text-right">
            <div className="w-10 h-10 rounded-xl bg-[#B89348]/25 flex items-center justify-center shrink-0">
              {isIOS ? (
                <Share className="w-5 h-5 text-[#DFCFA9]" />
              ) : (
                <Download className="w-5 h-5 text-[#DFCFA9]" />
              )}
            </div>
            <div>
              <div className="text-sm font-bold">{cardTitle}</div>
              <div className="text-xs text-[#DFCFA9] mt-0.5">{cardSubtitle}</div>
            </div>
          </div>
          <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#B89348] text-[#08271E] whitespace-nowrap shrink-0">
            تثبيت
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            variant === 'download'
              ? 'border border-white/30 bg-white/10 text-white backdrop-blur-md hover:bg-white/15 sm:w-auto sm:min-w-[210px]'
              : 'bg-[#0E3B2E] text-[#F7F2E7] shadow-sm hover:bg-[#175943]'
          }`}
        >
          {isIOS ? <Share className="w-4 h-4" /> : <Download className="w-4 h-4" />}
          <span>{buttonLabel}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={closeGuide}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                {isIOS
                  ? 'تثبيت «أذكار للمسلم» على iPhone / iPad'
                  : 'تثبيت «أذكار للمسلم» من متصفح Chrome'}
              </h3>
              <button
                type="button"
                onClick={closeGuide}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2.5 text-sm leading-relaxed text-[#1B2B25] dark:text-[#EDE5D2]">
                <li>١. افتح رابط التطبيق مباشرة في متصفح <strong>Safari</strong>.</li>
                <li>٢. اضغط على زر <strong>المشاركة</strong> في شريط المتصفح.</li>
                <li>٣. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.</li>
                <li>٤. اضغط على <strong>إضافة</strong> ليظهر تطبيق «أذكار للمسلم» على شاشتك.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm leading-relaxed text-[#1B2B25] dark:text-[#EDE5D2]">
                <li>١. افتح رابط التطبيق المنشور مباشرةً في متصفح <strong>Chrome</strong> (وليس من داخل إطار المعاينة).</li>
                <li>٢. اضغط على قائمة النقاط الثلاث <strong>⋮</strong> أعلى المتصفح.</li>
                <li>٣. اختر <strong>تثبيت التطبيق</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.</li>
                <li>٤. اضغط على <strong>تثبيت</strong> لتظهر أيقونة «أذكار للمسلم» على سطح هاتفك.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={closeGuide}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-sm font-bold cursor-pointer"
            >
              حسنًا
            </button>
          </div>
        </div>
      )}
    </>
  );
};
