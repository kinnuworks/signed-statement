import { expect, it } from 'vitest';
import { SAID } from '../lib/witness.ts';

const good = { words: 'I saw it.', how: 'typed', date: '2026-12-31' };
it('takes a witness at their word, and at nothing else', () => {
  expect(SAID.parse({ ...good, name: 'Dana Reyes, supervisor', claimId: 'c99' })).toEqual(good);
  expect(SAID.safeParse({ ...good, words: { a: 1 } }).success).toBe(false);
  expect(SAID.safeParse({ ...good, how: 'sworn' }).success).toBe(false);
});
