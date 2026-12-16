import { describe, expect, it } from 'vitest';
import { blockShift, diffEnergy, toGray } from '../../src/core/isometric';

function texture(w: number, h: number, ox = 0, oy = 0) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 128 + 60 * Math.sin((x + ox) / 3) + 50 * Math.cos((y + oy) / 4);
    const i = (y * w + x) * 4;
    rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
    rgba[i + 3] = 255;
  }
  return toGray(rgba, w, h);
}

describe('experimental isometric micro-motion', () => {
  it('recovers a known vertical shift of the patella patch', () => {
    const ref = texture(40, 40);
    const cur = texture(40, 40, 0, 3); // content moved 3 px up
    const r = blockShift(ref, cur, 5);
    expect(r.dy).toBe(-3);
    expect(r.dx).toBe(0);
  });
  it('is insensitive to global brightness changes', () => {
    const a = texture(32, 32);
    const b = toGray(new Uint8ClampedArray(Array.from({ length: 32 * 32 * 4 }, (_, i) => (i % 4 === 3 ? 255 : 0))), 32, 32);
    expect(diffEnergy(a, a)).toBe(0);
    expect(blockShift(a, texture(32, 32), 3).dy).toBe(0);
    expect(diffEnergy(b, b)).toBe(0);
  });
});
