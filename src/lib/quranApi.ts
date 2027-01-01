import { QuranAyah, ReciterId } from '../types';
import {
  normalizeArabicSearchText,
  readOfflinePageEdition,
  searchOfflineUthmaniPages,
  writeOfflinePageEdition,
} from './muyassarOffline';

export const MUSHAF_CACHE_NAME = 'mushaf-pages-cache';
export const MINSHAWI_AUDIO_CACHE_NAME = 'minshawi-murattal-surahs-cache-v1';
export const YASSER_SALAMA_AUDIO_CACHE_NAME = 'yasser-salama-hadr-suratmp3-v1';
export const MANUAL_AYAH_CACHE_NAME = 'manual-ayah-audio-cache-v1';
export const YASSER_SALAMA_HADR_BASE =
  'https://dl.suratmp3.com/mp3/reciter/82/64/';
export const YASSER_SALAMA_RECITATION_CODE = 'yasser-salama/r1';
export const YASSER_SALAMA_MURATTAL_REF_BASE =
  'https://cdn.mp3quran.net/audio/yasser-salama/r1/';
export const YASSER_SALAMA_API_BASE =
  `https://api.mp3quran.net/v4/recitations/${YASSER_SALAMA_RECITATION_CODE}/surahs/`;
const EVERYAYAH_RECITER_PATHS: Partial<Record<ReciterId, string>> = {
  minshawi_murattal: 'Minshawy_Murattal_128kbps',
  minshawi_mujawwad: 'Minshawy_Mujawwad_192kbps',
  husary_murattal: 'Husary_128kbps',
  husary_muallim: 'Husary_Muallim_128kbps',
  husary_mujawwad: 'Husary_Mujawwad_128kbps',
  alafasy: 'Alafasy_128kbps',
  maher_almuaiqly: 'Maher_AlMuaiqly_128kbps',
  abdul_basit_murattal: 'Abdul_Basit_Murattal_192kbps',
  abdul_basit_mujawwad: 'Abdul_Basit_Mujawwad_128kbps',
  mustafa_ismail_mujawwad: 'Mustafa_Ismail_48kbps',
  muhammad_rifaat: 'Muhammad_Rifaat_192kbps',
  sudais: 'Abdurrahmaan_As-Sudais_192kbps',
  shuraim: 'Saood_ash-Shuraym_128kbps',
  ajamy: 'Ahmed_ibn_Ali_al-Ajamy_128kbps',
  fares_abbad: 'Fares_Abbad_64kbps',
  nasser_alqatami: 'Nasser_Alqatami_128kbps',
  yasser_aldossari: 'Yasser_Ad-Dussary_128kbps',
  saad_alghamdi: 'Ghamadi_40kbps',
};

export interface AyahTimingMs {
  ayah: number;
  startMs: number;
  endMs: number;
}

export interface ScaledAyahTiming {
  ayah: number;
  startSec: number;
  endSec: number;
}

export const RECITERS: Record<
  ReciterId,
  {
    id: ReciterId;
    name: string;
    shortName: string;
    style: string;
    subtitle: string;
    cacheName: string;
    fullSurahOnly: boolean;
  }
