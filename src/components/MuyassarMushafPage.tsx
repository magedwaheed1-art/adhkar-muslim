import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  Check,
  ChevronDown,
  Download,
  HardDrive,
  Loader2,
  Palette,
  Search,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  buildOrderedAyahPolygons,
  cacheHefzPageImage,
  clearHefzOfflineData,
  fetchHefzGuide,
  fetchHefzRawCoords,
  getHefzOfflineState,
  HEFZ_ESTIMATED_MB,
  HEFZ_TOTAL_PAGES,
  HefzAyahPolygon,
  HefzGuideRow,
  HefzOfflineState,
  resolveHefzPageImageSrc,
  startFullHefzOfflineDownload,
  subscribeHefzOffline,
  syncHefzOfflineState,
} from '../lib/hefzMushafOffline';
import { MUSHAF_THEMES, MushafThemeId } from '../lib/mushafTheme';
import { toArabicDigits } from '../lib/storage';
import { QuranAyah, SurahInfo } from '../types';

const DEFAULT_PAGE_WIDTH = 1447;
const DEFAULT_PAGE_HEIGHT = 2297;

export type MuyassarIndexTab =
  | 'surahs'
  | 'juzs'
  | 'search'
  | 'bookmarks'
  | 'jump'
  | 'appearance';

interface Props {
  page: number;
  juzName: string;
  surahInfo: SurahInfo;
  ayahs: QuranAyah[];
  tafsirAyahs: QuranAyah[];
  gharibMap: Map<string, string>;
  mushafTheme?: MushafThemeId;
  isBookmarked: boolean;
  selectedAyahKey?: string | null;
  onToggleBookmark: () => void;
  onChangePage: (page: number) => void;
  onOpenIndex?: () => void;
  onOpenIndexTab?: (tab: MuyassarIndexTab) => void;
  onSelectAyah?: (ayah: { surahNumber: number; numberInSurah: number } | null) => void;
  onPlayAyah?: (surahNumber: number, ayahNumber: number) => void;
  onToggleBars?: () => void;
}

/**
 * Full-viewport authentic colored Hefz-Muyassar Mushaf page renderer.
 * - Fits the complete authentic page image inside the screen without vertical scrolling
 * - Preserves original colors, verse ornaments, ayah selection polygons -> Tafsir/Tajweed inspector,
 *   bookmarks, direct Surahs/Juzs/Search/Appearance triggers, and full 604-page offline download
 */
