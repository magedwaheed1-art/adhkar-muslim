import { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { AdhanType, DEFAULT_ADHAN_STORAGE_KEY } from './adhanAudio';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_SETTINGS,
  getTodayKey,
  getWeekFridayKey,
  readStorage,
  runWithCloudSyncGuard,
  STORAGE_KEYS,
} from './storage';
import {
  AppSettings,
  AyahBookmark,
  AyahNote,
  Bookmark,
  ChallengeProgress,
  DailyTrackerEntry,
  TasbihState,
} from '../types';

export const CLOUD_APPLIED_EVENT = 'majed-cloud-sync-applied';
const MUSHAF_MODE_KEY = 'majed_mushaf_mode_v1';
const PLAYBACK_RATE_KEY = 'majed_mushaf_playback_rate_v1';

export type MushafModeValue = 'scan' | 'tajweed' | 'tafsir' | 'muyassar';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  providerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserSyncMutablePayload {
  clientRevision: string;
  deviceLabel: string;
  lastPage: number;
  mushafMode: MushafModeValue;
  defaultAdhan: AdhanType;
  playbackRate: number;
  storyFontSize: number;
  mushafEnglishTranslation: boolean;
  settings: AppSettings;
  bookmarks: Bookmark[];
  ayahBookmarks: AyahBookmark[];
  ayahNotes: Record<string, AyahNote>;
  ayahHighlights: string[];
  adhkarProgress: { date: string; counts: Record<string, number> };
  adhkarFavs: number[];
  audioFavs: number[];
  storyFavs: string[];
  prophetFavs: string[];
  tasbih: TasbihState;
  tracker: Record<string, DailyTrackerEntry>;
  friday: { weekKey: string; done: Record<string, boolean>; salawatCount: number };
  hifzPages: number[];
  tuhfahMem: number[];
  ramadanDone: number[];
  ramadanProgram: Record<string, string[]>;
  challengeProgress: ChallengeProgress;
  storiesViewed: { date: string; ids: string[] };
}

export interface UserSyncDoc extends UserSyncMutablePayload {
  ownerUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CloudDataSummary {
  lastPage: number;
  bookmarksCount: number;
  ayahBookmarksCount: number;
  ayahNotesCount: number;
  trackerDaysCount: number;
  tasbihLifetime: number;
  hifzPagesCount: number;
  challengeStreak: number;
}

export function getShortDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'جهاز ويب';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'هاتف iPhone / iPad';
  if (/Android/i.test(ua)) return 'هاتف Android';
  if (/Windows/i.test(ua)) return 'حاسوب Windows';
  if (/Mac/i.test(ua)) return 'حاسوب Mac';
  return 'متصفح الويب';
}

export function createClientRevision(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return 0 as unknown as T;
  }
  return value;
}

