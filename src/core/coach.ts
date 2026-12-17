/**
 * Voice coach: turns engine cues + the doctor-approved programme into spoken guidance.
 * Rules: never states an exact angle when the measurement is unreliable; never pushes the patient
 * beyond the doctor's targets/limits or through pain; never suggests exercises or treatments that
 * the doctor did not approve. Pure and deterministic (unit tested).
 */
import type { Cue } from './engine/engine';
import type { FormIssueId } from './exercises';
import type { Side } from './types';

export type CoachPriority = 0 | 1 | 2 | 3;
export interface CoachUtter {
  text: string;
  clips: string[];
  priority: CoachPriority;
  key: string;
}

export interface CoachContext {
  exerciseId: string;
  exerciseName: string;
  side: Side;
  bilateral: boolean;
  /** Programme week (doctor-approved), if the exercise comes from a programme. */
  week?: number;
  surgeryLabel?: string;
  targetAngle: number;
  limitMax?: number;
  limitMin?: number;
  direction: 'increase' | 'decrease';
  reps: number;
  sets: number;
  painBefore?: number;
  doctorNote?: string;
  /** Leg/arm that should stay still (null if none). */
  stableSide: Side | null;
  armExercise: boolean;
}

const ORD = ['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci', 'dokuzuncu', 'onuncu', 'on birinci', 'on ikinci'];
const sideTr = (s: Side) => (s === 'left' ? 'sol' : 'sağ');
const cap = (t: string) => t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);

/** Angle description per exercise: [doctor target noun, current-angle sentence]. */
function angleWords(id: string): { target: string; now: (a: number) => string } {
  if (/knee|heel_slide|short_arc|squat|sit_to_stand/.test(id)) return { target: 'diz fleksiyonu', now: (a) => `Şu anda diziniz yaklaşık ${a} derece fleksiyonda.` };
  if (id === 'knee_extension_seated') return { target: 'diz açısı', now: (a) => `Şu anda diziniz yaklaşık ${a} derece bükülü.` };
  if (/hip_abduction/.test(id)) return { target: 'kalça abdüksiyonu', now: (a) => `Şu anda kalça açınız yaklaşık ${a} derece.` };
  if (/hip|straight_leg|glute/.test(id)) return { target: 'kalça açısı', now: (a) => `Şu anda kalça açınız yaklaşık ${a} derece.` };
  if (/shoulder/.test(id)) return { target: 'omuz açısı', now: (a) => `Şu anda omuz açınız yaklaşık ${a} derece.` };
  if (/elbow/.test(id)) return { target: 'dirsek fleksiyonu', now: (a) => `Şu anda dirseğiniz yaklaşık ${a} derece bükülü.` };
  return { target: 'hedef açı', now: (a) => `Şu anda açınız yaklaşık ${a} derece.` };
}

function num(n: number): string[] {
  const r = Math.round(n);
  if (r >= 1 && r <= 30) return [`n${r}`];
  const f = Math.round(r / 5) * 5;
  return f >= 35 && f <= 180 ? [`n${f}`] : [];
}

const ISSUE: Partial<Record<FormIssueId, [string, string]>> = {
  knee_lag: ['Dizinizi düz tutun.', 'keep_knee_straight'],
  trunk_lean: ['Gövdenizi yana eğmeyin.', 'trunk_lean'],
  trunk_forward_lean: ['Gövdenizi öne eğmeyin.', 'trunk_lean'],
  asymmetry: ['Ağırlığı iki bacağa eşit verin.', 'slower'],
  elbow_bent: ['Dirseğinizi düz tutun.', 'keep_knee_straight'],
  shoulder_hike: ['Omzunuzu kaldırmayın.', 'trunk_lean'],
  upper_arm_swing: ['Üst kolunuzu sabit tutun.', 'trunk_lean'],
  too_fast: ['Hareketi biraz daha yavaş yapın.', 'slower'],
  limit_exceeded: ['Doktorunuzun belirlediği hareket sınırını aşmayın.', 'limit_exceeded'],
};

