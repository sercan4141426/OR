/** Doctor target vs measured ROM per post-operative day / week (no fake zeros for missing days). */
import type { Patient, RehabProgram, SessionRecord } from './models';
import { dayKey } from './analytics';

export function measuredExercises(p: Patient): string[] {
  switch (p.surgeryType) {
    case 'tha':
      return ['hip_flexion_standing'];
    case 'shoulder':
      return ['shoulder_flexion'];
    default:
      return ['heel_slide', 'knee_flexion_standing'];
  }
}

export function metricLabel(p: Patient): string {
  return p.surgeryType === 'tha' ? 'Kalça fleksiyonu' : p.surgeryType === 'shoulder' ? 'Omuz fleksiyonu' : 'Diz fleksiyonu';
}

function postOpDay(surgeryDate: string, iso: string): number {
  const [y, m, d] = surgeryDate.split('-').map(Number);
  const a = new Date(y, m - 1, d).getTime();
  const t = new Date(iso);
  return Math.floor((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - a) / 86400000);
}

export interface DayPoint {
  day: number;
  target: number | null;
  measured: number | null;
}

export function targetVsActual(p: Patient, prog: RehabProgram | undefined, sessions: SessionRecord[], days?: number): DayPoint[] {
  if (!p.surgeryDate) return [];
  const ex = new Set(measuredExercises(p));
  const best = new Map<number, number>();
  for (const s of sessions) {
    if (!ex.has(s.exerciseId) || s.summary.bestAngle === null || s.summary.mode === 'guided') continue;
    const d = postOpDay(p.surgeryDate, s.startedAt);
    best.set(d, Math.max(best.get(d) ?? -Infinity, s.summary.bestAngle));
  }
  const today = postOpDay(p.surgeryDate, new Date().toISOString());
  const maxWeek = prog ? Math.max(...prog.weeks.map((w) => w.week)) : 0;
  const last = Math.max(today, days ?? 0, Math.max(0, ...best.keys()));
  const end = Math.max(last, prog ? Math.min(maxWeek * 7 - 1, last + 7) : last);
  const out: DayPoint[] = [];
  for (let d = 0; d <= end; d++) {
    const w = Math.floor(d / 7) + 1;
    const plan = prog?.weeks.find((x) => x.week === w) ?? (prog ? [...prog.weeks].sort((a, b) => b.week - a.week).find((x) => x.week <= w) : undefined);
    out.push({ day: d, target: plan?.targetFlexion ? plan.targetFlexion[1] : null, measured: best.get(d) ?? null });
  }
  return out;
}

export interface WeekRow {
  week: number;
  target: number | null;
  best: number | null;
  reached: boolean | null;
  adherence: number | null;
  correct: number;
  faulty: number;
  pain: number | null;
  reliability: number | null;
  change: number | null;
  lastDate: string | null;
  sessions: number;
}

export function weeklyRows(p: Patient, prog: RehabProgram | undefined, sessions: SessionRecord[]): WeekRow[] {
  if (!p.surgeryDate) return [];
  const ex = new Set(measuredExercises(p));
  const byWeek = new Map<number, SessionRecord[]>();
  for (const s of sessions) {
    const w = Math.floor(Math.max(0, postOpDay(p.surgeryDate, s.startedAt)) / 7) + 1;
    byWeek.set(w, [...(byWeek.get(w) ?? []), s]);
  }
  const weeks = new Set<number>([...(prog?.weeks.map((w) => w.week) ?? []), ...byWeek.keys()]);
  const rows: WeekRow[] = [];
  let prevBest: number | null = null;
  for (const w of [...weeks].sort((a, b) => a - b)) {
    const ss = byWeek.get(w) ?? [];
    const plan = prog?.weeks.find((x) => x.week === w);
    const target = plan?.targetFlexion ? plan.targetFlexion[1] : null;
    const ms = ss.filter((s) => ex.has(s.exerciseId) && s.summary.bestAngle !== null);
    const best = ms.length ? Math.max(...ms.map((s) => s.summary.bestAngle!)) : null;
    const perDay = plan ? plan.exercises.reduce((n, e) => n + e.timesPerDay, 0) : 0;
    const days = new Set(ss.map((s) => dayKey(s.startedAt))).size;
    const pains = ss.map((s) => s.painAfter ?? s.painBefore).filter((x): x is number => x !== undefined);
    const rel = ss.map((s) => (s.summary as { unreliableRatio?: number }).unreliableRatio).filter((x): x is number => typeof x === 'number');
    const correct = ss.reduce((n, s) => n + ((s.summary as { correctReps?: number }).correctReps ?? s.summary.repCount), 0);
    const faulty = ss.reduce((n, s) => n + ((s.summary as { faultyReps?: number }).faultyReps ?? 0), 0);
    rows.push({
      week: w,
      target,
      best,
      reached: best === null || target === null ? null : best >= target,
      adherence: perDay ? Math.min(1, ss.length / (perDay * 7)) : null,
      correct,
      faulty,
      pain: pains.length ? Math.round((pains.reduce((a, b) => a + b, 0) / pains.length) * 10) / 10 : null,
      reliability: rel.length ? 1 - rel.reduce((a, b) => a + b, 0) / rel.length : null,
      change: best !== null && prevBest !== null ? best - prevBest : null,
      lastDate: ss.length ? ss.map((s) => s.startedAt).sort().reverse()[0] : null,
      sessions: ss.length,
    });
    void days;
    if (best !== null) prevBest = best;
  }
  return rows;
}
