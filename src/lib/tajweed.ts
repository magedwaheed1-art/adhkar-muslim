export interface TajweedRuleMeta {
  code: string;
  name: string;
  shortLabel: string;
  compactLabel?: string;
  color: string;
  bgClass: string;
  textClass: string;
  description: string;
  category: 'النون والميم' | 'المدود' | 'القلقلة واللام' | 'التفخيم والترقيق' | 'حروف تُقرأ ولا تُكتب';
  harakat?: string;
}

/**
 * Empirically verified against live Al-Quran Cloud `quran-tajweed` markup:
 * e.g. 1:7, 2:3, 2:4, 2:5, 2:255, 104:4, 105:4, 106:4, 112:1-4, 114:1-6.
 */
export const TAJWEED_RULES: Record<string, TajweedRuleMeta> = {
  g: {
    code: 'g',
    name: 'غُنَّة مشددة',
    shortLabel: 'غُنَّة',
    compactLabel: 'غنة',
    color: '#0D7A56',
    bgClass: 'bg-emerald-500/15 dark:bg-emerald-400/20',
    textClass: 'text-[#0B6B4B] dark:text-emerald-300',
    description: 'غُنَّة كاملة بمقدار حركتين عند النون والميم المشددتين.',
    category: 'النون والميم',
    harakat: 'حركتان',
  },
  a: {
    code: 'a',
    name: 'إدغام بغُنَّة',
    shortLabel: 'إدغام بغنة',
    compactLabel: 'إدغام',
    color: '#0F766E',
    bgClass: 'bg-teal-500/15 dark:bg-teal-400/20',
    textClass: 'text-[#0F766E] dark:text-teal-300',
    description: 'إدخال النون الساكنة أو التنوين في أحد حروف (ينمو) مع غُنَّة بمقدار حركتين.',
    category: 'النون والميم',
    harakat: 'حركتان',
  },
  u: {
    code: 'u',
    name: 'إدغام بلا غُنَّة',
    shortLabel: 'إدغام بلا غنة',
    compactLabel: 'إدغام',
    color: '#2F6F4E',
    bgClass: 'bg-green-700/15 dark:bg-green-400/20',
    textClass: 'text-[#2F6F4E] dark:text-green-300',
    description: 'إدخال النون الساكنة أو التنوين في اللام أو الراء بدون غُنَّة.',
    category: 'النون والميم',
  },
  w: {
    code: 'w',
    name: 'إدغام شفوي',
    shortLabel: 'إدغام شفوي',
    compactLabel: 'إدغام ش',
    color: '#3F6212',
    bgClass: 'bg-lime-600/15 dark:bg-lime-400/20',
    textClass: 'text-[#3F6212] dark:text-lime-300',
    description: 'إدغام الميم الساكنة في ميم متحركة مثلها مع غُنَّة حركتين.',
    category: 'النون والميم',
    harakat: 'حركتان',
  },
  d: {
    code: 'd',
    name: 'إدغام متجانسين',
    shortLabel: 'إدغام',
    compactLabel: 'إدغام',
    color: '#15803D',
    bgClass: 'bg-green-600/15 dark:bg-green-400/20',
    textClass: 'text-[#15803D] dark:text-green-300',
    description: 'إدغام حرفين اتفقا مخرجًا واختلفا صفةً مثل الدال الساكنة في التاء.',
    category: 'النون والميم',
  },
  b: {
    code: 'b',
    name: 'إدغام متقاربين',
    shortLabel: 'إدغام',
    compactLabel: 'إدغام',
    color: '#0D9488',
    bgClass: 'bg-teal-600/15 dark:bg-teal-400/20',
    textClass: 'text-[#0F766E] dark:text-teal-300',
    description: 'إدغام حرفين تقاربا مخرجًا وصفةً مثل اللام الساكنة في الراء.',
    category: 'النون والميم',
  },
  c: {
    code: 'c',
    name: 'إخفاء شفوي',
    shortLabel: 'إخفاء شفوي',
    compactLabel: 'إخفاء ش',
    color: '#A21CAF',
    bgClass: 'bg-fuchsia-500/15 dark:bg-fuchsia-400/20',
    textClass: 'text-[#86198F] dark:text-fuchsia-300',
    description: 'إخفاء الميم الساكنة عند حرف الباء مع بقاء الغُنَّة بمقدار حركتين.',
    category: 'النون والميم',
    harakat: 'حركتان',
  },
  f: {
    code: 'f',
    name: 'إخفاء حقيقي',
    shortLabel: 'إخفاء',
    compactLabel: 'إخفاء',
    color: '#7E22CE',
    bgClass: 'bg-purple-500/15 dark:bg-purple-400/20',
    textClass: 'text-[#6B21A8] dark:text-purple-300',
    description: 'النطق بالنون الساكنة أو التنوين بصفة بين الإظهار والإدغام مع غُنَّة حركتين قبل 15 حرفًا.',
    category: 'النون والميم',
    harakat: 'حركتان',
  },
  i: {
    code: 'i',
    name: 'إقلاب',
    shortLabel: 'إقلاب',
    compactLabel: 'إقلاب',
    color: '#0369A1',
    bgClass: 'bg-sky-500/15 dark:bg-sky-400/20',
    textClass: 'text-[#0369A1] dark:text-sky-300',
    description: 'قلب النون الساكنة أو التنوين ميمًا مخفاة مع غُنَّة عند حرف الباء.',
    category: 'النون والميم',
    harakat: 'حركتان',
  },
  z: {
    code: 'z',
    name: 'إظهار حلقي',
    shortLabel: 'إظهار',
    compactLabel: 'إظهار',
    color: '#9D174D',
    bgClass: 'bg-pink-700/12 dark:bg-pink-400/20',
    textClass: 'text-[#831843] dark:text-pink-300',
    description: 'إخراج النون الساكنة أو التنوين بوضوح من غير غُنَّة زائدة قبل حروف الحلق (ء هـ ع ح غ خ).',
    category: 'النون والميم',
  },
  q: {
    code: 'q',
    name: 'قَلْقَلَة',
    shortLabel: 'قلقلة',
    compactLabel: 'قلقلة',
    color: '#B91C1C',
    bgClass: 'bg-red-500/15 dark:bg-red-400/20',
    textClass: 'text-[#B91C1C] dark:text-red-300',
    description: 'اضطراب الصوت عند النطق بأحد حروف (ق ط ب ج د) حال سكونها.',
    category: 'القلقلة واللام',
  },
  t: {
    code: 't',
    name: 'تَفْخِيم',
    shortLabel: 'تفخيم',
    compactLabel: 'تفخيم',
    color: '#9A3412',
    bgClass: 'bg-orange-700/15 dark:bg-orange-400/20',
    textClass: 'text-[#9A3412] dark:text-orange-300',
    description: 'تغليظ الصوت عند النطق بلام لفظ الجلالة بعد فتح أو ضم أو ابتداءً، أو بالراء الساكنة المفخمة.',
    category: 'التفخيم والترقيق',
  },
  r: {
    code: 'r',
    name: 'تَرْقِيق',
    shortLabel: 'ترقيق',
    compactLabel: 'ترقيق',
    color: '#0E7490',
    bgClass: 'bg-cyan-600/15 dark:bg-cyan-400/20',
    textClass: 'text-[#0E7490] dark:text-cyan-300',
    description: 'تنحيف الصوت عند النطق بلام لفظ الجلالة بعد كسر، أو بالراء الساكنة المسبوقة بكسر أصلي ليس بعدها حرف استعلاء.',
    category: 'التفخيم والترقيق',
  },
  m: {
    code: 'm',
    name: 'مَدّ لازم',
    shortLabel: 'مد لازم ٦',
    compactLabel: 'مد ٦',
    color: '#1E3A8A',
    bgClass: 'bg-blue-800/15 dark:bg-blue-400/20',
    textClass: 'text-[#1E3A8A] dark:text-blue-300',
    description: 'مَدّ واجب ست حركات لالتقاء حرف المد بسكون أصلي أو حرف مشدد.',
    category: 'المدود',
    harakat: '٦ حركات',
  },
  o: {
    code: 'o',
    name: 'مَدّ واجب / جائز',
    shortLabel: 'مد ٤-٥',
    compactLabel: 'مد ٤-٥',
    color: '#1D4ED8',
    bgClass: 'bg-blue-600/12 dark:bg-blue-400/20',
    textClass: 'text-[#1D4ED8] dark:text-blue-300',
    description: 'مَدّ بسبب الهمز: متصل (4–5 حركات واجبًا) أو منفصل (4–5 حركات من طريق الشاطبية).',
    category: 'المدود',
    harakat: '٤–٥ حركات',
  },
  p: {
    code: 'p',
    name: 'مَدّ عارض للسكون',
    shortLabel: 'مد عارض',
    compactLabel: 'مد عارض',
    color: '#4338CA',
    bgClass: 'bg-indigo-500/12 dark:bg-indigo-400/20',
    textClass: 'text-[#4338CA] dark:text-indigo-300',
    description: 'مَدّ يقع عند الوقف على الحرف الساكن سكونًا عارضًا، ويجوز فيه القصر أو التوسط أو الطول (2/4/6).',
    category: 'المدود',
    harakat: '٢/٤/٦ حركات',
  },
  n: {
    code: 'n',
    name: 'مَدّ طبيعي',
    shortLabel: 'مد طبيعي',
    compactLabel: 'مد',
    color: '#93702C',
    bgClass: 'bg-amber-600/12 dark:bg-amber-400/20',
    textClass: 'text-[#8A651E] dark:text-amber-300',
    description: 'مَدّ أصلي يُثبَت بمقدار حركتين ولا يتوقف على سبب همز أو سكون.',
    category: 'المدود',
    harakat: 'حركتان',
  },
  h: {
    code: 'h',
    name: 'همزة وصل',
    shortLabel: 'وصل',
    compactLabel: 'وصل',
    color: '#78716C',
    bgClass: 'bg-stone-500/8 dark:bg-stone-400/10',
    textClass: 'text-[#78716C] dark:text-stone-400',
    description: 'تُثبَت ابتداءً وتسقط درجًا عند وصل الكلام.',
    category: 'حروف تُقرأ ولا تُكتب',
  },
  l: {
    code: 'l',
    name: 'لام شمسية',
    shortLabel: 'لام شمسية',
    compactLabel: 'شمسية',
    color: '#78716C',
    bgClass: 'bg-stone-500/8 dark:bg-stone-400/10',
    textClass: 'text-[#78716C] dark:text-stone-400',
    description: 'تُكتب ولا تُنطق، وتُدغم في الحرف الشمسي الذي يليها.',
    category: 'القلقلة واللام',
  },
  s: {
    code: 's',
    name: 'حرف صامت',
    shortLabel: 'صامت',
    compactLabel: 'صامت',
    color: '#78716C',
    bgClass: 'bg-stone-500/8 dark:bg-stone-400/10',
    textClass: 'text-[#78716C] dark:text-stone-400',
    description: 'حرف مرسوم في المصحف ولا يُنطق به في التلاوة.',
    category: 'حروف تُقرأ ولا تُكتب',
  },
};