> = {
  'yasser-salama': {
    id: 'yasser-salama',
    name: 'ياسر سلامة (حدر)',
    shortName: 'ياسر سلامة (حدر)',
    style: 'حدر أصلي · حفص',
    subtitle: 'رواية حفص عن عاصم · مصحف الحدر السريع الأصلي (١١٤ سورة · suratmp3)',
    cacheName: YASSER_SALAMA_AUDIO_CACHE_NAME,
    fullSurahOnly: true,
  },
  minshawi_murattal: {
    id: 'minshawi_murattal',
    name: 'الشيخ محمد صديق المنشاوي',
    shortName: 'المنشاوي (مرتل)',
    style: 'المصحف المرتل',
    subtitle: 'رواية حفص عن عاصم · التلاوة المرتلة الخاشعة',
    cacheName: MINSHAWI_AUDIO_CACHE_NAME,
    fullSurahOnly: false,
  },
  minshawi_mujawwad: {
    id: 'minshawi_mujawwad',
    name: 'الشيخ محمد صديق المنشاوي',
    shortName: 'المنشاوي (مجود)',
    style: 'المصحف المجود',
    subtitle: 'رواية حفص عن عاصم · تلاوة المنشاوي المجودة',
    cacheName: 'minshawi-mujawwad-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  husary_murattal: {
    id: 'husary_murattal',
    name: 'الشيخ محمود خليل الحصري',
    shortName: 'الحصري (مرتل)',
    style: 'المصحف المرتل',
    subtitle: 'رواية حفص عن عاصم · تلاوة الحصري المرتلة',
    cacheName: 'husary-murattal-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  husary_muallim: {
    id: 'husary_muallim',
    name: 'الشيخ محمود خليل الحصري',
    shortName: 'الحصري (المعلم)',
    style: 'المصحف المعلم',
    subtitle: 'رواية حفص عن عاصم · المصحف المعلم للحصري',
    cacheName: 'husary-muallim-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  husary_mujawwad: {
    id: 'husary_mujawwad',
    name: 'الشيخ محمود خليل الحصري',
    shortName: 'الحصري (مجود)',
    style: 'المصحف المجود',
    subtitle: 'رواية حفص عن عاصم · تلاوة الحصري المجودة',
    cacheName: 'husary-mujawwad-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  alafasy: {
    id: 'alafasy',
    name: 'الشيخ مشاري راشد العفاسي',
    shortName: 'مشاري العفاسي',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ مشاري العفاسي',
    cacheName: 'alafasy-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  maher_almuaiqly: {
    id: 'maher_almuaiqly',
    name: 'الشيخ ماهر المعيقلي',
    shortName: 'ماهر المعيقلي',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ ماهر المعيقلي',
    cacheName: 'maher-almuaiqly-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  abdul_basit_murattal: {
    id: 'abdul_basit_murattal',
    name: 'الشيخ عبد الباسط عبد الصمد',
    shortName: 'عبد الباسط (مرتل)',
    style: 'المصحف المرتل',
    subtitle: 'رواية حفص عن عاصم · تلاوة عبد الباسط المرتلة',
    cacheName: 'abdul-basit-murattal-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  abdul_basit_mujawwad: {
    id: 'abdul_basit_mujawwad',
    name: 'الشيخ عبد الباسط عبد الصمد',
    shortName: 'عبد الباسط (مجود)',
    style: 'المصحف المجود',
    subtitle: 'رواية حفص عن عاصم · تلاوة عبد الباسط المجودة',
    cacheName: 'abdul-basit-mujawwad-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  mustafa_ismail_mujawwad: {
    id: 'mustafa_ismail_mujawwad',
    name: 'الشيخ مصطفى إسماعيل',
    shortName: 'مصطفى إسماعيل (مجود)',
    style: 'المصحف المجود',
    subtitle: 'تلاوة الشيخ مصطفى إسماعيل المجودة',
    cacheName: 'mustafa-ismail-mujawwad-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  muhammad_rifaat: {
    id: 'muhammad_rifaat',
    name: 'الشيخ محمد رفعت',
    shortName: 'محمد رفعت',
    style: 'تلاوة مجودة',
    subtitle: 'تلاوة الشيخ محمد رفعت',
    cacheName: 'muhammad-rifaat-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  sudais: {
    id: 'sudais',
    name: 'الشيخ عبد الرحمن السديس',
    shortName: 'عبد الرحمن السديس',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ عبد الرحمن السديس',
    cacheName: 'sudais-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  shuraim: {
    id: 'shuraim',
    name: 'الشيخ سعود الشريم',
    shortName: 'سعود الشريم',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ سعود الشريم',
    cacheName: 'shuraim-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  ajamy: {
    id: 'ajamy',
    name: 'الشيخ أحمد العجمي',
    shortName: 'أحمد العجمي',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ أحمد العجمي',
    cacheName: 'ajamy-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  fares_abbad: {
    id: 'fares_abbad',
    name: 'الشيخ فارس عباد',
    shortName: 'فارس عباد',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ فارس عباد',
    cacheName: 'fares-abbad-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  nasser_alqatami: {
    id: 'nasser_alqatami',
    name: 'الشيخ ناصر القطامي',
    shortName: 'ناصر القطامي',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ ناصر القطامي',
    cacheName: 'nasser-alqatami-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  yasser_aldossari: {
    id: 'yasser_aldossari',
    name: 'الشيخ ياسر الدوسري',
    shortName: 'ياسر الدوسري',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ ياسر الدوسري',
    cacheName: 'yasser-aldossari-ayahs-cache-v1',
    fullSurahOnly: false,
  },
  saad_alghamdi: {
    id: 'saad_alghamdi',
    name: 'الشيخ سعد الغامدي',
    shortName: 'سعد الغامدي',
    style: 'تلاوة مرتلة',
    subtitle: 'رواية حفص عن عاصم · تلاوة الشيخ سعد الغامدي',
    cacheName: 'saad-alghamdi-ayahs-cache-v1',
    fullSurahOnly: false,
  },
};

