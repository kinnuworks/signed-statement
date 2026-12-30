import { expect, it } from 'vitest';
import { Motion, SMALL } from '../lib/motion.ts';

/** A grey picture with a bright block (a hand) and a little camera noise. */
function picture(hand: number | null) {
  const pixels = new Uint8ClampedArray(SMALL.width * SMALL.height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4) % SMALL.width;
    const y = Math.floor(i / 4 / SMALL.width);
    const here = hand !== null && x >= hand && x < hand + 10 && y > 15 && y < 27;
    pixels.fill((here ? 200 : 90) + ((i * 7919) % 9), i, i + 4);
  }
  return pixels;
}
function watch(hands: (number | null)[]) {
  const motion = new Motion();
  hands.forEach((hand, i) => motion.add(picture(hand), i * 100));
  return { still: motion.stillFor((hands.length - 1) * 100), moving: motion.movingFor((hands.length - 1) * 100) };
}
const signing = Array.from({ length: 20 }, (_, i) => 10 + (i % 5) * 6);

it('sees hands moving', () => {
  expect(watch(signing).moving).toBeGreaterThan(1500);
  expect(watch(signing).still).toBe(0);
});
it('sees them stop', () => expect(watch([...signing, ...Array(20).fill(34)]).still).toBe(2000));
it('does not take a short hold for the end', () => expect(watch([...signing, 34, 34, 34, ...signing]).moving).toBeGreaterThan(3000));
it('ignores somebody sitting still', () => expect(watch(Array(30).fill(null)).moving).toBe(0));
