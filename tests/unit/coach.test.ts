import { describe, expect, it } from 'vitest';
import { VoiceCoach, type CoachContext } from '../../src/core/coach';

const ctx: CoachContext = { exerciseId: 'heel_slide', exerciseName: 'Topuk Kaydırma', side: 'right', bilateral: false, week: 2, targetAngle: 90, limitMax: 100, direction: 'increase', reps: 3, sets: 2, stableSide: 'left', armExercise: false };
const M = { angle: 75, confidence: 0.9, reliable: true };

describe('VoiceCoach', () => {
  it('introduces the doctor-approved programme', () => {
    const t = new VoiceCoach(ctx).intro().map((u) => u.text).join(' ');
    expect(t).toContain('ikinci haftasındasınız');
    expect(t).toContain('diz fleksiyonu hedefi 90 derece');
    expect(t).toContain('Sağ bacağınızı yavaşça hareket ettirin');
    expect(t).toContain('Sol ayağınızı sabit tutun');
    expect(t).toMatch(/zorlamayın/);
  });
  it('warns and lowers pressure when pain is high', () => {
    const u = new VoiceCoach({ ...ctx, painBefore: 8 }).intro();
    expect(u.some((x) => x.priority === 0 && /Ağrınız yüksek/.test(x.text))).toBe(true);
  });
  it('gives safety messages the highest priority', () => {
    const c = new VoiceCoach(ctx);
    expect(c.onCue({ type: 'limit_exceeded' }, 0, M)[0].priority).toBe(0);
    expect(c.onCue({ type: 'limit_critical' }, 10, M)[0].text).toMatch(/Durun/);
  });
  it('does not repeat the same correction within its interval', () => {
    const c = new VoiceCoach(ctx);
    const a = c.onCue({ type: 'compensation', issue: 'knee_lag' }, 0, M);
    const b = c.onCue({ type: 'compensation', issue: 'knee_lag' }, 2000, M);
    const d = c.onCue({ type: 'compensation', issue: 'knee_lag' }, 8000, M);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(0);
    expect(d).toHaveLength(1);
  });
  it('counts reps and announces completed sets', () => {
    const c = new VoiceCoach(ctx);
    expect(c.onCue({ type: 'rep_ok', n: 1 }, 0, M)[0].text).toBe('1');
    const s = c.onCue({ type: 'rep_ok', n: 3 }, 100, M).map((u) => u.text);
    expect(s).toContain('Birinci setinizi tamamladınız. Dinlenin.');
    expect(c.onCue({ type: 'rep_ok', n: 6 }, 200, M).map((u) => u.text)).toContain('Tüm setleri tamamladınız. Tebrikler.');
  });
  it('never states an angle when the measurement is unreliable', () => {
    const c = new VoiceCoach(ctx);
    expect(c.angleCallout(0, { angle: 74, confidence: 0.9, reliable: false, moving: true })).toHaveLength(0);
    expect(c.angleCallout(0, { angle: 74, confidence: 0.4, reliable: true, moving: true })).toHaveLength(0);
    const u = c.angleCallout(0, { angle: 74, confidence: 0.9, reliable: true, moving: true });
    expect(u[0].text).toBe('Şu anda diziniz yaklaşık 75 derece fleksiyonda.');
    expect(u[0].clips).toEqual(['current_angle', 'n75', 'degree']);
  });
  it('fallback clip ids exist for every message', async () => {
    const { CLIP_TEXTS } = await import('../../src/platform/voiceClips.js');
    const c = new VoiceCoach(ctx);
    const all = [...c.intro(), ...c.onCue({ type: 'unreliable', reason: 'too_far' }, 0, M), ...c.onCue({ type: 'stable_moved' }, 0, M), ...c.onCue({ type: 'rep_bad', n: 2, issue: 'knee_lag' }, 0, M)];
    for (const u of all) for (const id of u.clips) expect(CLIP_TEXTS[id], id).toBeTruthy();
  });
});