export const MuyassarMushafPage: React.FC<Props> = ({
  page,
  juzName,
  surahInfo,
  mushafTheme = 'cream',
  isBookmarked,
  selectedAyahKey = null,
  onToggleBookmark,
  onOpenIndex,
  onOpenIndexTab,
  onSelectAyah,
  onToggleBars,
}) => {
  const themeStyle = MUSHAF_THEMES[mushafTheme] || MUSHAF_THEMES.cream;
  const isNight = mushafTheme === 'night';

  const [imgSrc, setImgSrc] = useState<string>('');
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [imgDim, setImgDim] = useState<{ w: number; h: number }>({
    w: DEFAULT_PAGE_WIDTH,
    h: DEFAULT_PAGE_HEIGHT,
  });

  const [polygons, setPolygons] = useState<HefzAyahPolygon[]>([]);
  const [guideRows, setGuideRows] = useState<HefzGuideRow[]>([]);
  const [selectedAyahIdx, setSelectedAyahIdx] = useState<number | null>(null);
  const [pressingAyahKey, setPressingAyahKey] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [offlineState, setOfflineState] = useState<HefzOfflineState>(() =>
    getHefzOfflineState()
  );
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const guideRowsRef = useRef<HefzGuideRow[]>([]);
  guideRowsRef.current = guideRows;

  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const activePressRef = useRef<{
    poly: HefzAyahPolygon;
    idx: number;
    startX: number;
    startY: number;
    ready: boolean;
  } | null>(null);
  const onSelectAyahRef = useRef(onSelectAyah);
  onSelectAyahRef.current = onSelectAyah;
  const selectedAyahKeyRef = useRef(selectedAyahKey);
  selectedAyahKeyRef.current = selectedAyahKey;

  const clearAyahLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    activePressRef.current = null;
    setPressingAyahKey(null);
  };

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const press = activePressRef.current;
      if (!press) return;
      if (Math.abs(e.clientX - press.startX) > 12 || Math.abs(e.clientY - press.startY) > 12) {
        clearAyahLongPress();
      }
    };

    const handleWindowPointerUp = () => {
      const press = activePressRef.current;
      if (!press) return;
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      const wasReady = press.ready;
      const { poly, idx } = press;
      activePressRef.current = null;
      setPressingAyahKey(null);

      if (!wasReady) return;

      suppressClickUntilRef.current = Date.now() + 400;
      if (onSelectAyahRef.current) {
        if (selectedAyahKeyRef.current === poly.key) {
          setSelectedAyahIdx(null);
          onSelectAyahRef.current(null);
        } else {
          setSelectedAyahIdx(idx);
          onSelectAyahRef.current({
            surahNumber: poly.surahNumber,
            numberInSurah: poly.ayahNumber,
          });
        }
      } else {
        setSelectedAyahIdx((prev) => (prev === idx ? null : idx));
      }
    };

    const handleWindowPointerCancel = () => {
      if (activePressRef.current) {
        clearAyahLongPress();
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerCancel);
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeHefzOffline(setOfflineState);
    void syncHefzOfflineState();
    void fetchHefzGuide().then((rows) => {
      if (rows.length > 0) setGuideRows(rows);
    });
    return unsub;
  }, []);

  // Load real colored page `.webp` + ayah coordinates for current page
  useEffect(() => {
    let active = true;
    setImgLoading(true);
    setImgError(false);
    setSelectedAyahIdx(null);

    const loadPage = async () => {
      const [{ src, isOfflineCached }, rawCoords, guide] = await Promise.all([
        resolveHefzPageImageSrc(page),
        fetchHefzRawCoords(page).catch(() => []),
        guideRowsRef.current.length > 0 ? Promise.resolve(guideRowsRef.current) : fetchHefzGuide(),
      ]);

      if (!active) return;

      if (guide.length > 0 && guideRowsRef.current.length === 0) {
        setGuideRows(guide);
      }

      setImgSrc(src);
      if (!isOfflineCached) {
        void cacheHefzPageImage(page);
      }

      const ordered = buildOrderedAyahPolygons(page, rawCoords, guide);
      setPolygons(ordered);

      // Warm adjacent pages quietly for instant swiping
      if (page < HEFZ_TOTAL_PAGES) {
        void fetchHefzRawCoords(page + 1).catch(() => []);
        void cacheHefzPageImage(page + 1);
      }
      if (page > 1) {
        void fetchHefzRawCoords(page - 1).catch(() => []);
        void cacheHefzPageImage(page - 1);
      }
    };

    void loadPage();
    return () => {
      active = false;
    };
  }, [page, reloadTick]);

  const isOfflineCompleted =
    offlineState.status === 'completed' || offlineState.donePages >= HEFZ_TOTAL_PAGES;
  const isDownloading = offlineState.status === 'downloading';

  const openTab = (tab: MuyassarIndexTab) => {
    if (onOpenIndexTab) {
      onOpenIndexTab(tab);
    } else {
      onOpenIndex?.();
    }
  };

  return (
    <div
      className="mushaf-no-callout w-full h-full flex flex-col overflow-hidden select-none"
      onClick={() => {
        if (Date.now() < suppressClickUntilRef.current) return;
        onToggleBars?.();
      }}
    >
      {/* Slim single-line interactive top strip (Juz · Surah · Search · Appearance · Bookmark · Offline) */}
      <div
        className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1 text-[11px] font-semibold shrink-0 ${
          isNight ? 'text-[#DFCFA9]' : 'text-[#0E3B2E]'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openTab('juzs');
          }}
          aria-label="فهرس الأجزاء"
          className={`px-1.5 py-0.5 rounded-md truncate cursor-pointer transition-colors ${
            isNight ? 'hover:bg-white/10' : 'hover:bg-[#0E3B2E]/10'
          }`}
        >
          {juzName}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openTab('surahs');
          }}
          aria-label="فهرس السور"
          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-quran text-sm font-bold truncate cursor-pointer transition-colors ${
            isNight ? 'hover:bg-white/10' : 'hover:bg-[#0E3B2E]/10'
          }`}
        >
          <span className="truncate">
            {surahInfo.name.startsWith('سورة') ? surahInfo.name : `سورة ${surahInfo.name}`}
          </span>
          <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
        </button>

        <div
          className="flex items-center gap-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => openTab('search')}
            aria-label="البحث في القرآن الكريم"
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
              isNight
                ? 'hover:bg-white/10 text-[#DFCFA9]'
                : 'hover:bg-[#0E3B2E]/10 text-[#0E5A4F]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => openTab('appearance')}
            aria-label="خيارات المظهر والختمة"
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
              isNight
                ? 'hover:bg-white/10 text-[#DFCFA9]'
                : 'hover:bg-[#0E3B2E]/10 text-[#0E5A4F]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label={isBookmarked ? 'إزالة علامة الوقوف' : 'تثبيت علامة الوقوف'}
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
              isBookmarked
                ? 'bg-[#B89348] text-[#08271E]'
                : isNight
                ? 'hover:bg-white/10 text-[#DFCFA9]'
                : 'hover:bg-[#0E3B2E]/10 text-[#0E5A4F]'
            }`}
          >
            <BookmarkIcon className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowDownloadModal(true)}
            aria-label="تحميل المصحف الميسّر بدون إنترنت"
            className={`h-6 px-2 rounded-full border inline-flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors ${
              isOfflineCompleted
                ? 'border-[#0E5A4F]/40 bg-[#0E5A4F]/15 text-[#0E5A4F] dark:text-[#4ADE80]'
                : isDownloading
                ? 'border-[#B89348] bg-[#B89348]/20 text-[#93702C] dark:text-[#DFCFA9]'
                : isNight
                ? 'border-[#1E4739] text-[#DFCFA9] hover:bg-white/10'
                : 'border-[#B89348]/50 text-[#0E3B2E] hover:bg-[#B89348]/15'
            }`}
          >
            {isOfflineCompleted ? (
              <Check className="w-3 h-3" />
            ) : isDownloading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : offlineState.status === 'paused_offline' ? (
              <WifiOff className="w-3 h-3 text-amber-600" />
            ) : (
              <Download className="w-3 h-3 text-[#B89348]" />
            )}
            <span className="tabular-nums">
              {isOfflineCompleted
                ? 'محمّل'
                : isDownloading
                ? `${toArabicDigits(offlineState.percent)}٪`
                : `ص ${toArabicDigits(page)}`}
            </span>
          </button>
        </div>
      </div>

      {/* Full authentic colored Mushaf page image scaled completely inside the screen */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden px-1 pb-1">
        {imgLoading && !imgError && (
          <div className="flex flex-col items-center justify-center gap-2 text-[#5C6B63] dark:text-[#DFCFA9]">
            <Loader2 className="w-6 h-6 animate-spin text-[#0E5A4F] dark:text-[#DFCFA9]" />
            <span className="text-xs font-semibold">
              جاري تحميل صفحة {toArabicDigits(page)}...
            </span>
          </div>
        )}

        {imgError ? (
          <div className="px-6 py-8 flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              تعذر تحميل صورة الصفحة {toArabicDigits(page)}
            </p>
            <p className="text-xs text-[#5C6B63] dark:text-[#C8D3CD] max-w-xs">
              تحقق من الاتصال بالإنترنت عند فتح الصفحة لأول مرة، أو نزّل المصحف كاملاً للعمل بدون نت.
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setReloadTick((t) => t + 1);
              }}
              className="px-4 min-h-[38px] rounded-xl bg-[#0E5A4F] text-[#F7F2E7] text-xs font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
          imgSrc && (
            <div
              className={`relative h-full max-w-full max-h-full aspect-[1447/2297] rounded-lg overflow-hidden border border-[#B89348]/60 shadow-sm ${
                imgLoading ? 'hidden' : 'block'
              }`}
              style={{
                aspectRatio: `${imgDim.w} / ${imgDim.h}`,
              }}
            >
              <img
                key={imgSrc}
                src={imgSrc}
                alt={`صفحة ${page} من المصحف الميسّر الملوّن — ${surahInfo.name}`}
                draggable={false}
                style={themeStyle.imgFilter ? { filter: themeStyle.imgFilter } : undefined}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  if (target.naturalWidth && target.naturalHeight) {
                    setImgDim({ w: target.naturalWidth, h: target.naturalHeight });
                  }
                  setImgLoading(false);
                }}
                onError={() => {
                  setImgLoading(false);
                  setImgError(true);
                }}
                className="w-full h-full object-fill select-none block"
              />

              {/* Subtle Interactive Ayah Polygons Overlay (opens options strictly on long-press release) */}
              {polygons.length > 0 && (
                <svg
                  viewBox={`0 0 ${imgDim.w} ${imgDim.h}`}
                  preserveAspectRatio="none"
                  className="mushaf-no-callout absolute inset-0 w-full h-full"
                  aria-label="تحديد الآيات على صفحة المصحف"
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                >
                  {polygons.map((poly, idx) => {
                    const isSelected =
                      selectedAyahKey !== null
                        ? selectedAyahKey === poly.key
                        : selectedAyahIdx === idx;
                    const isPressing = pressingAyahKey === poly.key;
                    const showHighlight = isSelected || isPressing;
                    return (
                      <polygon
                        key={`${poly.key}-${idx}`}
                        points={poly.svgPoints}
                        data-ayah-key={poly.key}
                        role="button"
                        tabIndex={-1}
                        aria-label={`${poly.surahName} - آية ${toArabicDigits(poly.ayahNumber)}`}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          clearAyahLongPress();
                          activePressRef.current = {
                            poly,
                            idx,
                            startX: e.clientX,
                            startY: e.clientY,
                            ready: false,
                          };
                          longPressTimerRef.current = window.setTimeout(() => {
                            longPressTimerRef.current = null;
                            if (!activePressRef.current || activePressRef.current.poly.key !== poly.key) {
                              return;
                            }
                            activePressRef.current.ready = true;
                            setPressingAyahKey(poly.key);
                            try {
                              navigator.vibrate?.(12);
                            } catch {
                              // ignore unsupported vibration
                            }
                          }, 450);
                        }}
                        onClick={(e) => {
                          if (Date.now() < suppressClickUntilRef.current) {
                            e.stopPropagation();
                            return;
                          }
                          // Quick/normal tap does not open ayah options window; allow bars toggle to work
                          e.stopPropagation();
                          onToggleBars?.();
                        }}
                        className="mushaf-no-callout cursor-pointer transition-colors duration-150 focus:outline-none"
                        fill={showHighlight ? 'rgba(184, 147, 72, 0.28)' : 'rgba(0,0,0,0)'}
                        stroke={showHighlight ? '#B89348' : 'transparent'}
                        strokeWidth={showHighlight ? 4 : 0}
                      />
                    );
                  })}
                </svg>
              )}
            </div>
          )
        )}
      </div>

      {/* Compact Offline Download Modal (only opened when tapping the tiny download badge) */}
      {showDownloadModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setShowDownloadModal(false);
          }}
        >
          <div
            role="dialog"
            aria-label="تحميل المصحف الميسّر الملوّن للعمل بدون إنترنت"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border-2 border-[#B89348] p-4 space-y-3 shadow-2xl ${
              isNight ? 'bg-[#0B1F18] text-[#F7F2E7]' : 'bg-[#FFFCF5] text-[#0E3B2E]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <HardDrive className="w-4 h-4 text-[#B89348] shrink-0" />
                <span>المصحف الميسّر بدون إنترنت</span>
              </div>
              <button
                type="button"
                onClick={() => setShowDownloadModal(false)}
                aria-label="إغلاق"
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isOfflineCompleted ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed opacity-90">
                  تم تنزيل جميع صفحات المصحف الميسّر الملوّن ({toArabicDigits(HEFZ_TOTAL_PAGES)} صفحة)
                  وهي متاحة للقراءة بدون اتصال بالإنترنت.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void clearHefzOfflineData()}
                    className="min-h-[34px] px-3 rounded-lg border border-red-500/40 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح التنزيل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDownloadModal(false)}
                    className="min-h-[34px] px-4 rounded-lg bg-[#0E5A4F] text-[#F7F2E7] text-xs font-bold cursor-pointer"
                  >
                    تم
                  </button>
                </div>
              </div>
            ) : isDownloading ? (
              <div className="space-y-2.5">
                <div className="text-xs font-bold">
                  جاري التنزيل... {toArabicDigits(offlineState.percent)}٪ ({toArabicDigits(offlineState.donePages)} من ٦٠٤)
                </div>
                <div className="w-full h-2 rounded-full bg-[#E5DCC6] dark:bg-[#1E4739] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-[#B89348] to-[#0E5A4F] transition-all duration-300"
                    style={{ width: `${offlineState.percent}%` }}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowDownloadModal(false)}
                    className="min-h-[32px] px-3 rounded-lg border border-[#B89348]/50 text-xs font-semibold cursor-pointer"
                  >
                    متابعة في الخلفية
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed opacity-90">
                  يمكنك تنزيل جميع صفحات المصحف الميسّر الملوّن ({toArabicDigits(HEFZ_TOTAL_PAGES)} صفحة)
                  على جهازك للقراءة والتنقل بين السور دون إنترنت (~{toArabicDigits(HEFZ_ESTIMATED_MB)} م.ب).
                </p>
                {offlineState.error && (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {offlineState.error}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDownloadModal(false)}
                    className="min-h-[34px] px-3 rounded-lg border border-[#B89348]/50 text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => void startFullHefzOfflineDownload()}
                    className="min-h-[34px] px-3.5 rounded-lg bg-[#0E5A4F] text-[#F7F2E7] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#DFCFA9]" />
                    <span>
                      {offlineState.status === 'paused_offline' || offlineState.status === 'paused_error'
                        ? 'استكمال التنزيل'
                        : 'تحميل المصحف كاملاً'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
