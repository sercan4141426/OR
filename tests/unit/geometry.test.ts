import { describe, expect, it } from 'vitest';
import { jointAngle, rotX, rotZ, vectorAngle } from '../../src/core/geometry';
import { OneEuroFilter } from '../../src/core/filters';

describe('geometry', () => {
  it('computes right and straight angles', () => {
    expect(jointAngle([1, 0, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(90);
    expect(jointAngle([1, 0, 0], [0, 0, 0], [-1, 0, 0])).toBeCloseTo(180);
    expect(vectorAngle([0, 0, 0], [1, 0, 0])).toBeNaN();
  });
  it('rotates down vector forward and sideways', () => {
    const f = rotX([0, 1, 0], 90);
    expect(f[2]).toBeCloseTo(-1);
    const s = rotZ([0, 1, 0], 90);
    expect(s[0]).toBeCloseTo(1);
  });
});

describe('OneEuroFilter', () => {
  it('reduces jitter on a constant signal', () => {
    const f = new OneEuroFilter(1, 0.02);
    let maxDev = 0;
    for (let i = 0; i < 300; i++) {
      const noisy = 50 + (i % 2 === 0 ? 3 : -3);
      const y = f.filter(noisy, i * 33);
      if (i > 30) maxDev = Math.max(maxDev, Math.abs(y - 50));
    }
    expect(maxDev).toBeLessThan(1.5);
  });
  it('tracks a ramp with limited lag', () => {
    const f = new OneEuroFilter(1.2, 0.03);
    let y = 0;
    for (let i = 0; i <= 90; i++) y = f.filter(i, i * 33);
    expect(Math.abs(y - 90)).toBeLessThan(6);
  });
});