function sanitizeNumberList(raw: unknown, maxLen: number): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const item of raw) {
    const n = Number(item);
    if (Number.isFinite(n) && !seen.has(n)) {
      seen.add(n);
      out.push(n);
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function sanitizeStringList(raw: unknown, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item.slice(0, 200));
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function sanitizeMapList<T extends Record<string, unknown>>(raw: unknown, maxLen: number): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  for (const item of raw) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      out.push(stripUndefinedDeep(item) as T);
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function sanitizeBoundedObject<T extends Record<string, unknown>>(
  raw: unknown,
  maxKeys: number,
  sortDesc = false
): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {} as T;
  const entries = Object.entries(raw as Record<string, unknown>).filter(
    ([, v]) => v !== undefined
  );
  if (sortDesc) {
    entries.sort(([a], [b]) => b.localeCompare(a));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries.slice(0, maxKeys)) {
    out[k] = stripUndefinedDeep(v);
  }
  return out as T;
}

export function sanitizePayloadForFirestore(
  raw: Partial<UserSyncMutablePayload>,
  clientRevision?: string
): UserSyncMutablePayload {
  const safePage = Math.round(Math.min(604, Math.max(1, Number(raw.lastPage) || 1)));
  const rawMode = raw.mushafMode;
  const mushafMode: MushafModeValue =
    rawMode === 'tajweed' || rawMode === 'tafsir' || rawMode === 'muyassar' || rawMode === 'scan'
      ? rawMode
      : 'scan';
  const defaultAdhan: AdhanType = raw.defaultAdhan === 'short' ? 'short' : 'full';
  const playbackRate = Number(
    Math.min(3, Math.max(0.5, Number(raw.playbackRate) || 1)).toFixed(2)
  );
  const storyFontSize = Math.min(40, Math.max(12, Number(raw.storyFontSize) || 19));
  const mushafEnglishTranslation = Boolean(raw.mushafEnglishTranslation);

  const rawSettings: Partial<AppSettings> =
    raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)
      ? raw.settings
      : {};
  const rawNotifs =
    rawSettings.notifications &&
    typeof rawSettings.notifications === 'object' &&
    !Array.isArray(rawSettings.notifications)
      ? rawSettings.notifications
      : {};
  const settings = sanitizeBoundedObject<Record<string, unknown>>(
    {
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...rawNotifs,
      },
    },
    40
  ) as unknown as AppSettings;

  const rawAdhkarProg =
    raw.adhkarProgress && typeof raw.adhkarProgress === 'object' && !Array.isArray(raw.adhkarProgress)
      ? raw.adhkarProgress
      : { date: getTodayKey(), counts: {} };
  const adhkarProgress = {
    date: typeof rawAdhkarProg.date === 'string' ? rawAdhkarProg.date : getTodayKey(),
    counts: sanitizeBoundedObject<Record<string, number>>(rawAdhkarProg.counts, 500),
  };

  const rawTasbih =
    raw.tasbih && typeof raw.tasbih === 'object' && !Array.isArray(raw.tasbih)
      ? raw.tasbih
      : null;
  const tasbih: TasbihState = {
    currentCount: Math.max(0, Number(rawTasbih?.currentCount) || 0),
    activePresetId:
      typeof rawTasbih?.activePresetId === 'string' && rawTasbih.activePresetId
        ? rawTasbih.activePresetId
        : 'subhanallah',
    totalLifetime: Math.max(0, Number(rawTasbih?.totalLifetime) || 0),
    todayCount: Math.max(0, Number(rawTasbih?.todayCount) || 0),
    todayDate: typeof rawTasbih?.todayDate === 'string' ? rawTasbih.todayDate : getTodayKey(),
    presets: Array.isArray(rawTasbih?.presets)
      ? (sanitizeMapList(rawTasbih.presets, 60) as unknown as TasbihState['presets'])
      : [],
  };

  const rawFriday =
    raw.friday && typeof raw.friday === 'object' && !Array.isArray(raw.friday)
      ? raw.friday
      : null;
  const friday = {
    weekKey: typeof rawFriday?.weekKey === 'string' ? rawFriday.weekKey : getWeekFridayKey(),
    done: sanitizeBoundedObject<Record<string, boolean>>(rawFriday?.done, 40),
    salawatCount: Math.max(0, Number(rawFriday?.salawatCount) || 0),
  };

  const rawChallenge =
    raw.challengeProgress &&
    typeof raw.challengeProgress === 'object' &&
    !Array.isArray(raw.challengeProgress)
      ? raw.challengeProgress
      : null;
  const challengeProgress: ChallengeProgress = {
    completedDates: sanitizeStringList(rawChallenge?.completedDates, 3650),
    bestStreak: Math.max(0, Number(rawChallenge?.bestStreak) || 0),
  };

  const rawStoriesViewed =
    raw.storiesViewed &&
    typeof raw.storiesViewed === 'object' &&
    !Array.isArray(raw.storiesViewed)
      ? raw.storiesViewed
      : null;
  const storiesViewed = {
    date: typeof rawStoriesViewed?.date === 'string' ? rawStoriesViewed.date : getTodayKey(),
    ids: sanitizeStringList(rawStoriesViewed?.ids, 100),
  };

  return {
    clientRevision: (clientRevision || raw.clientRevision || createClientRevision()).slice(0, 64),
    deviceLabel: (raw.deviceLabel || getShortDeviceLabel()).slice(0, 80),
    lastPage: safePage,
    mushafMode,
    defaultAdhan,
    playbackRate,
    storyFontSize,
    mushafEnglishTranslation,
    settings,
    bookmarks: sanitizeMapList<Bookmark & Record<string, unknown>>(
      raw.bookmarks,
      604
    ) as unknown as Bookmark[],
    ayahBookmarks: sanitizeMapList<AyahBookmark & Record<string, unknown>>(
      raw.ayahBookmarks,
      2000
    ) as unknown as AyahBookmark[],
    ayahNotes: sanitizeBoundedObject<Record<string, AyahNote>>(raw.ayahNotes, 1000),
    ayahHighlights: sanitizeStringList(raw.ayahHighlights, 2000),
    adhkarProgress,
    adhkarFavs: sanitizeNumberList(raw.adhkarFavs, 200),
    audioFavs: sanitizeNumberList(raw.audioFavs, 114),
    storyFavs: sanitizeStringList(raw.storyFavs, 500),
    prophetFavs: sanitizeStringList(raw.prophetFavs, 500),
    tasbih,
    tracker: sanitizeBoundedObject<Record<string, DailyTrackerEntry>>(raw.tracker, 400, true),
    friday,
    hifzPages: sanitizeNumberList(raw.hifzPages, 604),
    tuhfahMem: sanitizeNumberList(raw.tuhfahMem, 100),
    ramadanDone: sanitizeNumberList(raw.ramadanDone, 40),
    ramadanProgram: sanitizeBoundedObject<Record<string, string[]>>(raw.ramadanProgram, 40),
    challengeProgress,
    storiesViewed,
  };
}

