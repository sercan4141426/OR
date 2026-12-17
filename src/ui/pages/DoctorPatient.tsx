import { useState } from 'react';
import { ACL_EXERCISES, FORM_MESSAGES, getExercise, isGuided, type ExerciseId } from '../../core/exercises';
import { PHASES, programForWeek } from '../../core/acl/protocol';
import { REGIONS } from '../../core/regions';
import { aclStatus, applyAclProgram } from '../../data/aclProgram';
import { AclHeader, Milestones, PhaseGoals, Precautions } from '../components/AclPanels';
import { RegionLabel } from '../components/BodyMap';
import { ProgramEditor } from '../components/ProgramEditor';
import { DoctorMessages } from '../components/DoctorMessages';
import { TargetVsActualChart } from '../components/TargetVsActualChart';
import { metricLabel, targetVsActual, weeklyRows } from '../../data/compare';
import { activeProgram } from '../../data/programs';
import type { SideSetting } from '../../core/types';
import type { Assignment, SessionRecord } from '../../data/models';
import { currentDoctorId, store, useStoreData } from '../appStore';
import { go } from '../router';
import { adherence, painTrend, romTrend, sessionsToCsv } from '../../data/analytics';
import { programLink } from '../../data/transfer';
import { shareLink, shareOrDownload } from '../../platform';
import { deg, fmtDate, fmtDay, pct, qualityBadge, sideLabel } from '../format';
import { LineChart } from '../components/LineChart';

type Tab = 'rehab' | 'compare' | 'messages' | 'protocol' | 'program' | 'progress' | 'sessions' | 'info';

