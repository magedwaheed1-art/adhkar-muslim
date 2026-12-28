import {
  getMushafPageUrl,
  getReciterAyahUrl,
  isFullSurahOnlyReciter,
  MANUAL_AYAH_CACHE_NAME,
  MUSHAF_CACHE_NAME,
} from './quranApi';
import { ReciterId } from '../types';

export const YASSER_HADR_CACHE_NAME = MANUAL_AYAH_CACHE_NAME;
export const TOTAL_MUSHAF_PAGES = 604;
const FULL_DOWNLOAD_FLAG_KEY = 'majed_mushaf_full_dl_requested_v1';
const FULL_DOWNLOAD_QUALITY_KEY = 'majed_mushaf_full_dl_quality_v1';

export type MushafQuality = 'standard' | 'high';

export type MushafDownloadStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'paused_offline'
  | 'paused_error'
  | 'completed';

export interface MushafDownloadState {
  status: MushafDownloadStatus;
  done: number;
  total: number;
  percent: number;
  quality: MushafQuality;
  failedCount: number;
}

type DownloadListener = (state: MushafDownloadState) => void;

let prefetchStarted = false;
let activeDownloadPromise: Promise<void> | null = null;
let listenersBound = false;
let cachedQuality: MushafQuality = 'standard';
let cachedPagesSet = new Set<number>();

const listeners = new Set<DownloadListener>();

let currentState: MushafDownloadState = {
  status: 'idle',
  done: 0,
  total: TOTAL_MUSHAF_PAGES,
  percent: 0,
  quality: 'standard',
  failedCount: 0,
};

function computePercent(done: number): number {
  if (done >= TOTAL_MUSHAF_PAGES) return 100;
  if (done <= 0) return 0;
  return Math.min(99, Math.floor((done / TOTAL_MUSHAF_PAGES) * 100));
}

function readRequestedFlag(): { requested: boolean; quality: MushafQuality | null } {
  try {
    const requested = localStorage.getItem(FULL_DOWNLOAD_FLAG_KEY) === '1';
    const rawQ = localStorage.getItem(FULL_DOWNLOAD_QUALITY_KEY);
    const quality: MushafQuality | null =
      rawQ === 'high' ? 'high' : rawQ === 'standard' ? 'standard' : null;
    return { requested, quality };
  } catch {
    return { requested: false, quality: null };
  }
}

