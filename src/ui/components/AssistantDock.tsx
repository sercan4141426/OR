/**
 * Conversational assistant dock: push-to-talk (🎤), optional hands-free listening, and a typed
 * question field (works without a microphone / for hearing-impaired patients). Answers are
 * ALWAYS shown as text and spoken when the voice output is active.
 *
 * Chain: listen -> speech-to-text -> intent -> grounded answer (doctor-approved programme +
 * live measurement) -> Turkish speech -> app action -> listen again.
 */
import { useEffect, useRef, useState } from 'react';
import { answer, type DialogAction, type DialogContext, type DialogReply } from '../../core/dialog/answers';
import { assistant } from '../../platform/assistant';
import { listenContinuous, listenOnce, voiceCommandsSupported, type ListenState } from '../../platform/voice';

export interface DialogLogEntry {
  heard: string;
  intent: string;
  reply: string;
  via: 'voice' | 'text';
  /** ms from final speech result (or submit) to the answer being ready */
  answerMs: number;
  /** ms from final speech result to audio start, when measured */
  speechStartMs?: number;
}

declare global {
  interface Window {
    __orthorehabDialog?: DialogLogEntry[];
  }
}

interface Props {
  context: () => DialogContext;
  onAction?: (a: DialogAction, reply: DialogReply) => void;
  /** Overlay style for the camera screen (compact, bottom-left). */
  overlay?: boolean;
  /** Inside another card (no own card frame). */
  embedded?: boolean;
}

const LISTEN_TEXT: Record<string, string> = {
  listening: 'Dinliyorum',
  paused: 'Konuşuyor',
  denied: 'Mikrofon izni yok',
  unsupported: 'Bu tarayıcıda sesli soru yok – yazarak sorun',
  error: 'Mikrofon hatası',
  off: '',
};

