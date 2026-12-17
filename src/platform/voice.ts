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

export type ListenState = 'listening' | 'off' | 'denied' | 'unsupported' | 'error';

/**
 * Listens continuously for Turkish commands. Ignores speech while the assistant itself talks.
 * Returns a stop function.
 */
export function listenForCommands(onCommand: (cmd: VoiceCommand, heard: string) => void, onState?: (s: ListenState) => void): () => void {
  const Ctor = recognitionCtor();
  if (!Ctor) {
    onState?.('unsupported');
    return () => {};
  }
  let active = true;
  let rec: InstanceType<RecognitionCtor> | null = null;
  const begin = () => {
    if (!active) return;
    try {
      rec = new Ctor();
      rec.lang = 'tr-TR';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const r = e.results[e.results.length - 1];
        const heard = r?.[0]?.transcript ?? '';
        if (!heard || isSpeaking()) return;
        const cmd = parseCommand(heard);
        if (cmd) onCommand(cmd, heard);
      };
      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          active = false;
          onState?.('denied');
        }
      };
      rec.onend = () => {
        if (active) setTimeout(begin, 300);
        else onState?.('off');
      };
      rec.start();
      onState?.('listening');
    } catch {
      onState?.('error');
    }
  };
  begin();
  return () => {
    active = false;
    try {
      rec?.stop();
    } catch {
      /* ignore */
    }
    onState?.('off');
  };
}
