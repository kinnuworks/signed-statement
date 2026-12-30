import { describe, expect, it } from 'vitest';
import { frameFor, middle } from '../lib/framing.ts';

const wide = { width: 1280, height: 720 };
const face = (x: number, y: number, height: number) => ({ x: x - height / 2, y: y - height / 2, width: height, height });

describe('framing the signer', () => {
  it('sends the middle when no face is found', () => {
    expect(frameFor(null, wide)).toEqual(middle(wide));
    expect(middle(wide)).toEqual({ x: 160, y: 0, width: 960, height: 720 });
  });
  it('comes closer to someone standing far away', () => {
    const far = face(500, 160, 86); // 12% of the height, the size that was read as nothing
    const part = frameFor(far, wide);
    expect(86 / part.height).toBeCloseTo(0.21);
    expect(part.width / part.height).toBeCloseTo(4 / 3);
    expect(part.x + part.width / 2).toBeCloseTo(500);
  });
  it('stays inside the picture near an edge', () => {
    const part = frameFor(face(60, 60, 80), wide);
    expect(part.x).toBe(0);
    expect(part.y).toBe(0);
  });
  it('sends the whole height when the face is already large', () => {
    expect(frameFor(face(640, 200, 200), wide)).toEqual(middle(wide));
  });
  it('keeps both hands in an upright phone picture', () => {
    const part = frameFor(face(240, 200, 130), { width: 480, height: 640 });
    expect(part.x).toBeLessThan(0);
    expect(part.x + part.width).toBeGreaterThan(480);
  });
  it('holds still for a small move and follows a large one', () => {
    const first = frameFor(face(500, 160, 86), wide);
    expect(frameFor(face(515, 165, 88), wide, first)).toBe(first);
    expect(frameFor(face(800, 160, 86), wide, first)).not.toBe(first);
  });
  it('keeps the last place when the face is lost for a moment', () => {
    const first = frameFor(face(500, 160, 86), wide);
    expect(frameFor(null, wide, first)).toBe(first);
  });
});
