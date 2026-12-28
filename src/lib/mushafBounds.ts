export interface AyahRect {
  surahNumber: number;
  numberInSurah: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PageAyahRef {
  surahNumber: number;
  numberInSurah: number;
}

export const MUSHAF_IMG_WIDTH = 1024;
export const MUSHAF_IMG_HEIGHT = 1656;

// Compact JSON shape stored in /data/mushaf-ayah-bounds.json
type RawBoundsMap = Record<string, [number, number, number, number, number, number][]>;

let cachedBounds: RawBoundsMap | null = null;
let loadPromise: Promise<RawBoundsMap> | null = null;

export function getLoadedMushafBounds(): RawBoundsMap | null {
  return cachedBounds;
}

export async function loadMushafBounds(): Promise<RawBoundsMap> {
  if (cachedBounds) return cachedBounds;
  if (loadPromise) return loadPromise;

  loadPromise = fetch('/data/mushaf-ayah-bounds.json')
    .then((res) => {
      if (!res.ok) throw new Error('تعذر تحميل إحداثيات آيات المصحف');
      return res.json() as Promise<RawBoundsMap>;
    })
    .then((data) => {
      cachedBounds = data;
      return data;
    })
    .catch((err) => {
      loadPromise = null;
      throw err;
    });

  return loadPromise;
}

export function getPageAyahRects(page: number): AyahRect[] {
  if (!cachedBounds) return [];
  const raw = cachedBounds[String(Math.min(604, Math.max(1, page)))];
  if (!raw) return [];
  return raw.map(([surahNumber, numberInSurah, x1, y1, x2, y2]) => ({
    surahNumber,
    numberInSurah,
    x1,
    y1,
    x2,
    y2,
  }));
}

export function getPageOrderedAyahRefs(page: number): PageAyahRef[] {
  const rects = getPageAyahRects(page);
  if (!rects.length) return [];
  const seen = new Set<string>();
  const out: PageAyahRef[] = [];
  for (const r of rects) {
    const key = `${r.surahNumber}:${r.numberInSurah}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ surahNumber: r.surahNumber, numberInSurah: r.numberInSurah });
    }
  }
  return out;
}

export function findPageForAyah(surahNumber: number, numberInSurah: number): number | null {
  if (!cachedBounds) return null;
  for (let p = 1; p <= 604; p++) {
    const raw = cachedBounds[String(p)];
    if (!raw) continue;
    for (const entry of raw) {
      if (entry[0] === surahNumber && entry[1] === numberInSurah) {
        return p;
      }
    }
  }
  return null;
}

