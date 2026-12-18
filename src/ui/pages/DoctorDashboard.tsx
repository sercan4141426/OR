import { useRef, useState } from 'react';
import { currentDoctorId, store, useStoreData } from '../appStore';
import { go } from '../router';
import { adherence } from '../../data/analytics';
import { parseImport } from '../../data/transfer';
import { shareOrDownload } from '../../platform';
import { fmtDate, pct, sideLabel } from '../format';
import { getDoctor } from '../../data/doctors';
import { DoctorAvatar } from '../components/DoctorAvatar';
import { activeProgram, calendarWeek, effectiveWeek, patientsOf, setPatientDecision, latestProgram } from '../../data/programs';
import { PROGRAM_STATUS_LABELS, SURGERY_LABELS } from '../../data/models';
import { logoutDoctor } from './DoctorGate';

export function DoctorDashboard() {
  useStoreData();
  const doctorId = currentDoctorId()!;
  const doctor = getDoctor(doctorId)!;
  const [tab, setTab] = useState<'patients' | 'requests' | 'inbox'>('patients');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const approved = patientsOf(store, doctorId, 'approved').filter((p) => p.name.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
  const pending = patientsOf(store, doctorId, 'pending');
  if (!doctor) return null; // logged out (the gate shows the login screen on the next render)
  const inbox = store.listDoctorInbox(doctorId);
  const unread = inbox.filter((m) => !m.read).length;
  // symptom alerts raised by the assistant's safety flow, newest first, until acknowledged
  const alerts = inbox.filter((m) => m.alert && !m.read);

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    let n = 0;
    try {
      for (const f of [...(e.target.files ?? [])]) {
        const data = parseImport(await f.text());
        // results may only be imported into this doctor's own patients
        const own = new Set(patientsOf(store, doctorId).map((p) => p.id));
        const sessions = (data.sessions ?? []).filter((s) => own.has(s.patientId));
        n += store.merge({ sessions }).sessions;
      }
      setMsg(`İçe aktarıldı: ${n} yeni seans.`);
    } catch (err) {
      setMsg('İçe aktarma hatası: ' + (err as Error).message);
    }
    e.target.value = '';
  };

  return (
    <div className="stack">
      <div className="card row" style={{ alignItems: 'center' }}>
        <DoctorAvatar d={doctor} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0 }} data-testid="doctor-name">{doctor.name}</h1>
          <div className="small muted">{doctor.specialty} · {doctor.focus}</div>
        </div>
        <button className="ghost" onClick={() => { logoutDoctor(); go(''); }} data-testid="logout">Çıkış</button>
      </div>
      {alerts.length > 0 && (
        <div className="card alert-card" role="alert" data-testid="doctor-alerts">
          <h2 style={{ marginTop: 0 }}>⚠️ Hasta bildirdiği belirtiler ({alerts.length})</h2>
          {alerts.map((m) => (
            <div key={m.id} className={`alert-item ${m.alert}`}>
              <div className="meta"><a href={`#/doctor/patient/${m.patientId}`}>{store.getPatient(m.patientId)?.name ?? 'Hasta'}</a><span>{fmtDate(m.createdAt)}</span></div>
              <div>{m.text}</div>
              <button className="ghost small" onClick={() => store.markRead([m.id])} data-testid="ack-alert">Gördüm</button>
            </div>
          ))}
        </div>
      )}
      <div className="tabs">
        <button className={tab === 'patients' ? 'active' : ''} onClick={() => setTab('patients')}>Hastalarım ({patientsOf(store, doctorId, 'approved').length})</button>
        <button className={tab === 'requests' ? 'active' : ''} onClick={() => setTab('requests')} data-testid="tab-requests">Talepler{pending.length > 0 && <span className="count">{pending.length}</span>}</button>
        <button className={tab === 'inbox' ? 'active' : ''} onClick={() => { setTab('inbox'); store.markRead(inbox.filter((m) => !m.read).map((m) => m.id)); }}>Bildirimler{unread > 0 && <span className="count">{unread}</span>}</button>
      </div>

      {tab === 'requests' && (
        <div className="card">
          <h2>Yeni hasta talepleri</h2>
          {pending.length === 0 && <p className="muted">Bekleyen talep yok.</p>}
          <ul className="list">
            {pending.map((p) => (
              <li key={p.id} data-testid="request-row">
                <strong>{p.name}</strong>
                <div className="small muted">{p.age ? `${p.age} yaş · ` : ''}{p.surgeryType ? SURGERY_LABELS[p.surgeryType] : p.diagnosis} · {sideLabel(p.affectedSide)} · ameliyat {p.surgeryDate ? fmtDate(p.surgeryDate, false) : '–'} ({calendarWeek(p.surgeryDate)}. hafta)</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <button className="primary" onClick={() => setPatientDecision(store, p.id, 'approved')} data-testid="approve-patient">Onayla</button>
                  <button className="danger" onClick={() => setPatientDecision(store, p.id, 'rejected')} data-testid="reject-patient">Reddet</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'patients' && (
        <div className="card">
          <input placeholder="Hasta ara…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hasta ara" />
          <ul className="list" style={{ marginTop: 8 }}>
            {approved.length === 0 && <li className="muted">Onaylı hastanız yok. Talepler sekmesini kontrol edin.</li>}
            {approved.map((p) => {
              const sessions = store.listSessions(p.id);
              const adh = adherence(sessions, store.listAssignments(p.id));
              const prog = activeProgram(store, p.id);
              const latest = latestProgram(store, p.id);
              const wk = prog ? effectiveWeek(prog, p.surgeryDate) : null;
              const last = sessions[0];
              const pAlerts = alerts.filter((m) => m.patientId === p.id).length;
              return (
                <li key={p.id}>
                  <a href={`#/doctor/patient/${p.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }} data-testid="patient-row">
                    <div className="row between">
                      <strong>{p.name}{pAlerts > 0 && <span className="badge bad" style={{ marginLeft: 6 }} data-testid="patient-alert-badge">⚠️ {pAlerts}</span>}</strong>
                      <span className={`badge ${adh === null ? '' : adh < 0.5 ? 'bad' : 'good'}`}>Uyum {pct(adh)}</span>
                    </div>
                    <div className="muted small">{p.surgeryType ? SURGERY_LABELS[p.surgeryType] : p.diagnosis} · {sideLabel(p.affectedSide)} · {calendarWeek(p.surgeryDate)}. hafta</div>
                    <div className="small">
                      Program: {latest ? `${PROGRAM_STATUS_LABELS[latest.status]} (v${latest.version})` : 'yok'}
                      {wk ? ` · aktif hafta ${wk.plan.week}${wk.waitingApproval ? ' · ⏳ geçiş onayı bekliyor' : ''}` : ''} · son seans {last ? fmtDate(last.startedAt) : '—'}
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === 'inbox' && (
        <div className="card">
          <h2>Bildirimler</h2>
          {inbox.length === 0 && <p className="muted">Bildirim yok.</p>}
          {inbox.map((m) => (
            <div key={m.id} className={`msg-item system ${m.read ? '' : 'unread'}`}>
              <div className="meta"><span>{m.alert ? '⚠️ Belirti bildirimi' : 'Sistem bildirimi'}</span><span>{fmtDate(m.createdAt)}</span></div>
              <div>{m.text}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h2>Veri aktarımı</h2>
        <p className="muted small">Hastaların başka cihazdan gönderdiği sonuç dosyalarını içe aktarın (yalnızca kendi hastalarınız). Veriler bu cihazda saklanır.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" multiple hidden onChange={onImport} data-testid="import-file" />
        <div className="row">
          <button onClick={() => fileRef.current?.click()}>📥 Sonuç dosyası içe aktar</button>
          <button
            onClick={() => {
              const snap = store.snapshot();
              const own = new Set(patientsOf(store, doctorId).map((p) => p.id));
              const pick = <T extends { patientId: string }>(xs: T[] | undefined) => (xs ?? []).filter((x) => own.has(x.patientId));
              void shareOrDownload(
                `orthorehab-yedek-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ version: 1, patients: snap.patients.filter((p) => own.has(p.id)), assignments: pick(snap.assignments), sessions: pick(snap.sessions), programs: pick(snap.programs), messages: pick(snap.messages), settings: {} }),
              );
            }}
          >
            💾 Hastalarımı yedekle
          </button>
        </div>
        {msg && <p className="small" style={{ marginTop: 8 }}>{msg}</p>}
      </div>
    </div>
  );
}
