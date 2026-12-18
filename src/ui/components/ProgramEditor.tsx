import { useState } from 'react';
import type { Patient, ProgramExercise, RehabProgram, WeekPlan } from '../../data/models';
import { PROGRAM_STATUS_LABELS } from '../../data/models';
import { approveAdvance, createDraft, editProgram, effectiveWeek, setStatus } from '../../data/programs';
import { weeklyRows } from '../../data/compare';
import { EXERCISE_LIST, getExercise, isGuided, type ExerciseId } from '../../core/exercises';
import { store } from '../appStore';
import { fmtDate } from '../format';
import { validateWeeks } from '../../core/programs/validate';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const numOrU = (v: string) => (v === '' ? undefined : Number(v));

/** Doctor's programme editor: weekly targets, safety limits, exercises, approval states, versions. */
export function ProgramEditor({ patient, doctorId }: { patient: Patient; doctorId: string }) {
  const all = store.listPrograms(patient.id);
  const [selId, setSelId] = useState<string | null>(null);
  const prog = all.find((p) => p.id === selId) ?? all[0];
  const [weeks, setWeeks] = useState<WeekPlan[] | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const editing = weeks !== null;

  if (!prog) {
    return (
      <div className="card">
        <h2>Rehabilitasyon programı</h2>
        <p className="muted">Bu hasta için henüz program yok. Ameliyat türüne uygun <strong>demo şablondan</strong> bir taslak oluşturun, değerleri düzenleyin ve onaylayın. Şablon değerleri klinik öneri değildir.</p>
        <button className="primary" onClick={() => setSelId(createDraft(store, patient.id, doctorId).id)} data-testid="create-program">Şablondan taslak oluştur</button>
      </div>
    );
  }
  const act = (fn: () => unknown) => {
    setErr('');
    try {
      fn();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const issues = weeks ? validateWeeks(weeks, prog.surgeryType) : [];
  const blocking = issues.filter((i) => i.level === 'error');
  const save = () =>
    act(() => {
      if (blocking.length) throw new Error('Kaydedilemedi: ' + blocking.map((i) => i.text).join(' '));
      const v = editProgram(store, prog.id, weeks!, note.trim() || undefined);
      setSelId(v.id);
      setWeeks(null);
      setNote('');
    });
  const upd = (wi: number, patch: Partial<WeekPlan>) => setWeeks((ws) => ws!.map((w, i) => (i === wi ? { ...w, ...patch } : w)));
  const updEx = (wi: number, ei: number, patch: Partial<ProgramExercise>) => setWeeks((ws) => ws!.map((w, i) => (i === wi ? { ...w, exercises: w.exercises.map((e, j) => (j === ei ? { ...e, ...patch } : e)) } : w)));
  const view = weeks ?? prog.weeks;
  const eff = prog.status === 'active' || prog.status === 'paused' ? effectiveWeek(prog, patient.surgeryDate) : null;
  const rows = weeklyRows(patient, prog, store.listSessions(patient.id));

  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{prog.title}</h2>
          <span className={`badge ${prog.status === 'active' ? 'good' : prog.status === 'pending_approval' || prog.status === 'draft' ? 'warn' : ''}`} data-testid="program-status">
            {PROGRAM_STATUS_LABELS[prog.status]} · sürüm {prog.version}
          </span>
        </div>
        {prog.demo && <p className="small notice warn" style={{ marginTop: 6 }}>DEMO şablon değerleri – yalnızca yazılımın işleyişini göstermek içindir, klinik tedavi önerisi değildir. Tüm değerleri düzenleyebilirsiniz.</p>}
        <div className="row small" style={{ marginTop: 6 }}>
          Sürümler:
          {all.filter((x) => x.lineageId === prog.lineageId).map((x) => (
            <button key={x.id} className={`chip ${x.id === prog.id ? 'on' : ''}`} onClick={() => { setSelId(x.id); setWeeks(null); }}>
              v{x.version} · {PROGRAM_STATUS_LABELS[x.status]}
            </button>
          ))}
        </div>
        {prog.changeNote && <p className="small">Değişiklik notu: {prog.changeNote}</p>}
        <div className="row" style={{ marginTop: 8 }}>
          {!editing && <button onClick={() => setWeeks(clone(prog.weeks))} data-testid="edit-program">{prog.status === 'active' || prog.status === 'approved' || prog.status === 'paused' ? 'Düzenle (yeni sürüm oluşur)' : 'Düzenle'}</button>}
          {!editing && prog.status === 'draft' && <button onClick={() => act(() => setStatus(store, prog.id, 'pending_approval'))}>Onaya gönder</button>}
          {!editing && (prog.status === 'draft' || prog.status === 'pending_approval') && <button className="primary" onClick={() => act(() => setStatus(store, prog.id, 'approved'))} data-testid="approve-program">Onayla</button>}
          {!editing && prog.status === 'approved' && <button className="primary" onClick={() => act(() => setStatus(store, prog.id, 'active'))} data-testid="activate-program">Etkinleştir ve hastaya gönder</button>}
          {!editing && prog.status === 'active' && <button onClick={() => act(() => setStatus(store, prog.id, 'paused'))}>Duraklat</button>}
          {!editing && prog.status === 'paused' && <button className="primary" onClick={() => act(() => setStatus(store, prog.id, 'active'))}>Devam ettir</button>}
          {!editing && (prog.status === 'active' || prog.status === 'paused') && <button onClick={() => act(() => setStatus(store, prog.id, 'completed'))}>Tamamla</button>}
        </div>
        {err && <p className="error">{err}</p>}
        {(patient.status ?? 'approved') !== 'approved' && <p className="notice warn">Hasta onaylanmadan program etkinleştirilemez.</p>}
      </div>

      {eff && (
        <div className="card" data-testid="advance-card">
          <h3>Haftalık ilerleme</h3>
          <p className="small">Takvim haftası: <strong>{eff.calendar}</strong> · aktif program haftası: <strong>{eff.plan.week}</strong>{eff.waitingApproval ? ' · ⏳ bir sonraki haftaya geçiş onayınızı bekliyor' : ''}</p>
          <p className="small">Geçiş kriteri: {eff.plan.nextCriteria || '–'}</p>
          {(() => {
            const r = rows.find((x) => x.week === eff.plan.week);
            return r ? <p className="small">Bu hafta ölçülen en iyi değer: <strong>{r.best === null ? 'ölçüm yok' : `${Math.round(r.best)}°`}</strong> (hedef {r.target ?? '–'}°) · ağrı ort. {r.pain ?? '–'} · seans {r.sessions}</p> : null;
          })()}
          {!eff.plan.advanceApproved && eff.plan.week < Math.max(...prog.weeks.map((w) => w.week)) ? (
            <button className="primary" onClick={() => act(() => approveAdvance(store, prog.id, eff.plan.week))} data-testid="approve-advance">{eff.plan.week + 1}. haftaya geçişi onayla</button>
          ) : (
            <p className="small muted">{eff.plan.advanceApproved ? 'Bu haftadan sonraki geçiş onaylandı.' : 'Son plan haftası.'}</p>
          )}
          <p className="small muted">Geçiş yalnızca takvime göre olmaz; ölçümleri inceleyip onaylamanız gerekir.</p>
        </div>
      )}

      {view.map((w, wi) => (
        <details key={w.week} className="wk-edit" open={editing || (eff ? eff.plan.week === w.week : wi === 0)}>
          <summary>{w.week}. hafta · hedef fleksiyon {w.targetFlexion ? `${w.targetFlexion[0]}–${w.targetFlexion[1]}°` : '–'} · güvenlik {w.romMin ?? '–'}–{w.romMax ?? '–'}° · {w.exercises.length} egzersiz {w.advanceApproved ? '· ✓ geçiş onaylı' : ''}</summary>
          {editing ? (
            <div style={{ marginTop: 8 }} data-testid={`week-editor-${w.week}`}>
              <div className="grid grid-3">
                <div className="field"><label>Hedef fleksiyon min–maks (°)</label><div className="row"><input type="number" value={w.targetFlexion?.[0] ?? ''} onChange={(e) => upd(wi, { targetFlexion: [Number(e.target.value), w.targetFlexion?.[1] ?? 0] })} style={{ width: 80 }} /><input type="number" data-testid={`target-max-${w.week}`} value={w.targetFlexion?.[1] ?? ''} onChange={(e) => upd(wi, { targetFlexion: [w.targetFlexion?.[0] ?? 0, Number(e.target.value)] })} style={{ width: 80 }} /></div></div>
                <div className="field"><label>Hedef ekstansiyon (°)</label><input type="number" value={w.targetExtension ?? ''} onChange={(e) => upd(wi, { targetExtension: numOrU(e.target.value) })} /></div>
                <div className="field"><label>Hedef abdüksiyon (°)</label><input type="number" value={w.targetAbduction ?? ''} onChange={(e) => upd(wi, { targetAbduction: numOrU(e.target.value) })} /></div>
                <div className="field"><label>İzin verilen min. açıklık (°)</label><input type="number" value={w.romMin ?? ''} onChange={(e) => upd(wi, { romMin: numOrU(e.target.value) })} /></div>
                <div className="field"><label>İzin verilen maks. açıklık – güvenlik (°)</label><input type="number" data-testid={`rom-max-${w.week}`} value={w.romMax ?? ''} onChange={(e) => upd(wi, { romMax: numOrU(e.target.value) })} /></div>
                <div className="field"><label>Yük verme talimatı</label><input value={w.weightBearing} onChange={(e) => upd(wi, { weightBearing: e.target.value })} /></div>
                <div className="field"><label>İzin verilen hareketler</label><input value={w.allowed} onChange={(e) => upd(wi, { allowed: e.target.value })} /></div>
                <div className="field"><label>Yasaklanan hareketler</label><input value={w.forbidden} onChange={(e) => upd(wi, { forbidden: e.target.value })} /></div>
                <div className="field"><label>Doktorun özel notu</label><input value={w.doctorNotes} onChange={(e) => upd(wi, { doctorNotes: e.target.value })} /></div>
                <div className="field"><label>Sonraki aşamaya geçiş kriteri</label><input value={w.nextCriteria} onChange={(e) => upd(wi, { nextCriteria: e.target.value })} /></div>
              </div>
              <h4>Egzersizler</h4>
              {w.exercises.map((e, ei) => {
                const g = isGuided(getExercise(e.exerciseId));
                return (
                  <div className="ex-row" key={ei}>
                    <div><label>Egzersiz</label><select value={e.exerciseId} onChange={(ev) => updEx(wi, ei, { exerciseId: ev.target.value as ExerciseId })}>{EXERCISE_LIST.map((d) => <option key={d.id} value={d.id}>{d.shortName}</option>)}</select></div>
                    <div><label>Tekrar</label><input type="number" value={e.reps} onChange={(ev) => updEx(wi, ei, { reps: Number(ev.target.value) })} /></div>
                    <div><label>Set</label><input type="number" value={e.sets} onChange={(ev) => updEx(wi, ei, { sets: Number(ev.target.value) })} /></div>
                    <div><label>Günde</label><input type="number" value={e.timesPerDay} onChange={(ev) => updEx(wi, ei, { timesPerDay: Number(ev.target.value) })} /></div>
                    <div><label>Hedef°</label><input type="number" disabled={g} value={e.targetAngle ?? ''} data-testid={`ex-target-${w.week}-${e.exerciseId}`} onChange={(ev) => updEx(wi, ei, { targetAngle: numOrU(ev.target.value) })} /></div>
                    <div><label>Min°</label><input type="number" disabled={g} value={e.minAngle ?? ''} data-testid={`ex-min-${w.week}-${e.exerciseId}`} onChange={(ev) => updEx(wi, ei, { minAngle: numOrU(ev.target.value) })} /></div>
                    <div><label>Maks°</label><input type="number" disabled={g} value={e.maxAngle ?? ''} data-testid={`ex-max-${w.week}-${e.exerciseId}`} onChange={(ev) => updEx(wi, ei, { maxAngle: numOrU(ev.target.value) })} /></div>
                    <div><label>Bekleme sn</label><input type="number" value={e.holdSec ?? ''} onChange={(ev) => updEx(wi, ei, { holdSec: numOrU(ev.target.value) })} /></div>
                    <div><label>Süre sn</label><input type="number" value={e.durationSec ?? ''} onChange={(ev) => updEx(wi, ei, { durationSec: numOrU(ev.target.value) })} /></div>
                    <button type="button" className="danger" onClick={() => upd(wi, { exercises: w.exercises.filter((_, j) => j !== ei) })} aria-label="Egzersizi sil">✕</button>
                  </div>
                );
              })}
              <button type="button" onClick={() => upd(wi, { exercises: [...w.exercises, { exerciseId: 'heel_slide', reps: 10, sets: 1, timesPerDay: 1, targetAngle: 90 }] })}>+ Egzersiz</button>
            </div>
          ) : (
            <ul className="instr" style={{ marginTop: 8 }}>
              {w.exercises.map((e, i) => (
                <li key={i}>
                  {getExercise(e.exerciseId).shortName}: {e.sets}×{e.reps}, günde {e.timesPerDay}
                  {e.targetAngle !== undefined && !isGuided(getExercise(e.exerciseId)) ? ` · hedef ${e.targetAngle}°` : ''}
                  {e.maxAngle !== undefined ? ` · sınır ≤ ${e.maxAngle}°` : ''}
                  {e.minAngle !== undefined ? ` · sınır ≥ ${e.minAngle}°` : ''}
                  {e.holdSec ? ` · ${e.holdSec} sn bekleme` : ''}
                </li>
              ))}
              <li className="small muted">Yük: {w.weightBearing || '–'} · Yasak: {w.forbidden || '–'} · Not: {w.doctorNotes || '–'} · Geçiş: {w.nextCriteria || '–'}</li>
            </ul>
          )}
        </details>
      ))}
      {editing && (
        <div className="card">
          <button
            type="button"
            onClick={() => setWeeks((ws) => [...ws!, { ...clone(ws![ws!.length - 1]), week: ws![ws!.length - 1].week + 1, advanceApproved: false }])}
          >
            + Hafta ekle
          </button>
          <div className="field" style={{ marginTop: 8 }}>
            <label>Değişiklik notu (hastaya bildirilir)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Örn. 2. hafta fleksiyon hedefi güncellendi" data-testid="change-note" />
          </div>
          {issues.length > 0 && (
            <ul className="program-issues" data-testid="program-issues">
              {issues.map((i, k) => <li key={k} className={i.level}>{i.level === 'error' ? '⛔' : '⚠️'} {i.text}</li>)}
            </ul>
          )}
          <div className="row">
            <button className="ghost" onClick={() => setWeeks(null)}>Vazgeç</button>
            <button className="primary" onClick={save} disabled={blocking.length > 0} data-testid="save-program">Kaydet</button>
          </div>
          <p className="small muted">Onaylı/aktif bir program düzenlendiğinde yeni bir sürüm (taslak) oluşur; onaylayıp etkinleştirdiğinizde hastaya aktarılır ve bildirim gider.</p>
        </div>
      )}
      <div className="small muted">Oluşturulma {fmtDate(prog.createdAt)} · son güncelleme {fmtDate(prog.updatedAt)}{prog.approvedAt ? ` · onay ${fmtDate(prog.approvedAt)}` : ''}</div>
    </div>
  );
}

export type { RehabProgram };
