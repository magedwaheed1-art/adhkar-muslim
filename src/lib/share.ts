/**
 * Universal Arabic sharing helper (#10):
 * Uses native Web Share API when available (Android/iOS share sheet incl. WhatsApp),
 * otherwise falls back to copying text and offering WhatsApp link.
 */
export async function shareIslamicText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  const payload = `${text}\n\n— تطبيق أذكار للمسلم (ماجد)`;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: payload });
      return 'shared';
    } catch (err) {
      // User dismissed share sheet; do not force fallback alert
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }
  try {
    await navigator.clipboard.writeText(payload);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function buildWhatsAppShareUrl(text: string): string {
  const payload = `${text}\n\n— تطبيق أذكار للمسلم (ماجد)`;
  return `https://wa.me/?text=${encodeURIComponent(payload)}`;
}