function writeRequestedFlag(requested: boolean, quality?: MushafQuality): void {
  try {
    if (requested) {
      localStorage.setItem(FULL_DOWNLOAD_FLAG_KEY, '1');
      if (quality) localStorage.setItem(FULL_DOWNLOAD_QUALITY_KEY, quality);
    } else {
      localStorage.removeItem(FULL_DOWNLOAD_FLAG_KEY);
      localStorage.removeItem(FULL_DOWNLOAD_QUALITY_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function emitState(partial: Partial<MushafDownloadState>): void {
  currentState = { ...currentState, ...partial };
  for (const fn of listeners) {
    try {
      fn(currentState);
    } catch {
      // ignore listener errors
    }
  }
}

function parseCachedPageNumber(url: string, quality: MushafQuality): number | null {
  const width = quality === 'high' ? 'width_1260' : 'width_1024';
  const match = url.match(new RegExp(`/hafs/madani/${width}/page(\\d{3})\\.png`, 'i'));
  if (!match) return null;
  const pageNum = Number(match[1]);
  if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > TOTAL_MUSHAF_PAGES) return null;
  return pageNum;
}

async function scanCachedPages(quality: MushafQuality): Promise<Set<number>> {
  const pages = new Set<number>();
  if (typeof window === 'undefined' || typeof caches === 'undefined') return pages;
  try {
    const cache = await caches.open(MUSHAF_CACHE_NAME);
    const keys = await cache.keys();
    for (const req of keys) {
      const p = parseCachedPageNumber(req.url, quality);
      if (p !== null) pages.add(p);
    }
  } catch {
    // ignore cache errors
  }
  return pages;
}

function bindNetworkListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  window.addEventListener('online', () => {
    const { requested, quality } = readRequestedFlag();
    const targetQuality = quality || currentState.quality;
    if (requested && currentState.status !== 'completed' && !activeDownloadPromise) {
      void startFullMushafDownload(targetQuality);
    }
  });

  window.addEventListener('offline', () => {
    if (currentState.status === 'downloading') {
      emitState({ status: 'paused_offline' });
    }
  });
}

export function getMushafDownloadState(): MushafDownloadState {
  return currentState;
}

export function subscribeMushafDownload(listener: DownloadListener): () => void {
  bindNetworkListeners();
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Checks Cache API for already saved Madinah 1405H pages matching `quality`.
 * Also auto-resumes if a previous full download was interrupted by network loss.
 */
export async function syncMushafDownloadState(quality: MushafQuality): Promise<MushafDownloadState> {
  bindNetworkListeners();
  if (activeDownloadPromise && cachedQuality === quality) {
    return currentState;
  }

  cachedQuality = quality;
  const pages = await scanCachedPages(quality);
  cachedPagesSet = pages;
  const done = pages.size;
  const percent = computePercent(done);

  if (done >= TOTAL_MUSHAF_PAGES) {
    writeRequestedFlag(false);
    emitState({
      status: 'completed',
      done: TOTAL_MUSHAF_PAGES,
      total: TOTAL_MUSHAF_PAGES,
      percent: 100,
      quality,
      failedCount: 0,
    });
    return currentState;
  }

  const { requested, quality: reqQuality } = readRequestedFlag();
  if (requested && (!reqQuality || reqQuality === quality)) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emitState({
        status: 'paused_offline',
        done,
        total: TOTAL_MUSHAF_PAGES,
        percent,
        quality,
      });
    } else {
      emitState({
        status: 'idle',
        done,
        total: TOTAL_MUSHAF_PAGES,
        percent,
        quality,
      });
      void startFullMushafDownload(quality);
    }
    return currentState;
  }

  emitState({
    status: 'idle',
    done,
    total: TOTAL_MUSHAF_PAGES,
    percent,
    quality,
    failedCount: 0,
  });
  return currentState;
}

export function resetMushafDownloadState(): void {
  writeRequestedFlag(false);
  cachedPagesSet = new Set();
  prefetchStarted = false;
  emitState({
    status: 'idle',
    done: 0,
    total: TOTAL_MUSHAF_PAGES,
    percent: 0,
    failedCount: 0,
  });
}

async function fetchAndCachePageWithRetry(
  cache: Cache,
  page: number,
  quality: MushafQuality,
  retries = 2
): Promise<boolean> {
  const url = getMushafPageUrl(page, quality);
  try {
    const existing = await cache.match(url);
    if (existing) return true;
  } catch {
    // proceed to fetch
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return false;
    }
    try {
      const res = await fetch(url, { mode: 'no-cors', cache: 'no-cache' });
      // For opaque responses (no-cors) status is 0 and type is 'opaque'.
      if (res && (res.ok || res.type === 'opaque')) {
        await cache.put(url, res);
        return true;
      }
    } catch {
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  return false;
}

/**
 * One-tap resumable download of ALL 604 Madinah 1405H Mushaf pages.
 * Skips already cached pages, updates live percentage/count, pauses on offline,
 * and auto-resumes from where it stopped when connectivity returns.
 */
export async function startFullMushafDownload(quality: MushafQuality = 'standard'): Promise<void> {
  bindNetworkListeners();
  if (typeof window === 'undefined' || typeof caches === 'undefined') return;
  if (activeDownloadPromise) return activeDownloadPromise;

  // Ask browser to treat stored offline data as persistent (best-effort)
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist();
    }
  } catch {
    // ignore
  }

  writeRequestedFlag(true, quality);
  cachedQuality = quality;
  emitState({ status: 'checking', quality, failedCount: 0 });

  const run = async () => {
    try {
      const cache = await caches.open(MUSHAF_CACHE_NAME);
      const existing = await scanCachedPages(quality);
      cachedPagesSet = existing;

      if (existing.size >= TOTAL_MUSHAF_PAGES) {
        writeRequestedFlag(false);
        emitState({
          status: 'completed',
          done: TOTAL_MUSHAF_PAGES,
          total: TOTAL_MUSHAF_PAGES,
          percent: 100,
          quality,
          failedCount: 0,
        });
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        emitState({
          status: 'paused_offline',
          done: existing.size,
          total: TOTAL_MUSHAF_PAGES,
          percent: computePercent(existing.size),
          quality,
        });
        return;
      }

      const missing: number[] = [];
      for (let p = 1; p <= TOTAL_MUSHAF_PAGES; p++) {
        if (!existing.has(p)) missing.push(p);
      }

      emitState({
        status: 'downloading',
        done: existing.size,
        total: TOTAL_MUSHAF_PAGES,
        percent: computePercent(existing.size),
        quality,
        failedCount: 0,
      });

      const CONCURRENCY = 6;
      let cursor = 0;
      let failedCount = 0;
      let wentOffline = false;

      const worker = async () => {
        while (cursor < missing.length) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            wentOffline = true;
            return;
          }
          // If user cleared cache while downloading, stop safely
          if (!readRequestedFlag().requested) return;

          const p = missing[cursor++];
          const ok = await fetchAndCachePageWithRetry(cache, p, quality, 2);
          if (ok) {
            cachedPagesSet.add(p);
            const done = cachedPagesSet.size;
            emitState({
              status: done >= TOTAL_MUSHAF_PAGES ? 'completed' : 'downloading',
              done,
              total: TOTAL_MUSHAF_PAGES,
              percent: computePercent(done),
              quality,
              failedCount,
            });
          } else {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              wentOffline = true;
              return;
            }
            failedCount++;
            emitState({ failedCount });
          }
        }
      };

      await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

      // Final verification pass directly against Cache API
      const finalSet = await scanCachedPages(quality);
      cachedPagesSet = finalSet;
      const finalDone = finalSet.size;

      if (finalDone >= TOTAL_MUSHAF_PAGES) {
        writeRequestedFlag(false);
        emitState({
          status: 'completed',
          done: TOTAL_MUSHAF_PAGES,
          total: TOTAL_MUSHAF_PAGES,
          percent: 100,
          quality,
          failedCount: 0,
        });
      } else if (wentOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        emitState({
          status: 'paused_offline',
          done: finalDone,
          total: TOTAL_MUSHAF_PAGES,
          percent: computePercent(finalDone),
          quality,
          failedCount,
        });
      } else if (!readRequestedFlag().requested) {
        emitState({
          status: 'idle',
          done: finalDone,
          total: TOTAL_MUSHAF_PAGES,
          percent: computePercent(finalDone),
          quality,
          failedCount: 0,
        });
      } else {
        emitState({
          status: 'paused_error',
          done: finalDone,
          total: TOTAL_MUSHAF_PAGES,
          percent: computePercent(finalDone),
          quality,
          failedCount: TOTAL_MUSHAF_PAGES - finalDone,
        });
      }
    } catch {
      const fallbackDone = cachedPagesSet.size;
      emitState({
        status:
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'paused_offline'
            : 'paused_error',
        done: fallbackDone,
        total: TOTAL_MUSHAF_PAGES,
        percent: computePercent(fallbackDone),
        quality,
      });
    } finally {
      activeDownloadPromise = null;
    }
  };

  activeDownloadPromise = run();
  return activeDownloadPromise;
}

