import surahsRaw from '../data/surahs.json';
import { SurahInfo } from '../types';

const surahs = surahsRaw as SurahInfo[];

export const HEFZ_MUSHAF_CACHE_NAME = 'hefz-muyassar-images-v1';
export const HEFZ_TOTAL_PAGES = 604;
export const HEFZ_ESTIMATED_MB = 90;

const DB_NAME = 'majed_hefz_muyassar_v1';
const DB_VERSION = 1;
const STORE_COORDS = 'coords';
const STORE_META = 'meta';
const GUIDE_KEY = 'pages_guide_hafs_v1';
const STATUS_KEY = 'full_download_status_v1';
const DOWNLOAD_BATCH_SIZE = 8;

export const HEFZ_API_BASE = 'https://newapi.hefzmoyaser.net/api';
export const HEFZ_IMG_BASE = 'https://newapi.hefzmoyaser.net/storage/mushaf_images/hafs';

export interface HefzGuideRow {
  page: number;
  chapter_number: number;
  name_arabic: string;
  juz_number: number;
  juz_name: string;
  verse_started_at: number;
  verse_ended_at: number;
}

export interface HefzRawCoord {
  verse_number: number;
  text: string;
  coords: string;
}

export interface HefzAyahPolygon {
  key: string; // `${surahNumber}:${ayahNumber}`
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  text: string;
  points: [number, number][];
  svgPoints: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface HefzOfflineState {
  status: 'idle' | 'downloading' | 'paused_offline' | 'paused_error' | 'completed';
  percent: number;
  donePages: number;
  totalPages: number;
  error?: string;
}

type Listener = (state: HefzOfflineState) => void;

const listeners = new Set<Listener>();
const coordsMemCache = new Map<number, HefzRawCoord[]>();
const objectUrlMap = new Map<number, string>();
let guideMemCache: HefzGuideRow[] | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;
let activeDownloadPromise: Promise<void> | null = null;

let currentState: HefzOfflineState = {
  status: 'idle',
  percent: 0,
  donePages: 0,
  totalPages: HEFZ_TOTAL_PAGES,
};

function emit(partial: Partial<HefzOfflineState>): void {
  currentState = { ...currentState, ...partial };
  for (const fn of listeners) {
    try {
      fn(currentState);
    } catch {
      // ignore listener errors
    }
  }
}

export function getHefzOfflineState(): HefzOfflineState {
  return currentState;
}

export function subscribeHefzOffline(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function getHefzPageImageUrl(page: number): string {
  const p = Math.min(HEFZ_TOTAL_PAGES, Math.max(1, page));
  return `${HEFZ_IMG_BASE}/${p}.webp`;
}

function getHefzCoordsUrl(page: number): string {
  const p = Math.min(HEFZ_TOTAL_PAGES, Math.max(1, page));
  return `${HEFZ_API_BASE}/page/coordinates?page=${p}&riwaya=1`;
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_COORDS)) {
        db.createObjectStore(STORE_COORDS);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open Hefz Mushaf DB'));
    };
  });

  return dbPromise;
}

async function readIdb<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeIdb<T>(storeName: string, key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors
  }
}

/**
 * Fetches & caches the full 114-surah page guide (`pages/guide?riwaya=1`).
 */