/** Minimum interval per message key (ms): avoids repeating the same message. */
const INTERVAL: Record<string, number> = { compensation: 7000, stable: 6000, unreliable: 10000, limit_near: 6000, approaching: 4000, angle: 10000, target: 3000, partial: 8000, fast: 8000 };

export class VoiceCoach {
  private last = new Map<string, number>();
  private words: ReturnType<typeof angleWords>;
  constructor(private c: CoachContext) {
    this.words = angleWords(c.exerciseId);
  }

  private ok(key: string, t: number, interval = INTERVAL[key.split(':')[0]] ?? 0) {
    const l = this.last.get(key);
    if (l !== undefined && t - l < interval) return false;
    this.last.set(key, t);
    return true;
  }

  /** Spoken introduction based on the doctor-approved programme. */
  intro(): CoachUtter[] {
    const c = this.c;
    const out: CoachUtter[] = [];
    if (c.week) out.push({ text: `Merhaba, bugün rehabilitasyon programınızın ${ORD[c.week - 1] ?? c.week + '.'} haftasındasınız.`, clips: ['hello_week', `ord${c.week}`, 'week_suffix'], priority: 3, key: 'intro_week' });
    out.push({ text: `Doktorunuzun bugün için belirlediği ${this.words.target} hedefi ${c.targetAngle} derece.`, clips: ['doctor_target', ...num(c.targetAngle), 'degree'], priority: 3, key: 'intro_target' });
    const limb = c.armExercise ? 'kolunuzu' : c.bilateral ? 'bacaklarınızı' : 'bacağınızı';
    out.push({ text: `${c.bilateral ? 'İki' : cap(sideTr(c.side))} ${limb} yavaşça hareket ettirin.`, clips: [c.side === 'left' ? 'move_left_leg' : 'move_right_leg'], priority: 3, key: 'intro_move' });
    if (c.stableSide) out.push({ text: `${cap(sideTr(c.stableSide))} ${c.armExercise ? 'kolunuzu' : 'ayağınızı'} sabit tutun.`, clips: [c.stableSide === 'left' ? 'keep_left_still' : 'keep_right_still'], priority: 3, key: 'intro_stable' });
    if (c.doctorNote) out.push({ text: `Doktorunuzun notu: ${c.doctorNote}`, clips: [], priority: 3, key: 'intro_note' });
    if (c.painBefore !== undefined && c.painBefore >= 7) out.push({ text: 'Ağrınız yüksek. Hareketi zorlamayın; ağrı artarsa durun ve doktorunuza haber verin.', clips: ['pain_stop'], priority: 0, key: 'pain_high' });
    else out.push({ text: 'Egzersiz sırasında ağrı artışı hissediyorsanız durun. Hedefe ulaşamazsanız zorlamayın.', clips: ['pain_stop', 'no_force'], priority: 3, key: 'intro_pain' });
    return out;
  }

