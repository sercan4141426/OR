import { useEffect, useState } from 'react';
import { getExercise } from '../../core/exercises';
import { ACL_REGIONS, type RegionId } from '../../core/regions';
import { rememberPatient, store, useStoreData } from '../appStore';
import { go } from '../router';
import { deg, fmtDate, fmtDay, pct, qualityBadge, sideLabel } from '../format';
import { adherence, painTrend, romTrend, sessionsToday } from '../../data/analytics';
import { aclStatus } from '../../data/aclProgram';
import { makeResults } from '../../data/transfer';
import { shareOrDownload } from '../../platform';
import { narrate } from '../../platform/voice';
import { LineChart } from '../components/LineChart';
import { BodyMap, RegionChips } from '../components/BodyMap';
import { ExerciseCard } from '../components/ExerciseCard';
import { AclHeader, Milestones, PhaseGoals } from '../components/AclPanels';
import { AssistantDock, ConcernButton } from '../components/AssistantDock';
import { patientDialogBase } from '../dialogContext';
import { reportSymptom } from '../../data/programs';
import { assistant } from '../../platform/assistant';
import { syncAssignments } from '../../data/programs';
import { ProgramWeekCard, PatientMessages } from '../components/ProgramCards';
import { getDoctor } from '../../data/doctors';
import { DoctorCard } from '../components/DoctorAvatar';
import { VoiceAssistantControl } from '../components/VoiceAssistantControl';
import { DoctorInstructions, RehabCalendar, Reminders, WeeklyProgress } from '../components/PatientCards';