function isReciterId(id?: string | null): id is ReciterId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(RECITERS, id);
}

export function normalizeReciterId(id?: string | null): ReciterId {
  return isReciterId(id) ? id : 'yasser-salama';
}

export function isFullSurahOnlyReciter(reciter?: string | null): boolean {
  return RECITERS[normalizeReciterId(reciter)].fullSurahOnly;
}

const surahBlobUrlMap = new Map<string, string>();
export type HadrReciterId = 'yasser-salama';

const hadrTimingsCache = new Map<string, AyahTimingMs[]>();
const hadrRefDurationCache = new Map<string, number>();
const audioDurationCache = new Map<string, number>();

export function getHadrRefSurahUrl(_reciter: HadrReciterId, surahNumber: number): string {
  const padded = String(Math.min(114, Math.max(1, surahNumber))).padStart(3, '0');
  return `${YASSER_SALAMA_MURATTAL_REF_BASE}${padded}.mp3`;
}

export async function fetchHadrAyahTimings(
  reciter: HadrReciterId,
  surahNumber: number
): Promise<AyahTimingMs[]> {
  const s = Math.min(114, Math.max(1, surahNumber));
  const cacheKey = `${reciter}:${s}`;
  if (hadrTimingsCache.has(cacheKey)) return hadrTimingsCache.get(cacheKey)!;

  const res = await fetch(`${YASSER_SALAMA_API_BASE}${s}/ayah-timings`);
  if (!res.ok) {
    throw new Error('تعذر تحميل توقيتات آيات السورة، تحقق من الاتصال بالإنترنت.');
  }
  const json = (await res.json()) as {
    data?: { ayahs?: Array<[number, number, number]> };
  };
  const raw = json?.data?.ayahs;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('توقيتات هذه السورة غير متوفرة حالياً.');
  }

  // Merge split/duplicate ayah intervals (take earliest startMs and latest endMs)
  const merged = new Map<number, AyahTimingMs>();
  for (const entry of raw) {
    if (!Array.isArray(entry) || entry.length < 3) continue;
    const ayah = Number(entry[0]);
    const startMs = Number(entry[1]);
    const endMs = Number(entry[2]);
    if (!Number.isFinite(ayah) || ayah <= 0 || !Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      continue;
    }
    const prev = merged.get(ayah);
    if (!prev) {
      merged.set(ayah, { ayah, startMs, endMs });
    } else {
      merged.set(ayah, {
        ayah,
        startMs: Math.min(prev.startMs, startMs),
        endMs: Math.max(prev.endMs, endMs),
      });
    }
  }

  const list = Array.from(merged.values()).sort((a, b) => a.ayah - b.ayah);
  if (!list.length) {
    throw new Error('توقيتات هذه السورة غير متوفرة حالياً.');
  }
  hadrTimingsCache.set(cacheKey, list);
  return list;
}

export function getAudioMetadataDuration(url: string, timeoutMs = 10000): Promise<number> {
  if (audioDurationCache.has(url)) {
    return Promise.resolve(audioDurationCache.get(url)!);
  }
  return new Promise<number>((resolve, reject) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timer);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('error', onErr);
      try {
        audio.src = '';
      } catch {
        // ignore
      }
    };

    const onLoaded = () => {
      if (settled) return;
      const dur = audio.duration;
      if (Number.isFinite(dur) && dur > 0) {
        settled = true;
        audioDurationCache.set(url, dur);
        cleanup();
        resolve(dur);
      }
    };

    const onErr = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('تعذر قراءة مدة الملف الصوتي'));
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('انتهى وقت تحميل مدة الملف الصوتي'));
    }, timeoutMs);

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('error', onErr);
    audio.src = url;
    audio.load();
  });
}