export async function fetchHefzGuide(): Promise<HefzGuideRow[]> {
  if (guideMemCache) return guideMemCache;

  const cached = await readIdb<HefzGuideRow[]>(STORE_META, GUIDE_KEY);
  if (Array.isArray(cached) && cached.length > 0) {
    guideMemCache = cached;
    return cached;
  }

  try {
    const res = await fetch(`${HEFZ_API_BASE}/pages/guide?riwaya=1`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('guide fetch failed');
    const json = (await res.json()) as { data?: HefzGuideRow[] };
    const rows = Array.isArray(json?.data) ? json.data : [];
    if (rows.length > 0) {
      guideMemCache = rows;
      void writeIdb(STORE_META, GUIDE_KEY, rows);
    }
    return rows;
  } catch {
    return [];
  }
}

/**
 * Resolves the page image src (`blob:` URL if cached in Cache API for instant offline display,
 * otherwise direct CDN URL while warming Cache API in background).
 */
export async function resolveHefzPageImageSrc(page: number): Promise<{
  src: string;
  isOfflineCached: boolean;
}> {
  const p = Math.min(HEFZ_TOTAL_PAGES, Math.max(1, page));
  const remoteUrl = getHefzPageImageUrl(p);

  if (objectUrlMap.has(p)) {
    return { src: objectUrlMap.get(p)!, isOfflineCached: true };
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(HEFZ_MUSHAF_CACHE_NAME);
      const match = await cache.match(remoteUrl);
      if (match) {
        const blob = await match.blob();
        if (blob && blob.size > 0) {
          const objUrl = URL.createObjectURL(blob);
          objectUrlMap.set(p, objUrl);
          return { src: objUrl, isOfflineCached: true };
        }
      }
    } catch {
      // ignore cache errors
    }
  }

  return { src: remoteUrl, isOfflineCached: false };
}

/**
 * Caches a single page image in Cache API so any visited page works offline immediately.
 */
export async function cacheHefzPageImage(page: number): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const p = Math.min(HEFZ_TOTAL_PAGES, Math.max(1, page));
  const url = getHefzPageImageUrl(p);

  try {
    const cache = await caches.open(HEFZ_MUSHAF_CACHE_NAME);
    const existing = await cache.match(url);
    if (existing) return true;

    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return false;
    const cloned = res.clone();
    await cache.put(url, cloned);
    return true;
  } catch {
    return false;
  }
}

/**
 * Fetches & persists raw ayah polygon coordinates for a page (`1..604`).
 */