export function collectLocalUserSyncData(clientRevision: string): UserSyncMutablePayload {
  const defaultAdhanRaw =
    typeof window !== 'undefined'
      ? window.localStorage.getItem(DEFAULT_ADHAN_STORAGE_KEY)
      : 'full';
  const defaultAdhan: AdhanType = defaultAdhanRaw === 'short' ? 'short' : 'full';

  return sanitizePayloadForFirestore(
    {
      clientRevision,
      deviceLabel: getShortDeviceLabel(),
      lastPage: readStorage<number>(STORAGE_KEYS.lastPage, 1),
      mushafMode: readStorage<MushafModeValue>(MUSHAF_MODE_KEY, 'scan'),
      defaultAdhan,
      playbackRate: readStorage<number>(PLAYBACK_RATE_KEY, 1),
      storyFontSize: readStorage<number>(STORAGE_KEYS.storyFontSize, 19),
      mushafEnglishTranslation: readStorage<boolean>(STORAGE_KEYS.mushafEnglishTranslation, false),
      settings: readStorage<AppSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS),
      bookmarks: readStorage<Bookmark[]>(STORAGE_KEYS.bookmarks, []),
      ayahBookmarks: readStorage<AyahBookmark[]>(STORAGE_KEYS.ayahBookmarks, []),
      ayahNotes: readStorage<Record<string, AyahNote>>(STORAGE_KEYS.ayahNotes, {}),
      ayahHighlights: readStorage<string[]>(STORAGE_KEYS.ayahHighlights, []),
      adhkarProgress: readStorage<{ date: string; counts: Record<string, number> }>(
        STORAGE_KEYS.adhkarProgress,
        { date: getTodayKey(), counts: {} }
      ),
      adhkarFavs: readStorage<number[]>(STORAGE_KEYS.adhkarFavs, []),
      audioFavs: readStorage<number[]>(STORAGE_KEYS.audioFavs, []),
      storyFavs: readStorage<string[]>(STORAGE_KEYS.storyFavs, []),
      prophetFavs: readStorage<string[]>(STORAGE_KEYS.prophetFavs, []),
      tasbih: readStorage<TasbihState>(STORAGE_KEYS.tasbih, {
        currentCount: 0,
        activePresetId: 'subhanallah',
        totalLifetime: 0,
        todayCount: 0,
        todayDate: getTodayKey(),
        presets: [],
      }),
      tracker: readStorage<Record<string, DailyTrackerEntry>>(STORAGE_KEYS.tracker, {}),
      friday: readStorage<{ weekKey: string; done: Record<string, boolean>; salawatCount: number }>(
        STORAGE_KEYS.friday,
        { weekKey: getWeekFridayKey(), done: {}, salawatCount: 0 }
      ),
      hifzPages: readStorage<number[]>(STORAGE_KEYS.hifzPages, []),
      tuhfahMem: readStorage<number[]>(STORAGE_KEYS.tuhfahMem, []),
      ramadanDone: readStorage<number[]>(STORAGE_KEYS.ramadanDone, []),
      ramadanProgram: readStorage<Record<string, string[]>>(STORAGE_KEYS.ramadanProgram, {}),
      challengeProgress: readStorage<ChallengeProgress>(STORAGE_KEYS.challengeProgress, {
        completedDates: [],
        bestStreak: 0,
      }),
      storiesViewed: readStorage<{ date: string; ids: string[] }>(STORAGE_KEYS.storiesViewed, {
        date: getTodayKey(),
        ids: [],
      }),
    },
    clientRevision
  );
}

