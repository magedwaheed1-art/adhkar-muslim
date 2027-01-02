import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Mic, MicOff, X } from 'lucide-react';
import { toArabicDigits } from '../lib/storage';
import { QuranAyah } from '../types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
    webkitAudioContext?: typeof AudioContext;
  }
}

interface WordToken {
  index: number;
  verseIndex: number;
  text: string;
  normalized: string;
}

interface VerseGroup {
  key: string;
  surahName: string;
  ayahNumber: number;
  verseIndex: number;
  words: WordToken[];
}

interface Props {
  page: number;
  ayahs: QuranAyah[];
  startAyahKey: string;
  onClose: () => void;
}

interface WordProps {
  text: string;
  isRevealed: boolean;
  isCurrent: boolean;
  hasError: boolean;
}

const RecitationWord = memo<WordProps>(({ text, isRevealed, isCurrent, hasError }) => (
  <span
    className={`inline-block rounded-md px-0.5 transition-[color,filter,background-color] duration-300 ${
      isRevealed
        ? 'text-[#059669]'
        : hasError
        ? 'bg-amber-100/80 text-transparent [text-shadow:0_0_7px_rgba(146,64,14,0.5)] dark:bg-amber-400/15 dark:[text-shadow:0_0_8px_rgba(253,230,138,0.45)]'
        : isCurrent
        ? 'bg-amber-100/40 text-transparent [text-shadow:0_0_7px_rgba(14,59,46,0.65)] dark:bg-amber-300/10 dark:[text-shadow:0_0_8px_rgba(223,207,169,0.55)]'
        : 'bg-[#0E3B2E]/5 text-transparent [text-shadow:0_0_8px_rgba(14,59,46,0.5)] dark:bg-white/5 dark:[text-shadow:0_0_8px_rgba(247,242,231,0.45)]'
    }`}
    aria-label={isRevealed ? text : undefined}
  >
    {text}
  </span>
));

function removeWaqfMarks(word: string): string {
  return word.replace(/[\u06D6-\u06ED۞۩۝][\u0660-\u0669]*/gu, '').trim();
}

export function normalizeRecitationWord(word: string): string {
  return removeWaqfMarks(word)
    .replace(/[\u064B-\u065F\u0670]/gu, '')
    .replace(/\u0640/gu, '')
    .replace(/[أإآٱ]/gu, 'ا')
    .replace(/[ىي]/gu, 'ي')
    .replace(/ة/gu, 'ه')
    .replace(/[^\u0621-\u064A]/gu, '');
}

function wordSimilarity(left: string, right: string): number {
  if (!left || !right) return 0;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = previous[0];
    previous[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const above = previous[rightIndex];
      previous[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + 1,
        diagonal + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      );
      diagonal = above;
    }
  }
  return 1 - previous[right.length] / Math.max(left.length, right.length);
}

function stopSpeechRecognition(recognition: SpeechRecognitionLike): void {
  recognition.onresult = null;
  recognition.onerror = null;
  recognition.onend = null;
  try {
    recognition.stop();
  } catch (error) {
    console.warn('Could not stop the speech recognition session cleanly.', error);
  }
}

function buildVerseGroups(ayahs: QuranAyah[]): VerseGroup[] {
  let tokenIndex = 0;
  return ayahs
    .map((ayah, verseIndex) => {
      const words = removeWaqfMarks(ayah.text)
        .split(/\s+/u)
        .map((rawWord) => removeWaqfMarks(rawWord))
        .filter(Boolean)
        .map((text) => ({ text, normalized: normalizeRecitationWord(text) }))
        .filter((word) => word.normalized.length > 0)
        .map((word) => ({ ...word, index: tokenIndex++, verseIndex }));

      return {
        key: `${ayah.surah.number}:${ayah.numberInSurah}`,
        surahName: ayah.surah.name,
        ayahNumber: ayah.numberInSurah,
        verseIndex,
        words,
      };
    })
    .filter((verse) => verse.words.length > 0);
}

const getRecognitionConstructor = (): SpeechRecognitionConstructor | undefined =>
  window.SpeechRecognition || window.webkitSpeechRecognition;

const getAudioContextConstructor = (): typeof AudioContext | undefined =>
  window.AudioContext || window.webkitAudioContext;

