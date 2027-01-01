export type ReciterId =
  | 'yasser-salama'
  | 'minshawi_murattal'
  | 'minshawi_mujawwad'
  | 'husary_murattal'
  | 'husary_muallim'
  | 'husary_mujawwad'
  | 'alafasy'
  | 'maher_almuaiqly'
  | 'abdul_basit_murattal'
  | 'abdul_basit_mujawwad'
  | 'mustafa_ismail_mujawwad'
  | 'muhammad_rifaat'
  | 'sudais'
  | 'shuraim'
  | 'ajamy'
  | 'fares_abbad'
  | 'nasser_alqatami'
  | 'yasser_aldossari'
  | 'saad_alghamdi';

export type AppRoute =
  | 'landing'
  | 'home'
  | 'mushaf'
  | 'adhkar'
  | 'tasbih'
  | 'more'
  | 'ruqyah'
  | 'duas'
  | 'qibla'
  | 'tafsir'
  | 'tajweed'
  | 'hifz'
  | 'audio'
  | 'radio'
  | 'prayer'
  | 'adhan'
  | 'friday'
  | 'tracker'
  | 'ramadan'
  | 'tuhfah'
  | 'hadith'
  | 'asma'
  | 'prophetsStories'
  | 'islamicStories'
  | 'fatwas'
  | 'qa'
  | 'instantQa'
  | 'challenge'
  | 'account'
  | 'settings';

export interface SurahInfo {
  id: number;
  name: string;
  simpleName: string;
  revelation: 'مكية' | 'مدنية';
  ayahs: number;
  startPage: number;
  endPage: number;
  bismillah: boolean;
}

export interface JuzInfo {
  id: number;
  page: number;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
}

export interface DhikrItem {
  id: number;
  text: string;
  count: number;
}

export interface DhikrCategory {
  id: number;
  category: string;
  items: DhikrItem[];
}

export interface DuaItem {
  id: string;
  category: 'rizq' | 'healing' | 'relief' | 'parents';
  title: string;
  text: string;
  reference: string;
  page?: number;
}

export interface HadithItem {
  number: number;
  text: string;
  source: string;
}

export interface DailyAyah {
  key: string;
  text: string;
  surah: string;
  surahNumber: number;
  ayahNumber: number;
  page: number;
}

export interface RuqyahItem {
  title: string;
  reference: string;
  text: string;
  repeat: number;
}

export interface FridayHadith {
  id: string;
  title: string;
  source: string;
  hadith: string;
}

export interface TuhfahVerse {
  number: number;
  first: string;
  second: string;
}

export interface TuhfahSection {
  title: string;
  verses: TuhfahVerse[];
}

export interface AppSettings {
  theme: 'light' | 'dark';
  mushafQuality: 'standard' | 'high';
  tajweedColorsEnabled: boolean;
  mushafTheme: 'cream' | 'white' | 'sepia' | 'night';
  mushafFontScale: number;
  reciter: ReciterId;
  khatmaTargetDays: number;
  keepScreenOn: boolean;
  dhikrBubbleEnabled: boolean;
  dhikrBubbleIntervalMs: number;
  city: string;
  country: string;
  cityLabel: string;
  calculationMethod: number;
  useGps: boolean;
  coords: { lat: number; lng: number } | null;
  tasbihVibrate: boolean;
  tasbihSound: boolean;
  dailyWirdPages: number;
  notifications: {
    enabled: boolean;
    prayers: boolean;
    morningAdhkar: boolean;
    morningTime: string;
    eveningAdhkar: boolean;
    eveningTime: string;
    fridayKahf: boolean;
    wird: boolean;
    wirdTime: string;
    // New fasting reminders (#5)
    whiteDaysFasting: boolean; // 12th of Hijri month at 20:00
    monThuFasting: boolean; // Sunday & Wednesday at 20:00
    // Periodic short dhikr reminders (#12)
    dhikrReminderEnabled: boolean;
    dhikrIntervalMinutes: number; // 15 | 30 | 60 | 120
    quietHoursEnabled: boolean;
    quietStart: string; // e.g. '23:00'
    quietEnd: string; // e.g. '06:00'
    // Arabic voice Salawat reminder (#13)
    salawatVoiceEnabled: boolean;
    salawatMode: 'with-dhikr' | 'separate';
    salawatIntervalMinutes: number; // 15 | 30 | 60 | 120
    salawatVolume: number; // 0..1
    // Short Adhan ("الله أكبر" only) at prayer time (#38)
    adhanEnabled: boolean;
    adhanVolume: number; // 0..1
  };
}

export interface Bookmark {
  page: number;
  surahName: string;
  savedAt: string;
  note?: string;
}

export interface AyahBookmark {
  key: string;
  page: number;
  surahNumber: number;
  surahName: string;
  numberInSurah: number;
  snippet: string;
  savedAt: string;
}

export interface AyahNote {
  key: string;
  page: number;
  surahNumber: number;
  surahName: string;
  numberInSurah: number;
  text: string;
  updatedAt: string;
}

export interface TasbihPreset {
  id: string;
  text: string;
  target: number;
  isCustom?: boolean;
}

export interface TasbihState {
  currentCount: number;
  activePresetId: string;
  totalLifetime: number;
  todayCount: number;
  todayDate: string;
  presets: TasbihPreset[];
}

export interface DailyTrackerEntry {
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  sunnah: boolean;
  witr: boolean;
  morningAdhkar: boolean;
  eveningAdhkar: boolean;
  sleepAdhkar: boolean;
  quranPages: number;
  tasbihDone: boolean;
  sadaqah: boolean;
  dua: boolean;
}

export interface QuranAyah {
  number: number;
  numberInSurah: number;
  text: string;
  surah: {
    number: number;
    name: string;
    englishName: string;
    numberOfAyahs: number;
    revelationType: string;
  };
  juz: number;
  page: number;
  hizbQuarter: number;
}

export interface QuranSearchResult {
  number: number;
  numberInSurah: number;
  text: string;
  surahNumber: number;
  surahName: string;
  page?: number;
}

export interface AsmaItem {
  number: number;
  name: string;
  meaning: string;
}

export interface StoryItem {
  id: string;
  title: string;
  category: string;
  source: string;
  body: string;
  lesson: string;
}

export interface FatwaItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  source: string;
}

export interface QaItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  reference: string;
}

export interface DailyChallengeItem {
  id: string;
  title: string;
  description: string;
  targetText: string;
  category: 'quran' | 'dhikr' | 'sunnah' | 'charity' | 'prayer';
  actionRoute?: 'mushaf' | 'tasbih' | 'adhkar' | 'duas';
  actionLabel?: string;
  actionPage?: number;
  adhkarCat?: number;
}

export interface ChallengeProgress {
  completedDates: string[];
  bestStreak: number;
}
