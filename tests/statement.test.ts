import { describe, expect, it } from 'vitest';
import { change, readyToHand, type Change, type Statement } from '../lib/statement.ts';

const blank: Statement = {
  worker: 'Renee',
  paper: 'She was gone for twenty minutes.',
  claims: [{ id: 'c1', text: 'She was gone for twenty minutes.', start: 0, toYou: 'you were gone for twenty minutes' }],
  answers: [],
  witnesses: [],
  example: true,
  date: '2026-12-30',
};
const line = 'I was gone for five minutes. Mary saw me.';
const answered: Change = { type: 'answered', answer: { id: 'a', claimId: 'c1', question: 'What happened?', line } };
const agrees: Change = { type: 'second reading', id: 'a', of: line, line: 'I was gone five minutes. Mary saw me.', differ: false, firstPart: '', secondPart: '', names: ['Mary'] };
const differs: Change = { ...agrees, line: 'I was gone for fifty minutes.', differ: true, firstPart: 'five', secondPart: 'fifty' };
const run = (...changes: Change[]) => changes.reduce(change, blank);

describe('nothing leaves without a yes', () => {
  it('is not ready with no answers', () => expect(readyToHand(blank).ready).toBe(false));
  it('is not ready while a line waits', () => expect(readyToHand(run(answered, agrees)).ready).toBe(false));
  it('is not ready before the second reading', () => expect(readyToHand(run(answered, { type: 'said yes', id: 'a' })).ready).toBe(false));
  it('is not ready while a name is unchecked', () => expect(readyToHand(run(answered, agrees, { type: 'said yes', id: 'a' })).ready).toBe(false));
  it('is ready after a yes, an agreeing second reading and checked names', () =>
    expect(readyToHand(run(answered, agrees, { type: 'said yes', id: 'a' }, { type: 'checked names', id: 'a', spelling: {} })).ready).toBe(true));
});

describe('a second reading that tells other facts', () => {
  it('takes back an earlier yes', () => expect(run(answered, { type: 'said yes', id: 'a' }, differs).answers[0].step).toBe('doubt'));
  it('never changes the line by itself', () => expect(run(answered, differs).answers[0].line).toBe(line));
  it('asks for a new yes when the worker picks the other reading', () => {
    const answer = run(answered, differs, { type: 'chose the other reading', id: 'a' }).answers[0];
    expect([answer.line, answer.step]).toEqual(['I was gone for fifty minutes.', 'waiting']);
  });
  it('is ignored when it is about an older recording', () => {
    const answer = run(answered, { type: 'signed again', id: 'a', line: 'Five minutes.' }, differs).answers[0];
    expect([answer.step, answer.second]).toEqual(['waiting', 'reading']);
  });
});

it('keeps both spellings of a name the worker corrected', () => {
  const answer = run(answered, agrees, { type: 'checked names', id: 'a', spelling: { Mary: 'Maria' } }).answers[0];
  expect(answer.line).toBe('I was gone for five minutes. Maria saw me.');
  expect(answer.corrected).toEqual([{ from: 'Mary', to: 'Maria' }]);
});

describe('a part corrected by hand', () => {
  const five: Change = { type: 'corrected', id: 'a', line: 'I was gone for six minutes. Mary saw me.', from: 'five', to: 'six' };
  it('needs a new yes and keeps what was read', () => {
    const answer = run(answered, agrees, { type: 'said yes', id: 'a' }, five).answers[0];
    expect([answer.step, answer.second, answer.corrected]).toEqual(['waiting', 'reading', [{ from: 'five', to: 'six' }]]);
  });
  it('remembers the first reading when corrected twice', () => {
    const again: Change = { type: 'corrected', id: 'a', line: 'I was gone for seven minutes. Mary saw me.', from: 'six', to: 'seven' };
    expect(run(answered, five, again).answers[0].corrected).toEqual([{ from: 'five', to: 'seven' }]);
  });
  it('is not overruled by a second reading', () => {
    const late: Change = { ...differs, of: 'I was gone for six minutes. Mary saw me.' };
    expect(run(answered, five, { type: 'said yes', id: 'a' }, late).answers[0]).toMatchObject({ step: 'yes', second: 'differs' });
  });
});

it('does not ask again about a name that was shown large when they said yes', () => {
  expect(readyToHand(run(answered, { type: 'said yes', id: 'a', seen: ['five', 'Mary'] }, agrees)).ready).toBe(true);
});

it('puts a witness on the page only when the worker keeps their words, and takes them off again', () => {
  const witness = { id: 'w', claimId: 'c1', name: 'Maria', words: 'I saw Renee come back.', how: 'typed', date: '2026-12-31' } as const;
  expect(blank.witnesses).toEqual([]);
  expect(run({ type: 'kept witness', witness }).witnesses).toEqual([witness]);
  expect(run({ type: 'kept witness', witness }, { type: 'removed witness', id: 'w' }).witnesses).toEqual([]);
});
