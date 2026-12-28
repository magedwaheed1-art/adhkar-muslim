import { QuranAyah } from '../types';

export type OfflinePageEdition =
  | 'quran-uthmani'
  | 'quran-tajweed'
  | 'ar.muyassar'
  | 'ar.jalalayn';

export interface GharibAyahEntry {
  surah: number;
  ayah: number;
  text: string;
}

export interface ParsedWordMeaning {
  word: string;
  meaning: string;
}

export interface MuyassarOfflineState {
  status: 'idle' | 'downloading' | 'paused_offline' | 'paused_error' | 'completed';
  percent: number;
  donePages: number;
  totalPages: number;
  doneSurahs: number;
  totalSurahs: number;
  bytesStored: number;
  downloadedAt?: string;
  error?: string;
}

export const MUYASSAR_TOTAL_PAGES = 604;
export const MUYASSAR_TOTAL_SURAHS = 114;
export const MUYASSAR_ESTIMATED_MB = 6.5;

const DB_NAME = 'majed_muyassar_offline_v1';
const DB_VERSION = 1;
const STORE_PAGES = 'pages';
const STORE_GHARIB = 'gharib';
const STORE_META = 'meta';
const META_KEY = 'muyassar_status_v1';
const TOTAL_GHARIB_SURAH_BATCH = 6;

const GHARIB_CDN_BASE =
  'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/al-muyassar-fi-al-gharib';
const GHARIB_RAW_BASE =
  'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/al-muyassar-fi-al-gharib';

interface MetaRecord {
  key: string;
  completed: boolean;
  downloadedAt: string;
  pagesSaved: number;
  surahsSaved: number;
  bytesStored: number;
}

type Listener = (state: MuyassarOfflineState) => void;

const listeners = new Set<Listener>();
const gharibMemCache = new Map<number, GharibAyahEntry[]>();
let activeDownloadPromise: Promise<void> | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

let currentState: MuyassarOfflineState = {
  status: 'idle',
  percent: 0,
  donePages: 0,
  totalPages: MUYASSAR_TOTAL_PAGES,
  doneSurahs: 0,
  totalSurahs: MUYASSAR_TOTAL_SURAHS,
  bytesStored: 0,
};

function emit(partial: Partial<MuyassarOfflineState>): void {
  currentState = { ...currentState, ...partial };
  for (const fn of listeners) {
    try {
      fn(currentState);
    } catch {
      // ignore listener error
    }
  }
}

export function getMuyassarOfflineState(): MuyassarOfflineState {
  return currentState;
}

export function subscribeMuyassarOffline(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        db.createObjectStore(STORE_PAGES);
      }
      if (!db.objectStoreNames.contains(STORE_GHARIB)) {
        db.createObjectStore(STORE_GHARIB);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open offline database'));
    };
  });

  return dbPromise;
}

function pageStorageKey(page: number, edition: OfflinePageEdition): string {
  return `${edition}:${page}`;
}

export async function readOfflinePageEdition(
  page: number,
  edition: OfflinePageEdition
): Promise<QuranAyah[] | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<QuranAyah[] | null>((resolve) => {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).get(pageStorageKey(page, edition));
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) && val.length > 0 ? (val as QuranAyah[]) : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function writeOfflinePageEdition(
  page: number,
  edition: OfflinePageEdition,
  ayahs: QuranAyah[]
): Promise<void> {
  if (!Array.isArray(ayahs) || ayahs.length === 0) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, 'readwrite');
      tx.objectStore(STORE_PAGES).put(ayahs, pageStorageKey(page, edition));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors
  }
}

