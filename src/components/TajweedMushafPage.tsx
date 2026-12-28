import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MUSHAF_THEMES, MushafThemeId } from '../lib/mushafTheme';
import { toArabicDigits } from '../lib/storage';
import { parseTajweedText, TajweedRuleMeta } from '../lib/tajweed';
import { QuranAyah } from '../types';

const BASMALAH_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const MINOR_CODES = new Set(['h', 'l', 's']);
const IKHFA_CODES = new Set(['f', 'c']);
const DIACRITICS_RE = /[\u064B-\u065F\u0670]/g;

interface FloatingBadge {
  key: string;
  rule: TajweedRuleMeta;
  label: string;
  snippet: string;
  x: number;
  y: number;
  width: number;
}

interface Props {
  page: number;
  juzName: string;
  surahName: string;
  ayahs: QuranAyah[];
  filterMode: 'all' | 'ikhfa';
  showMinorRules?: boolean;
  colorsEnabled?: boolean;
  mushafTheme?: MushafThemeId;
  fontScale?: number;
  fitToViewport?: boolean;
  selectedAyahKeys?: Set<string>;
  hiddenAyahKeys?: Set<string>;
  highlightedAyahKeys?: Set<string>;
  onAyahClick?: (ayah: QuranAyah, index: number) => void;
  onAyahLongPress?: (ayah: QuranAyah, index: number) => void;
  onSelectRule?: (rule: TajweedRuleMeta, snippet: string) => void;
  onToggleBars?: () => void;
}

let measureCanvas: HTMLCanvasElement | null = null;

function measureBadgeWidth(label: string, badgeFontPx: number): number {
  const padX = 5;
  if (typeof document !== 'undefined') {
    if (!measureCanvas) measureCanvas = document.createElement('canvas');
    const ctx = measureCanvas.getContext('2d');
    if (ctx) {
      ctx.font = `700 ${badgeFontPx}px "IBM Plex Sans Arabic", sans-serif`;
      const w = ctx.measureText(label).width;
      if (w > 0) return Math.ceil(w + padX);
    }
  }
  const baseChars = label.replace(DIACRITICS_RE, '').length;
  return Math.max(18, Math.round(baseChars * (badgeFontPx * 0.58) + padX));
}

function badgesOverlap(a: FloatingBadge, b: FloatingBadge, minGap: number): boolean {
  const sameRow = Math.abs(a.y - b.y) < 8;
  if (!sameRow) return false;
  return Math.abs(a.x - b.x) < (a.width + b.width) / 2 + minGap;
}

/** Decorative gold rosette placed in each corner of the ornate Madinah-style Mushaf frame */
const CornerOrnament: React.FC<{ className: string }> = ({ className }) => (
  <svg
    viewBox="0 0 28 28"
    aria-hidden="true"
    className={`w-5 h-5 sm:w-6 sm:h-6 text-[#B89348] pointer-events-none select-none ${className}`}
    fill="none"
  >
    <path
      d="M2 2H26V6H6V26H2V2Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path d="M8 8L14 11L11 14L8 8Z" fill="currentColor" fillOpacity="0.7" />
    <circle cx="6.5" cy="6.5" r="1.6" fill="#0E3B2E" stroke="currentColor" strokeWidth="0.9" />
  </svg>
);

/**
 * Full ornate Madinah-style Tajweed Mushaf page renderer.
 * - Preserves exact authentic 604-page Mushaf breaks & unmodified Arabic Quranic text
 * - Shows crisp Tajweed ruling labels directly above each tagged word
 *   (إخفاء، إدغام، إظهار، غنة، إقلاب، قلقلة، مد لازم/واجب/عارض/طبيعي)
 * - Auto-fits the entire page inside the phone viewport without vertical scrolling
 *   while keeping vector Arabic glyphs, diacritics, verse numbers, and ornaments crisp
 */
