/**
 * Platform adapters. On the web these use browser APIs; when packaged with Capacitor
 * (Android / iOS) the same functions can be backed by native plugins
 * (@capacitor/share, @capacitor/filesystem, @capacitor-community/text-to-speech).
 */

export async function shareOrDownload(filename: string, content: string, mime = 'application/json'): Promise<'shared' | 'downloaded'> {
  const file = typeof File !== 'undefined' ? new File([content], filename, { type: mime }) : null;
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (file && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

export async function shareLink(url: string, title: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ url, title });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

let voiceEnabled = true;
let lastSpoken = '';
let lastSpokenAt = 0;

export function setVoiceEnabled(on: boolean) {
  voiceEnabled = on;
  if (!on) window.speechSynthesis?.cancel();
}

export function speak(text: string, opts: { interrupt?: boolean; dedupeMs?: number } = {}) {
  if (!voiceEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;
  const now = Date.now();
  if (text === lastSpoken && now - lastSpokenAt < (opts.dedupeMs ?? 4000)) return;
  lastSpoken = text;
  lastSpokenAt = now;
  if (opts.interrupt) window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'tr-TR';
  u.rate = 1.05;
  const tr = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('tr'));
  if (tr) u.voice = tr;
  window.speechSynthesis.speak(u);
}

export function vibrate(ms: number | number[]) {
  navigator.vibrate?.(ms);
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Keeps the screen awake during an exercise session where supported. */
export async function keepAwake(): Promise<() => void> {
  try {
    const wl = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen');
    return () => void wl?.release();
  } catch {
    return () => {};
  }
}