export interface TajweedSegment {
  text: string;
  rule: TajweedRuleMeta | null;
}

const THROAT_LETTER_RE = /^[\u0621\u0623\u0625\u0622\u0624\u0626\u0647\u0639\u062D\u063A\u062E]/;
const ISTILA_LETTER_RE = /[\u0635\u0636\u0637\u0638\u0642\u063A\u062E]/;
const HARAKA_GLOBAL_RE = /[\u064E\u064F\u0650\u064B\u064C\u064D]/g;
const DIACRITICS_STRIP_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;

interface RuleSpan {
  start: number;
  end: number;
  rule: TajweedRuleMeta;
}

/**
 * Safely parses `alquran.cloud` `quran-tajweed` markup like:
 * `بِسْمِ [h:1[ٱ]للَّهِ [h:2[ٱ][l[ل]رَّحْمَ[n[ـٰ]نِ`
 * into ordered plain + rule-annotated segments without losing a single diacritic,
 * waqf sign, or sajda mark. Also annotates verified Hafs 'an 'Asim occurrences of:
 * - Izhar Halqi (`إظهار`)
 * - Lam of Allah Tafkheem/Tarqeeq (`تفخيم` / `ترقيق`)
 * - Sakin Raa Tafkheem/Tarqeeq (`تفخيم` / `ترقيق`) respecting Isti'la exceptions
 * strictly inside untagged plain text spans so existing tags are never overwritten.
 */