export async function fetchHadrRefDuration(
  reciter: HadrReciterId,
  surahNumber: number,
  fallbackEndMs?: number
): Promise<number> {
  const s = Math.min(114, Math.max(1, surahNumber));
  const cacheKey = `${reciter}:${s}`;
  if (hadrRefDurationCache.has(cacheKey)) {
    return hadrRefDurationCache.get(cacheKey)!;
  }
  try {
    const dur = await getAudioMetadataDuration(getHadrRefSurahUrl(reciter, s), 10000);
    hadrRefDurationCache.set(cacheKey, dur);
    return dur;
  } catch (err) {
    if (fallbackEndMs && Number.isFinite(fallbackEndMs) && fallbackEndMs > 0) {
      return fallbackEndMs / 1000;
    }
    throw err;
  }
}

export function scaleTimingsToHadr(
  rawTimings: AyahTimingMs[],
  hadrDurationSec: number,
  refDurationSec: number
): { ratio: number; ayahs: ScaledAyahTiming[] } {
  const ratio =
    refDurationSec > 0 && hadrDurationSec > 0
      ? hadrDurationSec / refDurationSec
      : 1;
  const ayahs = rawTimings.map((t) => ({
    ayah: t.ayah,
    startSec: (t.startMs / 1000) * ratio,
    endSec: (t.endMs / 1000) * ratio,
  }));
  return { ratio, ayahs };
}

export function findActiveScaledAyah(
  timings: ScaledAyahTiming[],
  currentTimeSec: number,
  minAyah: number,
  maxAyah: number
): number | null {
  const subset = timings.filter((t) => t.ayah >= minAyah && t.ayah <= maxAyah);
  if (!subset.length) return null;

  for (const item of subset) {
    if (currentTimeSec >= item.startSec && currentTimeSec <= item.endSec) {
      return item.ayah;
    }
  }

  let latestStarted: ScaledAyahTiming | null = null;
  for (const item of subset) {
    if (item.startSec <= currentTimeSec + 0.04) {
      latestStarted = item;
    } else {
      break;
    }
  }
  return latestStarted ? latestStarted.ayah : subset[0].ayah;
}

export function getMushafPageUrl(page: number, quality: 'standard' | 'high' = 'standard'): string {
  const padded = String(Math.min(604, Math.max(1, page))).padStart(3, '0');
  const width = quality === 'high' ? 'width_1260' : 'width_1024';
  return `https://files.quran.app/hafs/madani/${width}/page${padded}.png`;
}

export const MUSHAF_SVG_VERSION = 'v1.1.1';
export const MUSHAF_SVG_CACHE_NAME = 'mushaf-svg-cache';

export interface MushafAyahPolygon {
  surahNumber: number;
  ayahNumber: number;
  x: number;
  y: number;
  polygon: string;
}

export function getMushafSvgPageUrl(page: number): string {
  const padded = String(Math.min(604, Math.max(1, page))).padStart(3, '0');
  return `https://cdn.quran.ws/svg/pages/${MUSHAF_SVG_VERSION}/hafs-kfqc/${padded}.svg`;
}

export function getMushafSvgPolygonsUrl(page: number): string {
  const padded = String(Math.min(604, Math.max(1, page))).padStart(3, '0');
  return `https://cdn.quran.ws/svg/pages/${MUSHAF_SVG_VERSION}/hafs-kfqc/${padded}.json`;
}

/**
 * Pages 1-2 (opening spread) carry a non-zero negative viewBox origin;
 * pages 3-604 start at 0 0 345 550.
 */
export function getMushafSvgViewBox(page: number): string {
  return page <= 2 ? '-53.3109 -198.4777 345 550' : '0 0 345 550';
}

/**
 * Converts either quran-svg polygon format into valid SVG path data:
 * - pages 3-604: already SVG path commands ("M ... L ... Z")
 * - pages 1-2: bare coordinate pairs ("x,y x,y ...")
 */