// Fast in-memory Blob URL cache ONLY for manually downloaded audio (#62)
const manualBlobUrlMap = new Map<string, string>();

export function getInstantHadrAudioSrc(url: string): string {
  return manualBlobUrlMap.get(url) || url;
}

/**
 * Read-only lookup: checks if a remote audio URL was ALREADY manually downloaded by the user.
 * NEVER fetches or writes to Cache API during normal playback (#62).
 */
export async function getManualCachedAudioUrl(url: string): Promise<string | null> {
  if (manualBlobUrlMap.has(url)) return manualBlobUrlMap.get(url)!;
  if (typeof window === 'undefined' || typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(MANUAL_AYAH_CACHE_NAME);
    const res = await cache.match(url);
    if (!res) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    const objUrl = URL.createObjectURL(blob);
    manualBlobUrlMap.set(url, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

/**
 * Explicitly checks whether ALL ayahs on a page are already manually downloaded for a reciter.
 */
export async function arePageAyahsManuallyCached(
  reciter: ReciterId,
  ayahs: { surahNumber: number; numberInSurah: number }[]
): Promise<boolean> {
  if (
    isFullSurahOnlyReciter(reciter) ||
    !ayahs.length ||
    typeof window === 'undefined' ||
    typeof caches === 'undefined'
  ) {
    return false;
  }
  try {
    const cache = await caches.open(MANUAL_AYAH_CACHE_NAME);
    for (const item of ayahs) {
      const url = getReciterAyahUrl(reciter, item.surahNumber, item.numberInSurah);
      if (manualBlobUrlMap.has(url)) continue;
      const match = await cache.match(url);
      if (!match) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Manual download ONLY (#62): triggered explicitly when the user clicks Download.
 * Saves every ayah MP3 in the page for the chosen reciter so offline playback works seamlessly.
 */
export async function downloadPageAyahsManual(
  reciter: ReciterId,
  ayahs: { surahNumber: number; numberInSurah: number }[],
  onProgress?: (done: number, total: number) => void
): Promise<boolean> {
  if (
    isFullSurahOnlyReciter(reciter) ||
    typeof window === 'undefined' ||
    typeof caches === 'undefined' ||
    !ayahs.length
  ) {
    return false;
  }
  try {
    const cache = await caches.open(MANUAL_AYAH_CACHE_NAME);
    const total = ayahs.length;
    let done = 0;
    let okCount = 0;
    const CONCURRENCY = 3;
    let cursor = 0;

    const worker = async () => {
      while (cursor < total) {
        const item = ayahs[cursor++];
        const url = getReciterAyahUrl(reciter, item.surahNumber, item.numberInSurah);
        try {
          let cachedRes = await cache.match(url);
          if (!cachedRes) {
            const fetched = await fetch(url);
            if (fetched.ok) {
              await cache.put(url, fetched.clone());
              cachedRes = fetched;
            }
          }
          if (cachedRes) {
            okCount++;
            if (!manualBlobUrlMap.has(url)) {
              const blob = await cachedRes.blob();
              if (blob && blob.size > 0) {
                manualBlobUrlMap.set(url, URL.createObjectURL(blob));
              }
            }
          }
        } catch {
          // ignore individual failure
        } finally {
          done++;
          onProgress?.(done, total);
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    return okCount === total;
  } catch {
    return false;
  }
}

/**
 * Sync-only startup check (no automatic background download on mount).
 */
export function startSilentMushafPrefetch(
  _startPage: number,
  quality: MushafQuality = 'standard'
): void {
  bindNetworkListeners();
  if (typeof window === 'undefined' || typeof caches === 'undefined') return;
  void syncMushafDownloadState(quality);
}
