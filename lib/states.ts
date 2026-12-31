// Every screen, filled with the example, so each can be looked at without a live call.
// Only the dev server shows these (app/states).
import { EXAMPLE } from './example.ts';
import type { Kept } from './hand-over.ts';
import type { Answer, Reply, Statement, Witness } from './statement.ts';
import type { Box, Said } from './witness.ts';
import type { Moment } from '@/components/studio';

const answer = (id: string, claimId: string, line: string, more: Partial<Answer> = {}): Answer => ({
  id, claimId, line, question: 'What happened?', step: 'yes', second: 'agrees', names: [], seen: [], shown: line, tookOther: false, corrected: [], ...more,
});
const left = answer('a1', 'c2', 'On Monday night, my machine stopped working. I went to the office to ask for help, but no one was there.', { corrected: [{ from: 'Wednesday', to: 'Monday' }] });
const ignored = answer('a2', 'c1', 'I’m deaf. He called me, but I didn’t hear him.');
const twenty = answer('a3', 'c3', 'I left for five minutes, not twenty. My coworker Maria saw me.', { corrected: [{ from: 'Mary', to: 'Maria' }] });
const maria: Witness = { id: 'w1', claimId: 'c3', name: 'Maria', words: 'Renee went to the office. She came back a few minutes later and asked me if I had seen the boss.', how: 'typed', date: '2026-12-31' };

const blank: Statement = { worker: EXAMPLE.worker, paper: EXAMPLE.paper, claims: EXAMPLE.claims, answers: [], witnesses: [], example: true, date: '2026-12-31' };
const waiting = { step: 'waiting', second: 'reading', corrected: [] } as const;
const wrong = { ...left, ...waiting, corrected: [], line: left.line.replace('Monday', 'Wednesday'), shown: left.line.replace('Monday', 'Wednesday') };
export const FULL: Statement = { ...blank, answers: [ignored, left, twenty], witnesses: [maria] };
export const REPLY: Reply = { words: 'Thank you, Renee. I did not know your machine was broken.', meeting: '2027-01-04T14:00', interpreter: 'booked', from: 'Paul, shift supervisor', date: '2026-12-31' };
export const VIDEOS = { a1: '/sample/left.mp4', a2: '/sample/ignored.mp4', a3: '/sample/twenty.mp4' };

export type Shown = { statement: Statement; moment: Moment; place?: number; lost?: string; problem?: string; script?: string; handing?: boolean; kept?: Kept; witness?: { box: Box; said?: Said }; videos?: Record<string, string> };
const box: Box = { id: 'example', key: 'example', owner: '' };
const asked = 'Your boss says you were gone for twenty minutes. Please tell me what happened.';

export const STUDIO: Record<string, Shown> = {
  before: { statement: blank, moment: { at: 'before' } },
  'before-camera': { statement: { ...blank, example: false }, moment: { at: 'before' } },
  waiting: { statement: blank, moment: { at: 'before' }, place: 2 },
  hello: { statement: blank, moment: { at: 'hello' } },
  choose: { statement: blank, moment: { at: 'choose' } },
  asking: { statement: blank, moment: { at: 'asking', claim: 'c3', words: asked } },
  'your-turn': { statement: { ...blank, example: false }, moment: { at: 'answering', claim: 'c3', words: asked, hands: 'watching' } },
  answering: { statement: blank, moment: { at: 'answering', claim: 'c3', words: asked, hands: 'signing' } },
  reading: { statement: blank, moment: { at: 'answering', claim: 'c3', words: asked, hands: 'reading' } },
  deciding: { statement: { ...blank, answers: [wrong] }, moment: { at: 'deciding', answer: 'a1', hands: 'off', unclear: false }, script: EXAMPLE.clips[0].first.signs },
  'deciding-camera': { statement: { ...blank, example: false, answers: [wrong] }, moment: { at: 'deciding', answer: 'a1', hands: 'watching', unclear: true } },
  doubt: { statement: { ...blank, answers: [{ ...wrong, step: 'doubt', second: 'differs', other: { line: left.line, firstPart: 'Wednesday', secondPart: 'Monday' } }] }, moment: { at: 'choose' } },
  some: { statement: { ...blank, answers: [left] }, moment: { at: 'choose' } },
  full: { statement: FULL, moment: { at: 'choose' } },
  'ask-witness': { statement: { ...blank, answers: [twenty] }, moment: { at: 'witness', claim: 'c3', name: 'Maria' }, witness: { box } },
  'witness-says': { statement: { ...blank, answers: [twenty] }, moment: { at: 'witness', claim: 'c3', name: 'Maria' }, witness: { box, said: maria } },
  'hand-over': { statement: FULL, moment: { at: 'choose' }, handing: true },
  links: { statement: FULL, moment: { at: 'choose' }, handing: true, kept: { id: 'example', key: 'example', owner: 'example' } },
  lost: { statement: { ...blank, answers: [left] }, moment: { at: 'choose' }, lost: 'The connection dropped. Your answers are still here.' },
  problem: { statement: blank, moment: { at: 'choose' }, problem: 'No signing was read. Check the light and that both hands are in the picture, then try again.' },
};
export const READER: Record<string, { reply: Reply | null; mine: boolean }> = {
  employer: { reply: null, mine: false },
  replied: { reply: REPLY, mine: false },
  'worker-waiting': { reply: null, mine: true },
  'worker-reply': { reply: REPLY, mine: true },
};