export function polygonToSvgPath(polygon: string): string {
  const trimmed = polygon.trim();
  if (trimmed.startsWith('M')) return trimmed;
  const nums = trimmed.match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 4) return '';
  const pts: string[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pts.push(`${nums[i]} ${nums[i + 1]}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

const polygonMemCache = new Map<number, MushafAyahPolygon[]>();

export async function fetchMushafAyahPolygons(page: number): Promise<MushafAyahPolygon[]> {
  const p = Math.min(604, Math.max(1, page));
  if (polygonMemCache.has(p)) return polygonMemCache.get(p)!;
  const res = await fetch(getMushafSvgPolygonsUrl(p));
  if (!res.ok) throw new Error('تعذر تحميل إحداثيات آيات الصفحة');
  const data = (await res.json()) as MushafAyahPolygon[];
  polygonMemCache.set(p, data);
  return data;
}

export function getReciterSurahUrl(
  surahNumber: number,
  reciter: ReciterId = 'yasser-salama'
): string {
  const num = Math.min(114, Math.max(1, surahNumber));
  const padded = String(num).padStart(3, '0');
  if (reciter === 'minshawi_murattal') {
    return `https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/${padded}.mp3`;
  }
  return `${YASSER_SALAMA_HADR_BASE}${padded}.mp3`;
}

export function getInstantSurahAudioSrc(
  surahNumber: number,
  reciter: ReciterId = 'yasser-salama'
): string {
  const num = Math.min(114, Math.max(1, surahNumber));
  const safe = normalizeReciterId(reciter);
  return surahBlobUrlMap.get(`${safe}:${num}`) || getReciterSurahUrl(num, safe);
}

export async function warmCachedSurahsMap(
  surahNumbers: number[],
  reciter: ReciterId = 'yasser-salama'
): Promise<number[]> {
  if (typeof caches === 'undefined') return [];
  const found: number[] = [];
  const safe = normalizeReciterId(reciter);
  const cacheName = RECITERS[safe].cacheName;
  try {
    const cache = await caches.open(cacheName);
    for (const num of surahNumbers) {
      const url = getReciterSurahUrl(num, safe);
      const match = await cache.match(url);
      if (match) {
        found.push(num);
        const memKey = `${safe}:${num}`;
        if (!surahBlobUrlMap.has(memKey)) {
          try {
            const blob = await match.blob();
            surahBlobUrlMap.set(memKey, URL.createObjectURL(blob));
          } catch {
            // keep found without blob
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return found;
}

/**
 * Reciter-aware audio URL:
 * - 'minshawi_murattal': EveryAyah Minshawy_Murattal_128kbps (ayah-by-ayah)
 * - 'yasser-salama': Original fast Hadr (114 surahs) from suratmp3.com/quran/reciters/82 + scaled mp3quran timings
 */
export function getReciterAyahUrl(
  reciter: ReciterId,
  surahNumber: number,
  ayahNumber: number
): string {
  const s = String(Math.min(114, Math.max(1, surahNumber))).padStart(3, '0');
  const a = String(Math.max(1, ayahNumber)).padStart(3, '0');
  const path = EVERYAYAH_RECITER_PATHS[reciter];
  if (path) {
    return `https://everyayah.com/data/${path}/${s}${a}.mp3`;
  }
  return getReciterSurahUrl(surahNumber, 'yasser-salama');
}

const memCache = new Map<string, QuranAyah[]>();

export async function fetchPageEdition(
  page: number,
  edition: 'quran-uthmani' | 'quran-tajweed' | 'ar.muyassar' | 'ar.jalalayn'
): Promise<QuranAyah[]> {
  const p = Math.min(604, Math.max(1, page));
  const key = `page:${p}:${edition}`;
  if (memCache.has(key)) return memCache.get(key)!;

  const offlineCached = await readOfflinePageEdition(p, edition);
  if (offlineCached && offlineCached.length > 0) {
    memCache.set(key, offlineCached);
    return offlineCached;
  }

  const url = `https://api.alquran.cloud/v1/page/${p}/${edition}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('تعذر تحميل بيانات الصفحة، تحقق من الاتصال بالإنترنت');
  const json = await res.json();
  const ayahs = (json?.data?.ayahs || []) as QuranAyah[];
  memCache.set(key, ayahs);
  void writeOfflinePageEdition(p, edition, ayahs);
  return ayahs;
}

export async function fetchSurahEdition(
  surahNumber: number,
  edition: 'quran-uthmani' | 'quran-tajweed' | 'ar.muyassar'
): Promise<QuranAyah[]> {
  const s = Math.min(114, Math.max(1, surahNumber));
  const key = `surah:${s}:${edition}`;
  if (memCache.has(key)) return memCache.get(key)!;

  const url = `https://api.alquran.cloud/v1/surah/${s}/${edition}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('تعذر تحميل السورة، تحقق من الاتصال بالإنترنت');
  const json = await res.json();
  const ayahs = (json?.data?.ayahs || []) as QuranAyah[];
  memCache.set(key, ayahs);
  return ayahs;
}

