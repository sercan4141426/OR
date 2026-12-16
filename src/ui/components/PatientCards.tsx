import { useState } from 'react';
import type { Assignment, Patient, SessionRecord } from '../../data/models';
import { dayKey } from '../../data/analytics';
import { getExercise } from '../../core/exercises';
import { daysSinceSurgery, phaseForWeek, precautions } from '../../core/acl/protocol';
import { shareOrDownload } from '../../platform';

/** Two-week strip around today: post-op day, phase changes and completion per day. */
export function RehabCalendar({ patient, assignments, sessions }: { patient: Patient; assignments: Assignment[]; sessions: SessionRecord[] }) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const perDay = assignments.reduce((n, a) => n + a.timesPerDay, 0);
  const done = new Map<string, number>();
  for (const s of sessions) done.set(dayKey(s.startedAt), (done.get(dayKey(s.startedAt)) ?? 0) + 1);
  const days = Array.from({ length: 14 }, (_, k) => {
    const d = new Date(today.getTime() + (k - 7) * 86400000);
    const key = dayKey(d.toISOString());
    const postOp = patient.acl ? daysSinceSurgery(patient.acl, d) : null;
    const phase = postOp !== null && postOp >= 0 ? phaseForWeek(postOp / 7).id : null;
    const ratio = perDay ? Math.min(1, (done.get(key) ?? 0) / perDay) : 0;
    return { d, key, postOp, phase, ratio, isToday: k === 7, future: k > 7 };
  });
  return (
    <div>
      <h2>Rehabilitasyon takvimi</h2>
      <div className="cal-strip" role="list">
        {days.map((x, i) => {
          const newPhase = i > 0 && x.phase !== days[i - 1].phase && x.phase !== null;
          return (
            <div key={x.key} role="listitem" className={`cal-day ${x.isToday ? 'today' : ''} ${x.future ? 'future' : ''}`} aria-label={`${x.d.toLocaleDateString('tr-TR')}: ${x.future ? 'planlı' : `%${Math.round(x.ratio * 100)} tamamlandı`}`}>
              {newPhase && <span className="cal-phase">Faz {x.phase}</span>}
              <span className="cal-wd">{x.d.toLocaleDateString('tr-TR', { weekday: 'short' })}</span>
              <span className="cal-dn">{x.d.getDate()}</span>
              <span className="cal-bar"><span style={{ height: `${x.future ? 0 : x.ratio * 100}%` }} /></span>
              {x.postOp !== null && <span className="cal-po">{x.postOp >= 0 ? `${x.postOp}. gün` : ''}</span>}
            </div>
          );
        })}
      </div>
      <p className="small muted">Sütun yüksekliği: o gün tamamlanan seansların günlük plana oranı.</p>
    </div>
  );
}

/** Completed sessions per day over the last 7 days (simple bars with values). */
export function WeeklyProgress({ assignments, sessions }: { assignments: Assignment[]; sessions: SessionRecord[] }) {
  const perDay = Math.max(1, assignments.reduce((n, a) => n + a.timesPerDay, 0));
  const rows = Array.from({ length: 7 }, (_, k) => {
    const d = new Date(Date.now() - (6 - k) * 86400000);
    const key = dayKey(d.toISOString());
    const n = sessions.filter((s) => dayKey(s.startedAt) === key).length;
    return { label: d.toLocaleDateString('tr-TR', { weekday: 'long' }), n, pct: Math.min(1, n / perDay) };
  });
  return (
    <div>
      <h2>Haftalık gelişim</h2>
      <div className="wk-bars">
        {rows.map((r) => (
          <div key={r.label} className="wk-row">
            <span className="wk-l">{r.label}</span>
            <span className="wk-track"><span style={{ width: `${r.pct * 100}%` }} /></span>
            <span className="wk-v">{r.n}/{perDay}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DoctorInstructions({ patient, assignments, week }: { patient: Patient; assignments: Assignment[]; week: number | null }) {
  const notes = assignments.filter((a) => a.notes).map((a) => ({ ex: getExercise(a.exerciseId).shortName, note: a.notes! }));
  const prec = patient.acl && week !== null ? precautions(patient.acl, week) : [];
  if (!notes.length && !prec.length) return null;
  return (
    <div>
      <h2>Doktorunuzun talimatları</h2>
      <ul className="instr">
        {notes.map((n) => <li key={n.ex + n.note}><strong>{n.ex}:</strong> {n.note}</li>)}
        {prec.map((p) => <li key={p}>⚠️ {p}</li>)}
      </ul>
    </div>
  );
}

const REM_KEY = 'orthorehab.reminders';
function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** Daily exercise reminders exported as a recurring calendar file (.ics) – works on iPhone and Android calendars without a server. */
export function Reminders({ patient }: { patient: Patient }) {
  const [times, setTimes] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(REM_KEY) ?? '["09:00","14:00","19:00"]');
    } catch {
      return ['09:00', '14:00', '19:00'];
    }
  });
  const [msg, setMsg] = useState('');
  const save = (t: string[]) => {
    setTimes(t);
    try {
      localStorage.setItem(REM_KEY, JSON.stringify(t));
    } catch {
      /* ignore */
    }
  };
  const ics = () => {
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
    const day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const url = location.href.split('#')[0] + `#/patient/${patient.id}`;
    const events = times
      .filter((t) => /^\d\d:\d\d$/.test(t))
      .map((t, i) => [
        'BEGIN:VEVENT',
        `UID:orthorehab-${patient.id}-${i}@orthorehab`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${day}T${t.replace(':', '')}00`,
        'DURATION:PT20M',
        'RRULE:FREQ=DAILY;COUNT=180',
        'SUMMARY:Diz egzersizi zamanı (OrthoRehab)',
        `DESCRIPTION:Bugünkü egzersizleriniz için uygulamayı açın: ${url}`,
        'BEGIN:VALARM',
        'TRIGGER:PT0M',
        'ACTION:DISPLAY',
        'DESCRIPTION:Egzersiz zamanı',
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n'));
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OrthoRehab AI//TR', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
    void shareOrDownload('orthorehab-hatirlatma.ics', body, 'text/calendar').then((r) => setMsg(r === 'shared' ? 'Takvim dosyası paylaşıldı.' : 'Takvim dosyası indirildi; açtığınızda telefonunuzun takvimine eklenir.'));
  };
  return (
    <div>
      <h2>Hatırlatmalar</h2>
      <p className="small muted">Egzersiz saatlerinizi seçin ve telefonunuzun takvimine ekleyin; her gün bildirim alırsınız.</p>
      <div className="row">
        {times.map((t, i) => (
          <input key={i} type="time" value={t} aria-label={`Hatırlatma ${i + 1}`} style={{ width: 120 }} onChange={(e) => save(times.map((x, k) => (k === i ? e.target.value : x)))} />
        ))}
        {times.length < 5 && <button onClick={() => save([...times, '12:00'])}>+ Saat</button>}
        {times.length > 1 && <button onClick={() => save(times.slice(0, -1))}>− Saat</button>}
      </div>
      <button className="primary" style={{ marginTop: 10 }} onClick={ics} data-testid="reminder-ics">📅 Takvimime ekle</button>
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}