export function PatientHome({ patientId }: { patientId: string }) {
  useStoreData();
  const [tab, setTab] = useState<'today' | 'progress' | 'history'>('today');
  const [region, setRegion] = useState<RegionId | null>(null);
  const [shareMsg, setShareMsg] = useState('');
  const patient = store.getPatient(patientId);
  const status = patient ? aclStatus(store, patient) : null;
  const assignments = patient ? store.listAssignments(patientId, true) : [];
  const sessions = patient ? store.listSessions(patientId) : [];
  const next = assignments.find((a) => sessionsToday(sessions, a.id) < a.timesPerDay);

  const briefing = (): string[] => {
    if (!patient) return [];
    const first = patient.name.split(/[\s(]/)[0];
    const done = assignments.filter((a) => sessionsToday(sessions, a.id) >= a.timesPerDay).length;
    const lines = [`Merhaba ${first}.`];
    if (status) lines.push(`Bugün ameliyat sonrası ${status.day}. gün. ${status.phase.name.replace('·', '')} dönemindesiniz.`);
    lines.push(`Bugün ${assignments.length} egzersiziniz var, ${done} tanesini tamamladınız.`);
    const open = status?.milestones.filter((m) => m.met === false) ?? [];
    if (open.length) lines.push(`Çalıştığınız hedef: ${open[0].label}. Şu anki değeriniz ${open[0].value}.`);
    if (next) lines.push(`Sıradaki egzersiz: ${getExercise(next.exerciseId).name}. Başlamak için başla deyin ya da karta dokunun.`);
    else if (assignments.length) lines.push('Bugünkü programınızı tamamladınız, tebrikler!');
    return lines;
  };
  useEffect(() => {
    if (patient) syncAssignments(store, patient.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  if (!patient) {
    return (
      <div className="card">
        <p>Hasta bulunamadı.</p>
        <button onClick={() => go('patient')}>Geri</button>
      </div>
    );
  }
  const doctor = getDoctor(patient.doctorId);
  if (patient.status === 'pending' || patient.status === 'rejected') {
    return (
      <div className="stack" data-testid={`patient-${patient.status}`}>
        <div className="card">
          <p className="muted small" style={{ margin: 0 }}>Merhaba,</p>
          <h1>{patient.name}</h1>
          {patient.status === 'pending' ? (
            <>
            <p className="notice">⏳ Takip talebiniz doktorunuza iletildi. Doktorunuz onayladıktan sonra kişisel rehabilitasyon programınız burada başlayacak.</p>
            <p className="small" data-testid="my-access-code">Erişim kodunuz: <b style={{ fontSize: '1.2rem', letterSpacing: 2 }}>{patient.accessCode}</b><br />Bu kodu not edin: başka cihazdan ya da tekrar girişte gerekir.</p>
            </>
          ) : (
            <p className="notice warn">Takip talebiniz kabul edilmedi. Lütfen kliniğinizle iletişime geçin.</p>
          )}
        </div>
        {doctor && <DoctorCard d={doctor} />}
        <PatientMessages patient={patient} />
        <button className="ghost" onClick={() => { rememberPatient(null); go(''); }}>Çıkış</button>
      </div>
    );
  }
  const adh = adherence(sessions, assignments);
  const todayDone = assignments.reduce((n, a) => n + Math.min(a.timesPerDay, sessionsToday(sessions, a.id)), 0);
  const todayWant = assignments.reduce((n, a) => n + a.timesPerDay, 0);
  const lastPain = sessions.find((s) => s.painAfter !== undefined)?.painAfter;
  const counts: Partial<Record<RegionId, number>> = {};
  assignments.forEach((a) => {
    const r = getExercise(a.exerciseId).region;
    counts[r] = (counts[r] ?? 0) + 1;
  });
  const shown = assignments.filter((a) => !region || getExercise(a.exerciseId).region === region);
  const side = patient.affectedSide === 'left' ? 'left' : 'right';

  const sendResults = async () => {
    const pkg = makeResults(patient, sessions);
    const date = new Date().toISOString().slice(0, 10);
    const r = await shareOrDownload(`orthorehab-sonuclar-${patient.accessCode}-${date}.json`, JSON.stringify(pkg));
    setShareMsg(r === 'shared' ? 'Sonuçlar paylaşıldı.' : 'Sonuç dosyası indirildi. Bu dosyayı doktorunuza iletin.');
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <p className="muted small" style={{ margin: 0 }}>Merhaba,</p>
            <h1>{patient.name}</h1>
          </div>
          <button className="ghost" onClick={() => { rememberPatient(null); go(''); }}>Çıkış</button>
        </div>
        {status ? <AclHeader patient={patient} status={status} /> : <p className="muted small">{patient.diagnosis}</p>}
        <div className="assistant" style={{ marginTop: 12 }}>
          <button className="primary" onClick={() => (assistant.active ? narrate(briefing()) : void assistant.activate().then((st) => (st === 'tts' || st === 'clips') && narrate(briefing())))} data-testid="assistant-brief">🔊 Sesli asistan: bugünüm</button>
        </div>
        <AssistantDock
          embedded
          context={() => ({ ...patientDialogBase(patient.id), where: 'home', hasNext: !!next, hasPrev: false })}
          onAction={(act, r) => {
            if (r.alertDoctor) reportSymptom(store, patient.id, act === 'emergency' ? 'emergency' : 'red_flag', r.alertDoctor.flag, r.alertDoctor.heard);
            else if (r.painScore !== undefined && r.painScore >= 4) reportSymptom(store, patient.id, 'pain', `ağrı ${r.painScore}/10`, '(ana ekranda asistana bildirildi)');
            if ((act === 'start' || act === 'next_exercise') && next) go(`patient/${patient.id}/exercise/${next.id}`);
            if (act === 'show_report') setTab('progress');
            if (act === 'mute') assistant.mute(true);
            if (act === 'unmute') assistant.mute(false);
          }}
        />
        <div className="row" style={{ marginTop: 8 }}>
          <ConcernButton context={() => ({ ...patientDialogBase(patient.id), where: 'home', hasNext: !!next, hasPrev: false })} onAction={(act, r) => r.alertDoctor && reportSymptom(store, patient.id, act === 'emergency' ? 'emergency' : 'red_flag', r.alertDoctor.flag, r.alertDoctor.heard)} />
          <span className="small muted" data-testid="my-access-code">Erişim kodunuz: <b>{patient.accessCode}</b> · başka cihazdan girmek için saklayın</span>
        </div>
      </div>

      <PatientMessages patient={patient} />
      <ProgramWeekCard patient={patient} />
      {assignments.length === 0 && (patient.surgeryType ?? '') !== 'acl' && !patient.acl && <div className="card"><p>Doktorunuz takibinizi onayladı. Kişisel programınız hazırlandığında burada görünecek.</p></div>}
      <div className="card"><VoiceAssistantControl compact /></div>
      {lastPain !== undefined && lastPain >= 6 && (
        <div className="notice warn" role="alert">Son kaydedilen ağrınız {lastPain}/10. Ağrınız yüksekse egzersize ara verin ve doktorunuza haber verin.</div>
      )}
      {status?.programOutdated && <div className="notice">Yeni bir faza geçtiniz ({status.phase.name}). Doktorunuz programınızı güncelleyip size yeni bağlantı gönderecek.</div>}

      <div className="kpis">
        <div className="kpi"><div className="v" data-testid="today-progress">{todayDone}/{todayWant}</div><div className="l">Bugünkü seanslar</div></div>
        <div className="kpi"><div className="v">{pct(adh)}</div><div className="l">7 günlük uyum</div></div>
        <div className="kpi"><div className="v">{sessions.length}</div><div className="l">Toplam seans</div></div>
      </div>

      <div className="tabs" role="tablist">
        <button className={tab === 'today' ? 'active' : ''} onClick={() => setTab('today')}>Bugün</button>
        <button className={tab === 'progress' ? 'active' : ''} onClick={() => setTab('progress')}>İlerleme</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Geçmiş</button>
      </div>

      {tab === 'today' && (
        <>
          {assignments.length === 0 && <div className="card"><p className="muted">Henüz size atanmış egzersiz yok. Doktorunuzdan program bağlantısı isteyin.</p></div>}
          {assignments.length > 0 && (
            <div className="card">
              <h2>Bölgelere göre egzersizlerim</h2>
              <BodyMap selected={region} onSelect={setRegion} counts={counts} side={side} />
              <RegionChips regions={ACL_REGIONS} selected={region} onSelect={setRegion} counts={counts} />
            </div>
          )}
          {shown.map((a) => {
            const def = getExercise(a.exerciseId);
            const done = sessionsToday(sessions, a.id);
            const complete = done >= a.timesPerDay;
            return (
              <ExerciseCard key={a.id} def={def} side={side} target={def.mode === 'guided' ? undefined : a.targetAngle} onOpen={() => go(`patient/${patientId}/exercise/${a.id}`)} testId="assignment-card">
                <p className="muted small" style={{ margin: '4px 0' }}>
                  {sideLabel(a.side)} · {a.sets} set × {a.targetReps}{def.mode === 'guided' ? ` (${def.guided!.holdSec} sn)` : ` · hedef ${a.targetAngle}°`}
                </p>
                {a.notes && <p className="small" style={{ margin: '0 0 4px' }}>📝 {a.notes}</p>}
                <div className="row">
                  <div className="progress" style={{ flex: 1 }}><div style={{ width: `${Math.min(1, done / a.timesPerDay) * 100}%` }} /></div>
                  <span className={`badge ${complete ? 'good' : ''}`}>{done}/{a.timesPerDay}</span>
                </div>
                <button className={complete ? '' : 'primary'} style={{ width: '100%', marginTop: 8 }} onClick={() => go(`patient/${patientId}/exercise/${a.id}`)} data-testid="start-assignment">
                  {complete ? 'Tekrar yap' : 'Başla'}
                </button>
              </ExerciseCard>
            );
          })}
          {status && <div className="card"><Milestones status={status} /></div>}
          <div className="card"><DoctorInstructions patient={patient} assignments={assignments} week={status?.week ?? null} /></div>
          <div className="card"><Reminders patient={patient} /></div>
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
          <div className="card"><RehabCalendar patient={patient} assignments={assignments} sessions={sessions} /></div>
          <div className="card"><WeeklyProgress assignments={assignments} sessions={sessions} /></div>
          {status && (
            <div className="card">
              <Milestones status={status} />
              <h3 style={{ marginTop: 12 }}>Faz hedefleri</h3>
              <PhaseGoals status={status} />
            </div>
          )}
          {[...new Set(sessions.filter((s) => s.summary.mode !== 'guided').map((s) => s.exerciseId))].map((id) => {
            const def = getExercise(id);
            const a = assignments.find((x) => x.exerciseId === id);
            const trend = romTrend(sessions, id);
            return (
              <div className="card" key={id}>
                <LineChart
                  title={`${def.shortName} – en iyi açı`}
                  unit="°"
                  points={trend.map((t, i) => ({ x: i, y: t.value, label: fmtDay(t.date) }))}
                  reference={a ? { value: a.targetAngle, label: `Hedef ${a.targetAngle}°` } : undefined}
                />
              </div>
            );
          })}
          <div className="card">
            <LineChart title="Ağrı düzeyi (0-10)" points={painTrend(sessions).map((t, i) => ({ x: i, y: t.value, label: fmtDay(t.date) }))} yDomain={[0, 10]} />
          </div>
        </>
      )}

      {tab === 'history' && (
        <div className="card">
          <ul className="list">
            {sessions.length === 0 && <li className="muted">Henüz seans yok.</li>}
            {sessions.slice(0, 60).map((s) => (
              <li key={s.id}>
                <div className="row between">
                  <strong>{getExercise(s.exerciseId).shortName}</strong>
                  <span className={`badge ${qualityBadge(s.summary.qualityScore)}`}>{s.summary.mode === 'guided' ? 'Tamamlama' : 'Kalite'} {s.summary.qualityScore}</span>
                </div>
                <div className="muted small">
                  {fmtDate(s.startedAt)} · {s.summary.repCount} tekrar{s.summary.bestAngle !== null ? ` · en iyi ${deg(s.summary.bestAngle)}` : ''}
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