export async function fetchHefzRawCoords(page: number): Promise<HefzRawCoord[]> {
  const p = Math.min(HEFZ_TOTAL_PAGES, Math.max(1, page));
  if (coordsMemCache.has(p)) return coordsMemCache.get(p)!;

  const idbCached = await readIdb<HefzRawCoord[]>(STORE_COORDS, String(p));
  if (Array.isArray(idbCached) && idbCached.length > 0) {
    coordsMemCache.set(p, idbCached);
    return idbCached;
  }

  const res = await fetch(getHefzCoordsUrl(p), {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل إحداثيات آيات الصفحة، تحقق من الاتصال بالإنترنت.');
  }
  const json = (await res.json()) as { data?: HefzRawCoord[] };
  const list = Array.isArray(json?.data) ? json.data : [];
  if (list.length > 0) {
    coordsMemCache.set(p, list);
    void writeIdb(STORE_COORDS, String(p), list);
  }
  return list;
}

function getFallbackGuideSpansForPage(page: number): HefzGuideRow[] {
  const matching = surahs.filter((s) => page >= s.startPage && page <= s.endPage);
  if (!matching.length) {
    const s = surahs[0];
    return [
      {
        page,
        chapter_number: s.id,
        name_arabic: s.name,
        juz_number: 1,
        juz_name: 'الأول',
        verse_started_at: 1,
        verse_ended_at: s.ayahs,
      },
    ];
  }
  return matching.map((s) => ({
    page,
    chapter_number: s.id,
    name_arabic: s.name,
    juz_number: 1,
    juz_name: '',
    verse_started_at: 1,
    verse_ended_at: s.ayahs,
  }));
}

/**
 * Converts raw coordinate payloads into true reading-order `HefzAyahPolygon[]`
 * with exact `{ surahNumber, surahName, ayahNumber }` even on multi-surah pages (e.g. p.604).
 */
export function buildOrderedAyahPolygons(
  page: number,
  rawCoords: HefzRawCoord[],
  guideRows: HefzGuideRow[]
): HefzAyahPolygon[] {
  if (!rawCoords.length) return [];

  const parsed = rawCoords
    .map((item) => {
      let pts: [number, number][] = [];
      try {
        const arr = JSON.parse(item.coords) as unknown;
        if (Array.isArray(arr)) {
          pts = arr
            .filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2)
            .map(([x, y]) => [Number(x), Number(y)]);
        }
      } catch {
        pts = [];
      }
      if (!pts.length) return null;
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return {
        ayahNumber: Number(item.verse_number) || 1,
        text: item.text || '',
        points: pts,
        svgPoints: pts.map(([x, y]) => `${x},${y}`).join(' '),
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (!parsed.length) return [];

  // Sort strictly top-to-bottom (row bucket ~70px), and right-to-left (maxX descending) within same line
  parsed.sort((a, b) => {
    const rowA = Math.round(a.minY / 70);
    const rowB = Math.round(b.minY / 70);
    if (rowA !== rowB) return rowA - rowB;
    if (Math.abs(a.minY - b.minY) > 65) return a.minY - b.minY;
    return b.maxX - a.maxX;
  });

  const pageSpans = guideRows.filter((g) => g.page === page);
  const spans = pageSpans.length > 0 ? pageSpans : getFallbackGuideSpansForPage(page);

  let spanIdx = 0;
  let prevVerse = -1;

  return parsed.map((poly) => {
    // Advance surah span whenever verse_number resets downward (e.g., ayah 4 of Ikhlas -> ayah 1 of Falaq)
    // OR when current span has an explicit verse_ended_at and verse exceeds it
    if (spans.length > 1) {
      if (prevVerse !== -1 && poly.ayahNumber <= prevVerse && spanIdx < spans.length - 1) {
        spanIdx++;
      } else if (
        pageSpans.length > 0 &&
        spanIdx < spans.length - 1 &&
        (poly.ayahNumber < spans[spanIdx].verse_started_at ||
          poly.ayahNumber > spans[spanIdx].verse_ended_at)
      ) {
        spanIdx++;
      }
    }
    prevVerse = poly.ayahNumber;

    const span = spans[Math.min(spanIdx, spans.length - 1)];
    const surahMeta = surahs.find((s) => s.id === span.chapter_number);
    const surahName = surahMeta?.name || span.name_arabic || `سورة ${span.chapter_number}`;
    const surahNumber = span.chapter_number;

    return {
      key: `${surahNumber}:${poly.ayahNumber}`,
      surahNumber,
      surahName,
      ayahNumber: poly.ayahNumber,
      text: poly.text,
      points: poly.points,
      svgPoints: poly.svgPoints,
      minX: poly.minX,
      minY: poly.minY,
      maxX: poly.maxX,
      maxY: poly.maxY,
    };
  });
}

async function scanDownloadedPages(): Promise<Set<number>> {
  const done = new Set<number>();
  if (typeof caches === 'undefined') return done;
  try {
    const cache = await caches.open(HEFZ_MUSHAF_CACHE_NAME);
    const keys = await cache.keys();
    for (const req of keys) {
      const m = req.url.match(/\/storage\/mushaf_images\/hafs\/(\d+)\.webp/i);
      if (m) {
        const p = Number(m[1]);
        if (Number.isInteger(p) && p >= 1 && p <= HEFZ_TOTAL_PAGES) {
          done.add(p);
        }
      }
    }
  } catch {
    // ignore
  }
  return done;
}

export async function syncHefzOfflineState(): Promise<HefzOfflineState> {
  if (activeDownloadPromise) return currentState;
  const [doneSet, savedStatus] = await Promise.all([
    scanDownloadedPages(),
    readIdb<{ completed?: boolean }>(STORE_META, STATUS_KEY),
  ]);
  const donePages = doneSet.size;
  const percent =
    donePages >= HEFZ_TOTAL_PAGES
      ? 100
      : Math.min(99, Math.round((donePages / HEFZ_TOTAL_PAGES) * 100));

  if (donePages >= HEFZ_TOTAL_PAGES && savedStatus?.completed !== false) {
    emit({
      status: 'completed',
      percent: 100,
      donePages: HEFZ_TOTAL_PAGES,
      error: undefined,
    });
    return currentState;
  }

  emit({
    status: 'idle',
    percent,
    donePages,
    error: undefined,
  });
  return currentState;
}

/**
 * Downloads ALL 604 high-res real colored `مصحف الحفظ الميسّر` pages + ayah coordinates + guide
 * into persistent Cache API + IndexedDB for full offline reading and ayah selection.
 */
export async function startFullHefzOfflineDownload(): Promise<void> {
  if (activeDownloadPromise) return activeDownloadPromise;

  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist();
    }
  } catch {
    // ignore
  }

  const run = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        emit({ status: 'paused_offline', error: 'أنت غير متصل بالإنترنت حالياً.' });
        return;
      }

      const cachedSet = await scanDownloadedPages();
      let doneCount = cachedSet.size;
      emit({
        status: 'downloading',
        donePages: doneCount,
        percent: Math.min(99, Math.round((doneCount / HEFZ_TOTAL_PAGES) * 100)),
        error: undefined,
      });

      // Ensure full surah/page guide is cached locally
      await fetchHefzGuide();

      const missingPages: number[] = [];
      for (let p = 1; p <= HEFZ_TOTAL_PAGES; p++) {
        if (!cachedSet.has(p)) {
          missingPages.push(p);
        } else {
          // Ensure coordinates for cached image exist too
          const hasCoords = await readIdb<HefzRawCoord[]>(STORE_COORDS, String(p));
          if (!hasCoords) missingPages.push(p);
        }
      }

      const cache =
        typeof caches !== 'undefined' ? await caches.open(HEFZ_MUSHAF_CACHE_NAME) : null;

      for (let i = 0; i < missingPages.length; i += DOWNLOAD_BATCH_SIZE) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          emit({ status: 'paused_offline', error: 'انقطع الاتصال بالإنترنت أثناء التنزيل.' });
          return;
        }
        const chunk = missingPages.slice(i, i + DOWNLOAD_BATCH_SIZE);
        await Promise.all(
          chunk.map(async (p) => {
            if (cache) {
              const imgUrl = getHefzPageImageUrl(p);
              const existingImg = await cache.match(imgUrl);
              if (!existingImg) {
                const res = await fetch(imgUrl, { mode: 'cors' });
                if (!res.ok) throw new Error(`تعذر تحميل صفحة ${p}`);
                await cache.put(imgUrl, res);
              }
            }
            const existingCoords = await readIdb<HefzRawCoord[]>(STORE_COORDS, String(p));
            if (!existingCoords) {
              await fetchHefzRawCoords(p).catch(() => []);
            }
            if (!cachedSet.has(p)) {
              cachedSet.add(p);
              doneCount++;
            }
          })
        );

        emit({
          status: 'downloading',
          donePages: doneCount,
          percent:
            doneCount >= HEFZ_TOTAL_PAGES
              ? 100
              : Math.min(99, Math.round((doneCount / HEFZ_TOTAL_PAGES) * 100)),
        });
      }

      await writeIdb(STORE_META, STATUS_KEY, {
        completed: true,
        downloadedAt: new Date().toISOString(),
      });

      emit({
        status: 'completed',
        percent: 100,
        donePages: HEFZ_TOTAL_PAGES,
        error: undefined,
      });
    } catch (err) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      emit({
        status: offline ? 'paused_offline' : 'paused_error',
        error:
          err instanceof Error
            ? err.message
            : 'تعذر إكمال التنزيل، أعد المحاولة.',
      });
    } finally {
      activeDownloadPromise = null;
    }
  };

  activeDownloadPromise = run();
  return activeDownloadPromise;
}

export async function clearHefzOfflineData(): Promise<void> {
  if (activeDownloadPromise) return;
  coordsMemCache.clear();
  objectUrlMap.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  });
  objectUrlMap.clear();

  try {
    if (typeof caches !== 'undefined') {
      await caches.delete(HEFZ_MUSHAF_CACHE_NAME);
    }
  } catch {
    // ignore
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_COORDS, STORE_META], 'readwrite');
      tx.objectStore(STORE_COORDS).clear();
      tx.objectStore(STORE_META).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  emit({
    status: 'idle',
    percent: 0,
    donePages: 0,
    error: undefined,
  });
}