export async function getCacheStats(): Promise<{ mushafPages: number; audioTracks: number }> {
  if (typeof caches === 'undefined') return { mushafPages: 0, audioTracks: 0 };
  try {
    const [mushaf, minshawi, yasser, manualAyahs] = await Promise.all([
      caches.open(MUSHAF_CACHE_NAME),
      caches.open(MINSHAWI_AUDIO_CACHE_NAME),
      caches.open(YASSER_SALAMA_AUDIO_CACHE_NAME),
      caches.open(MANUAL_AYAH_CACHE_NAME),
    ]);
    const [mushafKeys, minshawiKeys, yasserKeys, ayahKeys] = await Promise.all([
      mushaf.keys(),
      minshawi.keys(),
      yasser.keys(),
      manualAyahs.keys(),
    ]);
    return {
      mushafPages: mushafKeys.length,
      audioTracks: minshawiKeys.length + yasserKeys.length + ayahKeys.length,
    };
  } catch {
    return { mushafPages: 0, audioTracks: 0 };
  }
}

export async function cacheMushafRange(
  startPage: number,
  endPage: number,
  quality: 'standard' | 'high',
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const cache = await caches.open(MUSHAF_CACHE_NAME);
  const total = endPage - startPage + 1;
  let done = 0;
  for (let p = startPage; p <= endPage; p++) {
    const url = getMushafPageUrl(p, quality);
    try {
      const existing = await cache.match(url);
      if (!existing) {
        const res = await fetch(url, { mode: 'no-cors' });
        await cache.put(url, res);
      }
      done++;
      onProgress?.(done, total);
    } catch {
      // skip failed page
    }
  }
  return done;
}

export async function cacheAudioSurah(
  surahNumber: number,
  onProgress?: (percent: number) => void,
  reciter: ReciterId = 'yasser-salama'
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const safeRec = normalizeReciterId(reciter);
    const url = getReciterSurahUrl(surahNumber, safeRec);
    const cache = await caches.open(RECITERS[safeRec].cacheName);
    const memKey = `${safeRec}:${surahNumber}`;
    const res = await fetch(url);
    if (!res.ok) return false;

    const total = Number(res.headers.get('content-length') || 0);
    if (res.body && total > 0 && onProgress) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          onProgress(Math.min(99, Math.round((received / total) * 100)));
        }
      }
      const blob = new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
      const stored = new Response(blob, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(blob.size) },
      });
      await cache.put(url, stored);
      const prev = surahBlobUrlMap.get(memKey);
      if (prev) URL.revokeObjectURL(prev);
      surahBlobUrlMap.set(memKey, URL.createObjectURL(blob));
      onProgress(100);
    } else {
      const clone = res.clone();
      await cache.put(url, res);
      try {
        const blob = await clone.blob();
        const prev = surahBlobUrlMap.get(memKey);
        if (prev) URL.revokeObjectURL(prev);
        surahBlobUrlMap.set(memKey, URL.createObjectURL(blob));
      } catch {
        // ignore blob warmup failure
      }
      onProgress?.(100);
    }
    // Also fetch Uthmani text of the surah so offline reading/highlight works smoothly
    void fetchSurahEdition(surahNumber, 'quran-uthmani').catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export async function deleteCachedAudioSurah(
  surahNumber: number,
  reciter: ReciterId = 'yasser-salama'
): Promise<void> {
  const safeRec = normalizeReciterId(reciter);
  const memKey = `${safeRec}:${surahNumber}`;
  const prev = surahBlobUrlMap.get(memKey);
  if (prev) {
    URL.revokeObjectURL(prev);
    surahBlobUrlMap.delete(memKey);
  }
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(RECITERS[safeRec].cacheName);
    await cache.delete(getReciterSurahUrl(surahNumber, safeRec));
  } catch {
    // ignore
  }
}