export function normalizeArabicSearchText(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface OfflineSearchMatch {
  number: number;
  numberInSurah: number;
  text: string;
  surahNumber: number;
  surahName: string;
  page: number;
}

export async function searchOfflineUthmaniPages(
  keyword: string,
  limit = 60
): Promise<OfflineSearchMatch[]> {
  const normQuery = normalizeArabicSearchText(keyword);
  if (!normQuery) return [];

  try {
    const db = await openOfflineDb();
    const results: OfflineSearchMatch[] = [];
    const seen = new Set<number>();

    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const store = tx.objectStore(STORE_PAGES);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }
        const key = String(cursor.key);
        if (key.startsWith('quran-uthmani:')) {
          const ayahs = cursor.value as QuranAyah[];
          if (Array.isArray(ayahs)) {
            for (const a of ayahs) {
              if (seen.has(a.number)) continue;
              if (normalizeArabicSearchText(a.text).includes(normQuery)) {
                seen.add(a.number);
                results.push({
                  number: a.number,
                  numberInSurah: a.numberInSurah,
                  text: a.text,
                  surahNumber: a.surah.number,
                  surahName: a.surah.name,
                  page: a.page,
                });
              }
            }
          }
        }
        cursor.continue();
      };
      req.onerror = () => resolve();
    });

    results.sort((a, b) => a.number - b.number);
    return results.slice(0, limit);
  } catch {
    return [];
  }
}

async function writeEditionPagesBatch(
  edition: OfflinePageEdition,
  pageMap: Map<number, QuranAyah[]>
): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PAGES, 'readwrite');
    const store = tx.objectStore(STORE_PAGES);
    pageMap.forEach((ayahs, pageNum) => {
      store.put(ayahs, pageStorageKey(pageNum, edition));
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function readOfflineGharibSurah(surahNumber: number): Promise<GharibAyahEntry[] | null> {
  if (gharibMemCache.has(surahNumber)) {
    return gharibMemCache.get(surahNumber)!;
  }
  try {
    const db = await openOfflineDb();
    const result = await new Promise<GharibAyahEntry[] | null>((resolve) => {
      const tx = db.transaction(STORE_GHARIB, 'readonly');
      const req = tx.objectStore(STORE_GHARIB).get(String(surahNumber));
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) ? (val as GharibAyahEntry[]) : null);
      };
      req.onerror = () => resolve(null);
    });
    if (result) gharibMemCache.set(surahNumber, result);
    return result;
  } catch {
    return null;
  }
}

async function writeOfflineGharibSurah(
  surahNumber: number,
  entries: GharibAyahEntry[]
): Promise<void> {
  gharibMemCache.set(surahNumber, entries);
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_GHARIB, 'readwrite');
      tx.objectStore(STORE_GHARIB).put(entries, String(surahNumber));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage quota errors
  }
}

function normalizeGharibArray(raw: unknown, surahNumber: number): GharibAyahEntry[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
    ? Object.values(raw as Record<string, unknown>)
    : [];
  const out: GharibAyahEntry[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { ayah?: unknown; surah?: unknown; text?: unknown };
    const ayah = Number(obj.ayah);
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    if (Number.isFinite(ayah) && ayah > 0 && text) {
      out.push({
        surah: Number(obj.surah) || surahNumber,
        ayah,
        text,
      });
    }
  }
  return out;
}

async function fetchSingleGharibSurah(
  surahNumber: number
): Promise<{ entries: GharibAyahEntry[]; bytes: number }> {
  const urls = [
    `${GHARIB_CDN_BASE}/${surahNumber}.json`,
    `${GHARIB_RAW_BASE}/${surahNumber}.json`,
  ];

  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const text = await res.text();
      const parsed = JSON.parse(text) as unknown;
      const entries = normalizeGharibArray(parsed, surahNumber);
      return { entries, bytes: new Blob([text]).size };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`تعذر تحميل معاني كلمات السورة ${surahNumber}`);
}

/**
 * Fetches word-by-word meanings (`الميسر في غريب القرآن`) for a set of surahs,
 * always checking IndexedDB first so downloaded or previously visited pages work 100% offline.
 */
