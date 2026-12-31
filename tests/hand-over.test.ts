import { expect, it } from 'vitest';
import { cut, join } from '../lib/hand-over.ts';
import { change, pageOf, type Statement } from '../lib/statement.ts';

it('sends a long video in pieces and puts it back together byte for byte', () => {
  const video = Uint8Array.from({ length: 10_007 }, (_, at) => (at * 31) % 251);
  const pieces = cut(video, 4_000);
  expect(pieces.map((one) => one.length)).toEqual([4_000, 4_000, 2_007]);
  expect(join(pieces)).toEqual(video);
  expect(cut(video)).toHaveLength(1);
});

it('keeps an open question to a witness until it is closed, and never shows it to the employer', () => {
  const blank: Statement = { worker: 'Renee', paper: 'You were gone.', claims: [], answers: [], witnesses: [], example: false, date: '2026-12-31' };
  const asked = change(blank, { type: 'asked witness', ask: { claimId: 'c1', name: 'Maria', box: { id: 'box1', key: 'secret-key', owner: 'secret-word' } } });
  expect(asked.asks).toHaveLength(1);
  expect(JSON.stringify(pageOf(asked))).not.toMatch(/secret|Maria/);
  expect(change(asked, { type: 'closed question', id: 'box1' }).asks).toEqual([]);
});