export const LiveVoiceRecitation: React.FC<Props> = ({ page, ayahs, startAyahKey, onClose }) => {
  const verses = useMemo(() => buildVerseGroups(ayahs), [ayahs, page]);
  const [rangeStartKey, setRangeStartKey] = useState(startAyahKey);
  const [rangeEndKey, setRangeEndKey] = useState('');
  const selectedStartIndex = verses.findIndex((verse) => verse.key === rangeStartKey);
  const selectedEndIndex = verses.findIndex((verse) => verse.key === rangeEndKey);
  const safeStartIndex = selectedStartIndex >= 0 ? selectedStartIndex : 0;
  const safeEndIndex =
    selectedEndIndex >= safeStartIndex ? selectedEndIndex : Math.max(safeStartIndex, verses.length - 1);
  const sessionVerses = useMemo(
    () => verses.slice(safeStartIndex, safeEndIndex + 1),
    [safeEndIndex, safeStartIndex, verses]
  );
  const words = useMemo(() => sessionVerses.flatMap((verse) => verse.words), [sessionVerses]);
  const [isRecording, setIsRecording] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [errorIndex, setErrorIndex] = useState<number | null>(null);
  const [hesitationIndex, setHesitationIndex] = useState<number | null>(null);
  const [revealedIndices, setRevealedIndices] = useState<Set<number>>(() => new Set());
  const [alertCount, setAlertCount] = useState(0);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const currentIndexRef = useRef(currentIndex);
  const revealedIndicesRef = useRef(revealedIndices);
  const correctCountRef = useRef(0);
  const alertedIndicesRef = useRef(new Set<number>());
  const sessionStartIndexRef = useRef(0);
  const activeRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const consumedWordsRef = useRef(new Map<number, number>());
  const pendingSpeechRef = useRef<Array<{ index: number; transcript: string; isFinal: boolean }>>([]);
  const interimTimerRef = useRef<number | null>(null);
  const hesitationTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const audioCloseTimerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorsRef = useRef(new Set<OscillatorNode>());
  const verseElementsRef = useRef<Array<HTMLElement | null>>([]);
  const lastScrolledVerseRef = useRef(0);
  const lastScrolledPageRef = useRef(page);
  currentIndexRef.current = currentIndex;
  revealedIndicesRef.current = revealedIndices;

  useEffect(() => {
    if (!verses.length) return;
    const startKey = verses.some((verse) => verse.key === startAyahKey)
      ? startAyahKey
      : verses[0].key;
    setRangeStartKey(startKey);
    setRangeEndKey(verses[verses.length - 1].key);
  }, [page, startAyahKey, verses]);

  const reportAlert = useCallback((index: number) => {
    if (alertedIndicesRef.current.has(index)) return;
    alertedIndicesRef.current.add(index);
    setAlertCount((count) => count + 1);
  }, []);

  const closeAudioContext = useCallback(() => {
    if (audioCloseTimerRef.current !== null) {
      window.clearTimeout(audioCloseTimerRef.current);
      audioCloseTimerRef.current = null;
    }
    oscillatorsRef.current.forEach((oscillator) => {
      oscillator.onended = null;
      try {
        oscillator.stop();
      } catch (error) {
        console.warn('Could not stop a recitation chime oscillator cleanly.', error);
      }
    });
    oscillatorsRef.current.clear();
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== 'closed') {
      void context.close().catch((error: unknown) => {
        console.warn('Could not close the recitation chime audio context.', error);
      });
    }
  }, []);

  const playVerseChime = useCallback(() => {
    const context = audioContextRef.current;
    if (!context || context.state !== 'running') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startAt = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(660, startAt);
    oscillator.frequency.setValueAtTime(880, startAt + 0.11);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.035, startAt + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.32);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillatorsRef.current.add(oscillator);
    oscillator.onended = () => {
      oscillatorsRef.current.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.34);
  }, []);

  const clearTimers = useCallback(() => {
    if (interimTimerRef.current !== null) window.clearTimeout(interimTimerRef.current);
    if (hesitationTimerRef.current !== null) window.clearTimeout(hesitationTimerRef.current);
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    interimTimerRef.current = null;
    hesitationTimerRef.current = null;
    restartTimerRef.current = null;
    pendingSpeechRef.current = [];
  }, []);

  const stopRecording = useCallback(() => {
    activeRef.current = false;
    clearTimers();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) stopSpeechRecognition(recognition);
    setIsRecording(false);
    closeAudioContext();
  }, [clearTimers, closeAudioContext]);

  const resetHesitationTimer = useCallback(() => {
    if (hesitationTimerRef.current !== null) window.clearTimeout(hesitationTimerRef.current);
    if (!activeRef.current) return;
    const expectedIndex = currentIndexRef.current;
    hesitationTimerRef.current = window.setTimeout(() => {
      if (!activeRef.current || currentIndexRef.current !== expectedIndex) return;
      setHesitationIndex(expectedIndex);
      reportAlert(expectedIndex);
    }, 3500);
  }, [reportAlert]);

  const finishPage = useCallback(() => {
    activeRef.current = false;
    clearTimers();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) stopSpeechRecognition(recognition);
    setIsRecording(false);
    const total = Math.max(1, words.length - sessionStartIndexRef.current);
    setAccuracy(Math.round((correctCountRef.current / total) * 100));
    audioCloseTimerRef.current = window.setTimeout(closeAudioContext, 500);
  }, [clearTimers, closeAudioContext, words.length]);

  const advanceWord = useCallback(
    (wasCorrect: boolean) => {
      const oldIndex = currentIndexRef.current;
      if (oldIndex >= words.length) return;
      if (wasCorrect) {
        const nextRevealed = new Set(revealedIndicesRef.current);
        nextRevealed.add(oldIndex);
        revealedIndicesRef.current = nextRevealed;
        setRevealedIndices(nextRevealed);
        correctCountRef.current += 1;
      } else {
        reportAlert(oldIndex);
      }

      const nextIndex = oldIndex + 1;
      currentIndexRef.current = nextIndex;
      setCurrentIndex(nextIndex);
      setErrorIndex(null);
      setHesitationIndex(null);

      const oldVerse = words[oldIndex]?.verseIndex;
      const nextVerse = words[nextIndex]?.verseIndex;
      if (nextVerse !== undefined && oldVerse !== nextVerse) playVerseChime();
      if (nextIndex >= words.length) {
        if (nextVerse === undefined) playVerseChime();
        finishPage();
      } else {
        resetHesitationTimer();
      }
    },
    [finishPage, playVerseChime, reportAlert, resetHesitationTimer, words]
  );

  const processSpeech = useCallback(
    (chunks: Array<{ index: number; transcript: string; isFinal: boolean }>) => {
      chunks.forEach(({ index, transcript, isFinal }) => {
        const spokenWords = transcript
          .split(/\s+/u)
          .map(normalizeRecitationWord)
          .filter(Boolean);
        let consumed = consumedWordsRef.current.get(index) || 0;

        while (consumed < spokenWords.length && currentIndexRef.current < words.length) {
          const spokenWord = spokenWords[consumed];
          const expectedWord = words[currentIndexRef.current].normalized;
          const matches =
            spokenWord === expectedWord ||
            wordSimilarity(spokenWord, expectedWord) >= 0.6;

          if (!matches) {
            setErrorIndex(currentIndexRef.current);
            setHesitationIndex(null);
            reportAlert(currentIndexRef.current);
            if (isFinal) {
              consumed += 1;
              consumedWordsRef.current.set(index, consumed);
              advanceWord(false);
              continue;
            }
            break;
          }

          consumed += 1;
          consumedWordsRef.current.set(index, consumed);
          advanceWord(true);
        }
      });
    },
    [advanceWord, reportAlert, words]
  );

  const startRecording = useCallback(() => {
    if (!words.length) {
      setErrorMessage('جاري تجهيز نص الصفحة، حاول مرة أخرى بعد لحظات.');
      return;
    }
    const Recognition = getRecognitionConstructor();
    if (!Recognition) {
      setErrorMessage('التسميع الصوتي غير مدعوم في هذا المتصفح. افتح الصفحة في Chrome أو Safari حديث.');
      return;
    }

    let startIndex = words.findIndex((word) =>
      sessionVerses.find((verse) => verse.words.includes(word))?.key === rangeStartKey
    );
    if (startIndex < 0) startIndex = 0;

    currentIndexRef.current = startIndex;
    sessionStartIndexRef.current = startIndex;
    correctCountRef.current = 0;
    alertedIndicesRef.current = new Set();
    consumedWordsRef.current.clear();
    setCurrentIndex(startIndex);
    setRevealedIndices(new Set());
    revealedIndicesRef.current = new Set();
    setAlertCount(0);
    setErrorIndex(null);
    setHesitationIndex(null);
    setAccuracy(null);
    setErrorMessage(null);

    const AudioContextConstructor = getAudioContextConstructor();
    if (AudioContextConstructor) {
      try {
        const context = new AudioContextConstructor();
        audioContextRef.current = context;
        void context.resume().catch((error: unknown) => {
          console.warn('Could not resume the recitation chime audio context.', error);
        });
      } catch (error) {
        console.warn('Could not initialize the recitation chime audio context.', error);
      }
    }

    const recognition = new Recognition();
    recognition.lang = 'ar-SA';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const chunks: Array<{ index: number; transcript: string; isFinal: boolean }> = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.[0]?.transcript) {
          chunks.push({ index, transcript: result[0].transcript, isFinal: result.isFinal });
        }
      }
      if (!chunks.length) return;
      const finalChunks = chunks.filter((chunk) => chunk.isFinal);
      const interimChunks = chunks.filter((chunk) => !chunk.isFinal);
      if (finalChunks.length) {
        if (interimTimerRef.current !== null) window.clearTimeout(interimTimerRef.current);
        interimTimerRef.current = null;
        pendingSpeechRef.current = [];
        processSpeech(finalChunks);
      }
      if (interimChunks.length) {
        pendingSpeechRef.current = interimChunks.map(({ index, transcript }) => ({
          index,
          transcript,
          isFinal: false,
        }));
        if (interimTimerRef.current !== null) return;
        interimTimerRef.current = window.setTimeout(() => {
          interimTimerRef.current = null;
          processSpeech(pendingSpeechRef.current);
          pendingSpeechRef.current = [];
        }, 120);
      }
    };
    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      setErrorMessage(
        event.error === 'not-allowed'
          ? 'يرجى السماح باستخدام الميكروفون للمتابعة.'
          : 'تعذر تشغيل التعرف على الصوت. تحقق من اتصالك وإذن الميكروفون.'
      );
      stopRecording();
    };
    recognition.onend = () => {
      if (!activeRef.current || recognitionRef.current !== recognition) return;
      restartTimerRef.current = window.setTimeout(() => {
        if (!activeRef.current || recognitionRef.current !== recognition) return;
        try {
          recognition.start();
        } catch (error) {
          setErrorMessage('تعذر استئناف التعرف على الصوت. أوقف التسميع ثم ابدأه من جديد.');
          stopRecording();
        }
      }, 180);
    };

    recognitionRef.current = recognition;
    activeRef.current = true;
    consumedWordsRef.current.clear();
    setIsRecording(true);
    resetHesitationTimer();
    try {
      recognition.start();
    } catch (error) {
      setErrorMessage('تعذر بدء الميكروفون. تحقق من إذن التسجيل الصوتي في المتصفح.');
      stopRecording();
    }
  }, [processSpeech, rangeStartKey, resetHesitationTimer, sessionVerses, stopRecording, words]);

  useEffect(() => {
    const currentVerseIndex = words[currentIndex]?.verseIndex;
    if (currentVerseIndex === undefined) return;
    if (lastScrolledPageRef.current !== page) {
      lastScrolledPageRef.current = page;
      lastScrolledVerseRef.current = 0;
      return;
    }
    if (lastScrolledVerseRef.current !== currentVerseIndex) {
      lastScrolledVerseRef.current = currentVerseIndex;
      verseElementsRef.current[currentVerseIndex]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [currentIndex, page, words]);

  useEffect(() => {
    lastScrolledVerseRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRevealedIndices(new Set());
    correctCountRef.current = 0;
    setAlertCount(0);
    setAccuracy(null);
    setErrorIndex(null);
    setHesitationIndex(null);
    setErrorMessage(null);
    return () => stopRecording();
  }, [page, stopRecording]);

  const skipCurrentWord = () => {
    setErrorIndex(currentIndexRef.current);
    advanceWord(false);
  };

  const currentWord = words[currentIndex];
  const shouldShowCorrection =
    Boolean(currentWord) && (errorIndex === currentIndex || hesitationIndex === currentIndex);

  return (
    <div
      role="dialog"
      aria-label="التسميع بالصوت"
      className="fixed inset-x-2 top-12 bottom-[68px] z-[70] flex flex-col overflow-hidden rounded-2xl border border-[#B89348]/70 bg-[#FFFCF5]/[0.98] shadow-2xl dark:bg-[#102820]/[0.98]"
      onClick={(event) => event.stopPropagation()}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 bg-[#0E3B2E] px-3 py-2 text-[#F7F2E7]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#DFCFA9]">
            <Mic className="h-4 w-4" />
            <span>التسميع بالصوت</span>
          </div>
          <div className="text-[10px] text-white/75">
            صفحة {toArabicDigits(page)} · من آية {toArabicDigits(verses[safeStartIndex]?.ayahNumber || 1)} إلى{' '}
            {toArabicDigits(verses[safeEndIndex]?.ayahNumber || 1)}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {isRecording && (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-red-100 px-3 text-[11px] font-bold text-red-800"
            >
              <MicOff className="h-3.5 w-3.5" />
              إيقاف
            </button>
          )}
          <button
            type="button"
            aria-label="إغلاق التسميع بالصوت"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#DFCFA9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {!isRecording && accuracy === null && verses.length > 0 && (
        <section className="shrink-0 border-b border-[#B89348]/30 bg-[#F7F2E7] px-3 py-2 dark:bg-[#102820]" dir="rtl">
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <label className="min-w-0 text-[10px] font-semibold text-[#5C6B63] dark:text-[#C8D3CD]">
              من آية
              <select
                value={verses[safeStartIndex]?.key || ''}
                onChange={(event) => {
                  setRangeStartKey(event.target.value);
                  const nextStart = verses.findIndex((verse) => verse.key === event.target.value);
                  if (nextStart > safeEndIndex) setRangeEndKey(event.target.value);
                }}
                className="mt-1 block h-9 w-full rounded-lg border border-[#B89348]/35 bg-white px-2 text-xs font-bold text-[#0E3B2E] dark:bg-[#091914] dark:text-[#F7F2E7]"
              >
                {verses.map((verse) => (
                  <option key={`from-${verse.key}`} value={verse.key}>
                    {verse.surahName} · {toArabicDigits(verse.ayahNumber)}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-[10px] font-semibold text-[#5C6B63] dark:text-[#C8D3CD]">
              إلى آية
              <select
                value={verses[safeEndIndex]?.key || ''}
                onChange={(event) => setRangeEndKey(event.target.value)}
                className="mt-1 block h-9 w-full rounded-lg border border-[#B89348]/35 bg-white px-2 text-xs font-bold text-[#0E3B2E] dark:bg-[#091914] dark:text-[#F7F2E7]"
              >
                {verses.slice(safeStartIndex).map((verse) => (
                  <option key={`to-${verse.key}`} value={verse.key}>
                    {verse.surahName} · {toArabicDigits(verse.ayahNumber)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#B89348] px-3 text-[11px] font-bold text-[#08271E]"
            >
              <Mic className="h-3.5 w-3.5" />
              ابدأ
            </button>
          </div>
        </section>
      )}

      {errorMessage && (
        <div role="status" className="shrink-0 bg-amber-50 px-3 py-2 text-center text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {errorMessage}
        </div>
      )}

      {accuracy !== null && (
        <div className="shrink-0 border-b border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <Check className="mr-1 inline h-4 w-4" />
          نسبة الإتقان: {toArabicDigits(accuracy)}٪ · عدد التنبيهات: {toArabicDigits(alertCount)}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3" dir="rtl">
        {sessionVerses.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#5C6B63] dark:text-[#C8D3CD]">
            جاري تحميل نص الصفحة...
          </p>
        ) : (
          sessionVerses.map((verse) => (
            <article
              key={verse.key}
              ref={(element) => {
                verseElementsRef.current[verse.verseIndex] = element;
              }}
              className="mb-5 scroll-mt-8 text-center"
            >
              <div className="mb-1 text-[10px] font-semibold text-[#93702C] dark:text-[#DFCFA9]">
                {verse.surahName} · آية {toArabicDigits(verse.ayahNumber)}
              </div>
              <p className="font-quran text-[1.55rem] leading-[2.35] text-[#0E3B2E] dark:text-[#F7F2E7]">
                {verse.words.map((word) => (
                  <React.Fragment key={word.index}>
                    <RecitationWord
                      text={word.text}
                      isRevealed={revealedIndices.has(word.index)}
                      isCurrent={word.index === currentIndex}
                      hasError={
                        word.index === errorIndex || word.index === hesitationIndex
                      }
                    />{' '}
                  </React.Fragment>
                ))}
              </p>
            </article>
          ))
        )}
      </div>

      {shouldShowCorrection && currentWord && (
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-950 shadow-lg dark:border-amber-700 dark:bg-[#3b2b12] dark:text-amber-100">
          <span>الكلمة: <span className="font-quran text-sm">{currentWord.text}</span></span>
          <button
            type="button"
            onClick={skipCurrentWord}
            className="rounded-full bg-amber-700 px-2.5 py-1 text-white"
          >
            تخطي الكلمة
          </button>
        </div>
      )}
    </div>
  );
};