export function DoctorPatient({ patientId }: { patientId: string }) {
  useStoreData();
  const [tab, setTab] = useState<Tab>('rehab');
  const [applied, setApplied] = useState('');
  const [editing, setEditing] = useState<Assignment | 'new' | null>(null);
  const [linkMsg, setLinkMsg] = useState('');
  const [link, setLink] = useState('');
  const [openSession, setOpenSession] = useState<string | null>(null);
  const found = store.getPatient(patientId);
  // isolation: a doctor only sees their own patients
  const patient = found && found.doctorId === currentDoctorId() ? found : undefined;
  if (!patient) return <div className="card" data-testid="not-your-patient"><p>Hasta bulunamadı veya bu hasta size kayıtlı değil.</p><button onClick={() => go('doctor')}>Geri</button></div>;
  const assignments = store.listAssignments(patientId);
  const sessions = store.listSessions(patientId);
  const adh = adherence(sessions, assignments);
  const exerciseIds = [...new Set([...assignments.map((a) => a.exerciseId), ...sessions.map((s) => s.exerciseId)])].filter((id) => !isGuided(getExercise(id)));
  const status = aclStatus(store, patient);
  const applyProgram = () => {
    const r = applyAclProgram(store, patientId);
    setApplied(`Faz ${r.phase} programı oluşturuldu (${r.added} egzersiz). Hastaya yeni program bağlantısını gönderin.`);
  };

  const share = async () => {
    const url = programLink(location.href, patient, assignments);
    setLink(url);
    const r = await shareLink(url, `${patient.name} - egzersiz programı`);
    setLinkMsg(r === 'copied' ? 'Bağlantı panoya kopyalandı.' : r === 'shared' ? 'Bağlantı paylaşıldı.' : 'Bağlantıyı aşağıdan kopyalayın.');
  };

  const exportCsv = () => {
    void shareOrDownload(`${patient.accessCode}-seanslar.csv`, '﻿' + sessionsToCsv(sessions, () => patient.name), 'text/csv');
  };

  return (
    <div className="stack">
      <button className="ghost" onClick={() => go('doctor')}>← Hastalar</button>
      <div className="card">
        <div className="row between">
          <div>
            <h1>{patient.name}</h1>
            <p className="muted small">{patient.diagnosis} · {sideLabel(patient.affectedSide)}{patient.surgeryDate ? ` · Op: ${fmtDate(patient.surgeryDate, false)}` : ''}</p>
          </div>
          <span className="badge">Erişim kodu: <strong data-testid="access-code">{patient.accessCode}</strong></span>
        </div>
        <div className="kpis" style={{ marginTop: 8 }}>
          <div className="kpi"><div className="v">{pct(adh)}</div><div className="l">7 günlük uyum</div></div>
          <div className="kpi"><div className="v">{sessions.length}</div><div className="l">Seans</div></div>
          <div className="kpi"><div className="v">{assignments.filter((a) => a.active).length}</div><div className="l">Aktif egzersiz</div></div>
          <div className="kpi"><div className="v">{sessions[0]?.painAfter ?? '–'}</div><div className="l">Son ağrı (0-10)</div></div>
        </div>
      </div>

      <div className="tabs">
        {((['rehab', 'compare', 'messages'] as Tab[]).concat(patient.acl ? ['protocol'] : []).concat(['program', 'progress', 'sessions', 'info']) as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)} data-testid={`ptab-${t}`}>
            {{ rehab: 'Rehabilitasyon programı', compare: 'Hedef / gerçekleşen', messages: 'Mesajlar', protocol: 'ÖÇB şablonu', program: 'Egzersiz listesi', progress: 'İlerleme', sessions: 'Seanslar', info: 'Bilgiler' }[t]}
          </button>
        ))}
      </div>

      {tab === 'rehab' && <ProgramEditor patient={patient} doctorId={currentDoctorId()!} />}
      {tab === 'messages' && <DoctorMessages patient={patient} doctorId={currentDoctorId()!} />}
      {tab === 'compare' && (
        <>
          <div className="card">
            <TargetVsActualChart title={`${metricLabel(patient)} – doktor hedefi ve ölçülen`} points={targetVsActual(patient, activeProgram(store, patientId) ?? store.listPrograms(patientId)[0], sessions)} />
          </div>
          <div className="card table-wrap">
            <h3>Haftalık karşılaştırma</h3>
            <table data-testid="weekly-table">
              <thead><tr><th>Hafta</th><th>Hedef</th><th>Ölçülen en iyi</th><th>Hedefe ulaşma</th><th>Uyum</th><th>Doğru</th><th>Hatalı</th><th>Ağrı</th><th>Güvenilirlik</th><th>Değişim</th><th>Son seans</th></tr></thead>
              <tbody>
                {weeklyRows(patient, activeProgram(store, patientId) ?? store.listPrograms(patientId)[0], sessions).map((r) => (
                  <tr key={r.week}>
                    <td>{r.week}</td>
                    <td>{r.target === null ? '–' : `${r.target}°`}</td>
                    <td>{r.best === null ? 'ölçüm yok' : `${Math.round(r.best)}°`}</td>
                    <td>{r.reached === null ? '–' : r.reached ? '✅ ulaştı' : '⏳ henüz değil'}</td>
                    <td>{pct(r.adherence)}</td>
                    <td>{r.correct}</td>
                    <td>{r.faulty}</td>
                    <td>{r.pain ?? '–'}</td>
                    <td>{r.reliability === null ? '–' : pct(r.reliability)}</td>
                    <td>{r.change === null ? '–' : `${r.change >= 0 ? '+' : ''}${Math.round(r.change)}°`}</td>
                    <td>{r.lastDate ? fmtDate(r.lastDate) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small muted">Ölçüm yapılamayan günler sıfır olarak değil, “ölçüm yok” olarak gösterilir. Yeni hedefleri “Rehabilitasyon programı” sekmesinden belirleyin.</p>
          </div>
        </>
      )}
      {tab === 'protocol' && status && (
        <>
          <div className="card">
            <AclHeader patient={patient} status={status} />
            <h3 style={{ marginTop: 12 }}>Faz hedefleri</h3>
            <PhaseGoals status={status} />
            {status.programOutdated && (
              <div className="notice warn" style={{ marginTop: 12 }} data-testid="program-outdated">
                Hasta {status.phase.name} dönemine geçti; aktif program önceki faza ait.
              </div>
            )}
            <div className="row" style={{ marginTop: 12 }}>
              <button className="primary" onClick={applyProgram} data-testid="apply-protocol">
                {status.programOutdated ? `${status.phase.name.split(' ·')[0]} programına geç` : 'Bu haftanın programını yeniden oluştur'}
              </button>
              <button onClick={share} disabled={!assignments.length}>🔗 Hastaya gönder</button>
            </div>
            {applied && <p className="small" style={{ marginTop: 8 }}>{applied}</p>}
            {link && <textarea readOnly rows={3} value={link} onFocus={(e) => e.target.select()} style={{ marginTop: 8, fontSize: '0.75rem' }} />}
          </div>
          <div className="card"><Milestones status={status} /></div>
          <Precautions patient={patient} status={status} />
          <div className="card">
            <h2>Protokol yol haritası</h2>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Faz</th><th>Hafta</th><th>Egzersiz sayısı</th><th>Bölgeler</th></tr></thead>
                <tbody>
                  {PHASES.map((ph) => {
                    const rx = programForWeek(patient.acl!, ph.weeks[0] + 0.5);
                    const regions = [...new Set(rx.map((r) => REGIONS[getExercise(r.exerciseId).region].short))];
                    return (
                      <tr key={ph.id} style={{ fontWeight: ph.id === status.phase.id ? 700 : 400 }}>
                        <td>{ph.name}</td>
                        <td>{ph.weeks[0]}–{ph.id === 5 ? '…' : ph.weeks[1]}</td>
                        <td>{rx.length}</td>
                        <td style={{ whiteSpace: 'normal' }}>{regions.join(', ')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="small muted">Şablon, yaygın kullanılan kriter ve zaman temelli ÖÇB protokollerine dayanır; her reçeteyi klinik değerlendirmenize göre düzenleyin.</p>
          </div>
        </>
      )}

      {tab === 'program' && (
        <>
          {editing && <AssignmentForm patientId={patientId} defaultSide={patient.affectedSide} initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
          <div className="card">
            <div className="row between">
              <h2>Egzersiz programı</h2>
              <button className="primary" onClick={() => setEditing('new')} data-testid="add-assignment">+ Egzersiz ekle</button>
            </div>
            <ul className="list">
              {assignments.length === 0 && <li className="muted">Program boş.</li>}
              {assignments.map((a) => {
                const def = getExercise(a.exerciseId);
                return (
                  <li key={a.id} data-testid="assignment-row">
                    <RegionLabel region={def.region} />
                    <div className="row between">
                      <strong style={{ opacity: a.active ? 1 : 0.5 }}>{def.name}</strong>
                      <span className={`badge ${a.active ? 'good' : ''}`}>{a.active ? (a.phase ? `Aktif · Faz ${a.phase}` : 'Aktif') : 'Pasif'}</span>
                    </div>
                    <div className="muted small">
                      {sideLabel(a.side)} · {isGuided(def) ? `${def.guided!.holdSec} sn tutma (sesli zamanlayıcı)` : `hedef ${a.targetAngle}° (normal ${def.normalRange[0]}–${def.normalRange[1]}°)`} · {a.sets}×{a.targetReps} · günde {a.timesPerDay}
                    </div>
                    {a.notes && <div className="small">📝 {a.notes}</div>}
                    <div className="row" style={{ marginTop: 6 }}>
                      <button onClick={() => setEditing(a)}>Düzenle</button>
                      <button onClick={() => store.updateAssignment(a.id, { active: !a.active })}>{a.active ? 'Durdur' : 'Etkinleştir'}</button>
                      <button className="danger" onClick={() => confirm('Bu egzersiz silinsin mi?') && store.deleteAssignment(a.id)}>Sil</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="card">
            <h2>Programı hastaya gönder</h2>
            <p className="muted small">Bağlantıyı hastanın telefonunda açması yeterli: program cihaza yüklenir. Programı değiştirdiğinizde bağlantıyı yeniden gönderin.</p>
            <button className="primary" onClick={share} disabled={!assignments.length} data-testid="share-program">🔗 Program bağlantısı oluştur</button>
            {linkMsg && <p className="small" style={{ marginTop: 8 }}>{linkMsg}</p>}
            {link && <textarea readOnly rows={3} value={link} onFocus={(e) => e.target.select()} data-testid="program-link" style={{ marginTop: 8, fontSize: '0.75rem' }} />}
          </div>
        </>
      )}

      {tab === 'progress' && (
        <>
          {exerciseIds.length === 0 && <div className="card muted">Henüz veri yok.</div>}
          {exerciseIds.map((id) => {
            const def = getExercise(id);
            const a = assignments.find((x) => x.exerciseId === id);
            const trend = romTrend(sessions, id);
            return (
              <div className="card" key={id}>
                <LineChart
                  title={`${def.name} – günlük en iyi açı`}
                  unit="°"
                  points={trend.map((t, i) => ({ x: i, y: t.value, label: fmtDay(t.date) }))}
                  reference={a ? { value: a.targetAngle, label: `Hedef ${a.targetAngle}°` } : undefined}
                />
                {trend.length >= 2 && (
                  <p className="small muted">
                    İlk ölçüm {deg(trend[0].value)} → son ölçüm {deg(trend[trend.length - 1].value)} ({trend[trend.length - 1].value - trend[0].value >= 0 ? '+' : ''}
                    {Math.round(trend[trend.length - 1].value - trend[0].value)}°)
                  </p>
                )}
              </div>
            );
          })}
          <div className="card">
            <LineChart title="Ağrı (NRS 0-10, günlük ortalama)" points={painTrend(sessions).map((t, i) => ({ x: i, y: t.value, label: fmtDay(t.date) }))} yDomain={[0, 10]} />
          </div>
        </>
      )}

      {tab === 'sessions' && (
        <div className="card">
          <div className="row between">
            <h2>Seanslar</h2>
            <button onClick={exportCsv} disabled={!sessions.length}>CSV indir</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Tarih</th><th>Egzersiz</th><th>Tekrar</th><th>En iyi</th><th>Hedef %</th><th>Kalite</th><th>Ağrı</th></tr></thead>
              <tbody>
                {sessions.map((s) => (
                  <SessionRow key={s.id} s={s} open={openSession === s.id} onToggle={() => setOpenSession(openSession === s.id ? null : s.id)} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'info' && <PatientInfo patientId={patientId} />}
    </div>
  );
}

function SessionRow({ s, open, onToggle }: { s: SessionRecord; open: boolean; onToggle: () => void }) {
  const def = getExercise(s.exerciseId);
  return (
    <>
      <tr onClick={onToggle} style={{ cursor: 'pointer' }}>
        <td>{fmtDate(s.startedAt)}{s.source === 'synthetic' ? ' 🧪' : ''}</td>
        <td>{def.shortName}</td>
        <td>{s.summary.repCount}/{s.summary.targetReps}</td>
        <td>{deg(s.summary.bestAngle)}</td>
        <td>{pct(s.summary.targetHitRate)}</td>
        <td><span className={`badge ${qualityBadge(s.summary.qualityScore)}`}>{s.summary.qualityScore}</span></td>
        <td>{s.painBefore ?? '–'} → {s.painAfter ?? '–'}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={7} style={{ whiteSpace: 'normal' }}>
            <div className="small">
              Süre {s.summary.durationSec} sn · ort. tekrar {s.summary.meanRepDurationSec ?? '–'} sn · izleme %{Math.round(s.summary.trackedRatio * 100)} · yarım tekrar {s.summary.partialReps}
              <br />Tekrar tepe açıları: {s.summary.reps.map((r) => `${Math.round(r.peakAngle)}°`).join(', ') || '–'}
              {Object.keys(s.summary.formIssueCounts).length > 0 && (
                <><br />Form uyarıları: {Object.entries(s.summary.formIssueCounts).map(([k, v]) => `${FORM_MESSAGES[k as keyof typeof FORM_MESSAGES]} (${v})`).join('; ')}</>
              )}
              {s.patientNote && <><br />Hasta notu: “{s.patientNote}”</>}
            </div>
            {s.summary.timeline.length > 1 && (
              <LineChart title="Açı – zaman" unit="°" height={160} points={s.summary.timeline.map(([t, a]) => ({ x: t, y: a, label: `${t} sn` }))} reference={{ value: s.summary.targetAngle, label: 'Hedef' }} xTickFormat={(x) => `${Math.round(x)}s`} />
            )}
            <button className="danger" onClick={() => confirm('Seans silinsin mi?') && store.deleteSession(s.id)}>Seansı sil</button>
          </td>
        </tr>
      )}
    </>
  );
}

function AssignmentForm({ patientId, defaultSide, initial, onDone }: { patientId: string; defaultSide: SideSetting; initial?: Assignment; onDone: () => void }) {
  const [exerciseId, setExerciseId] = useState<ExerciseId>(initial?.exerciseId ?? 'heel_slide');
  const def = getExercise(exerciseId);
  const [side, setSide] = useState<SideSetting>(initial?.side ?? (defaultSide === 'bilateral' ? 'right' : defaultSide));
  const [targetAngle, setTargetAngle] = useState(initial?.targetAngle ?? def.defaultTarget);
  const [targetReps, setTargetReps] = useState(initial?.targetReps ?? 10);
  const [sets, setSets] = useState(initial?.sets ?? 2);
  const [timesPerDay, setTimesPerDay] = useState(initial?.timesPerDay ?? 2);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');

  const changeExercise = (id: ExerciseId) => {
    setExerciseId(id);
    setTargetAngle(getExercise(id).defaultTarget);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isGuided(def) && Math.abs(targetAngle - def.restAngle) < 10) return setErr(`Hedef açı başlangıç açısından (${def.restAngle}°) en az 10° farklı olmalı.`);
    if (!isGuided(def) && (def.direction === 'increase' ? targetAngle < def.restAngle : targetAngle > def.restAngle)) return setErr('Hedef açı hareket yönüyle uyumsuz.');
    const data = { exerciseId, side: side === 'bilateral' ? 'left' as const : side, targetAngle, targetReps, sets, timesPerDay, notes: notes.trim() || undefined };
    if (initial) store.updateAssignment(initial.id, data);
    else store.addAssignment({ ...data, patientId, active: true });
    onDone();
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>{initial ? 'Egzersizi düzenle' : 'Egzersiz ekle'}</h2>
      <div className="field">
        <label htmlFor="as-ex">Egzersiz</label>
        <select id="as-ex" value={exerciseId} onChange={(e) => changeExercise(e.target.value as ExerciseId)}>
          {ACL_EXERCISES.map((d) => <option key={d.id} value={d.id}>{REGIONS[d.region].short} – {d.name}</option>)}
        </select>
        <p className="small muted" style={{ marginTop: 4 }}>{def.description} {isGuided(def) ? `Sesli zamanlayıcı ile ${def.guided!.holdSec} sn tutma.` : `Normal aralık ${def.normalRange[0]}–${def.normalRange[1]}°.`} {def.direction === 'decrease' && !isGuided(def) ? 'Açı azaldıkça hareket ilerler (0° = tam ekstansiyon).' : ''}</p>
      </div>
      <div className="grid grid-3">
        <div className="field">
          <label htmlFor="as-side">{def.sideMode === 'bilateral' ? 'Kameraya bakan taraf' : 'Taraf'}</label>
          <select id="as-side" value={side} onChange={(e) => setSide(e.target.value as SideSetting)}>
            <option value="right">Sağ</option><option value="left">Sol</option>
          </select>
        </div>
        {!isGuided(def) && <div className="field"><label htmlFor="as-angle">Hedef açı (°)</label><input id="as-angle" type="number" inputMode="numeric" value={targetAngle} onChange={(e) => setTargetAngle(Number(e.target.value))} /></div>}
        <div className="field"><label htmlFor="as-reps">Tekrar</label><input id="as-reps" type="number" min={1} max={50} value={targetReps} onChange={(e) => setTargetReps(Number(e.target.value))} /></div>
        <div className="field"><label htmlFor="as-sets">Set</label><input id="as-sets" type="number" min={1} max={10} value={sets} onChange={(e) => setSets(Number(e.target.value))} /></div>
        <div className="field"><label htmlFor="as-tpd">Günde kaç kez</label><input id="as-tpd" type="number" min={1} max={6} value={timesPerDay} onChange={(e) => setTimesPerDay(Number(e.target.value))} /></div>
      </div>
      <div className="field"><label htmlFor="as-notes">Hastaya not</label><input id="as-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Örn. ağrı 5'i geçerse durun" /></div>
      {err && <p className="error">{err}</p>}
      <div className="row">
        <button type="button" className="ghost" onClick={onDone}>Vazgeç</button>
        <button className="primary" type="submit" data-testid="save-assignment">Kaydet</button>
      </div>
    </form>
  );
}

function PatientInfo({ patientId }: { patientId: string }) {
  const p = store.getPatient(patientId)!;
  const [name, setName] = useState(p.name);
  const [diagnosis, setDiagnosis] = useState(p.diagnosis);
  const [notes, setNotes] = useState(p.notes ?? '');
  const [saved, setSaved] = useState(false);
  return (
    <div className="card">
      <div className="field"><label>Ad soyad</label><input value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} /></div>
      <div className="field"><label>Tanı</label><input value={diagnosis} onChange={(e) => { setDiagnosis(e.target.value); setSaved(false); }} /></div>
      <div className="field"><label>Klinik notlar</label><textarea rows={4} value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} /></div>
      <div className="row">
        <button className="primary" onClick={() => { store.updatePatient(patientId, { name, diagnosis, notes }); setSaved(true); }}>Kaydet</button>
        {saved && <span className="small">Kaydedildi ✓</span>}
        <span style={{ flex: 1 }} />
        <button className="danger" onClick={() => { if (confirm('Hasta ve tüm verileri silinsin mi?')) { store.deletePatient(patientId); go('doctor'); } }}>Hastayı sil</button>
      </div>
    </div>
  );
}
