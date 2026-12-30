import { notifyStorageChanged, toArabicDigits } from './storage';

export type AdhanType = 'full' | 'short';

export interface AdhanTrack {
  id: AdhanType;
  title: string;
  reciter: string;
  subtitle: string;
  url: string;
  durationSec: number;
  approxSizeBytes: number;
  approxSizeLabel: string;
  shortPreview: string;
  fullText: string;
}

export const ADHAN_CACHE_NAME = 'majed-adhan-offline-v1';
export const DEFAULT_ADHAN_STORAGE_KEY = 'majed_default_adhan_v1';

export const ADHAN_TRACKS: AdhanTrack[] = [
  {
    id: 'full',
    title: 'أذان الشيخ عبد الباسط عبد الصمد',
    reciter: 'الشيخ عبد الباسط عبد الصمد',
    subtitle: 'الأذان الكامل — تسجيل مباشر من Internet Archive',
    url: 'https://archive.org/download/Adhan-Abdul-Basit/Adhan%20Abdul%20Basit.mp3',
    durationSec: 0,
    approxSizeBytes: 0,
    approxSizeLabel: 'الحجم يُحدّث عند التحميل',
    shortPreview: 'الله أكبر الله أكبر، الله أكبر الله أكبر ... الصلاة خيرٌ من النوم ... لا إله إلا الله',
    fullText: [
      'اللهُ أَكْبَرُ اللهُ أَكْبَرُ، اللهُ أَكْبَرُ اللهُ أَكْبَرُ',
      'أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ، أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ',
      'أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ، أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ',
      'حَيَّ عَلَى الصَّلَاةِ، حَيَّ عَلَى الصَّلَاةِ',
      'حَيَّ عَلَى الْفَلَاحِ، حَيَّ عَلَى الْفَلَاحِ',
      'اللهُ أَكْبَرُ اللهُ أَكْبَرُ',
      'لَا إِلٰهَ إِلَّا اللهُ',
    ].join('\n'),
  },
  {
    id: 'short',
    title: 'أذان مختصر (الله أكبر الله أكبر فقط)',
    reciter: 'تكبيرات الأذان',
    subtitle: 'تسجيل التكبيرات المختصرة من Internet Archive',
    url: 'https://archive.org/download/TakbiratAlEid/Takbirat.mp3',
    durationSec: 0,
    approxSizeBytes: 0,
    approxSizeLabel: 'الحجم يُحدّث عند التحميل',
    shortPreview: 'الله أكبر الله أكبر، الله أكبر الله أكبر',
    fullText: 'اللهُ أَكْبَرُ اللهُ أَكْبَرُ، اللهُ أَكْبَرُ اللهُ أَكْبَرُ',
  },
];

const objectUrlCache = new Map<AdhanType, string>();
let prayerAdhanAudio: HTMLAudioElement | null = null;
let embeddedAdhanContext: AudioContext | null = null;

const ADHAN_TONE_NOTES = [
  { frequency: 784, duration: 0.42 },
  { frequency: 988, duration: 0.42 },
  { frequency: 1175, duration: 0.42 },
  { frequency: 988, duration: 0.42 },
  { frequency: 784, duration: 0.42 },
];
const ADHAN_TONE_GAP = 0.08;

function resolveAbsoluteUrl(relativePath: string): string {
  if (typeof window === 'undefined') return relativePath;
  return new URL(relativePath, window.location.origin).href;
}

export function getAdhanTrack(type: AdhanType): AdhanTrack {
  return ADHAN_TRACKS.find((t) => t.id === type) ?? ADHAN_TRACKS[0];
}

export function getDefaultAdhanType(): AdhanType {
  try {
    const raw = window.localStorage.getItem(DEFAULT_ADHAN_STORAGE_KEY);
    return raw === 'short' ? raw : 'full';
  } catch {
    return 'full';
  }
}