export function AssistantDock({ context, onAction, overlay, embedded }: Props) {
  const [open, setOpen] = useState(!overlay);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [partial, setPartial] = useState('');
  const [busy, setBusy] = useState<'idle' | 'listening' | 'thinking'>('idle');
  const [handsFree, setHandsFree] = useState(false);
  const [listenState, setListenState] = useState<ListenState>('off');
  const [last, setLast] = useState<{ q: string; a: string; urgent: boolean; emergency?: boolean } | null>(null);
  const [err, setErr] = useState('');
  const cancelRef = useRef<() => void>(() => {});
  const ctxRef = useRef(context);
  ctxRef.current = context;
  const actRef = useRef(onAction);
  actRef.current = onAction;
  const supported = voiceCommandsSupported();

  const handle = (heard: string, at: number, via: 'voice' | 'text') => {
    const t0 = performance.now() - (Date.now() - at);
    const reply = answer(heard, ctxRef.current());
    const answerMs = Math.round(performance.now() - t0);
    const urgent = reply.action === 'safety_stop' || reply.action === 'emergency';
    setLast({ q: heard, a: reply.text, urgent, emergency: reply.action === 'emergency' });
    const entry: DialogLogEntry = { heard, intent: reply.intent, reply: reply.text, via, answerMs };
    (window.__orthorehabDialog ??= []).push(entry);
    // act first (pause/stop must not wait for speech), then speak
    if (reply.action) actRef.current?.(reply.action, reply);
    if (reply.action !== 'mute' && assistant.active) {
      const sayAt = performance.now();
      assistant.say({ text: reply.text, priority: urgent ? 0 : 1, key: 'dialog' });
      const poll = () => {
        if (assistant.lastStartAt >= sayAt) entry.speechStartMs = Math.round(assistant.lastStartAt - t0);
        else if (performance.now() - sayAt < 4000) setTimeout(poll, 50);
      };
      poll();
    }
  };

  const ensureVoice = async () => {
    if (!assistant.active) {
      try {
        await assistant.activate();
      } catch {
        /* text answers still work */
      }
      assistant.hush();
    }
  };

  const ask = async () => {
    setErr('');
    if (!supported) {
      setTyping(true);
      setErr('Bu tarayıcı sesli soruyu desteklemiyor. Sorunuzu yazabilirsiniz.');
      return;
    }
    if (busy === 'listening') {
      cancelRef.current();
      return;
    }
    const activation = ensureVoice(); // inside the tap: unlocks speech output on iOS
    setOpen(true);
    await activation;
    setBusy('listening');
    setPartial('');
    const l = listenOnce(setPartial);
    cancelRef.current = l.cancel;
    const r = await l.promise;
    setBusy('idle');
    setPartial('');
    if ('error' in r) {
      if (r.error === 'not-allowed' || r.error === 'service-not-allowed') setErr('Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verin ya da yazarak sorun.');
      else if (r.error === 'no-speech') setErr('Sizi duyamadım. Tekrar 🎤 düğmesine basıp konuşun.');
      else if (r.error === 'network') setErr('Konuşma tanıma için internet gerekiyor. Yazarak sorabilirsiniz.');
      else if (r.error !== 'aborted') setErr('Konuşma anlaşılamadı. Yazarak sorabilirsiniz.');
      if (r.error !== 'aborted') setTyping(true);
      return;
    }
    handle(r.text, r.at, 'voice');
  };

  useEffect(() => {
    if (!handsFree) return;
    return listenContinuous((u) => handle(u.text, u.at, 'voice'), setListenState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handsFree]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    void ensureVoice();
    setText('');
    handle(q, Date.now(), 'text');
  };

  // auto-hide the last exchange on the camera screen so it never covers the patient for long
  useEffect(() => {
    if (!overlay || !last || last.urgent) return;
    const h = setTimeout(() => setLast(null), 9000);
    return () => clearTimeout(h);
  }, [last, overlay]);

  return (
    <div className={`adock ${overlay ? 'adock-overlay' : embedded ? 'adock-embedded' : 'card'}`} data-testid="assistant-dock">
      {!overlay && (
        <div className="adock-head">
          <b>Asistana sorun</b>
          <small className="muted">Örn. “Kaç tekrarım kaldı?”, “Dizimi kaç derece bükmeliyim?”</small>
        </div>
      )}
      {last && (
        <div className={`adock-bubble ${last.urgent ? 'urgent' : ''}`} data-testid="assistant-answer" aria-live="assertive">
          <div className="q">Siz: {last.q}</div>
          <div className="a">{last.a}</div>
          {last.emergency && <a className="adock-112" href="tel:112" data-testid="assistant-112">📞 112’yi ara</a>}
          {overlay && !last.urgent && <button className="x" aria-label="Kapat" onClick={() => setLast(null)}>×</button>}
        </div>
      )}
      {busy === 'listening' && <div className="adock-bubble" aria-live="polite">🎙️ {partial || 'Dinliyorum… sorunuzu söyleyin'}</div>}
      {err && <div className="adock-err" role="alert">{err}</div>}
      <div className="adock-row">
        <button className={`adock-mic ${busy === 'listening' ? 'on' : ''}`} onClick={ask} aria-label={busy === 'listening' ? 'Dinlemeyi durdur' : 'Sesli soru sor'} data-testid="assistant-mic">
          {busy === 'listening' ? '■' : '🎤'}
          {!overlay && <span>{busy === 'listening' ? 'Dinliyor' : 'Sor'}</span>}
        </button>
        {(open || !overlay) && (
          <button className="adock-key" onClick={() => setTyping((v) => !v)} aria-label="Yazarak sor" data-testid="assistant-type-toggle">
            ⌨️
          </button>
        )}
        {supported && !overlay && (
          <label className="adock-hf small">
            <input type="checkbox" checked={handsFree} onChange={(e) => { if (e.target.checked) void ensureVoice(); setHandsFree(e.target.checked); }} data-testid="assistant-handsfree" /> Eller serbest
            {handsFree && LISTEN_TEXT[listenState] && <span className="muted"> · {LISTEN_TEXT[listenState]}</span>}
          </label>
        )}
      </div>
      {typing && (
        <form className="adock-form" onSubmit={submit}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Sorunuzu yazın…" aria-label="Asistana yazılı soru" data-testid="assistant-input" autoFocus />
          <button className="primary" type="submit" data-testid="assistant-send">Sor</button>
        </form>
      )}
    </div>
  );
}
