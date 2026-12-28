import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2, WifiOff } from 'lucide-react';
import {
  getMushafDownloadState,
  MushafDownloadState,
  MushafQuality,
  startFullMushafDownload,
  subscribeMushafDownload,
  syncMushafDownloadState,
  TOTAL_MUSHAF_PAGES,
} from '../lib/offlinePrefetch';
import { toArabicDigits } from '../lib/storage';

interface Props {
  quality: MushafQuality;
  variant?: 'card' | 'compact';
  onCompleted?: () => void;
}

export const MushafDownloadButton: React.FC<Props> = ({
  quality,
  variant = 'card',
  onCompleted,
}) => {
  const [state, setState] = useState<MushafDownloadState>(() => getMushafDownloadState());

  useEffect(() => {
    let prevStatus = getMushafDownloadState().status;
    const unsub = subscribeMushafDownload((next) => {
      setState(next);
      if (next.status === 'completed' && prevStatus !== 'completed') {
        onCompleted?.();
      }
      prevStatus = next.status;
    });
    void syncMushafDownloadState(quality);
    return unsub;
  }, [quality, onCompleted]);

  const handleClick = () => {
    if (state.status === 'downloading' || state.status === 'checking' || state.status === 'completed') {
      return;
    }
    void startFullMushafDownload(quality);
  };

  const isCompleted = state.status === 'completed' || state.done >= TOTAL_MUSHAF_PAGES;
  const isDownloading = state.status === 'downloading' || state.status === 'checking';
  const isOfflinePaused = state.status === 'paused_offline';
  const isErrorPaused = state.status === 'paused_error';
  const showProgressBar = isDownloading || isOfflinePaused || isErrorPaused || state.done > 0;

  if (variant === 'compact') {
    return (
      <div className="p-3 rounded-2xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] space-y-2">
        <button
          type="button"
          onClick={handleClick}
          disabled={isDownloading || isCompleted}
          className={`w-full min-h-[42px] px-3 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-bold transition-colors ${
            isCompleted
              ? 'bg-[#0E3B2E]/10 dark:bg-[#175943]/40 text-[#0E3B2E] dark:text-[#DFCFA9] border border-[#B89348]/50 cursor-default'
              : isDownloading
              ? 'bg-[#0E3B2E] text-[#F7F2E7] opacity-90 cursor-wait'
              : 'bg-[#0E3B2E] text-[#F7F2E7] hover:bg-[#155240] cursor-pointer'
          }`}
        >
          {isCompleted ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-[#B89348] shrink-0" />
              <span>تم تحميل المصحف كله</span>
            </>
          ) : isDownloading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span className="tabular-nums">
                جاري التحميل: {toArabicDigits(state.percent)}% ({toArabicDigits(state.done)} من {toArabicDigits(TOTAL_MUSHAF_PAGES)})
              </span>
            </>
          ) : isOfflinePaused ? (
            <>
              <WifiOff className="w-4 h-4 text-[#DFCFA9] shrink-0" />
              <span>تحميل صفحات المصحف كلها (استكمال)</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4 shrink-0" />
              <span>تحميل صفحات المصحف كلها</span>
            </>
          )}
        </button>

        {showProgressBar && !isCompleted && (
          <div className="space-y-1">
            <div className="w-full h-2 rounded-full bg-[#E5DCC6] dark:bg-[#1E4739] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#B89348] to-[#0E3B2E] transition-all duration-300"
                style={{ width: `${state.percent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#5C6B63] dark:text-[#C8D3CD] tabular-nums">
              <span>
                {toArabicDigits(state.done)} من {toArabicDigits(TOTAL_MUSHAF_PAGES)} صفحة
              </span>
              <span className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
                {toArabicDigits(state.percent)}%
              </span>
            </div>
            {isOfflinePaused && (
              <p className="text-[11px] text-amber-800 dark:text-[#DFCFA9]">
                انقطع الإنترنت — سيكمل تلقائيًا من مكان ما وقف فور عودة الاتصال.
              </p>
            )}
            {isErrorPaused && (
              <p className="text-[11px] text-amber-800 dark:text-[#DFCFA9]">
                توقف التحميل مؤقتًا — اضغط على الزر لاستكمال الصفحات المتبقية.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
            {isCompleted ? 'المصحف محفوظ بالكامل دون نت' : 'المصحف كامل بدون نت (الطبعة الأولى)'}
          </div>
          <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] mt-0.5 tabular-nums">
            {isCompleted
              ? 'جميع الـ ٦٠٤ صفحات تعمل الآن دون اتصال بالإنترنت.'
              : isOfflinePaused
              ? `انقطع الإنترنت — محفوظ ${toArabicDigits(state.done)} من ٦٠٤ صفحة، ويكمل تلقائيًا عند عودة النت.`
              : isErrorPaused
              ? `تعذر تحميل بعض الصفحات — اضغط لاستكمال المتبقي (${toArabicDigits(state.done)} من ٦٠٤).`
              : isDownloading
              ? `جاري تحميل الصفحات... لو انقطع النت سيكمل من مكان ما وقف.`
              : state.done > 0
              ? `محفوظ حاليًا ${toArabicDigits(state.done)} من ٦٠٤ صفحة (${toArabicDigits(state.percent)}%).`
              : 'اضغط مرة واحدة لتحميل الـ ٦٠٤ صفحات للعمل بدون إنترنت.'}
          </div>
        </div>
        {isCompleted ? (
          <CheckCircle2 className="w-6 h-6 text-[#B89348] shrink-0" />
        ) : isOfflinePaused ? (
          <WifiOff className="w-6 h-6 text-[#B89348] shrink-0" />
        ) : (
          <Download className="w-6 h-6 text-[#0E3B2E] dark:text-[#DFCFA9] shrink-0" />
        )}
      </div>

      {showProgressBar && (
        <div className="space-y-1.5">
          <div className="w-full h-2.5 rounded-full bg-[#EDE5D2] dark:bg-[#091914] overflow-hidden border border-[#E5DCC6]/70 dark:border-[#1E4739]">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#B89348] to-[#0E3B2E] transition-all duration-300"
              style={{ width: `${isCompleted ? 100 : state.percent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-[#5C6B63] dark:text-[#C8D3CD]">
              {toArabicDigits(isCompleted ? TOTAL_MUSHAF_PAGES : state.done)} من {toArabicDigits(TOTAL_MUSHAF_PAGES)} صفحة
            </span>
            <span className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
              {toArabicDigits(isCompleted ? 100 : state.percent)}%
            </span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleClick}
        disabled={isDownloading || isCompleted}
        className={`w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-bold transition-colors ${
          isCompleted
            ? 'bg-[#0E3B2E]/10 dark:bg-[#175943]/40 text-[#0E3B2E] dark:text-[#DFCFA9] border border-[#B89348]/50 cursor-default'
            : isDownloading
            ? 'bg-[#0E3B2E] text-[#F7F2E7] opacity-90 cursor-wait'
            : 'bg-[#0E3B2E] text-[#F7F2E7] hover:bg-[#155240] cursor-pointer active:scale-[0.99]'
        }`}
      >
        {isCompleted ? (
          <>
            <CheckCircle2 className="w-4.5 h-4.5 text-[#B89348] shrink-0" />
            <span>تم تحميل المصحف كله</span>
          </>
        ) : isDownloading ? (
          <>
            <Loader2 className="w-4.5 h-4.5 animate-spin shrink-0" />
            <span className="tabular-nums">
              جاري التحميل · {toArabicDigits(state.percent)}% ({toArabicDigits(state.done)}/{toArabicDigits(TOTAL_MUSHAF_PAGES)})
            </span>
          </>
        ) : (
          <>
            <Download className="w-4.5 h-4.5 shrink-0" />
            <span>تحميل صفحات المصحف كلها</span>
          </>
        )}
      </button>
    </div>
  );
};