export async function isAudioSurahCached(
  surahNumber: number,
  reciter: ReciterId = 'yasser-salama'
): Promise<boolean> {
  const safeRec = normalizeReciterId(reciter);
  if (surahBlobUrlMap.has(`${safeRec}:${surahNumber}`)) return true;
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(RECITERS[safeRec].cacheName);
    const match = await cache.match(getReciterSurahUrl(surahNumber, safeRec));
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function getCachedAudioObjectUrl(
  surahNumber: number,
  reciter: ReciterId = 'yasser-salama'
): Promise<string | null> {
  const safeRec = normalizeReciterId(reciter);
  const memKey = `${safeRec}:${surahNumber}`;
  const cachedMem = surahBlobUrlMap.get(memKey);
  if (cachedMem) return cachedMem;
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(RECITERS[safeRec].cacheName);
    const match = await cache.match(getReciterSurahUrl(surahNumber, safeRec));
    if (!match) return null;
    const blob = await match.blob();
    const objUrl = URL.createObjectURL(blob);
    surahBlobUrlMap.set(memKey, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

export async function clearOfflineMediaCaches(): Promise<void> {
  surahBlobUrlMap.forEach((u) => URL.revokeObjectURL(u));
  surahBlobUrlMap.clear();
  if (typeof caches === 'undefined') return;
  await Promise.all([
    caches.delete(MUSHAF_CACHE_NAME),
    caches.delete(MINSHAWI_AUDIO_CACHE_NAME),
    caches.delete('ahmad-deeban-hadr-v2-cache'),
    caches.delete(YASSER_SALAMA_AUDIO_CACHE_NAME),
    caches.delete('ahmad-deeban-hadr-surahs-cache-v1'),
    caches.delete('yasser-salama-hadr-surahs-cache-v1'),
    caches.delete(MANUAL_AYAH_CACHE_NAME),
    caches.delete('maher-hadr-surahs-cache-v1'),
    caches.delete('yasser-hadr-surahs-cache-v1'),
    caches.delete('yasser-hadr-ayahs-cache'),
    caches.delete('maher-hadr-ayahs-cache'),
    caches.delete('majed-audio-cache'),
    caches.delete('quran-api-cache'),
  ]);
}

export interface SearchMatchItem {
  number: number;
  numberInSurah: number;
  text: string;
  surahNumber: number;
  surahName: string;
  page?: number;
}

export async function searchQuranByKeyword(keyword: string): Promise<SearchMatchItem[]> {
  const q = keyword.trim();
  if (!q) return [];
  const cleanQ = q.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim() || q;

  // Prefer instant offline index when available or when device is offline
  const tryOffline = async () => {
    const local = await searchOfflineUthmaniPages(q);
    return local.map((m) => ({
      number: m.number,
      numberInSurah: m.numberInSurah,
      text: m.text,
      surahNumber: m.surahNumber,
      surahName: m.surahName,
      page: m.page,
    }));
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const local = await tryOffline();
    if (local.length > 0) return local;
    throw new Error('لا يوجد اتصال بالإنترنت، حمّل صفحات المصحف الميسّر لتفعيل البحث بدون نت.');
  }

  try {
    const url = `https://api.alquran.cloud/v1/search/${encodeURIComponent(cleanQ)}/all/quran-simple-clean`;
    const res = await fetch(url);
    if (!res.ok) {
      if (res.status === 404) {
        const local = await tryOffline();
        return local;
      }
      throw new Error('search_http_error');
    }
    const json = await res.json();
    const matches = (json?.data?.matches || []) as Array<{
      number: number;
      numberInSurah: number;
      text: string;
      surah: { number: number; name: string };
    }>;
    if (matches.length > 0) {
      return matches.slice(0, 60).map((m) => ({
        number: m.number,
        numberInSurah: m.numberInSurah,
        text: m.text,
        surahNumber: m.surah.number,
        surahName: m.surah.name,
      }));
    }
    // Retry with normalized Arabic query via offline store if API returned empty (e.g. أ/إ vs ا)
    const norm = normalizeArabicSearchText(q);
    if (norm && norm !== cleanQ) {
      const local = await tryOffline();
      if (local.length > 0) return local;
    }
    return [];
  } catch {
    const local = await tryOffline();
    if (local.length > 0) return local;
    throw new Error('تعذر البحث في المصحف، تحقق من الاتصال بالإنترنت');
  }
}

export async function resolveAyahPage(surahNumber: number, ayahNumber: number): Promise<number> {
  const url = `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/quran-uthmani`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('تعذر تحديد صفحة الآية');
  const json = await res.json();
  const page = Number(json?.data?.page);
  if (!page || Number.isNaN(page)) throw new Error('تعذر تحديد صفحة الآية');
  return page;
}

const singleAyahTextCache = new Map<string, string>();
const asbabCache = new Map<string, { text: string; sourceName: string } | null>();
const irabCache = new Map<string, { text: string; sourceName: string } | null>();

function stripBookHtmlToPlainText(rawHtml: string): string {
  return rawHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function fetchSingleAyahEdition(
  surahNumber: number,
  ayahNumber: number,
  edition: 'quran-uthmani' | 'ar.muyassar' | 'en.sahih'
): Promise<string> {
  const key = `${surahNumber}:${ayahNumber}:${edition}`;
  if (singleAyahTextCache.has(key)) return singleAyahTextCache.get(key)!;

  const url = `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/${edition}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('تعذر تحميل بيانات الآية');
  const json = await res.json();
  const text = String(json?.data?.text || '').trim();
  if (!text) throw new Error('البيانات غير متوفرة لهذه الآية');
  singleAyahTextCache.set(key, text);
  return text;
}

export async function fetchAyahAsbabNuzul(
  surahNumber: number,
  ayahNumber: number
): Promise<{ text: string; sourceName: string } | null> {
  const key = `${surahNumber}:${ayahNumber}`;
  if (asbabCache.has(key)) return asbabCache.get(key)!;

  const listRes = await fetch(
    `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/asbab`
  );
  if (!listRes.ok) throw new Error('تعذر تحميل أسباب النزول، تحقق من الاتصال بالإنترنت');
  const books = (await listRes.json()) as Array<{ id: number; name?: string }>;
  if (!Array.isArray(books) || books.length === 0) {
    asbabCache.set(key, null);
    return null;
  }

  // Prefer Al-Wahidi's Asbab al-Nuzul (id: 2919) if present, otherwise first returned book
  const preferred = books.find((b) => b.id === 2919) || books[0];
  const bookRes = await fetch(
    `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/book/${preferred.id}`
  );
  if (!bookRes.ok) throw new Error('تعذر تحميل نص سبب النزول');
  const bookJson = (await bookRes.json()) as {
    book?: { name?: string };
    content?: Array<{ text?: string }>;
  };

  const rawParts = (bookJson?.content || [])
    .map((entry) => stripBookHtmlToPlainText(String(entry?.text || '')))
    .filter(Boolean);
  const fullText = rawParts.join('\n\n').trim();
  if (!fullText) {
    asbabCache.set(key, null);
    return null;
  }

  const result = {
    text: fullText,
    sourceName: bookJson?.book?.name || preferred.name || 'أسباب نزول القرآن',
  };
  asbabCache.set(key, result);
  return result;
}

export async function fetchAyahIrab(
  surahNumber: number,
  ayahNumber: number
): Promise<{ text: string; sourceName: string } | null> {
  const key = `${surahNumber}:${ayahNumber}`;
  if (irabCache.has(key)) return irabCache.get(key)!;

  const cdnSources: Array<{ slug: string; sourceName: string }> = [
    { slug: 'alrab-al-quran-li-da-as', sourceName: 'إعراب القرآن للدعاس' },
    { slug: 'al-jadwal-fi-i-rab-al-quran', sourceName: 'الجدول في إعراب القرآن' },
  ];

  for (const src of cdnSources) {
    try {
      const res = await fetch(
        `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@latest/tafsir/${src.slug}/${surahNumber}/${ayahNumber}.json`
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { text?: string };
      const cleaned = stripBookHtmlToPlainText(String(data?.text || ''));
      if (cleaned) {
        const out = { text: cleaned, sourceName: src.sourceName };
        irabCache.set(key, out);
        return out;
      }
    } catch {
      // try next source
    }
  }

  // Fallback to Quranpedia e3rab service
  try {
    const listRes = await fetch(
      `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/e3rab`
    );
    if (listRes.ok) {
      const books = (await listRes.json()) as Array<{ id: number; name?: string }>;
      if (Array.isArray(books) && books.length > 0) {
        const book = books[0];
        const bookRes = await fetch(
          `https://api.quranpedia.net/v1/ayah/${surahNumber}/${ayahNumber}/book/${book.id}`
        );
        if (bookRes.ok) {
          const bookJson = (await bookRes.json()) as {
            book?: { name?: string };
            content?: Array<{ text?: string }>;
          };
          const cleaned = (bookJson?.content || [])
            .map((c) => stripBookHtmlToPlainText(String(c?.text || '')))
            .filter(Boolean)
            .join('\n\n')
            .trim();
          if (cleaned) {
            const out = {
              text: cleaned,
              sourceName: bookJson?.book?.name || book.name || 'إعراب القرآن',
            };
            irabCache.set(key, out);
            return out;
          }
        }
      }
    }
  } catch {
    // ignore and handle below
  }

  throw new Error('تعذر تحميل إعراب الآية، تحقق من الاتصال بالإنترنت');
}