export async function fetchGharibForSurahs(
  surahNumbers: number[]
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(surahNumbers.filter((n) => n >= 1 && n <= 114)));
  const map = new Map<string, string>();

  await Promise.all(
    unique.map(async (s) => {
      let entries = await readOfflineGharibSurah(s);
      if (!entries) {
        try {
          const fetched = await fetchSingleGharibSurah(s);
          entries = fetched.entries;
          await writeOfflineGharibSurah(s, entries);
        } catch {
          entries = [];
        }
      }
      for (const item of entries) {
        map.set(`${item.surah}:${item.ayah}`, item.text);
      }
    })
  );

  return map;
}

/**
 * Parses a raw entry like:
 * "﴿ٱلۡكِتَـٰبُ﴾: القرآنُ.\n\n﴿لَا رَيۡبَۛ فِيهِ﴾: لا شكَّ..."
 * into clean [{ word, meaning }] pairs for rendering in the left margin.
 */
export function parseGharibEntries(rawText: string): ParsedWordMeaning[] {
  if (!rawText) return [];
  const blocks = rawText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const out: ParsedWordMeaning[] = [];
  for (const block of blocks) {
    const match = block.match(/^﴿([^﴾]+)﴾\s*[:：]?\s*(.*)$/);
    if (match) {
      out.push({
        word: match[1].trim(),
        meaning: match[2].trim(),
      });
    } else {
      out.push({
        word: '',
        meaning: block,
      });
    }
  }
  return out;
}

async function readMeta(): Promise<MetaRecord | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<MetaRecord | null>((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(META_KEY);
      req.onsuccess = () => resolve((req.result as MetaRecord) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeMeta(record: MetaRecord | null): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      if (record) store.put(record, META_KEY);
      else store.delete(META_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

async function countStoredItems(): Promise<{
  uthmaniPages: number;
  muyassarPages: number;
  gharibSurahs: number;
}> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction([STORE_PAGES, STORE_GHARIB], 'readonly');
      const pagesReq = tx.objectStore(STORE_PAGES).getAllKeys();
      const gharibReq = tx.objectStore(STORE_GHARIB).getAllKeys();
      let uthmaniPages = 0;
      let muyassarPages = 0;
      let gharibSurahs = 0;

      pagesReq.onsuccess = () => {
        const keys = (pagesReq.result || []) as IDBValidKey[];
        for (const k of keys) {
          const s = String(k);
          if (s.startsWith('quran-uthmani:')) uthmaniPages++;
          else if (s.startsWith('ar.muyassar:')) muyassarPages++;
        }
      };
      gharibReq.onsuccess = () => {
        gharibSurahs = (gharibReq.result || []).length;
      };
      tx.oncomplete = () => resolve({ uthmaniPages, muyassarPages, gharibSurahs });
      tx.onerror = () => resolve({ uthmaniPages: 0, muyassarPages: 0, gharibSurahs: 0 });
    });
  } catch {
    return { uthmaniPages: 0, muyassarPages: 0, gharibSurahs: 0 };
  }
}

export async function syncMuyassarOfflineState(): Promise<MuyassarOfflineState> {
  if (activeDownloadPromise) return currentState;

  const [meta, counts] = await Promise.all([readMeta(), countStoredItems()]);
  const donePages = Math.min(counts.uthmaniPages, counts.muyassarPages);
  const doneSurahs = counts.gharibSurahs;

  if (
    donePages >= MUYASSAR_TOTAL_PAGES &&
    doneSurahs >= MUYASSAR_TOTAL_SURAHS
  ) {
    emit({
      status: 'completed',
      percent: 100,
      donePages: MUYASSAR_TOTAL_PAGES,
      doneSurahs: MUYASSAR_TOTAL_SURAHS,
      bytesStored: meta?.bytesStored || Math.round(MUYASSAR_ESTIMATED_MB * 1024 * 1024),
      downloadedAt: meta?.downloadedAt,
      error: undefined,
    });
    return currentState;
  }

  const pageRatio = donePages / MUYASSAR_TOTAL_PAGES;
  const surahRatio = doneSurahs / MUYASSAR_TOTAL_SURAHS;
  const percent = Math.min(99, Math.round((pageRatio * 0.65 + surahRatio * 0.35) * 100));

  emit({
    status: 'idle',
    percent,
    donePages,
    doneSurahs,
    bytesStored: meta?.bytesStored || 0,
    downloadedAt: undefined,
    error: undefined,
  });
  return currentState;
}