export function applySyncPayloadToLocalStorage(payload: UserSyncMutablePayload): void {
  if (typeof window === 'undefined') return;
  const clean = sanitizePayloadForFirestore(payload, payload.clientRevision);

  runWithCloudSyncGuard(() => {
    const safeWrite = (key: string, val: unknown) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(val));
      } catch {
        // ignore quota errors
      }
    };

    safeWrite(STORAGE_KEYS.lastPage, clean.lastPage);
    safeWrite(MUSHAF_MODE_KEY, clean.mushafMode);
    safeWrite(PLAYBACK_RATE_KEY, clean.playbackRate);
    try {
      window.localStorage.setItem(DEFAULT_ADHAN_STORAGE_KEY, clean.defaultAdhan);
    } catch {
      // ignore
    }
    safeWrite(STORAGE_KEYS.storyFontSize, clean.storyFontSize);
    safeWrite(STORAGE_KEYS.mushafEnglishTranslation, clean.mushafEnglishTranslation);
    safeWrite(STORAGE_KEYS.settings, clean.settings);
    safeWrite(STORAGE_KEYS.bookmarks, clean.bookmarks);
    safeWrite(STORAGE_KEYS.ayahBookmarks, clean.ayahBookmarks);
    safeWrite(STORAGE_KEYS.ayahNotes, clean.ayahNotes);
    safeWrite(STORAGE_KEYS.ayahHighlights, clean.ayahHighlights);
    safeWrite(STORAGE_KEYS.adhkarProgress, clean.adhkarProgress);
    safeWrite(STORAGE_KEYS.adhkarFavs, clean.adhkarFavs);
    safeWrite(STORAGE_KEYS.audioFavs, clean.audioFavs);
    safeWrite(STORAGE_KEYS.storyFavs, clean.storyFavs);
    safeWrite(STORAGE_KEYS.prophetFavs, clean.prophetFavs);
    if (clean.tasbih.presets.length > 0 || clean.tasbih.totalLifetime > 0) {
      safeWrite(STORAGE_KEYS.tasbih, clean.tasbih);
    }
    safeWrite(STORAGE_KEYS.tracker, clean.tracker);
    safeWrite(STORAGE_KEYS.friday, clean.friday);
    safeWrite(STORAGE_KEYS.hifzPages, clean.hifzPages);
    safeWrite(STORAGE_KEYS.tuhfahMem, clean.tuhfahMem);
    safeWrite(STORAGE_KEYS.ramadanDone, clean.ramadanDone);
    safeWrite(STORAGE_KEYS.ramadanProgram, clean.ramadanProgram);
    safeWrite(STORAGE_KEYS.challengeProgress, clean.challengeProgress);
    safeWrite(STORAGE_KEYS.storiesViewed, clean.storiesViewed);
  });

  window.dispatchEvent(new CustomEvent(CLOUD_APPLIED_EVENT, { detail: clean }));
}

