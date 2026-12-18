import type { Assignment, SessionRecord } from './models';
import { getExercise } from '../core/exercises';

export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Sessions completed today for an assignment. */
export function sessionsToday(sessions: SessionRecord[], assignmentId: string, now = new Date()): number {
  const k = dayKey(now.toISOString());
  return sessions.filter((s) => s.assignmentId === assignmentId && dayKey(s.startedAt) === k).length;
}

/** Adherence over the last N days: completed sessions / prescribed sessions. */
export function adherence(sessions: SessionRecord[], assignments: Assignment[], days = 7, now = new Date()): number | null {
  const active = assignments.filter((a) => a.active);
  if (!active.length) return null;
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - (days - 1));
  let prescribed = 0;
  let done = 0;
  for (const a of active) {
    const start = new Date(Math.max(from.getTime(), new Date(a.createdAt).setHours(0, 0, 0, 0)));
    const nDays = Math.max(1, Math.floor((now.getTime() - start.getTime()) / 86400000) + 1);
    const want = nDays * a.timesPerDay;
    const got = sessions.filter((s) => s.assignmentId === a.id && new Date(s.startedAt) >= start).length;
    prescribed += want;
    done += Math.min(got, want);
  }
  return prescribed ? done / prescribed : null;
}

export interface RomPoint {
  date: string;
  value: number;
}

/** Best angle per day for one exercise (ROM trend). */
export function romTrend(sessions: SessionRecord[], exerciseId: string): RomPoint[] {
  const def = getExercise(exerciseId);
  const byDay = new Map<string, number>();
  for (const s of sessions) {
    if (s.exerciseId !== exerciseId || s.summary.bestAngle === null) continue;
    const k = dayKey(s.startedAt);
    const cur = byDay.get(k);
    const v = s.summary.bestAngle;
    if (cur === undefined || (def.direction === 'increase' ? v > cur : v < cur)) byDay.set(k, v);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
}

export function painTrend(sessions: SessionRecord[]): RomPoint[] {
  const byDay = new Map<string, number[]>();
  for (const s of sessions) {
    const v = s.painAfter ?? s.painBefore;
    if (v === undefined) continue;
    const k = dayKey(s.startedAt);
    byDay.set(k, [...(byDay.get(k) ?? []), v]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vs]) => ({ date, value: Math.round((vs.reduce((x, y) => x + y, 0) / vs.length) * 10) / 10 }));
}

export function sessionsToCsv(sessions: SessionRecord[], patientName: (id: string) => string): string {
  const head = ['tarih', 'hasta', 'egzersiz', 'taraf', 'kaynak', 'sure_sn', 'tekrar', 'hedef_tekrar', 'en_iyi_aci', 'ort_tepe_aci', 'hedef_aci', 'hedefe_ulasma_%', 'kalite', 'agri_once', 'agri_sonra', 'form_hatalari', 'not'];
  const esc = (v: unknown) => {
    let s = v === undefined || v === null ? '' : String(v);
    // CSV formula injection: a cell starting with = + - @ tab or CR would run as a formula
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = sessions.map((s) => [
    s.startedAt,
    patientName(s.patientId),
    getExercise(s.exerciseId).shortName,
    s.summary.side,
    s.source,
    s.summary.durationSec,
    s.summary.repCount,
    s.summary.targetReps,
    s.summary.bestAngle,
    s.summary.meanPeakAngle,
    s.summary.targetAngle,
    Math.round(s.summary.targetHitRate * 100),
    s.summary.qualityScore,
    s.painBefore,
    s.painAfter,
    Object.entries(s.summary.formIssueCounts).map(([k, v]) => `${k}:${v}`).join(' '),
    s.patientNote,
  ]);
  return [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}