export const TajweedMushafPage: React.FC<Props> = ({
  page,
  juzName,
  surahName,
  ayahs,
  filterMode,
  showMinorRules = false,
  colorsEnabled = true,
  mushafTheme = 'cream',
  fontScale = 1,
  fitToViewport = true,
  selectedAyahKeys = new Set(),
  hiddenAyahKeys,
  highlightedAyahKeys,
  onAyahClick,
  onAyahLongPress,
  onSelectRule,
  onToggleBars,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const frameInnerRef = useRef<HTMLDivElement | null>(null);
  const frameContentRef = useRef<HTMLDivElement | null>(null);
  const textBlockRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const paragraphRefs = useRef<Map<number, HTMLParagraphElement>>(new Map());
  const markerRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  const [badges, setBadges] = useState<FloatingBadge[]>([]);
  const [fitFontSize, setFitFontSize] = useState<number>(() => (page <= 2 ? 23 : 16));
  const [fitReady, setFitReady] = useState<boolean>(!fitToViewport);
  const [resizeTick, setResizeTick] = useState(0);
  const [pressingAyahKey, setPressingAyahKey] = useState<string | null>(null);

  const ayahLongPressTimerRef = useRef<number | null>(null);
  const suppressAyahClickUntilRef = useRef<number>(0);
  const activeAyahPressRef = useRef<{
    ayah: QuranAyah;
    idx: number;
    key: string;
    startX: number;
    startY: number;
    ready: boolean;
  } | null>(null);
  const onAyahLongPressRef = useRef(onAyahLongPress);
  onAyahLongPressRef.current = onAyahLongPress;

  const clearAyahLongPress = useCallback(() => {
    if (ayahLongPressTimerRef.current !== null) {
      window.clearTimeout(ayahLongPressTimerRef.current);
      ayahLongPressTimerRef.current = null;
    }
    activeAyahPressRef.current = null;
    setPressingAyahKey(null);
  }, []);

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const press = activeAyahPressRef.current;
      if (!press) return;
      if (Math.abs(e.clientX - press.startX) > 12 || Math.abs(e.clientY - press.startY) > 12) {
        clearAyahLongPress();
      }
    };
    const onWinUp = () => {
      const press = activeAyahPressRef.current;
      if (!press) return;
      if (ayahLongPressTimerRef.current !== null) {
        window.clearTimeout(ayahLongPressTimerRef.current);
        ayahLongPressTimerRef.current = null;
      }
      const wasReady = press.ready;
      const { ayah, idx } = press;
      activeAyahPressRef.current = null;
      setPressingAyahKey(null);
      if (!wasReady) return;
      suppressAyahClickUntilRef.current = Date.now() + 400;
      onAyahLongPressRef.current?.(ayah, idx);
    };
    const onWinCancel = () => {
      if (activeAyahPressRef.current) clearAyahLongPress();
    };
    window.addEventListener('pointermove', onWinMove, { passive: true });
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    return () => {
      if (ayahLongPressTimerRef.current !== null) {
        window.clearTimeout(ayahLongPressTimerRef.current);
      }
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
    };
  }, [clearAyahLongPress]);

  const themeStyle = MUSHAF_THEMES[mushafTheme] || MUSHAF_THEMES.cream;
  const isNight = mushafTheme === 'night';
  const isIkhfaOnly = filterMode === 'ikhfa';

  const parsedAyahs = useMemo(
    () =>
      ayahs.map((ayah, idx) => ({
        ayah,
        idx,
        segments: parseTajweedText(ayah.text),
      })),
    [ayahs]
  );

  // Group contiguous ayahs by Surah so each Surah opens with its ornate banner + Basmalah
  const sections = useMemo(() => {
    const out: {
      surahNumber: number;
      surahName: string;
      showHeader: boolean;
      showBasmalah: boolean;
      items: typeof parsedAyahs;
    }[] = [];

    parsedAyahs.forEach((entry) => {
      const last = out[out.length - 1];
      if (!last || last.surahNumber !== entry.ayah.surah.number) {
        const isStart = entry.ayah.numberInSurah === 1;
        out.push({
          surahNumber: entry.ayah.surah.number,
          surahName: entry.ayah.surah.name,
          showHeader: isStart,
          showBasmalah:
            isStart && entry.ayah.surah.number !== 1 && entry.ayah.surah.number !== 9,
          items: [entry],
        });
      } else {
        last.items.push(entry);
      }
    });
    return out;
  }, [parsedAyahs]);

  const ikhfaCount = useMemo(() => {
    if (!isIkhfaOnly) return 0;
    let total = 0;
    parsedAyahs.forEach((entry) => {
      entry.segments.forEach((seg) => {
        if (seg.rule && IKHFA_CODES.has(seg.rule.code)) total++;
      });
    });
    return total;
  }, [isIkhfaOnly, parsedAyahs]);

  const isRuleVisible = useCallback(
    (rule: TajweedRuleMeta) => {
      if (!colorsEnabled) return false;
      if (isIkhfaOnly) return IKHFA_CODES.has(rule.code);
      if (MINOR_CODES.has(rule.code)) return showMinorRules;
      return true;
    },
    [colorsEnabled, isIkhfaOnly, showMinorRules]
  );

  const lineHeightFactor = useMemo(() => {
    if (!colorsEnabled) return page <= 2 ? 2.25 : 2.05;
    if (fitToViewport) return page <= 2 ? 2.95 : 2.88;
    return 3.05;
  }, [colorsEnabled, fitToViewport, page]);

  // Crisp Tajweed badge size that scales gently with the auto-fitted Quran text
  const badgeFontPx = useMemo(() => {
    if (!fitToViewport) return 8.5;
    if (fitFontSize >= 18) return 7.5;
    if (fitFontSize >= 14.5) return 6.75;
    return 6.25;
  }, [fitToViewport, fitFontSize]);

  // Auto-fit the entire page (all ayahs, banners, Basmalah, borders, page number) inside the viewport
  const runAutoFit = useCallback(() => {
    if (!fitToViewport) {
      setFitFontSize(Math.round((page <= 2 ? 25 : 22) * fontScale));
      setFitReady(true);
      return;
    }

    const outer = outerRef.current;
    const frameInner = frameInnerRef.current;
    const content = frameContentRef.current;
    const textBlock = textBlockRef.current;
    if (!outer || !frameInner || !content || !textBlock) return;

    const availH = outer.clientHeight;
    if (availH <= 80) return;

    // Account for outer frame padding/borders (10px) + inner padding (22px) + footer height + line-1 badge headroom (16px)
    const footerH = footerRef.current?.offsetHeight ?? 24;
    const framePaddingReserve = 32;
    const topBadgeHeadroom = colorsEnabled ? 16 : 4;
    const safetyGap = 8;
    const maxContentH = Math.max(
      120,
      availH - framePaddingReserve - footerH - topBadgeHeadroom - safetyGap
    );

    const paragraphs = Array.from(paragraphRefs.current.values());
    const minPx = 11;
    const maxPx = page <= 2 ? 27 : 21;

    const applyFont = (px: number) => {
      paragraphs.forEach((p) => {
        p.style.fontSize = `${px}px`;
      });
    };

    // Binary search for the largest crisp font size that fits completely without vertical scroll
    let lo = minPx;
    let hi = maxPx;
    let best = minPx;

    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      applyFont(mid);
      const h = textBlock.getBoundingClientRect().height;
      if (h <= maxContentH) {
        best = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const snapped = Math.max(minPx, Math.floor(best * 4) / 4);
    applyFont(snapped);
    setFitFontSize(snapped);
    setFitReady(true);
  }, [fitToViewport, page, fontScale, colorsEnabled]);

  const measureBadges = useCallback(() => {
    const container = frameContentRef.current;
    if (!container || !colorsEnabled) {
      setBadges([]);
      return;
    }
    const cRect = container.getBoundingClientRect();
    if (cRect.width === 0) return;

    const raw: FloatingBadge[] = [];

    parsedAyahs.forEach(({ ayah, segments }) => {
      segments.forEach((seg, segIdx) => {
        if (!seg.rule || !isRuleVisible(seg.rule)) return;
        const key = `${ayah.number}:${segIdx}`;
        const el = markerRefs.current.get(key);
        if (!el) return;

        const rects = el.getClientRects();
        if (!rects || rects.length === 0) return;

        let target = rects[0];
        for (let i = 0; i < rects.length; i++) {
          if (rects[i].width > 0 && rects[i].height > 0) {
            target = rects[i];
            break;
          }
        }

        const label = seg.rule.compactLabel || seg.rule.shortLabel;
        const width = measureBadgeWidth(label, badgeFontPx);
        const centerX = (target.left + target.right) / 2 - cRect.left;
        const topY = target.top - cRect.top;

        raw.push({
          key,
          rule: seg.rule,
          label,
          snippet: seg.text,
          x: centerX,
          y: topY,
          width,
        });
      });
    });

    // Group labels by visual text line using font-proportional tolerance
    const lines: FloatingBadge[][] = [];
    const lineTolerance = Math.max(16, fitFontSize * 1.15);

    raw
      .sort((a, b) => a.y - b.y)
      .forEach((item) => {
        const line = lines.find((l) => Math.abs(l[0].y - item.y) < lineTolerance);
        if (line) line.push(item);
        else lines.push([item]);
      });

    const positioned: FloatingBadge[] = [];
    const badgeHeight = Math.ceil(badgeFontPx + 3);
    const MIN_GAP = 1.5;

    lines.forEach((line) => {
      line.sort((a, b) => a.x - b.x);
      const baseTop = Math.min(...line.map((b) => b.y));
      // Keep badges seated right above the diacritics inside the clean inter-line gap
      const yOffset = Math.max(0, baseTop - badgeHeight - 0.5);

      const adjusted = line.map((b) => ({ ...b, y: yOffset }));

      // Multi-pass horizontal relaxation so adjacent badges cleanly separate without colliding
      for (let pass = 0; pass < 14; pass++) {
        let moved = false;
        for (let i = 1; i < adjusted.length; i++) {
          const prev = adjusted[i - 1];
          const curr = adjusted[i];
          const minDist = (prev.width + curr.width) / 2 + MIN_GAP;
          const diff = curr.x - prev.x;
          if (diff < minDist) {
            const shift = (minDist - diff) / 2;
            prev.x -= shift;
            curr.x += shift;
            moved = true;
          }
        }

        // Clamp strictly inside horizontal page boundaries
        for (let i = 0; i < adjusted.length; i++) {
          const b = adjusted[i];
          const half = b.width / 2;
          if (b.x < half + 1) b.x = half + 1;
          if (b.x > cRect.width - half - 1) b.x = cRect.width - half - 1;
        }
        if (!moved) break;
      }

      // Only shift vertically by one tiny micro-tier if horizontal clamping left an unavoidable collision
      for (let i = 1; i < adjusted.length; i++) {
        const curr = adjusted[i];
        const collides = adjusted
          .slice(0, i)
          .some((prev) => badgesOverlap(prev, curr, MIN_GAP));
        if (collides) {
          curr.y = Math.max(0, yOffset - (badgeHeight - 1));
        }
      }

      adjusted.forEach((b) => positioned.push(b));
    });

    setBadges(positioned);
  }, [colorsEnabled, parsedAyahs, isRuleVisible, badgeFontPx, fitFontSize]);

  useLayoutEffect(() => {
    setFitReady(!fitToViewport);
    runAutoFit();
  }, [page, ayahs, colorsEnabled, fitToViewport, lineHeightFactor, runAutoFit, resizeTick]);

  useLayoutEffect(() => {
    if (fitReady) {
      measureBadges();
    }
  }, [fitReady, fitFontSize, measureBadges]);

  useEffect(() => {
    const outer = outerRef.current;
    const container = frameContentRef.current;
    if (!outer && !container) return;

    let cancelled = false;
    const schedule = () => {
      if (!cancelled) {
        requestAnimationFrame(() => {
          if (!cancelled) setResizeTick((t) => t + 1);
        });
      }
    };

    const ro = new ResizeObserver(schedule);
    if (outer) ro.observe(outer);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(schedule).catch(() => {});
    }

    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, []);

  const hasInteractiveRuleClick = Boolean(onSelectRule);

  return (
    <div
      ref={outerRef}
      className={
        fitToViewport
          ? 'w-full h-full max-w-[540px] mx-auto select-none flex flex-col justify-center overflow-hidden'
          : 'w-full max-w-[680px] mx-auto select-none'
      }
      onClick={() => {
        if (Date.now() < suppressAyahClickUntilRef.current) return;
        onToggleBars?.();
      }}
    >
      {/* Top Page Info Strip shown only in non-viewport-fit mode (e.g. Ikhfa preview) */}
      {!fitToViewport && (
        <div className="flex items-center justify-between gap-2 px-2 pb-1.5 text-[11px] font-semibold text-[#0E3B2E] dark:text-[#DFCFA9]">
          <span>{juzName}</span>
          {isIkhfaOnly ? (
            <span className="flex items-center gap-2 text-[10px]">
              <span className="inline-flex items-center gap-1 text-[#6B21A8] dark:text-purple-300">
                <span className="w-2 h-2 rounded-full bg-[#7E22CE]" />
                إخفاء حقيقي
              </span>
              <span className="inline-flex items-center gap-1 text-[#86198F] dark:text-fuchsia-300">
                <span className="w-2 h-2 rounded-full bg-[#A21CAF]" />
                شفوي
              </span>
              <span className="text-[#5C6B63] dark:text-[#C8D3CD]">
                ({toArabicDigits(ikhfaCount)})
              </span>
            </span>
          ) : (
            <span className="font-quran text-sm">{surahName}</span>
          )}
        </div>
      )}

      {/* Ornate Madinah Double Gold/Emerald Mushaf Frame */}
      <div
        className={`relative rounded-md ${themeStyle.pageBg} border-2 ${themeStyle.borderOuter} p-[3px] shadow-sm transition-colors ${
          fitToViewport ? 'w-full h-full overflow-hidden flex flex-col' : ''
        }`}
      >
        <div
          ref={frameInnerRef}
          className={`relative rounded-[3px] border-[1.5px] border-[#B89348] flex flex-col justify-between ${
            fitToViewport
              ? 'flex-1 min-h-0 px-2.5 sm:px-5 pt-2.5 pb-1.5 overflow-hidden'
              : 'px-3 sm:px-6 pt-5 pb-4 min-h-[72vh]'
          }`}
          style={{ opacity: fitReady ? 1 : 0 }}
        >
          {/* 4 Ornate Corner Rosettes */}
          <CornerOrnament className="absolute top-0 right-0" />
          <CornerOrnament className="absolute top-0 left-0 -scale-x-100" />
          <CornerOrnament className="absolute bottom-0 right-0 -scale-y-100" />
          <CornerOrnament className="absolute bottom-0 left-0 -scale-x-100 -scale-y-100" />

          {/* Continuous Unbroken Full-Page Quran Text + Floating Measured Tajweed Labels */}
          <div
            ref={frameContentRef}
            dir="rtl"
            className={`relative flex-1 min-h-0 flex flex-col ${
              page <= 2 ? 'justify-center' : 'justify-center'
            } ${colorsEnabled ? 'pt-3 pb-0.5' : 'pt-1 pb-0.5'}`}
          >
            <div ref={textBlockRef} className={fitToViewport ? 'space-y-1.5' : 'space-y-4'}>
              {sections.map((section) => (
                <section
                  key={`${page}-${section.surahNumber}`}
                  className={fitToViewport ? 'space-y-1' : 'space-y-2'}
                >
                  {section.showHeader && (
                    <div className={fitToViewport ? 'space-y-0.5 pt-0.5' : 'space-y-1.5 pt-1'}>
                      {/* Ornate Centered Surah Banner Cartouche */}
                      <div
                        className={`relative flex items-center justify-center rounded border-y-2 border-[#B89348] bg-gradient-to-l from-[#0E3B2E]/10 via-[#B89348]/14 to-[#0E3B2E]/10 dark:from-[#175943]/35 dark:via-[#B89348]/20 dark:to-[#175943]/35 ${
                          fitToViewport ? 'py-1.5 px-5' : 'py-2 px-6'
                        }`}
                      >
                        <span className="absolute right-2 w-2 h-2 rotate-45 border border-[#B89348] bg-[#0E3B2E]/20" />
                        <span
                          className={`font-quran font-bold text-[#0E3B2E] dark:text-[#DFCFA9] leading-[1.45] ${
                            fitToViewport ? 'text-[17px] sm:text-[21px]' : 'text-[22px] sm:text-[26px]'
                          }`}
                        >
                          {section.surahName}
                        </span>
                        <span className="absolute left-2 w-2 h-2 rotate-45 border border-[#B89348] bg-[#0E3B2E]/20" />
                      </div>

                      {section.showBasmalah && (
                        <p
                          className={`text-center font-quran leading-[1.45] ${
                            fitToViewport ? 'text-[15px] sm:text-[18px]' : 'text-[21px] sm:text-[24px]'
                          } ${isNight ? 'text-[#F7F2E7]' : 'text-[#0E3B2E]'}`}
                        >
                          {BASMALAH_TEXT}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Single continuous paragraph per surah section — preserves exact Arabic cursive shaping */}
                  <p
                    ref={(el) => {
                      if (el) paragraphRefs.current.set(section.surahNumber, el);
                      else paragraphRefs.current.delete(section.surahNumber);
                    }}
                    style={{
                      fontSize: `${fitFontSize}px`,
                      lineHeight: lineHeightFactor,
                    }}
                    className={`font-quran ${themeStyle.textColor} m-0 p-0 ${
                      page <= 2 ? 'text-center' : 'text-justify [text-align-last:center]'
                    }`}
                    dir="rtl"
                  >
                    {section.items.map(({ ayah, idx, segments }) => {
                      const ayahKey = `${ayah.surah.number}:${ayah.numberInSurah}`;
                      const isSelectedAyah =
                        (selectedAyahKeys?.has(ayahKey) ?? false) || pressingAyahKey === ayahKey;
                      const isHiddenAyah = hiddenAyahKeys?.has(ayahKey) ?? false;
                      const isHighlightedAyah = highlightedAyahKeys?.has(ayahKey) ?? false;
                      const clickable = Boolean(onAyahClick);
                      const longPressable = Boolean(onAyahLongPress);

                      return (
                        <React.Fragment key={ayah.number}>
                          <span
                            data-ayah-key={ayahKey}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onPointerDown={
                              longPressable
                                ? (e) => {
                                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                                    clearAyahLongPress();
                                    activeAyahPressRef.current = {
                                      ayah,
                                      idx,
                                      key: ayahKey,
                                      startX: e.clientX,
                                      startY: e.clientY,
                                      ready: false,
                                    };
                                    ayahLongPressTimerRef.current = window.setTimeout(() => {
                                      ayahLongPressTimerRef.current = null;
                                      if (
                                        !activeAyahPressRef.current ||
                                        activeAyahPressRef.current.key !== ayahKey
                                      ) {
                                        return;
                                      }
                                      activeAyahPressRef.current.ready = true;
                                      setPressingAyahKey(ayahKey);
                                      try {
                                        navigator.vibrate?.(12);
                                      } catch {
                                        // ignore
                                      }
                                    }, 450);
                                  }
                                : undefined
                            }
                            onClick={
                              clickable
                                ? (e) => {
                                    if (Date.now() < suppressAyahClickUntilRef.current) {
                                      e.stopPropagation();
                                      return;
                                    }
                                    e.stopPropagation();
                                    onAyahClick?.(ayah, idx);
                                  }
                                : longPressable
                                ? (e) => {
                                    if (Date.now() < suppressAyahClickUntilRef.current) {
                                      e.stopPropagation();
                                    }
                                  }
                                : undefined
                            }
                            style={{
                              WebkitBoxDecorationBreak: 'clone',
                              boxDecorationBreak: 'clone',
                            }}
                            className={`mushaf-no-callout rounded transition-colors ${
                              clickable || longPressable ? 'cursor-pointer' : ''
                            } ${
                              isSelectedAyah
                                ? 'bg-[#B89348]/35 ring-2 ring-[#B89348] rounded-md shadow-sm'
                                : isHighlightedAyah
                                ? 'bg-amber-300/35 dark:bg-amber-500/25'
                                : ''
                            }`}
                          >
                            {isHiddenAyah ? (
                              <span className="inline-block px-2 py-0.5 rounded-lg bg-[#0E3B2E]/12 dark:bg-white/10 text-[#93702C] dark:text-[#DFCFA9] tracking-widest select-none">
                                • • • • • •
                              </span>
                            ) : (
                              segments.map((seg, segIdx) => {
                                if (!seg.rule || !isRuleVisible(seg.rule)) {
                                  if (seg.text.includes('\u06E9')) {
                                    const parts = seg.text.split(/(\u06E9)/);
                                    return (
                                      <React.Fragment key={segIdx}>
                                        {parts.map((part, pIdx) =>
                                          part === '\u06E9' ? (
                                            <span
                                              key={pIdx}
                                              className="text-[#0E5A4F] dark:text-[#DFCFA9]"
                                              title="موضع سجدة تلاوة"
                                            >
                                              {part}
                                            </span>
                                          ) : (
                                            <React.Fragment key={pIdx}>{part}</React.Fragment>
                                          )
                                        )}
                                      </React.Fragment>
                                    );
                                  }
                                  return (
                                    <React.Fragment key={segIdx}>{seg.text}</React.Fragment>
                                  );
                                }

                                const markerKey = `${ayah.number}:${segIdx}`;
                                const isMinor = MINOR_CODES.has(seg.rule.code);
                                const color = isMinor ? '#78716C' : seg.rule.color;
                                const isIkhfaHighlight =
                                  isIkhfaOnly && IKHFA_CODES.has(seg.rule.code);

                                return (
                                  <span
                                    key={segIdx}
                                    ref={(el) => {
                                      if (el) markerRefs.current.set(markerKey, el);
                                      else markerRefs.current.delete(markerKey);
                                    }}
                                    style={{
                                      color,
                                      backgroundColor: isIkhfaHighlight
                                        ? seg.rule.code === 'c'
                                          ? 'rgba(162, 28, 175, 0.14)'
                                          : 'rgba(126, 34, 206, 0.14)'
                                        : undefined,
                                    }}
                                    title={seg.rule.name}
                                  >
                                    {seg.text}
                                  </span>
                                );
                              })
                            )}{' '}
                            <span className="font-quran text-[0.76em] mx-0.5 select-none text-[#93702C] dark:text-[#DFCFA9]">
                              ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                            </span>
                          </span>{' '}
                        </React.Fragment>
                      );
                    })}
                  </p>
                </section>
              ))}
            </div>

            {/* Separate Floating Measured Tajweed Labels Overlay — never breaks Arabic cursive joining */}
            {badges.length > 0 && (
              <div
                aria-hidden={!hasInteractiveRuleClick}
                className="absolute inset-0 pointer-events-none select-none overflow-hidden"
              >
                {badges.map((b) =>
                  hasInteractiveRuleClick ? (
                    <button
                      key={b.key}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRule?.(b.rule, b.snippet);
                      }}
                      style={{
                        left: `${b.x}px`,
                        top: `${b.y}px`,
                        transform: 'translateX(-50%)',
                        fontSize: `${badgeFontPx}px`,
                      }}
                      className={`pointer-events-auto absolute font-sans font-bold leading-none whitespace-nowrap px-[2.5px] py-[1px] rounded-[3px] cursor-pointer transition-opacity hover:opacity-80 ${b.rule.bgClass} ${b.rule.textClass}`}
                      title={b.rule.name}
                    >
                      {b.label}
                    </button>
                  ) : (
                    <span
                      key={b.key}
                      style={{
                        left: `${b.x}px`,
                        top: `${b.y}px`,
                        transform: 'translateX(-50%)',
                        fontSize: `${badgeFontPx}px`,
                      }}
                      className={`absolute font-sans font-bold leading-none whitespace-nowrap px-[2.5px] py-[1px] rounded-[3px] ${b.rule.bgClass} ${b.rule.textClass}`}
                    >
                      {b.label}
                    </span>
                  )
                )}
              </div>
            )}
          </div>

          {/* Centered Ornate Bottom Page Number Ornament */}
          <div ref={footerRef} className="pt-1 flex items-center justify-center shrink-0">
            <div className="flex items-center gap-2 text-[#0E3B2E] dark:text-[#DFCFA9]">
              <span className="h-[1px] w-10 bg-[#B89348]/70" />
              <span className="inline-flex items-center justify-center min-w-[32px] h-5 px-2.5 rounded-full border border-[#B89348] bg-[#B89348]/10 text-[10.5px] font-bold tabular-nums">
                {toArabicDigits(page)}
              </span>
              <span className="h-[1px] w-10 bg-[#B89348]/70" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