export function mergeLocalAndCloudData(
  local: UserSyncMutablePayload,
  cloud: UserSyncMutablePayload,
  newRevision: string
): UserSyncMutablePayload {
  // Union page bookmarks by page
  const bookmarkMap = new Map<number, Bookmark>();
  for (const b of cloud.bookmarks) bookmarkMap.set(b.page, b);
  for (const b of local.bookmarks) {
    if (!bookmarkMap.has(b.page)) bookmarkMap.set(b.page, b);
  }

  // Union ayah bookmarks by key
  const ayahBmMap = new Map<string, AyahBookmark>();
  for (const b of cloud.ayahBookmarks) ayahBmMap.set(b.key, b);
  for (const b of local.ayahBookmarks) {
    if (!ayahBmMap.has(b.key)) ayahBmMap.set(b.key, b);
  }

  // Union ayah notes (latest updatedAt wins)
  const ayahNotes: Record<string, AyahNote> = { ...cloud.ayahNotes };
  for (const [k, note] of Object.entries(local.ayahNotes)) {
    const existing = ayahNotes[k];
    if (!existing || (note.updatedAt || '') > (existing.updatedAt || '')) {
      ayahNotes[k] = note;
    }
  }

  // Union tracker entries per day
  const tracker: Record<string, DailyTrackerEntry> = { ...cloud.tracker };
  for (const [dateKey, localEntry] of Object.entries(local.tracker)) {
    const cloudEntry = tracker[dateKey];
    if (!cloudEntry) {
      tracker[dateKey] = localEntry;
    } else {
      tracker[dateKey] = {
        date: dateKey,
        fajr: cloudEntry.fajr || localEntry.fajr,
        dhuhr: cloudEntry.dhuhr || localEntry.dhuhr,
        asr: cloudEntry.asr || localEntry.asr,
        maghrib: cloudEntry.maghrib || localEntry.maghrib,
        isha: cloudEntry.isha || localEntry.isha,
        sunnah: cloudEntry.sunnah || localEntry.sunnah,
        witr: cloudEntry.witr || localEntry.witr,
        morningAdhkar: cloudEntry.morningAdhkar || localEntry.morningAdhkar,
        eveningAdhkar: cloudEntry.eveningAdhkar || localEntry.eveningAdhkar,
        sleepAdhkar: cloudEntry.sleepAdhkar || localEntry.sleepAdhkar,
        quranPages: Math.max(cloudEntry.quranPages || 0, localEntry.quranPages || 0),
        tasbihDone: cloudEntry.tasbihDone || localEntry.tasbihDone,
        sadaqah: cloudEntry.sadaqah || localEntry.sadaqah,
        dua: cloudEntry.dua || localEntry.dua,
      };
    }
  }

  // Merge Adhkar progress
  const adhkarCounts: Record<string, number> = { ...(cloud.adhkarProgress.counts || {}) };
  if (local.adhkarProgress.date === cloud.adhkarProgress.date) {
    for (const [k, v] of Object.entries(local.adhkarProgress.counts || {})) {
      adhkarCounts[k] = Math.max(adhkarCounts[k] || 0, v || 0);
    }
  }
  const adhkarProgress =
    local.adhkarProgress.date > cloud.adhkarProgress.date
      ? local.adhkarProgress
      : { date: cloud.adhkarProgress.date, counts: adhkarCounts };

  // Merge Tasbih state
  const presetMap = new Map(cloud.tasbih.presets.map((p) => [p.id, p]));
  for (const p of local.tasbih.presets) {
    if (!presetMap.has(p.id)) presetMap.set(p.id, p);
  }
  const sameTasbihDay = local.tasbih.todayDate === cloud.tasbih.todayDate;
  const tasbih: TasbihState = {
    currentCount: Math.max(cloud.tasbih.currentCount, local.tasbih.currentCount),
    activePresetId: cloud.tasbih.activePresetId || local.tasbih.activePresetId,
    totalLifetime: Math.max(cloud.tasbih.totalLifetime, local.tasbih.totalLifetime),
    todayCount: sameTasbihDay
      ? Math.max(cloud.tasbih.todayCount, local.tasbih.todayCount)
      : local.tasbih.todayDate > cloud.tasbih.todayDate
      ? local.tasbih.todayCount
      : cloud.tasbih.todayCount,
    todayDate:
      local.tasbih.todayDate >= cloud.tasbih.todayDate
        ? local.tasbih.todayDate
        : cloud.tasbih.todayDate,
    presets: Array.from(presetMap.values()),
  };

  // Merge Ramadan program per day
  const ramadanProgram: Record<string, string[]> = { ...cloud.ramadanProgram };
  for (const [dayKey, arr] of Object.entries(local.ramadanProgram)) {
    const mergedSet = new Set([...(ramadanProgram[dayKey] || []), ...arr]);
    ramadanProgram[dayKey] = Array.from(mergedSet);
  }

  // Merge Friday sunnah
  const fridayDone: Record<string, boolean> = { ...(cloud.friday.done || {}) };
  if (local.friday.weekKey === cloud.friday.weekKey) {
    for (const [k, v] of Object.entries(local.friday.done || {})) {
      fridayDone[k] = Boolean(fridayDone[k] || v);
    }
  }
  const friday =
    local.friday.weekKey > cloud.friday.weekKey
      ? local.friday
      : {
          weekKey: cloud.friday.weekKey,
          done: fridayDone,
          salawatCount: Math.max(cloud.friday.salawatCount || 0, local.friday.salawatCount || 0),
        };

  // On fresh device (local lastPage === 1), restore cloud page; if cloud is 1 and local > 1, keep local
  const lastPage =
    local.lastPage > 1 && cloud.lastPage === 1 ? local.lastPage : cloud.lastPage || local.lastPage;

  return sanitizePayloadForFirestore(
    {
      clientRevision: newRevision,
      deviceLabel: getShortDeviceLabel(),
      lastPage,
      mushafMode: cloud.mushafMode || local.mushafMode,
      defaultAdhan: cloud.defaultAdhan || local.defaultAdhan,
      playbackRate: cloud.playbackRate || local.playbackRate,
      storyFontSize: cloud.storyFontSize || local.storyFontSize,
      mushafEnglishTranslation: cloud.mushafEnglishTranslation,
      settings: cloud.settings,
      bookmarks: Array.from(bookmarkMap.values()),
      ayahBookmarks: Array.from(ayahBmMap.values()),
      ayahNotes,
      ayahHighlights: Array.from(new Set([...cloud.ayahHighlights, ...local.ayahHighlights])),
      adhkarProgress,
      adhkarFavs: Array.from(new Set([...cloud.adhkarFavs, ...local.adhkarFavs])),
      audioFavs: Array.from(new Set([...cloud.audioFavs, ...local.audioFavs])),
      storyFavs: Array.from(new Set([...cloud.storyFavs, ...local.storyFavs])),
      prophetFavs: Array.from(new Set([...cloud.prophetFavs, ...local.prophetFavs])),
      tasbih,
      tracker,
      friday,
      hifzPages: Array.from(new Set([...cloud.hifzPages, ...local.hifzPages])),
      tuhfahMem: Array.from(new Set([...cloud.tuhfahMem, ...local.tuhfahMem])),
      ramadanDone: Array.from(new Set([...cloud.ramadanDone, ...local.ramadanDone])),
      ramadanProgram,
      challengeProgress: {
        completedDates: Array.from(
          new Set([
            ...cloud.challengeProgress.completedDates,
            ...local.challengeProgress.completedDates,
          ])
        ),
        bestStreak: Math.max(
          cloud.challengeProgress.bestStreak || 0,
          local.challengeProgress.bestStreak || 0
        ),
      },
      storiesViewed:
        local.storiesViewed.date === cloud.storiesViewed.date
          ? {
              date: cloud.storiesViewed.date,
              ids: Array.from(new Set([...cloud.storiesViewed.ids, ...local.storiesViewed.ids])),
            }
          : local.storiesViewed.date > cloud.storiesViewed.date
          ? local.storiesViewed
          : cloud.storiesViewed,
    },
    newRevision
  );
}

