import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RotateCcw, Smartphone, Trash2, Vibrate, Volume2, VolumeX, X } from 'lucide-react';
import { getNavHistoryState, pushSubViewHistory } from '../lib/navHistory';
import {
  getInitialTasbihState,
  getTodayKey,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { AppSettings, TasbihState } from '../types';

interface Props {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

const TARGET_OPTIONS = [33, 99, 100, 1000, 0]; // 0 = unlimited

export const TasbihView: React.FC<Props> = ({ settings, onUpdateSettings }) => {
  const [state, setState] = useState<TasbihState>(() => getInitialTasbihState());
  const [showAdd, setShowAdd] = useState(false);
  const [newText, setNewText] = useState('');
  const [newTarget, setNewTarget] = useState(33);
  const [pulse, setPulse] = useState(false);
  const [counterScale, setCounterScale] = useState(1);
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pushedGuideRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      const state = getNavHistoryState();
      if (state?.subView !== 'tasbih-guide' && pushedGuideRef.current) {
        pushedGuideRef.current = false;
        setShowShortcutGuide(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openShortcutGuide = () => {
    try {
      const existing = getNavHistoryState();
      window.history.replaceState(existing, '', '/?open=tasbih#tasbih');
    } catch {
      // ignore
    }
    if (!pushedGuideRef.current) {
      pushSubViewHistory('tasbih-guide', 'tasbih');
      pushedGuideRef.current = true;
    }
    setShowShortcutGuide(true);
  };

  const closeShortcutGuide = () => {
    if (pushedGuideRef.current) {
      window.history.back();
    } else {
      setShowShortcutGuide(false);
    }
  };

  const activePreset = useMemo(
    () => state.presets.find((p) => p.id === state.activePresetId) || state.presets[0],
    [state]
  );

  const save = (next: TasbihState) => {
    setState(next);
    writeStorage(STORAGE_KEYS.tasbih, next);
  };

  const playClickSound = () => {
    if (!settings.tasbihSound) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 520;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      // ignore audio context error
    }
  };

  const handleTap = () => {
    const today = getTodayKey();
    const todayCount = state.todayDate === today ? state.todayCount + 1 : 1;
    const nextCurrent = state.currentCount + 1;

    setPulse(true);
    window.setTimeout(() => setPulse(false), 120);

    playClickSound();
    if (settings.tasbihVibrate && navigator.vibrate) {
      try {
        const hitTarget = activePreset.target > 0 && nextCurrent % activePreset.target === 0;
        navigator.vibrate(hitTarget ? [40, 50, 40] : 18);
      } catch {
        // ignore
      }
    }

    save({
      ...state,
      currentCount: nextCurrent,
      totalLifetime: state.totalLifetime + 1,
      todayCount,
      todayDate: today,
    });
  };

  const handleReset = () => {
    save({ ...state, currentCount: 0 });
  };

  const handleSelectPreset = (id: string) => {
    save({ ...state, activePresetId: id, currentCount: 0 });
  };

  const handleSetTarget = (target: number) => {
    const updated = state.presets.map((p) =>
      p.id === activePreset.id ? { ...p, target } : p
    );
    save({ ...state, presets: updated });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    const id = `custom_${Date.now()}`;
    save({
      ...state,
      presets: [...state.presets, { id, text, target: newTarget, isCustom: true }],
      activePresetId: id,
      currentCount: 0,
    });
    setNewText('');
    setShowAdd(false);
  };

  const handleDeletePreset = (id: string) => {
    const remaining = state.presets.filter((p) => p.id !== id);
    if (!remaining.length) return;
    save({
      ...state,
      presets: remaining,
      activePresetId: state.activePresetId === id ? remaining[0].id : state.activePresetId,
      currentCount: state.activePresetId === id ? 0 : state.currentCount,
    });
  };

  const cycleTarget = activePreset.target;
  const ringProgress =
    cycleTarget > 0
      ? ((state.currentCount % cycleTarget === 0 && state.currentCount > 0 ? cycleTarget : state.currentCount % cycleTarget) /
          cycleTarget)
      : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ringProgress);

  return (
    <div className="space-y-6">
      {/* Top Stats Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center">
          <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">اليوم</div>
          <div className="text-xl font-bold text-[#0E3B2E] dark:text-[#DFCFA9] tabular-nums mt-0.5">
            {toArabicDigits(state.todayCount)}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center">
          <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">الإجمالي</div>
          <div className="text-xl font-bold text-[#0E3B2E] dark:text-[#DFCFA9] tabular-nums mt-0.5">
            {toArabicDigits(state.totalLifetime)}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-center">
          <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399]">الدورات</div>
          <div className="text-xl font-bold text-[#0E3B2E] dark:text-[#DFCFA9] tabular-nums mt-0.5">
            {cycleTarget > 0 ? toArabicDigits(Math.floor(state.currentCount / cycleTarget)) : '—'}
          </div>
        </div>
      </div>

      {/* Main Tactile Counter Ring */}
      <div className="p-6 sm:p-8 rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={handleTap}
          aria-label={`عداد التسبيح ${toArabicDigits(state.currentCount)}`}
          className={`relative flex items-center justify-center rounded-full cursor-pointer select-none transition-transform duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B89348]/40 ${
            pulse ? 'scale-[0.96]' : 'scale-100'
          }`}
          style={{ width: `${240 * counterScale}px`, height: `${240 * counterScale}px` }}
        >
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={radius}
              stroke="currentColor"
              strokeWidth="8"
              fill="none"
              className="text-[#EDE6D4] dark:text-[#1B3D31]"
            />
            {cycleTarget > 0 && (
              <circle
                cx="120"
                cy="120"
                r={radius}
                stroke="#B89348"
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-150"
              />
            )}
          </svg>
          <div
            className="rounded-full bg-[#0E3B2E] text-[#F7F2E7] shadow-lg flex items-center justify-center hover:bg-[#175943] transition-colors"
            style={{ width: `${192 * counterScale}px`, height: `${192 * counterScale}px` }}
          >
            <span className="font-bold tabular-nums leading-none" style={{ fontSize: `${48 * counterScale}px` }}>
              {toArabicDigits(state.currentCount)}
            </span>
          </div>
        </button>

        {/* Controls Bar */}
        <div className="w-full flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleTap}
            className="inline-flex items-center gap-1.5 px-5 min-h-[40px] rounded-xl bg-[#0E3B2E] text-[#FFFCF5] text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تسبيح</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#0E3B2E] dark:text-[#F7F2E7] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تصفير</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, tasbihVibrate: !settings.tasbihVibrate })}
            className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer ${
              settings.tasbihVibrate
                ? 'bg-[#0E3B2E]/10 border-[#0E3B2E]/30 text-[#0E3B2E] dark:bg-[#B89348]/20 dark:text-[#DFCFA9]'
                : 'bg-[#F7F2E7] dark:bg-[#091914] border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63]'
            }`}
          >
            <Vibrate className="w-4 h-4" />
            <span>اهتزاز</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, tasbihSound: !settings.tasbihSound })}
            className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer ${
              settings.tasbihSound
                ? 'bg-[#0E3B2E]/10 border-[#0E3B2E]/30 text-[#0E3B2E] dark:bg-[#B89348]/20 dark:text-[#DFCFA9]'
                : 'bg-[#F7F2E7] dark:bg-[#091914] border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63]'
            }`}
          >
            {settings.tasbihSound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>صوت</span>
          </button>
        </div>

        <label className="w-full max-w-sm flex items-center gap-3 text-xs font-semibold text-[#5C6B63] dark:text-[#A6B8AF]">
          <span>تصغير</span>
          <input
            type="range"
            min="0.75"
            max="1.25"
            step="0.05"
            value={counterScale}
            onChange={(event) => setCounterScale(Number(event.target.value))}
            aria-label="تغيير حجم السبحة"
            className="flex-1 accent-[#0E3B2E]"
          />
          <span>تكبير</span>
        </label>

        {/* Target Selector */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          <span className="text-xs text-[#5C6B63] dark:text-[#8DA399] ml-1">الهدف:</span>
          {TARGET_OPTIONS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleSetTarget(t)}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                activePreset.target === t
                  ? 'bg-[#0E3B2E] text-[#F7F2E7]'
                  : 'bg-[#F7F2E7] dark:bg-[#091914] text-[#5C6B63] dark:text-[#A6B8AF]'
              }`}
            >
              {t === 0 ? 'مفتوح' : toArabicDigits(t)}
            </button>
          ))}
        </div>
      </div>

      {/* Presets List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">اختر الذكر</h3>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E3B2E] dark:text-[#DFCFA9] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة ذكر مخصص</span>
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAddCustom}
            className="p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] space-y-3"
          >
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="اكتب الذكر..."
              className="w-full px-3 min-h-[42px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={newTarget}
                onChange={(e) => setNewTarget(Number(e.target.value))}
                className="w-24 px-3 min-h-[40px] rounded-xl bg-[#F7F2E7] dark:bg-[#091914] border border-[#E5DCC6] dark:border-[#1E4739] text-sm tabular-nums text-center"
              />
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
              >
                حفظ الذكر
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {state.presets.map((p) => (
            <div
              key={p.id}
              className={`flex items-center justify-between gap-2 p-3.5 rounded-2xl border transition-colors ${
                p.id === activePreset.id
                  ? 'bg-[#0E3B2E]/8 dark:bg-[#175943]/30 border-[#0E3B2E]/40 dark:border-[#B89348]'
                  : 'bg-[#FFFCF5] dark:bg-[#102820] border-[#E5DCC6] dark:border-[#1E4739]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className="flex-1 text-right cursor-pointer min-w-0"
              >
                <div className="font-quran text-lg text-[#0E3B2E] dark:text-[#F7F2E7] truncate">
                  {p.text}
                </div>
                <div className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] tabular-nums">
                  الهدف: {p.target === 0 ? 'مفتوح' : toArabicDigits(p.target)}
                </div>
              </button>
              {p.isCustom && (
                <button
                  type="button"
                  onClick={() => handleDeletePreset(p.id)}
                  aria-label="حذف"
                  className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-red-50 text-red-700 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Standalone Tasbih Home-Screen Shortcut Button (#19) */}
      <button
        type="button"
        onClick={openShortcutGuide}
        className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#B89348]/45 hover:border-[#B89348] transition-colors cursor-pointer text-right"
      >
        <div className="flex items-center gap-3">
          <img
            src="/tasbih-icon-192x192.png"
            alt="أيقونة سبحة"
            className="w-11 h-11 rounded-xl object-cover ring-1 ring-[#B89348]/40 shrink-0"
          />
          <div>
            <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              إضافة اختصار السبحة للشاشة الرئيسية
            </div>
            <div className="text-xs text-[#5C6B63] dark:text-[#8DA399] mt-0.5">
              أيقونة «سبحة» تفتح العداد مباشرة من خارج التطبيق
            </div>
          </div>
        </div>
        <Smartphone className="w-5 h-5 text-[#93702C] dark:text-[#DFCFA9] shrink-0" />
      </button>

      {showShortcutGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={closeShortcutGuide}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/tasbih-icon-192x192.png"
                  alt="سبحة"
                  className="w-10 h-10 rounded-xl object-cover"
                />
                <h3 className="text-base font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                  إضافة اختصار «سبحة»
                </h3>
              </div>
              <button
                type="button"
                onClick={closeShortcutGuide}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm leading-relaxed text-[#1B2B25] dark:text-[#EDE5D2]">
              <div>
                <div className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9] mb-1">
                  على أندرويد (Chrome):
                </div>
                <ol className="space-y-1">
                  <li>١. بعد تثبيت التطبيق، اضغط مطوّلًا على أيقونة «أذكار للمسلم» ثم اسحب اختصار <strong>«سبحة»</strong> للشاشة الرئيسية.</li>
                  <li>٢. أو وأنت الآن في صفحة السبحة: اضغط قائمة <strong>⋮</strong> ثم <strong>الإضافة إلى الشاشة الرئيسية</strong> لإضافة أيقونة «سبحة» مستقلة.</li>
                </ol>
              </div>
              <div>
                <div className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9] mb-1">
                  على آيفون (Safari):
                </div>
                <p>اضغط زر <strong>المشاركة</strong> ثم <strong>إضافة إلى الشاشة الرئيسية</strong> ليفتح الاختصار مباشرة على السبحة.</p>
              </div>
              <p className="text-[11px] text-[#5C6B63] dark:text-[#8DA399] pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739]">
                ملاحظة: اختصار الشاشة الرئيسية يفتح العداد مباشرةً بضغطة واحدة؛ أما إنشاء ويدجت تفاعلي يعدّ من الخارج دون فتح التطبيق تمامًا فيتطلب تطبيقًا أصليًا (Android/iOS) ولا تدعمه متصفحات الويب (PWA).
              </p>
            </div>

            <button
              type="button"
              onClick={closeShortcutGuide}
              className="w-full min-h-[42px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-sm font-bold cursor-pointer"
            >
              حسنًا
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