interface FullQuranSurahPayload {
  number: number;
  name: string;
  englishName: string;
  revelationType: string;
  ayahs: Array<{
    number: number;
    text: string;
    numberInSurah: number;
    juz: number;
    page: number;
    hizbQuarter?: number;
  }>;
}

function splitFullEditionIntoPages(surahsList: FullQuranSurahPayload[]): Map<number, QuranAyah[]> {
  const pageMap = new Map<number, QuranAyah[]>();
  for (const s of surahsList) {
    const surahMeta = {
      number: s.number,
      name: s.name,
      englishName: s.englishName,
      numberOfAyahs: s.ayahs?.length || 0,
      revelationType: s.revelationType,
    };
    for (const a of s.ayahs || []) {
      const p = Number(a.page);
      if (!Number.isInteger(p) || p < 1 || p > MUYASSAR_TOTAL_PAGES) continue;
      const list = pageMap.get(p) || [];
      list.push({
        number: a.number,
        text: a.text,
        numberInSurah: a.numberInSurah,
        juz: a.juz,
        page: p,
        hizbQuarter: Number(a.hizbQuarter) || 0,
        surah: surahMeta,
      });
      pageMap.set(p, list);
    }
  }
  return pageMap;
}

async function fetchFullQuranEdition(
  edition: 'quran-uthmani' | 'ar.muyassar'
): Promise<{ pageMap: Map<number, QuranAyah[]>; bytes: number }> {
  const res = await fetch(`https://api.alquran.cloud/v1/quran/${edition}`);
  if (!res.ok) {
    throw new Error('تعذر الاتصال بخادم القرآن الكريم لتحميل الصفحات.');
  }
  const text = await res.text();
  const parsed = JSON.parse(text) as {
    data?: { surahs?: FullQuranSurahPayload[] };
  };
  const surahsList = parsed?.data?.surahs;
  if (!Array.isArray(surahsList) || surahsList.length < 114) {
    throw new Error('بيانات المصحف المستلمة غير مكتملة.');
  }
  return {
    pageMap: splitFullEditionIntoPages(surahsList),
    bytes: new Blob([text]).size,
  };
}

/**
 * Downloads ALL 604 pages of the Colored Muyassar Mushaf (Uthmani text + Al-Muyassar Tafsir + Word Meanings for all 114 surahs)
 * into IndexedDB so every page & surah opens instantaneously without internet.
 */