export function computeSyncContentSignature(payload: UserSyncMutablePayload): string {
  const { clientRevision: _rev, deviceLabel: _dev, ...domainFields } = payload;
  return JSON.stringify(domainFields);
}

export function summarizeSyncPayload(payload: UserSyncMutablePayload): CloudDataSummary {
  return {
    lastPage: payload.lastPage,
    bookmarksCount: payload.bookmarks.length,
    ayahBookmarksCount: payload.ayahBookmarks.length,
    ayahNotesCount: Object.keys(payload.ayahNotes).length,
    trackerDaysCount: Object.keys(payload.tracker).length,
    tasbihLifetime: payload.tasbih.totalLifetime || 0,
    hifzPagesCount: payload.hifzPages.length,
    challengeStreak: payload.challengeProgress.bestStreak || 0,
  };
}

export async function ensureUserProfileDoc(user: User): Promise<UserProfileDoc> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const providerId = user.providerData[0]?.providerId || 'password';
  const profileData = {
    uid: user.uid,
    displayName: (user.displayName || '').slice(0, 120),
    email: (user.email || '').slice(0, 256),
    photoURL: (user.photoURL || '').slice(0, 512),
    providerId: providerId.slice(0, 64),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...profileData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return profileData;
    }

    const existing = snap.data() as UserProfileDoc;
    const needsUpdate =
      existing.displayName !== profileData.displayName ||
      existing.email !== profileData.email ||
      existing.photoURL !== profileData.photoURL ||
      existing.providerId !== profileData.providerId;

    if (needsUpdate) {
      await updateDoc(ref, {
        displayName: profileData.displayName,
        email: profileData.email,
        photoURL: profileData.photoURL,
        providerId: profileData.providerId,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...existing, ...profileData };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDisplayName(
  uid: string,
  displayName: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: displayName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pullUserSyncDoc(uid: string): Promise<UserSyncDoc | null> {
  const path = `users/${uid}/sync/main`;
  const ref = doc(db, 'users', uid, 'sync', 'main');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as UserSyncDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function pushUserSyncDoc(
  uid: string,
  payload: UserSyncMutablePayload,
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}/sync/main`;
  const ref = doc(db, 'users', uid, 'sync', 'main');
  const clean = sanitizePayloadForFirestore(payload, payload.clientRevision);

  try {
    if (existsInCloud) {
      try {
        await updateDoc(ref, {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } catch (innerErr) {
        const code =
          typeof innerErr === 'object' && innerErr !== null && 'code' in innerErr
            ? String((innerErr as { code?: unknown }).code || '')
            : '';
        if (code === 'not-found') {
          await setDoc(ref, {
            ownerUid: uid,
            ...clean,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw innerErr;
        }
      }
    } else {
      await setDoc(ref, {
        ownerUid: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserCloudDocs(uid: string): Promise<void> {
  const syncPath = `users/${uid}/sync/main`;
  const profilePath = `users/${uid}`;

  // Delete subcollection doc BEFORE parent doc so the Master Gate still passes during delete!
  try {
    await deleteDoc(doc(db, 'users', uid, 'sync', 'main'));
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code !== 'not-found') {
      handleFirestoreError(error, OperationType.DELETE, syncPath);
    }
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code !== 'not-found') {
      handleFirestoreError(error, OperationType.DELETE, profilePath);
    }
  }
}
