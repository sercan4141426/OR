import { useState } from 'react';
import { getExercise } from '../../core/exercises';
import { rememberPatient, store, useStoreData } from '../appStore';
import { go } from '../router';
import { deg, fmtDate, fmtDay, pct, qualityBadge, sideLabel } from '../format';
import { adherence, painTrend, romTrend, sessionsToday } from '../../data/analytics';
import { makeResults } from '../../data/transfer';
import { shareOrDownload } from '../../platform';
import { LineChart } from '../components/LineChart';

export function PatientHome({ patientId }: { patientId: string }) {
  useStoreData();
  const [tab, setTab] = useState<'today' | 'progress' | 'history'>('today');
  const [shareMsg, setShareMsg] = useState('');
  const patient = store.getPatient(patientId);
  if (!patient) {
    return (
      <div className="card">
        <p>Hasta bulunamadı.</p>
        <button onClick={() => go('patient')}>Geri</button>
      </div>
    );
  }
  const assignments = store.listAssignments(patientId, true);
  const sessions = store.listSessions(patientId);
  const adh = adherence(sessions, assignments);
  const todayDone = assignments.reduce((n, a) => n + Math.min(a.timesPerDay, sessionsToday(sessions, a.id)), 0);
  const todayWant = assignments.reduce((n, a) => n + a.timesPerDay, 0);

  const sendResults = async () => {
    const pkg = makeResults(patient, sessions);
    const date = new Date().toISOString().slice(0, 10);
    const r = await shareOrDownload(`orthorehab-sonuclar-${patient.accessCode}-${date}.json`, JSON.stringify(pkg));
    setShareMsg(r === 'shared' ? 'Sonuçlar paylaşıldı.' : 'Sonuç dosyası indirildi. Bu dosyayı doktorunuza iletin.');
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <div>
            <p className="muted small">Merhaba,</p>
            <h1>{patient.name}</h1>
            <p className="muted small">{patient.diagnosis}</p>
          </div>
          <button className="ghost" onClick={() => { rememberPatient(null); go(''); }}>Çıkış</button>
        </div>
        <div className="kpis">
          <div className="kpi"><div className="v" data-testid="today-progress">{todayDone}/{todayWant}</div><div className="l">Bugünkü seanslar</div></div>
          <div className="kpi"><div className="v">{pct(adh)}</div><div className="l">7 günlük uyum</div></div>
          <div className="kpi"><div className="v">{sessions.length}</div><div className="l">Toplam seans</div></div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button className={tab === 'today' ? 'active' : ''} onClick={() => setTab('today')}>Bugün</button>
        <button className={tab === 'progress' ? 'active' : ''} onClick={() => setTab('progress')}>İlerleme</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Geçmiş</button>
      </div>

      {tab === 'today' && (
        <>
          {assignments.length === 0 && <div className="card"><p className="muted">Henüz size atanmış egzersiz yok. Doktorunuzdan program bağlantısı isteyin.</p></div>}
          {assignments.map((a) => {
            const def = getExercise(a.exerciseId);
            const done = sessionsToday(sessions, a.id);
            const complete = done >= a.timesPerDay;
            return (
              <div className="card" key={a.id} data-testid="assignment-card">
                <div className="row between">
                  <h3>{def.name}</h3>
                  <span className={`badge ${complete ? 'good' : ''}`}>{done}/{a.timesPerDay} bugün</span>
                </div>
                <p className="muted small">{sideLabel(a.side)} · {a.sets} set × {a.targetReps} tekrar · hedef {a.targetAngle}°</p>
                {a.notes && <p className="small">📝 {a.notes}</p>}
                <div className="progress" style={{ margin: '8px 0 12px' }}><div style={{ width: `${Math.min(1, done / a.timesPerDay) * 100}%` }} /></div>
                <button className={complete ? '' : 'primary'} style={{ width: '100%' }} onClick={() => go(`patient/${patientId}/exercise/${a.id}`)} data-testid="start-assignment">
                  {complete ? 'Tekrar yap' : 'Başla'}
                </button>
              </div>
            );
          })}
          <div className="card">
            <h3>Doktoruma gönder</h3>
            <p className="muted small">Seans sonuçlarınızı dosya olarak paylaşın (WhatsApp, e-posta vb.).</p>
            <button onClick={sendResults} disabled={!sessions.length}>📤 Sonuçları paylaş</button>
            {shareMsg && <p className="small" style={{ marginTop: 8 }}>{shareMsg}</p>}
          </div>
        </>
      )}

      {tab === 'progress' && (
        <>
          {assignments.map((a) => {
            const def = getExercise(a.exerciseId);
            const trend = romTrend(sessions, a.exerciseId);
            return (
              <div className="card" key={a.id}>
                <LineChart
                  title={`${def.shortName} – en iyi açı`}
                  unit="°"
                  points={trend.map((t, i) => ({ x: i, y: t.value, label: fmtDay(t.date) }))}
                  reference={{ value: a.targetAngle, label: `Hedef ${a.targetAngle}°` }}
                />
              </div>
            );
          })}
          <div className="card">
            <LineChart
              title="Ağrı düzeyi (0-10)"
              points={painTrend(sessions).map((t, i) => ({ x: i, y: t.value, label: fmtDay(t.date) }))}
              yDomain={[0, 10]}
            />
          </div>
        </>
      )}

      {tab === 'history' && (
        <div className="card">
          <ul className="list">
            {sessions.length === 0 && <li className="muted">Henüz seans yok.</li>}
            {sessions.slice(0, 50).map((s) => (
              <li key={s.id}>
                <div className="row between">
                  <strong>{getExercise(s.exerciseId).shortName}</strong>
                  <span className={`badge ${qualityBadge(s.summary.qualityScore)}`}>Kalite {s.summary.qualityScore}</span>
                </div>
                <div className="muted small">
                  {fmtDate(s.startedAt)} · {s.summary.repCount} tekrar · en iyi {deg(s.summary.bestAngle)}
                  {s.painAfter !== undefined ? ` · ağrı ${s.painAfter}/10` : ''}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