export function parseTajweedText(input: string): TajweedSegment[] {
  const rawSegments: TajweedSegment[] = [];
  const regex = /\[([a-z])(?::\d+)?\[([^\]]+)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      rawSegments.push({ text: input.slice(lastIndex, match.index), rule: null });
    }
    const code = match[1];
    const text = match[2];
    rawSegments.push({ text, rule: TAJWEED_RULES[code] ?? null });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    rawSegments.push({ text: input.slice(lastIndex), rule: null });
  }

  // Build exact flat plain text + per-segment boundaries
  let fullPlain = '';
  const segRanges: Array<{ start: number; end: number; seg: TajweedSegment }> = [];
  for (const seg of rawSegments) {
    const start = fullPlain.length;
    fullPlain += seg.text;
    segRanges.push({ start, end: fullPlain.length, seg });
  }

  // Collect verified additional spans on the full plain string
  const extraSpans: RuleSpan[] = [];
  const izharRule = TAJWEED_RULES.z;
  const tafkheemRule = TAJWEED_RULES.t;
  const tarqeeqRule = TAJWEED_RULES.r;

  const isInsidePlain = (start: number, end: number): boolean => {
    for (const r of segRanges) {
      if (r.start <= start && end <= r.end) {
        return r.seg.rule === null;
      }
      if (r.start >= end) break;
    }
    return false;
  };

  // 1) Izhar Halqi: نْ / تنوين followed by throat letters (ء ه ع ح غ خ)
  const izharRe =
    /([\u0646][\u0652\u06E1]|[\u064B\u064C\u064D][\u0627\u0649\u0670]?)(?=[\u0640\u06D6-\u06ED\u200c\u200f\s]*[\u0621\u0623\u0625\u0622\u0624\u0626\u0647\u0639\u062D\u063A\u062E])/g;
  while ((match = izharRe.exec(fullPlain)) !== null) {
    const start = match.index;
    const end = start + match[1].length;
    if (THROAT_LETTER_RE.test(fullPlain.slice(end).replace(/^[\u0640\u06D6-\u06ED\u200c\u200f\s]*/, ''))) {
      if (isInsidePlain(start, end)) {
        extraSpans.push({ start, end, rule: izharRule });
      }
    }
  }

  // 2) Lam of Allah (`ٱللَّه` / `لِلَّه` / `ٱللَّهُمَّ`): Tafkheem after fatha/damma/start, Tarqeeq after kasra
  const allahRe = /(?:(\u0671)?(\u0644\u0644\u0651[\u064E\u0670]+)(?=\u0647))|(?:(^|[\s\u0648\u0641\u0628\u062A])(\u0644\u0650)(\u0644\u0651[\u064E\u0670]+)(?=\u0647))/g;
  while ((match = allahRe.exec(fullPlain)) !== null) {
    if (match[5]) {
      // `لِلَّهِ` form — always Tarqeeq
      const start = match.index + (match[3]?.length ?? 0) + match[4].length;
      const end = start + match[5].length;
      if (isInsidePlain(start, end)) {
        extraSpans.push({ start, end, rule: tarqeeqRule });
      }
    } else if (match[2]) {
      const lamStart = match.index + (match[1]?.length ?? 0);
      const lamEnd = lamStart + match[2].length;
      if (!isInsidePlain(lamStart, lamEnd)) continue;
      // Only treat as Name of Allah if preceded by ٱ or start/space/prefix
      const prevChar = match.index > 0 ? fullPlain[match.index - 1] : '';
      if (!match[1] && prevChar && !/[\s\u0648\u0641\u0628\u062A\u0650\u064E\u064F]/.test(prevChar)) {
        continue;
      }
      const before = fullPlain.slice(Math.max(0, match.index - 8), match.index);
      const harakas = before.match(HARAKA_GLOBAL_RE);
      const lastHaraka = harakas ? harakas[harakas.length - 1] : null;
      const rule =
        lastHaraka === '\u0650' || lastHaraka === '\u064D' ? tarqeeqRule : tafkheemRule;
      extraSpans.push({ start: lamStart, end: lamEnd, rule });
    }
  }

  // 3) Sakin Raa (`رْ` / `رۡ`): Tafkheem after fatha/damma or Isti'la exception; Tarqeeq after original kasra
  const raaRe = /([\u064E\u064F\u0650])(\u0631[\u0652\u06E1])([^\s\u06D6-\u06ED]*)/g;
  while ((match = raaRe.exec(fullPlain)) !== null) {
    const start = match.index + match[1].length;
    const end = start + match[2].length;
    if (!isInsidePlain(start, end)) continue;

    const prevVowel = match[1];
    const charBeforeVowel = match.index > 0 ? fullPlain[match.index - 1] : '';
    // Temporary kasra on hamzat wasl (`ٱرْجِعِي`) is Tafkheem in Hafs 'an 'Asim
    if (prevVowel === '\u0650' && charBeforeVowel === '\u0671') {
      extraSpans.push({ start, end, rule: tafkheemRule });
      continue;
    }

    const tailLetters = match[3].replace(DIACRITICS_STRIP_RE, '');
    const nextLetter = tailLetters[0] || '';
    const isIstilaException = prevVowel === '\u0650' && ISTILA_LETTER_RE.test(nextLetter);
    extraSpans.push({
      start,
      end,
      rule: prevVowel === '\u0650' && !isIstilaException ? tarqeeqRule : tafkheemRule,
    });
  }

  if (extraSpans.length === 0) return rawSegments;

  // Sort extra spans and split ONLY matching plain segments without touching a single character
  extraSpans.sort((a, b) => a.start - b.start);
  const out: TajweedSegment[] = [];

  for (const range of segRanges) {
    if (range.seg.rule !== null) {
      out.push(range.seg);
      continue;
    }

    const relevant = extraSpans.filter(
      (sp) => sp.start >= range.start && sp.end <= range.end
    );
    if (relevant.length === 0) {
      out.push(range.seg);
      continue;
    }

    let cursor = range.start;
    for (const sp of relevant) {
      if (sp.start < cursor) continue; // skip any accidental overlap
      if (sp.start > cursor) {
        out.push({ text: fullPlain.slice(cursor, sp.start), rule: null });
      }
      out.push({ text: fullPlain.slice(sp.start, sp.end), rule: sp.rule });
      cursor = sp.end;
    }
    if (cursor < range.end) {
      out.push({ text: fullPlain.slice(cursor, range.end), rule: null });
    }
  }

  return out;
}
