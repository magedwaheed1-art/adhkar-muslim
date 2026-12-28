import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseTajweedText, TajweedRuleMeta } from '../lib/tajweed';

interface Props {
  tajweedText: string;
  showLabels?: boolean;
  showMinorRules?: boolean;
  fontSize?: number;
  onSelectRule?: (rule: TajweedRuleMeta, snippet: string) => void;
  trailing?: React.ReactNode;
}

interface FloatingBadge {
  idx: number;
  rule: TajweedRuleMeta;
  snippet: string;
  x: number;
  y: number;
  width: number;
}

const MINOR_CODES = new Set(['h', 'l', 's']);
const DIACRITICS_RE = /[\u064B-\u065F\u0670]/g;

function estimateLabelWidth(label: string): number {
  const baseChars = label.replace(DIACRITICS_RE, '').length;
  return Math.max(26, Math.round(baseChars * 5.8 + 10));
}

/**
 * Renders verified Al-Quran Cloud `quran-tajweed` markup with 100% continuous,
 * unbroken Arabic cursive shaping across every word.
 *
 * Why a dual-layer overlay?
 * Wrapping Arabic letters in `inline-block` / `inline-flex` / `<button>` boxes
 * breaks HarfBuzz & CoreText cursive joining. Here, the Quranic text stays in
 * a single pure `inline` run (only `color` changes on tagged letters — zero
 * margins, padding, borders, opacity, or display changes), and small floating
 * Arabic rule labels are rendered in a separate `pointer-events-none` overlay
 * measured directly above each tagged character's exact client rect.
 */
export const TajweedLine: React.FC<Props> = ({
  tajweedText,
  showLabels = true,
  showMinorRules = false,
  fontSize = 26,
  onSelectRule,
  trailing,
}) => {
  const segments = useMemo(() => parseTajweedText(tajweedText), [tajweedText]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const spanRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [badges, setBadges] = useState<FloatingBadge[]>([]);

  const measureBadges = useCallback(() => {
    const container = containerRef.current;
    if (!container || !showLabels) {
      setBadges([]);
      return;
    }

    const cRect = container.getBoundingClientRect();
    if (cRect.width === 0) return;

    const raw: FloatingBadge[] = [];

    segments.forEach((seg, idx) => {
      if (!seg.rule) return;
      const isMinor = MINOR_CODES.has(seg.rule.code);
      if (isMinor && !showMinorRules) return;

      const el = spanRefs.current[idx];
      if (!el) return;

      const rects = el.getClientRects();
      if (!rects || rects.length === 0) return;

      // Pick the first visible glyph rect for this Tajweed run
      let targetRect = rects[0];
      for (let i = 0; i < rects.length; i++) {
        if (rects[i].width > 0 && rects[i].height > 0) {
          targetRect = rects[i];
          break;
        }
      }

      const width = estimateLabelWidth(seg.rule.shortLabel);
      const centerX = (targetRect.left + targetRect.right) / 2 - cRect.left;
      const topY = targetRect.top - cRect.top;

      raw.push({
        idx,
        rule: seg.rule,
        snippet: seg.text,
        x: centerX,
        y: topY,
        width,
      });
    });

    // Group labels by visual line and resolve horizontal collisions smoothly
    const lines: FloatingBadge[][] = [];
    const LINE_TOLERANCE = Math.max(18, fontSize * 0.8);

    raw
      .sort((a, b) => a.y - b.y)
      .forEach((item) => {
        const line = lines.find((l) => Math.abs(l[0].y - item.y) < LINE_TOLERANCE);
        if (line) line.push(item);
        else lines.push([item]);
      });

    const positioned: FloatingBadge[] = [];

    lines.forEach((line) => {
      // Sort left-to-right for clean collision pushing
      line.sort((a, b) => a.x - b.x);
      const baseTop = Math.min(...line.map((b) => b.y));
      // Place badge cleanly above the letter's diacritics/shaddah/maddah
      const yOffset = Math.max(0, baseTop - 15);

      // Gentle horizontal separation when two rules sit right next to each other
      const MIN_GAP = 4;
      const adjusted = line.map((b) => ({ ...b, y: yOffset }));

      for (let i = 1; i < adjusted.length; i++) {
        const prev = adjusted[i - 1];
        const curr = adjusted[i];
        const minDist = (prev.width + curr.width) / 2 + MIN_GAP;
        if (curr.x - prev.x < minDist) {
          const shift = (minDist - (curr.x - prev.x)) / 2;
          prev.x -= shift;
          curr.x += shift;
        }
      }

      // Clamp within container width so badges never clip at screen edges
      adjusted.forEach((b) => {
        const half = b.width / 2;
        if (b.x < half + 2) b.x = half + 2;
        if (b.x > cRect.width - half - 2) b.x = cRect.width - half - 2;
        positioned.push(b);
      });
    });

    setBadges(positioned);
  }, [segments, showLabels, showMinorRules, fontSize]);

  useLayoutEffect(() => {
    measureBadges();
  }, [measureBadges]);

  useEffect(() => {
    if (!showLabels) return;
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const schedule = () => {
      if (!cancelled) {
        requestAnimationFrame(() => {
          if (!cancelled) measureBadges();
        });
      }
    };

    const ro = new ResizeObserver(schedule);
    ro.observe(container);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(schedule).catch(() => {});
    }

    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [measureBadges, showLabels]);

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className="relative w-full text-right"
      style={{ paddingTop: showLabels ? '24px' : undefined }}
    >
      {/* Pure unbroken Arabic cursive text layer */}
      <p
        className="font-quran m-0 p-0 text-[#1B2B25] dark:text-[#F7F2E7]"
        style={{
          fontSize: `${fontSize}px`,
          lineHeight: showLabels ? 2.95 : 2.05,
          letterSpacing: 0,
        }}
        dir="rtl"
      >
        {segments.map((seg, idx) => {
          if (!seg.rule) {
            return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
          }

          const isMinor = MINOR_CODES.has(seg.rule.code);
          const showColor = !isMinor || showMinorRules;

          return (
            <span
              key={idx}
              ref={(el) => {
                spanRefs.current[idx] = el;
              }}
              style={
                showColor
                  ? { color: isMinor ? '#78716C' : seg.rule.color }
                  : undefined
              }
              onClick={
                showColor && onSelectRule
                  ? (e) => {
                      e.stopPropagation();
                      onSelectRule(seg.rule!, seg.text);
                    }
                  : undefined
              }
              className={showColor && onSelectRule ? 'cursor-pointer' : undefined}
              title={showColor ? seg.rule.name : undefined}
            >
              {seg.text}
            </span>
          );
        })}
        {trailing}
      </p>

      {/* Separate floating label overlay layer — never breaks Arabic letter joining */}
      {showLabels && badges.length > 0 && (
        <div
          aria-hidden={!onSelectRule}
          className="absolute inset-0 pointer-events-none select-none overflow-visible"
        >
          {badges.map((b) => (
            <button
              key={b.idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectRule?.(b.rule, b.snippet);
              }}
              style={{
                left: `${b.x}px`,
                top: `${b.y}px`,
                transform: 'translateX(-50%)',
              }}
              className={`pointer-events-auto absolute text-[9px] sm:text-[10px] font-sans font-semibold leading-none whitespace-nowrap px-1 py-[2px] rounded cursor-pointer transition-opacity hover:opacity-85 ${b.rule.bgClass} ${b.rule.textClass}`}
              title={b.rule.name}
            >
              {b.rule.shortLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