export async function startMuyassarOfflineDownload(): Promise<void> {
  if (activeDownloadPromise) return activeDownloadPromise;

  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist();
    }
  } catch {
    // ignore
  }

  const run = async () => {
    let totalBytes = 0;
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        emit({
          status: 'paused_offline',
          error: 'أنت غير متصل بالإنترنت حالياً.',
        });
        return;
      }

      emit({
        status: 'downloading',
        percent: Math.max(3, currentState.percent),
        error: undefined,
      });

      const countsBefore = await countStoredItems();

      // Phase 1: Full Uthmani Quran (604 pages)
      if (countsBefore.uthmaniPages < MUYASSAR_TOTAL_PAGES) {
        emit({ status: 'downloading', percent: 8 });
        const uth = await fetchFullQuranEdition('quran-uthmani');
        totalBytes += uth.bytes;
        await writeEditionPagesBatch('quran-uthmani', uth.pageMap);
        emit({
          status: 'downloading',
          percent: 35,
          donePages: countsBefore.muyassarPages >= MUYASSAR_TOTAL_PAGES ? MUYASSAR_TOTAL_PAGES : 302,
          bytesStored: totalBytes,
        });
      } else {
        emit({ status: 'downloading', percent: 35 });
      }

      // Phase 2: Full Al-Muyassar Tafsir (604 pages)
      if (countsBefore.muyassarPages < MUYASSAR_TOTAL_PAGES) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          emit({ status: 'paused_offline', error: 'انقطع الاتصال بالإنترنت أثناء التحميل.' });
          return;
        }
        const muy = await fetchFullQuranEdition('ar.muyassar');
        totalBytes += muy.bytes;
        await writeEditionPagesBatch('ar.muyassar', muy.pageMap);
        emit({
          status: 'downloading',
          percent: 65,
          donePages: MUYASSAR_TOTAL_PAGES,
          bytesStored: totalBytes,
        });
      } else {
        emit({
          status: 'downloading',
          percent: 65,
          donePages: MUYASSAR_TOTAL_PAGES,
        });
      }

      // Phase 3: Word Meanings (`الميسر في غريب القرآن`) for all 114 surahs
      let doneSurahs = 0;
      const missingSurahs: number[] = [];
      for (let s = 1; s <= MUYASSAR_TOTAL_SURAHS; s++) {
        const existing = await readOfflineGharibSurah(s);
        if (existing) doneSurahs++;
        else missingSurahs.push(s);
      }

      emit({
        status: 'downloading',
        donePages: MUYASSAR_TOTAL_PAGES,
        doneSurahs,
        percent: 65 + Math.round((doneSurahs / MUYASSAR_TOTAL_SURAHS) * 34),
      });

      for (let i = 0; i < missingSurahs.length; i += TOTAL_GHARIB_SURAH_BATCH) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          emit({ status: 'paused_offline', error: 'انقطع الاتصال بالإنترنت أثناء التحميل.' });
          return;
        }
        const chunk = missingSurahs.slice(i, i + TOTAL_GHARIB_SURAH_BATCH);
        await Promise.all(
          chunk.map(async (surahNum) => {
            const { entries, bytes } = await fetchSingleGharibSurah(surahNum);
            totalBytes += bytes;
            await writeOfflineGharibSurah(surahNum, entries);
            doneSurahs++;
          })
        );
        emit({
          status: 'downloading',
          donePages: MUYASSAR_TOTAL_PAGES,
          doneSurahs,
          bytesStored: totalBytes,
          percent: Math.min(99, 65 + Math.round((doneSurahs / MUYASSAR_TOTAL_SURAHS) * 34)),
        });
      }

      const downloadedAt = new Date().toISOString();
      const storedBytesFinal =
        totalBytes > 0 ? totalBytes : Math.round(MUYASSAR_ESTIMATED_MB * 1024 * 1024);

      await writeMeta({
        key: META_KEY,
        completed: true,
        downloadedAt,
        pagesSaved: MUYASSAR_TOTAL_PAGES,
        surahsSaved: MUYASSAR_TOTAL_SURAHS,
        bytesStored: storedBytesFinal,
      });

      emit({
        status: 'completed',
        percent: 100,
        donePages: MUYASSAR_TOTAL_PAGES,
        doneSurahs: MUYASSAR_TOTAL_SURAHS,
        bytesStored: storedBytesFinal,
        downloadedAt,
        error: undefined,
      });
    } catch (err) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      emit({
        status: offline ? 'paused_offline' : 'paused_error',
        error:
          err instanceof Error
            ? err.message
            : 'تعذر إكمال التحميل، يمكنك المحاولة مجدداً.',
      });
    } finally {
      activeDownloadPromise = null;
    }
  };

  activeDownloadPromise = run();
  return activeDownloadPromise;
}

export async function clearMuyassarOfflineData(): Promise<void> {
  if (activeDownloadPromise) return;
  gharibMemCache.clear();
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PAGES, STORE_GHARIB, STORE_META], 'readwrite');
      tx.objectStore(STORE_PAGES).clear();
      tx.objectStore(STORE_GHARIB).clear();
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
    doneSurahs: 0,
    bytesStored: 0,
    downloadedAt: undefined,
    error: undefined,
  });
}