  /** Map one engine cue to speech (may return nothing because of dedupe). */
  onCue(cue: Cue, t: number, _m?: { angle: number | null; confidence: number; reliable: boolean }): CoachUtter[] {
    const c = this.c;
    const say = (text: string, clips: string[], priority: CoachPriority, key: string): CoachUtter[] => (this.ok(key, t) ? [{ text, clips, priority, key }] : []);
    switch (cue.type) {
      case 'start_ok':
        return say('Başlangıç pozisyonu doğrulandı. Hareketi yavaşça yapın.', ['start_ok'], 2, 'start_ok');
      case 'approaching':
        return say('Hedefe yaklaştınız.', ['approaching'], 3, 'approaching');
      case 'target_reached':
        return say('Hedef açınıza ulaştınız.', ['target_reached'], 2, 'target');
      case 'limit_near':
        return say('Hareket sınırına yaklaşıyorsunuz.', ['limit_near'], 0, 'limit_near');
      case 'limit_exceeded':
        return say('Doktorunuzun belirlediği hareket sınırını aşmayın.', ['limit_exceeded'], 0, 'limit_exceeded');
      case 'limit_critical':
        return [{ text: 'Durun. Hareket sınırı aşıldı. Dinlenin.', clips: ['stop_now'], priority: 0, key: 'limit_critical' }];
      case 'stable_moved':
        return c.stableSide ? say(`${cap(sideTr(c.stableSide))} ${c.armExercise ? 'kolunuzu' : 'ayağınızı'} sabit tutun.`, [c.stableSide === 'left' ? 'keep_left_still' : 'keep_right_still'], 1, 'stable') : [];
      case 'compensation': {
        const it = ISSUE[cue.issue];
        return it ? say(it[0], [it[1]], 1, `compensation:${cue.issue}`) : [];
      }
      case 'too_fast':
        return say('Hareketi biraz daha yavaş yapın.', ['slower'], 1, 'fast');
      case 'partial':
        return say('Hareket yarıda kaldı. Ağrınız yoksa devam edebilirsiniz; zorlamayın.', ['partial', 'no_force'], 2, 'partial');
      case 'hold_start':
        return [{ text: 'Tutun.', clips: ['hold'], priority: 2, key: 'hold' }];
      case 'hold_tick':
        return [{ text: String(cue.second), clips: num(cue.second), priority: 2, key: `hold_${cue.second}` }];
      case 'hold_done':
        return [{ text: 'Yavaşça bırakın.', clips: ['release'], priority: 2, key: 'release' }];
      case 'rep_ok':
      case 'rep_bad': {
        const n = cue.n;
        const inSet = ((n - 1) % c.reps) + 1;
        const setDone = n % c.reps === 0;
        const setNo = Math.ceil(n / c.reps);
        const out: CoachUtter[] = [];
        if (cue.type === 'rep_bad') {
          const it = cue.issue ? ISSUE[cue.issue] : undefined;
          out.push({ text: `Bu tekrar hatalı sayıldı. ${it ? it[0] : ''}`.trim(), clips: ['rep_bad', ...(it ? [it[1]] : [])], priority: 1, key: `rep_${n}` });
        } else out.push({ text: String(inSet), clips: num(inSet), priority: 2, key: `rep_${n}` });
        if (setDone) {
          const all = n >= c.reps * c.sets;
          out.push(
            all
              ? { text: 'Tüm setleri tamamladınız. Tebrikler.', clips: ['finished'], priority: 2, key: 'all_done' }
              : { text: `${cap(ORD[setNo - 1] ?? setNo + '.')} setinizi tamamladınız. Dinlenin.`, clips: [`ord${setNo}`, 'set_done'], priority: 2, key: `set_${setNo}` },
          );
        }
        return out;
      }
      case 'unreliable':
        return say(
          cue.reason === 'too_far' ? 'Kameraya biraz yaklaşın.' : cue.reason === 'too_close' ? 'Kameraya biraz daha uzaklaşın.' : cue.reason === 'camera_motion' ? 'Kamera hareket etti. Telefonu sabit bir yere koyun.' : 'Ölçüm güvenilir değil. Lütfen kameraya göre pozisyonunuzu düzeltin.',
          [cue.reason === 'too_far' ? 'move_closer' : cue.reason === 'too_close' ? 'move_away' : cue.reason === 'camera_motion' ? 'camera_moved' : 'unreliable'],
          1,
          'unreliable',
        );
      default:
        return [];
    }
  }

  /**
   * Occasional "your knee is at about N degrees" callout; only when the measurement is reliable and
   * confident. Rounded to 5 degrees and phrased as approximate.
   */
  angleCallout(t: number, m: { angle: number | null; confidence: number; reliable: boolean; moving: boolean }): CoachUtter[] {
    if (!m.reliable || m.angle === null || m.confidence < 0.7 || !m.moving) return [];
    if (!this.ok('angle', t)) return [];
    const a = Math.round(m.angle / 5) * 5;
    return [{ text: this.words.now(a), clips: ['current_angle', ...num(a), 'degree'], priority: 3, key: 'angle' }];
  }

  stopped(): CoachUtter[] {
    return [{ text: 'Egzersiz duraklatıldı.', clips: ['paused'], priority: 1, key: 'paused' }];
  }
}
