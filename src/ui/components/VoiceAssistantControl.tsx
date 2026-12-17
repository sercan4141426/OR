import { useSyncExternalStore } from 'react';
import { assistant } from '../../platform/assistant';

export function useAssistant() {
  useSyncExternalStore(
    (cb) => assistant.subscribe(cb),
    () => `${assistant.state}|${assistant.volume}|${assistant.enabled}`,
  );
  return assistant;
}

/** Activation button (must be tapped once), verified status, volume and on/off switch. */
export function VoiceAssistantControl({ compact = false }: { compact?: boolean }) {
  const a = useAssistant();
  const label =
    a.state === 'tts' ? `Sesli asistan çalışıyor (${a.voiceName})` :
    a.state === 'clips' ? 'Sesli asistan çalışıyor (kayıtlı Türkçe ses dosyaları)' :
    a.state === 'activating' ? 'Test ediliyor…' :
    a.state === 'failed' ? `Ses çalınamadı: ${a.lastError}` : 'Sesli asistan kapalı';
  return (
    <div className={`va ${compact ? 'compact' : ''}`} data-testid="voice-control">
      <div className="row" style={{ gap: 8 }}>
        {!a.active ? (
          <button className="primary" onClick={() => void a.activate()} data-testid="voice-activate" disabled={a.state === 'activating'}>
            🔊 Sesli Asistanı Etkinleştir
          </button>
        ) : (
          <button onClick={() => a.disable()} data-testid="voice-off">🔇 Kapat</button>
        )}
        <span className={`badge ${a.active ? 'good' : a.state === 'failed' ? 'bad' : ''}`} data-testid="voice-state" data-state={a.state}>
          {a.active ? '✓ ' : ''}{label}
        </span>
      </div>
      {a.active && (
        <label className="row small" style={{ color: 'var(--text)', marginTop: 6 }}>
          Ses seviyesi
          <input type="range" min={0} max={1} step={0.1} value={a.volume} onChange={(e) => a.setVolume(Number(e.target.value))} style={{ width: 140, minHeight: 24 }} aria-label="Ses seviyesi" />
        </label>
      )}
      {a.state === 'failed' && <p className="small error">Telefonun sessiz modda olmadığından ve medya sesinin açık olduğundan emin olun, sonra tekrar deneyin.</p>}
    </div>
  );
}
