/**
 * Voice assistant service (v3).
 *
 * Why the previous assistant was silent (root causes):
 *  1. iOS Safari (and some Android browsers) only allow speechSynthesis after it was used once inside
 *     a user gesture. v2 spoke for the first time after several awaits (camera + model load) - outside
 *     the gesture - so iOS dropped every message.
 *  2. Chrome drops an utterance queued immediately after speechSynthesis.cancel(); v2 cancelled on
 *     almost every message (interrupt), so many messages vanished.
 *  3. getVoices() is empty until 'voiceschanged'; no Turkish voice was selected on first use and on
 *     devices without a Turkish voice nothing intelligible was spoken.
 *  4. Chrome stops long utterances after ~15 s unless paused/resumed.
 *  5. Nothing verified that audio actually played; the UI showed "Sesli asistan" as on anyway.
 *
 * v3: explicit activation inside a tap with a Turkish test sentence; 'onstart' confirms TTS works;
 * otherwise pre-generated original Turkish clips (public/voice) are played through an audio element
 * unlocked in the same tap. One message at a time, priority queue, volume control, on/off switch.
 */
import { CLIP_TEXTS } from './voiceClips.js';

export type AssistantState = 'off' | 'activating' | 'tts' | 'clips' | 'failed';
export type Priority = 0 | 1 | 2 | 3; // 0 = safety (highest) ... 3 = info

export interface Utter {
  text: string;
  /** Clip ids for the fallback player (pre-generated phrases). */
  clips?: string[];
  priority?: Priority;
  key?: string;
}

type Listener = () => void;

const LS = 'orthorehab.voice';