export function setDefaultAdhanType(type: AdhanType): void {
  try {
    window.localStorage.setItem(DEFAULT_ADHAN_STORAGE_KEY, type);
    notifyStorageChanged(DEFAULT_ADHAN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function formatAdhanTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatBytesArabic(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '٠ ك.ب';
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1).replace('.', '٫');
    return `${toArabicDigits(mb)} م.ب`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${toArabicDigits(kb)} ك.ب`;
}

export async function isAdhanCached(type: AdhanType): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const track = getAdhanTrack(type);
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    const match = (await cache.match(resolveAbsoluteUrl(track.url))) ?? (await cache.match(track.url));
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function getAdhanCachedSize(type: AdhanType): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const track = getAdhanTrack(type);
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    const match = (await cache.match(resolveAbsoluteUrl(track.url))) ?? (await cache.match(track.url));
    if (!match) return 0;
    const headerSize = Number(match.headers.get('X-Adhan-Size'));
    if (Number.isFinite(headerSize) && headerSize > 0) return headerSize;
    const blob = await match.blob();
    return blob.size;
  } catch {
    return 0;
  }
}

export async function getAdhanCacheStatus(): Promise<
  Record<AdhanType, { cached: boolean; bytes: number }>
> {
  const [fullBytes, shortBytes] = await Promise.all([
    getAdhanCachedSize('full'),
    getAdhanCachedSize('short'),
  ]);
  return {
    full: { cached: fullBytes > 0, bytes: fullBytes },
    short: { cached: shortBytes > 0, bytes: shortBytes },
  };
}

export async function getCachedAdhanObjectUrl(type: AdhanType): Promise<string | null> {
  const existing = objectUrlCache.get(type);
  if (existing) return existing;

  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const track = getAdhanTrack(type);
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    const match = (await cache.match(resolveAbsoluteUrl(track.url))) ?? (await cache.match(track.url));
    if (!match) return null;
    const blob = await match.blob();
    if (blob.size === 0) return null;
    const objUrl = URL.createObjectURL(blob);
    objectUrlCache.set(type, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

export async function getAdhanPlaybackSrc(type: AdhanType): Promise<string> {
  const cachedUrl = await getCachedAdhanObjectUrl(type);
  if (cachedUrl) return cachedUrl;
  return getAdhanTrack(type).url;
}

export async function downloadAdhanOffline(
  type: AdhanType,
  onProgress?: (pct: number) => void
): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('التخزين دون إنترنت غير مدعوم في هذا المتصفح.');
  }

  const track = getAdhanTrack(type);
  const absUrl = resolveAbsoluteUrl(track.url);
  const response = await fetch(absUrl);

  if (!response.ok) {
    throw new Error('تعذر تحميل ملف الأذان. تأكد من الاتصال بالإنترنت وحاول مجددًا.');
  }

  const contentLength = Number(response.headers.get('Content-Length')) || track.approxSizeBytes;
  let blob: Blob;

  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (onProgress && contentLength > 0) {
          onProgress(Math.min(99, Math.round((received / contentLength) * 100)));
        }
      }
    }

    const total = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      total.set(chunk, offset);
      offset += chunk.byteLength;
    }
    blob = new Blob([total], { type: 'audio/mpeg' });
  } else {
    blob = await response.blob();
  }

  if (blob.size === 0) {
    throw new Error('تم استلام ملف صوتي فارغ. حاول مرة أخرى.');
  }

  const cache = await window.caches.open(ADHAN_CACHE_NAME);
  await cache.put(
    absUrl,
    new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(blob.size),
        'X-Adhan-Size': String(blob.size),
      },
    })
  );

  // Refresh in-memory blob URL so subsequent offline playback is instant
  const prevUrl = objectUrlCache.get(type);
  if (prevUrl) {
    URL.revokeObjectURL(prevUrl);
  }
  objectUrlCache.set(type, URL.createObjectURL(blob));

  if (onProgress) onProgress(100);
  return blob.size;
}

export async function deleteAdhanOffline(type: AdhanType): Promise<void> {
  const prevUrl = objectUrlCache.get(type);
  if (prevUrl) {
    URL.revokeObjectURL(prevUrl);
    objectUrlCache.delete(type);
  }

  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const track = getAdhanTrack(type);
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    await cache.delete(resolveAbsoluteUrl(track.url));
    await cache.delete(track.url);
  } catch {
    // ignore
  }
}

export async function playDefaultAdhanAudio(volume = 0.9): Promise<boolean> {
  try {
    const type = getDefaultAdhanType();
    const src = await getAdhanPlaybackSrc(type);
    if (!prayerAdhanAudio) {
      prayerAdhanAudio = new Audio();
      prayerAdhanAudio.preload = 'auto';
    } else {
      prayerAdhanAudio.pause();
      prayerAdhanAudio.currentTime = 0;
    }
    prayerAdhanAudio.src = src;
    prayerAdhanAudio.volume = Math.max(0, Math.min(1, volume));
    await prayerAdhanAudio.play();
    return true;
  } catch {
    return false;
  }
}

export function primeEmbeddedAdhanAudio(): void {
  if (typeof window === 'undefined' || !window.AudioContext) return;
  try {
    embeddedAdhanContext ??= new AudioContext();
    if (embeddedAdhanContext.state === 'suspended') {
      void embeddedAdhanContext.resume().catch(() => undefined);
    }
  } catch {
    embeddedAdhanContext = null;
  }
}

export async function playEmbeddedAdhanTone(volume = 0.9): Promise<boolean> {
  if (typeof window === 'undefined' || !window.AudioContext) return false;
  try {
    embeddedAdhanContext ??= new AudioContext();
    const context = embeddedAdhanContext;
    if (context.state !== 'running') await context.resume();

    const output = context.createGain();
    output.gain.value = Math.max(0, Math.min(1, volume)) * 0.32;
    output.connect(context.destination);

    let startAt = context.currentTime + 0.02;
    for (const note of ADHAN_TONE_NOTES) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = note.frequency;
      envelope.gain.setValueAtTime(0, startAt);
      envelope.gain.linearRampToValueAtTime(1, startAt + 0.025);
      envelope.gain.setValueAtTime(1, startAt + note.duration - 0.06);
      envelope.gain.linearRampToValueAtTime(0, startAt + note.duration);
      oscillator.connect(envelope);
      envelope.connect(output);
      oscillator.start(startAt);
      oscillator.stop(startAt + note.duration);
      startAt += note.duration + ADHAN_TONE_GAP;
    }
    return true;
  } catch {
    return false;
  }
}

export async function playDefaultAdhanAudioWithTone(volume = 0.9): Promise<boolean> {
  primeEmbeddedAdhanAudio();
  const cached = await isAdhanCached(getDefaultAdhanType());
  if (!cached && typeof navigator !== 'undefined' && !navigator.onLine) {
    return playEmbeddedAdhanTone(volume);
  }

  const played = await Promise.race([
    playDefaultAdhanAudio(volume),
    new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 2500)),
  ]);
  if (played) return true;
  stopPrayerAdhanAudio();
  return playEmbeddedAdhanTone(volume);
}

export function stopPrayerAdhanAudio(): void {
  if (prayerAdhanAudio) {
    prayerAdhanAudio.pause();
    prayerAdhanAudio.currentTime = 0;
  }
}
