import { AppSettings, AyahBookmark, AyahNote, Bookmark, DailyTrackerEntry, TasbihPreset, TasbihState } from '../types';

export const APP_ICON_URL = '/src/assets/images/majed_app_icon_1798235278716.jpg';
export const HERO_BACKDROP_URL = '/src/assets/images/majed_hero_backdrop_1798235281013.jpg';
export const AUDIO_COVER_URL = '/src/assets/images/majed_audio_cover_1798235281365.jpg';
export const RAMADAN_BANNER_URL = '/src/assets/images/majed_ramadan_banner_1798235284362.jpg';

export const STORAGE_KEYS = {
  settings: 'majed_settings_v1',
  lastPage: 'majed_last_page_v1',
  bookmarks: 'majed_bookmarks_v1',
  adhkarProgress: 'majed_adhkar_progress_v1',
  adhkarFavs: 'majed_adhkar_favs_v1',
  tasbih: 'majed_tasbih_v1',
  tracker: 'majed_tracker_v1',
  friday: 'majed_friday_v1',
  hifzPages: 'majed_hifz_pages_v1',
  tuhfahMem: 'majed_tuhfah_memorized_v1',
  audioFavs: 'majed_audio_favs_v1',
  ramadanDone: 'majed_ramadan_days_v1',
  prayerCache: 'majed_prayer_cache_v1',
  ramadanCache: 'majed_ramadan_cache_v1',
  lastDhikrAt: 'majed_last_dhikr_at_v1',
  lastSalawatAt: 'majed_last_salawat_at_v1',
  dhikrCursor: 'majed_dhikr_cursor_v1',
  storyFavs: 'majed_story_favs_v1',
  prophetFavs: 'majed_prophet_favs_v1',
  storyFontSize: 'majed_story_font_size_v1',
  storiesViewed: 'majed_stories_viewed_v1',
  ayahBookmarks: 'majed_ayah_bookmarks_v1',
  ayahNotes: 'majed_ayah_notes_v1',
  ayahHighlights: 'majed_ayah_highlights_v1',
  mushafEnglishTranslation: 'majed_mushaf_english_v1',
  challengeProgress: 'majed_challenge_progress_v1',
  ramadanProgram: 'majed_ramadan_program_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  mushafQuality: 'standard',
  tajweedColorsEnabled: true,
  mushafTheme: 'cream',
  mushafFontScale: 1,
  reciter: 'yasser-salama',
  khatmaTargetDays: 30,
  keepScreenOn: false,
  dhikrBubbleEnabled: false,
  dhikrBubbleIntervalMs: 30000,
  city: 'Cairo',
  country: 'Egypt',
  cityLabel: 'القاهرة، مصر',
  calculationMethod: 5,
  useGps: false,
  coords: null,
  tasbihVibrate: true,
  tasbihSound: false,
  dailyWirdPages: 4,
  notifications: {
    enabled: false,
    prayers: true,
    morningAdhkar: true,
    morningTime: '06:30',
    eveningAdhkar: true,
    eveningTime: '17:00',
    fridayKahf: true,
    wird: true,
    wirdTime: '20:00',
    whiteDaysFasting: true,
    monThuFasting: true,
    dhikrReminderEnabled: false,
    dhikrIntervalMinutes: 30,
    quietHoursEnabled: true,
    quietStart: '23:00',
    quietEnd: '06:00',
    salawatVoiceEnabled: false,
    salawatMode: 'with-dhikr',
    salawatIntervalMinutes: 30,
    salawatVolume: 0.85,
    adhanEnabled: true,
    adhanVolume: 0.95,
  },
};