class Assistant {
  state: AssistantState = 'off';
  volume = 1;
  enabled = false;
  lastError = '';
  voiceName = '';
  private listeners = new Set<Listener>();
  private queue: (Utter & { t: number })[] = [];
  private speaking: (Utter & { t: number }) | null = null;
  private audio: HTMLAudioElement | null = null;
  private keepAlive = 0;
  private trVoice: SpeechSynthesisVoice | null = null;
  private clipBase = '';
  /** Last spoken messages (for the in-app history and automated tests). */
  history: { text: string; priority: number; t: number }[] = [];
  /** performance.now() of the last say() and of the moment audio actually started (latency metric). */
  lastSayAt = 0;
  lastStartAt = 0;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(LS) ?? '{}');
      if (typeof s.volume === 'number') this.volume = s.volume;
    } catch {
      /* ignore */
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const pick = () => {
        const vs = window.speechSynthesis.getVoices();
        this.trVoice = vs.find((v) => v.lang?.toLowerCase().startsWith('tr') && v.localService) ?? vs.find((v) => v.lang?.toLowerCase().startsWith('tr')) ?? null;
      };
      pick();
      window.speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
    if (typeof document !== 'undefined') this.clipBase = new URL('voice/', document.baseURI).href;
    if (typeof window !== 'undefined') (window as unknown as { __orthorehabVoice: unknown }).__orthorehabVoice = this.history;
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  private emit() {
    this.listeners.forEach((l) => l());
  }

  get active() {
    return this.enabled && (this.state === 'tts' || this.state === 'clips');
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.audio) this.audio.volume = this.volume;
    try {
      localStorage.setItem(LS, JSON.stringify({ volume: this.volume }));
    } catch {
      /* ignore */
    }
    this.emit();
  }

  /**
   * MUST be called synchronously from a click/tap handler. Plays the Turkish test sentence and
   * resolves with the working mode.
   */
  activate(): Promise<AssistantState> {
    this.enabled = true;
    this.state = 'activating';
    this.emit();
    // unlock an audio element inside the gesture (needed for the clip fallback on iOS)
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.volume = this.volume;
    this.audio.src = this.clipBase + 'test.mp3';
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    return new Promise((resolve) => {
      let settled = false;
      const done = (s: AssistantState, err = '') => {
        if (settled) return;
        settled = true;
        this.state = s;
        this.lastError = err;
        this.emit();
        resolve(s);
      };
      const fallback = (why: string) => {
        if (settled) return;
        synth?.cancel();
        const a = this.audio!;
        a.currentTime = 0;
        a.play().then(
          () => {
            this.voiceName = 'Kayıtlı Türkçe ses dosyaları';
            done('clips', why);
          },
          (e) => done('failed', `${why}; ses dosyası da çalınamadı (${(e as Error).message})`),
        );
      };
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return fallback('Tarayıcıda konuşma sentezi yok');
      if (!this.trVoice && synth.getVoices().length > 0) return fallback('Cihazda Türkçe ses yok');
      const u = this.utterance(CLIP_TEXTS.test);
      u.onstart = () => {
        this.voiceName = this.trVoice?.name ?? 'Varsayılan Türkçe ses';
        done('tts');
      };
      u.onerror = (e) => fallback(`Konuşma sentezi hatası: ${(e as SpeechSynthesisErrorEvent).error ?? 'bilinmiyor'}`);
      synth.cancel();
      synth.speak(u); // synchronous inside the gesture: unlocks speech on iOS
      // audio element: tiny muted play inside the gesture so it can be used later
      const a = this.audio!;
      a.muted = true;
      void a
        .play()
        .then(() => {
          a.pause();
          a.muted = false;
        })
        .catch(() => {
          a.muted = false;
        });
      setTimeout(() => fallback('Türkçe konuşma başlamadı'), 2500);
    });
  }

  disable() {
    this.enabled = false;
    this.state = 'off';
    this.queue = [];
    this.speaking = null;
    window.speechSynthesis?.cancel();
    this.audio?.pause();
    clearInterval(this.keepAlive);
    this.emit();
  }

  private utterance(text: string) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'tr-TR';
    u.rate = 0.95;
    u.volume = this.volume;
    if (this.trVoice) u.voice = this.trVoice;
    return u;
  }

  /** Queue a message. Higher priority (lower number) interrupts lower priority speech. */
  say(m: Utter) {
    if (!this.active) return;
    if (this.muted && (m.priority ?? 2) > 0) return;
    this.lastSayAt = performance.now();
    this.history.push({ text: m.text, priority: m.priority ?? 2, t: Date.now() });
    if (this.history.length > 50) this.history.splice(0, this.history.length - 50);
    const item = { ...m, priority: m.priority ?? 2, t: Date.now() };
    if (item.key) this.queue = this.queue.filter((q) => q.key !== item.key);
    // drop stale low-priority items; keep the queue short
    this.queue = this.queue.filter((q) => Date.now() - q.t < 6000).slice(-3);
    if (this.speaking && item.priority < (this.speaking.priority ?? 2)) {
      this.queue.unshift(item);
      this.stopCurrent();
      return;
    }
    this.queue.push(item);
    this.queue.sort((a, b) => (a.priority ?? 2) - (b.priority ?? 2));
    if (!this.speaking) this.next();
  }

  /** Spoken output muted by the patient (safety messages, priority 0, are still spoken). */
  muted = false;
  mute(on: boolean) {
    this.muted = on;
    if (on) this.hush();
    this.emit();
  }

  /** Stop talking now and drop the queue (barge-in when the patient starts to speak). */
  hush() {
    this.queue = [];
    if (this.speaking) {
      if (this.state === 'tts') window.speechSynthesis?.cancel();
      else this.audio?.pause();
      this.speaking = null;
    }
  }

  get isSpeaking() {
    return this.speaking !== null;
  }

  private stopCurrent() {
    if (this.state === 'tts') window.speechSynthesis.cancel();
    else this.audio?.pause();
    this.speaking = null;
    // Chrome drops an utterance spoken right after cancel(): wait a moment
    setTimeout(() => this.next(), 120);
  }

  private next() {
    if (this.speaking || !this.queue.length || !this.active) return;
    const m = this.queue.shift()!;
    this.speaking = m;
    const finish = () => {
      if (this.speaking === m) this.speaking = null;
      clearInterval(this.keepAlive);
      setTimeout(() => this.next(), 60);
    };
    if (this.state === 'tts') {
      const u = this.utterance(m.text);
      u.onend = finish;
      u.onerror = finish;
      u.onstart = () => {
        this.lastStartAt = performance.now();
      };
      window.speechSynthesis.speak(u);
      // Chrome stops long speech after ~15 s: keep the engine alive
      clearInterval(this.keepAlive);
      this.keepAlive = window.setInterval(() => {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 10000);
      setTimeout(finish, 2500 + m.text.length * 110); // safety net if onend never fires
    } else {
      const clips = m.clips?.filter((c) => c in CLIP_TEXTS) ?? [];
      if (!clips.length || !this.audio) return finish();
      let i = 0;
      const a = this.audio;
      a.volume = this.volume;
      const playNext = () => {
        if (this.speaking !== m) return;
        if (i >= clips.length) return finish();
        a.src = this.clipBase + clips[i++] + '.mp3';
        a.onended = playNext;
        a.onerror = playNext;
        void a
          .play()
          .then(() => {
            if (i === 1) this.lastStartAt = performance.now();
          })
          .catch(finish);
      };
      playNext();
    }
  }
}

export const assistant = new Assistant();

/** Fallback clip ids for a number (counts 1-30, angles 35-180 rounded to 5). */
export function numClip(n: number): string[] {
  const r = Math.round(n);
  if (r >= 1 && r <= 30) return [`n${r}`];
  const f = Math.round(r / 5) * 5;
  if (f >= 35 && f <= 180) return [`n${f}`];
  return [];
}
