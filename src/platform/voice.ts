/**
 * Turkish voice assistant: text-to-speech (speechSynthesis) and voice commands
 * (Web Speech API recognition where the browser supports it, e.g. Chrome on Android).
 * When packaged with Capacitor these can be backed by native TTS / speech plugins.
 */
import { assistant, type Priority } from './assistant';

export type VoiceCommand = 'start' | 'pause' | 'resume' | 'finish' | 'repeat' | 'next' | 'help';

const COMMANDS: [VoiceCommand, string[]][] = [
  ['finish', ['bitir', 'bitti', 'sonlandır', 'kapat']],
  ['resume', ['devam']],
  ['pause', ['dur', 'duraklat', 'bekle', 'mola']],
  ['repeat', ['tekrar anlat', 'tekrarla', 'anlat', 'açıkla']],
  ['next', ['sonraki', 'geç', 'atla']],
  ['help', ['yardım', 'komutlar']],
  ['start', ['başla', 'başlat', 'hadi']],
];

/** Maps a recognised Turkish phrase to a command (pure; unit tested). */
export function parseCommand(text: string): VoiceCommand | null {
  const t = ' ' + text.toLocaleLowerCase('tr').replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  for (const [cmd, words] of COMMANDS) {
    if (words.some((w) => t.includes(' ' + w))) return cmd;
  }
  return null;
}

export const COMMAND_HELP = 'Sesli komutlar: başla, dur, devam, bitir, tekrar anlat ve sonraki.';

let enabled = true;
let quietUntil = 0;
let lastSpoken = '';
let lastSpokenAt = 0;

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

export function setVoiceEnabled(on: boolean) {
  enabled = on;
  if (!on) synth()?.cancel();
}
export function voiceEnabled() {
  return enabled;
}

/** True while the assistant is talking (and shortly after), so recognition ignores its own voice. */
export function isSpeaking(): boolean {
  return assistant.isSpeaking || !!synth()?.speaking || Date.now() < quietUntil;
}

export function speak(text: string, opts: { interrupt?: boolean; dedupeMs?: number; clips?: string[]; priority?: Priority } = {}) {
  if (!enabled) return;
  const now = Date.now();
  if (text === lastSpoken && now - lastSpokenAt < (opts.dedupeMs ?? 4000)) return;
  lastSpoken = text;
  lastSpokenAt = now;
  quietUntil = now + 400 + text.length * 70;
  assistant.say({ text, clips: opts.clips, priority: opts.priority ?? (opts.interrupt ? 1 : 2) });
}

/** Speaks and resolves when (approximately) finished. */
export function speakAsync(text: string, interrupt = false): Promise<void> {
  if (!enabled || !assistant.active) return Promise.resolve();
  speak(text, { interrupt, dedupeMs: 0 });
  return new Promise((resolve) => {
    const start = Date.now();
    const poll = () => (!assistant.isSpeaking && Date.now() - start > 300) || Date.now() - start > 2500 + text.length * 110 ? resolve() : setTimeout(poll, 150);
    setTimeout(poll, 300);
  });
}

export function stopSpeaking() {
  synth()?.cancel();
}

/** True when the assistant was activated and verified (TTS or clips). */
export function assistantActive() {
  return assistant.active;
}

/** Reads several sentences one after another; returns a cancel function. */
export function narrate(lines: string[], onLine?: (i: number) => void): () => void {
  let cancelled = false;
  (async () => {
    stopSpeaking();
    for (let i = 0; i < lines.length && !cancelled; i++) {
      onLine?.(i);
      await speakAsync(lines[i]);
    }
    if (!cancelled) onLine?.(-1);
  })();
  return () => {
    cancelled = true;
    stopSpeaking();
    onLine?.(-1);
  };
}

type RecognitionCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>>; resultIndex: number }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
};

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function voiceCommandsSupported(): boolean {
  return recognitionCtor() !== null;
}


/** Word-overlap similarity (0..1) after Turkish folding; used to drop the assistant's own echo. */
export function similarity(a: string, b: string): number {
  const fold = (t: string) =>
    new Set(
      t
        .toLocaleLowerCase('tr')
        .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
        .replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 1),
    );
  const A = fold(a);
  const B = fold(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => B.has(w) && inter++);
  return inter / Math.min(A.size, B.size);
}

/** True when `heard` is (part of) something the assistant said in the last 12 s. */
export function isEcho(heard: string, now = Date.now()): boolean {
  return assistant.history.some((h) => now - h.t < 12000 && similarity(heard, h.text) >= 0.6);
}