export const DEFAULT_TASBIH_PRESETS: TasbihPreset[] = [
  { id: 'subhanallah', text: 'سُبْحَانَ اللَّهِ', target: 33 },
  { id: 'alhamdulillah', text: 'الْحَمْدُ لِلَّهِ', target: 33 },
  { id: 'allahuakbar', text: 'اللَّهُ أَكْبَرُ', target: 34 },
  { id: 'istighfar', text: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ', target: 100 },
  { id: 'tahlil', text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ', target: 100 },
  { id: 'salawat', text: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', target: 100 },
  { id: 'tasbih_bihamdih', text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', target: 100 },
  { id: 'hawqala', text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', target: 33 },
];

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekFridayKey(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = (day + 2) % 7;
  const fri = new Date(now);
  fri.setDate(now.getDate() - diff);
  return `${fri.getFullYear()}-${String(fri.getMonth() + 1).padStart(2, '0')}-${String(fri.getDate()).padStart(2, '0')}`;
}

export const STORAGE_CHANGED_EVENT = 'majed-storage-changed';
let applyingCloudSync = false;

export function runWithCloudSyncGuard(fn: () => void): void {
  applyingCloudSync = true;
  try {
    fn();
  } finally {
    applyingCloudSync = false;
  }
}

export function notifyStorageChanged(key: string): void {
  if (applyingCloudSync || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(STORAGE_CHANGED_EVENT, { detail: { key } }));
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T | null;
    return parsed === null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    notifyStorageChanged(key);
  } catch {
    // Ignore storage quota failures gracefully
  }
}

export function getEmptyTrackerEntry(date: string): DailyTrackerEntry {
  return {
    date,
    fajr: false,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
    sunnah: false,
    witr: false,
    morningAdhkar: false,
    eveningAdhkar: false,
    sleepAdhkar: false,
    quranPages: 0,
    tasbihDone: false,
    sadaqah: false,
    dua: false,
  };
}

export function getInitialTasbihState(): TasbihState {
  const today = getTodayKey();
  const saved = readStorage<TasbihState | null>(STORAGE_KEYS.tasbih, null);
  if (!saved) {
    return {
      currentCount: 0,
      activePresetId: DEFAULT_TASBIH_PRESETS[0].id,
      totalLifetime: 0,
      todayCount: 0,
      todayDate: today,
      presets: DEFAULT_TASBIH_PRESETS,
    };
  }
  return {
    ...saved,
    todayCount: saved.todayDate === today ? saved.todayCount : 0,
    todayDate: today,
    presets: saved.presets && saved.presets.length ? saved.presets : DEFAULT_TASBIH_PRESETS,
  };
}

export function toArabicDigits(value: number | string): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(value).replace(/\d/g, (d) => digits[Number(d)]);
}

export function exportUserBackup(): string {
  const data: Record<string, unknown> = {};
  Object.values(STORAGE_KEYS).forEach((key) => {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  });
  return JSON.stringify({ app: 'أذكار للمسلم - ماجد', exportedAt: new Date().toISOString(), data }, null, 2);
}

export function importUserBackup(jsonText: string): boolean {
  try {
    const parsed = JSON.parse(jsonText) as { data?: Record<string, unknown> };
    if (!parsed.data || typeof parsed.data !== 'object') return false;
    const allowed = new Set<string>(Object.values(STORAGE_KEYS));
    Object.entries(parsed.data).forEach(([k, v]) => {
      if (allowed.has(k)) {
        writeStorage(k, v);
      }
    });
    return true;
  } catch {
    return false;
  }
}

export function toggleBookmarkItem(page: number, surahName: string): Bookmark[] {
  const current = readStorage<Bookmark[]>(STORAGE_KEYS.bookmarks, []);
  const exists = current.some((b) => b.page === page);
  const next = exists
    ? current.filter((b) => b.page !== page)
    : [{ page, surahName, savedAt: new Date().toISOString() }, ...current];
  writeStorage(STORAGE_KEYS.bookmarks, next);
  return next;
}

export function toggleAyahBookmarkItem(item: Omit<AyahBookmark, 'savedAt'>): AyahBookmark[] {
  const current = readStorage<AyahBookmark[]>(STORAGE_KEYS.ayahBookmarks, []);
  const exists = current.some((b) => b.key === item.key);
  const next = exists
    ? current.filter((b) => b.key !== item.key)
    : [{ ...item, savedAt: new Date().toISOString() }, ...current];
  writeStorage(STORAGE_KEYS.ayahBookmarks, next);
  return next;
}

export function toggleAyahHighlightKey(key: string): string[] {
  const current = readStorage<string[]>(STORAGE_KEYS.ayahHighlights, []);
  const exists = current.includes(key);
  const next = exists ? current.filter((k) => k !== key) : [...current, key];
  writeStorage(STORAGE_KEYS.ayahHighlights, next);
  return next;
}

export function saveAyahNoteItem(item: Omit<AyahNote, 'updatedAt'>): Record<string, AyahNote> {
  const current = readStorage<Record<string, AyahNote>>(STORAGE_KEYS.ayahNotes, {});
  const trimmed = item.text.trim();
  const next = { ...current };
  if (!trimmed) {
    delete next[item.key];
  } else {
    next[item.key] = { ...item, text: trimmed, updatedAt: new Date().toISOString() };
  }
  writeStorage(STORAGE_KEYS.ayahNotes, next);
  return next;
}

export function deleteAyahNoteItem(key: string): Record<string, AyahNote> {
  const current = readStorage<Record<string, AyahNote>>(STORAGE_KEYS.ayahNotes, {});
  const next = { ...current };
  delete next[key];
  writeStorage(STORAGE_KEYS.ayahNotes, next);
  return next;
}
