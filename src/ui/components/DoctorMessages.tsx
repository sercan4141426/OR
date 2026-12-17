import { useState } from 'react';
import type { Patient } from '../../data/models';
import { doctorMessage, MESSAGE_TEMPLATES } from '../../data/programs';
import { store } from '../appStore';
import { fmtDate } from '../format';

export function DoctorMessages({ patient, doctorId }: { patient: Patient; doctorId: string }) {
  const [text, setText] = useState('');
  const msgs = store.listMessages(patient.id, 'patient');
  const notes = store.listSessions(patient.id).filter((s) => s.patientNote).slice(0, 10);
  return (
    <div className="stack">
      <div className="card">
        <h2>Hastaya mesaj gönder</h2>
        <div className="chips" style={{ marginBottom: 8 }}>
          {MESSAGE_TEMPLATES.map((t) => <button key={t} className="chip" onClick={() => setText(t)}>{t}</button>)}
        </div>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Kişisel mesajınız…" data-testid="message-text" />
        <button className="primary" style={{ marginTop: 8 }} disabled={!text.trim()} onClick={() => { doctorMessage(store, patient.id, doctorId, text); setText(''); }} data-testid="send-message">Gönder</button>
        <p className="small muted">Hasta, sizin mesajlarınızı “Doktorunuzdan” etiketiyle; uygulamanın otomatik bildirimlerini ayrı olarak görür.</p>
      </div>
      <div className="card">
        <h3>Gönderilenler ve bildirimler</h3>
        {msgs.length === 0 && <p className="muted small">Henüz mesaj yok.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`msg-item ${m.from}`}>
            <div className="meta"><span>{m.from === 'doctor' ? '🩺 Sizin mesajınız' : '🔔 Otomatik bildirim'}{m.read ? ' · okundu' : ''}</span><span>{fmtDate(m.createdAt)}</span></div>
            <div>{m.text}</div>
          </div>
        ))}
        {notes.length > 0 && <h3>Hastanın seans notları</h3>}
        {notes.map((s) => (
          <div key={s.id} className="msg-item system"><div className="meta"><span>🧑 Hastadan</span><span>{fmtDate(s.startedAt)}</span></div><div>{s.patientNote}</div></div>
        ))}
      </div>
    </div>
  );
}