export type ListenState = 'listening' | 'off' | 'denied' | 'unsupported' | 'error' | 'paused';

export interface Utterance {
  text: string;
  /** Date.now() when the final result arrived (start of the answer latency budget). */
  at: number;
}

/**
 * Continuous Turkish listening, HALF-DUPLEX: the recogniser is stopped while the assistant speaks
 * and restarted shortly after, and anything resembling the assistant's own recent sentences is
 * dropped, so it never answers itself. Returns a stop function.
 */
export function listenContinuous(onUtterance: (u: Utterance) => void, onState?: (s: ListenState) => void): () => void {
  const Ctor = recognitionCtor();
  if (!Ctor) {
    onState?.('unsupported');
    return () => {};
  }
  let active = true;
  let running = false;
  let rec: InstanceType<RecognitionCtor> | null = null;
  let timer = 0;
  const begin = () => {
    if (!active || running) return;
    if (isSpeaking()) {
      onState?.('paused');
      timer = window.setTimeout(begin, 250);
      return;
    }
    try {
      rec = new Ctor();
      rec.lang = 'tr-TR';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const r = e.results[e.results.length - 1];
        const heard = (r?.[0]?.transcript ?? '').trim();
        if (!heard || isSpeaking() || isEcho(heard)) return;
        onUtterance({ text: heard, at: Date.now() });
      };
      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          active = false;
          onState?.('denied');
        }
      };
      rec.onend = () => {
        running = false;
        if (active) timer = window.setTimeout(begin, 250);
        else onState?.('off');
      };
      rec.start();
      running = true;
      onState?.('listening');
    } catch {
      onState?.('error');
    }
  };
  // stop the recogniser as soon as the assistant starts talking (half-duplex)
  const watch = window.setInterval(() => {
    if (running && isSpeaking()) {
      try {
        rec?.stop();
      } catch {
        /* ignore */
      }
    }
  }, 150);
  begin();
  return () => {
    active = false;
    clearTimeout(timer);
    clearInterval(watch);
    try {
      rec?.stop();
    } catch {
      /* ignore */
    }
    onState?.('off');
  };
}

/**
 * Push-to-talk: one utterance. Interrupts the assistant (barge-in), shows interim text via
 * onPartial, resolves with the final text (or an error code). Must be started from a tap.
 */
export function listenOnce(onPartial?: (t: string) => void, timeoutMs = 9000): { promise: Promise<{ text: string; at: number } | { error: string }>; cancel: () => void } {
  const Ctor = recognitionCtor();
  if (!Ctor) return { promise: Promise.resolve({ error: 'unsupported' }), cancel: () => {} };
  assistant.hush();
  stopSpeaking();
  let rec: InstanceType<RecognitionCtor> | null = null;
  let settle: (v: { text: string; at: number } | { error: string }) => void = () => {};
  const promise = new Promise<{ text: string; at: number } | { error: string }>((resolve) => {
    let done = false;
    let best = '';
    settle = (v) => {
      if (done) return;
      done = true;
      clearTimeout(to);
      try {
        rec?.stop();
      } catch {
        /* ignore */
      }
      resolve(v);
    };
    const to = window.setTimeout(() => settle(best ? { text: best, at: Date.now() } : { error: 'no-speech' }), timeoutMs);
    try {
      rec = new Ctor();
      rec.lang = 'tr-TR';
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (e) => {
        let text = '';
        let final = false;
        for (let i = 0; i < e.results.length; i++) {
          text += e.results[i][0]?.transcript ?? '';
          if ((e.results[i] as unknown as { isFinal?: boolean }).isFinal) final = true;
        }
        best = text.trim();
        onPartial?.(best);
        if (final && best) settle({ text: best, at: Date.now() });
      };
      rec.onerror = (e) => settle({ error: e.error });
      rec.onend = () => settle(best ? { text: best, at: Date.now() } : { error: 'no-speech' });
      rec.start();
    } catch (err) {
      settle({ error: (err as Error).message || 'error' });
    }
  });
  return { promise, cancel: () => settle({ error: 'aborted' }) };
}

/** Command-only listening (older screens): built on the half-duplex listener. */
export function listenForCommands(onCommand: (cmd: VoiceCommand, heard: string) => void, onState?: (s: ListenState) => void): () => void {
  return listenContinuous((u) => {
    const cmd = parseCommand(u.text);
    if (cmd) onCommand(cmd, u.text);
  }, onState);
}
