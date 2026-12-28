/**
 * Clear Arabic voice synthesizer for Salawat reminder (#13):
 * "اللهم صل وسلم على نبينا محمد"
 */
export const SALAWAT_PHRASE = 'اللهم صل وسلم على نبينا محمد';

export const SHORT_REMINDER_ADHKAR: string[] = [
  'سبحان الله',
  'الحمد لله',
  'الله أكبر',
  'أستغفر الله العظيم وأتوب إليه',
  'لا إله إلا الله وحده لا شريك له',
  'اللهم صل وسلم على نبينا محمد',
  'سبحان الله وبحمده، سبحان الله العظيم',
  'لا حول ولا قوة إلا بالله',
  'يا حي يا قيوم برحمتك أستغيث',
  'رب اغفر لي وتب علي إنك أنت التواب الرحيم',
];

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakSalawat(volume = 0.85, text = SALAWAT_PHRASE): boolean {
  if (!isSpeechSupported()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.92;
    utterance.pitch = 1;
    utterance.volume = Math.max(0, Math.min(1, volume));

    const voices = window.speechSynthesis.getVoices();
    const arabicVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-eg')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arabicVoice) {
      utterance.voice = arabicVoice;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export const ADHAN_TAKBEER_PHRASE = 'الله أكبر';

export function speakAdhanTakbeer(volume = 0.95): boolean {
  if (!isSpeechSupported()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(ADHAN_TAKBEER_PHRASE);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.78;
    utterance.pitch = 0.95;
    utterance.volume = Math.max(0, Math.min(1, volume));

    const voices = window.speechSynthesis.getVoices();
    const arabicVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-eg')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arabicVoice) {
      utterance.voice = arabicVoice;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function isInsideQuietHours(startHHMM: string, endHHMM: string, now = new Date()): boolean {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const curMin = now.getHours() * 60 + now.getMinutes();
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Spans midnight (e.g., 22:00 -> 06:00)
  return curMin >= startMin || curMin < endMin;
}
