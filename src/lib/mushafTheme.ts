export type MushafThemeId = 'cream' | 'white' | 'sepia' | 'night';

export interface MushafThemeStyle {
  id: MushafThemeId;
  label: string;
  swatch: string;
  pageBg: string;
  outerBg: string;
  textColor: string;
  borderOuter: string;
  imgFilter: string;
}

export const MUSHAF_THEMES: Record<MushafThemeId, MushafThemeStyle> = {
  cream: {
    id: 'cream',
    label: 'كريمي',
    swatch: '#FFFDF4',
    pageBg: 'bg-[#FFFDF4]',
    outerBg: 'bg-[#F7F2E7]',
    textColor: 'text-[#111C18]',
    borderOuter: 'border-[#0E3B2E]',
    imgFilter: '',
  },
  white: {
    id: 'white',
    label: 'أبيض',
    swatch: '#FFFFFF',
    pageBg: 'bg-[#FFFFFF]',
    outerBg: 'bg-[#F3F4F6]',
    textColor: 'text-[#111111]',
    borderOuter: 'border-[#0E3B2E]',
    imgFilter: 'brightness(1.02) contrast(1.03)',
  },
  sepia: {
    id: 'sepia',
    label: 'ورق عتيق',
    swatch: '#F3E6C8',
    pageBg: 'bg-[#F3E6C8]',
    outerBg: 'bg-[#E9DAB8]',
    textColor: 'text-[#2B2012]',
    borderOuter: 'border-[#6D4C26]',
    imgFilter: 'sepia(0.28) brightness(0.97)',
  },
  night: {
    id: 'night',
    label: 'ليلي',
    swatch: '#0F261E',
    pageBg: 'bg-[#0F261E]',
    outerBg: 'bg-[#081611]',
    textColor: 'text-[#F7F2E7]',
    borderOuter: 'border-[#B89348]',
    imgFilter: 'invert(0.88) hue-rotate(180deg) sepia(0.15) contrast(0.95)',
  },
};

export const MUSHAF_THEME_LIST: MushafThemeStyle[] = [
  MUSHAF_THEMES.cream,
  MUSHAF_THEMES.white,
  MUSHAF_THEMES.sepia,
  MUSHAF_THEMES.night,
];
