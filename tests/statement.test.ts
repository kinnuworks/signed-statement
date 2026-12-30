import { describe, expect, it } from 'vitest';
import { change, pageOf, readyToHand, type Change, type Statement } from '../lib/statement.ts';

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
const shown = (words = line): Change => ({ type: 'signed back', id: 'a', line: words });
const yes: Change = { type: 'said yes', id: 'a' };
const first: Change = { type: 'chose the first reading', id: 'a' };
const run = (...changes: Change[]) => changes.reduce(change, blank);

const sixLine = 'I was gone for six minutes. Mary saw me.';
const six: Change = { type: 'corrected', id: 'a', line: sixLine, from: 'five', to: 'six' };

describe('nothing leaves without a yes', () => {
  it('is not ready with no answers', () => expect(readyToHand(blank).ready).toBe(false));
  it('is not ready while a line waits', () => expect(readyToHand(run(answered, agrees)).ready).toBe(false));
  it('is not ready before the second reading', () => expect(readyToHand(run(answered, shown(), yes)).ready).toBe(false));
  it('is not ready while a name is unchecked', () => expect(readyToHand(run(answered, agrees, shown(), yes)).ready).toBe(false));
  it('is ready after a yes, an agreeing second reading and checked names', () =>
    expect(readyToHand(run(answered, agrees, shown(), yes, { type: 'name is right', id: 'a', name: 'Mary' })).ready).toBe(true));
});

describe('a second reading that tells other facts', () => {
  it('takes back an earlier yes', () => expect(run(answered, shown(), yes, differs).answers[0].step).toBe('doubt'));
  it('does not take a yes while the two are in dispute, even if the line was just signed back', () => {
    expect(run(answered, differs, shown(), yes).answers[0].step).toBe('doubt');
    expect(run(answered, shown(), differs, yes).answers[0].step).toBe('doubt');
  });
  it('takes the yes once the worker picked the first reading, and does not ask again after a correction', () => {
    const picked = run(answered, differs, first, shown(), yes);
    expect(picked.answers[0].step).toBe('yes');
    expect([six, { ...differs, of: sixLine }, shown(sixLine), yes].reduce(change, picked).answers[0]).toMatchObject({ step: 'yes', second: 'differs' });
  });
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

describe('a yes counts only for a line that was signed back in full', () => {
  it('ignores a yes before the avatar has finished', () => expect(run(answered, yes).answers[0].step).toBe('waiting'));
  it('ignores a yes for a corrected line that was not signed back again', () => {
    expect(run(answered, shown(), yes, six, yes).answers[0].step).toBe('waiting');
    expect(run(answered, shown(), yes, six, shown(sixLine), yes).answers[0].step).toBe('yes');
  });
});

describe('a part corrected by hand', () => {
  it('needs a new yes and keeps what was read', () => {
    const answer = run(answered, agrees, shown(), yes, six).answers[0];
    expect([answer.step, answer.second, answer.corrected]).toEqual(['waiting', 'reading', [{ from: 'five', to: 'six' }]]);
  });
  it('remembers the first reading when corrected twice', () => {
    const again: Change = { type: 'corrected', id: 'a', line: 'I was gone for seven minutes. Mary saw me.', from: 'six', to: 'seven' };
    expect(run(answered, six, again).answers[0].corrected).toEqual([{ from: 'five', to: 'seven' }]);
  });
  it('does not silence the second reading about the rest of the line', () => {
    const late: Change = { ...differs, of: sixLine, firstPart: 'saw me', secondPart: 'did not see me' };
    expect(run(answered, six, shown(sixLine), yes, late).answers[0]).toMatchObject({ step: 'doubt', second: 'differs' });
  });
});

it('never says two readings agree when the worker had to choose between them', () => {
  const chosen = run(answered, differs, { type: 'chose the other reading', id: 'a' });
  expect(chosen.answers[0]).toMatchObject({ second: 'differs', other: { line } });
  const fixed = change(chosen, { type: 'corrected', id: 'a', line: 'I was gone for sixty minutes.', from: 'fifty', to: 'sixty' });
  expect(change(fixed, { ...agrees, of: 'I was gone for sixty minutes.' }).answers[0].second).toBe('differs');
});

it('does not ask again about a name that was shown large when they said yes', () => {
  expect(readyToHand(run(answered, shown(), { ...yes, seen: ['five', 'Mary'] }, agrees)).ready).toBe(true);
});

it('puts a witness on the page only when the worker keeps their words, and takes them off again', () => {
  const witness = { id: 'w', claimId: 'c1', name: 'Maria', words: 'I saw Renee come back.', how: 'typed', date: '2026-12-31' } as const;
  expect(blank.witnesses).toEqual([]);
  expect(run({ type: 'kept witness', witness }).witnesses).toEqual([witness]);
  expect(run({ type: 'kept witness', witness }, { type: 'removed witness', id: 'w' }).witnesses).toEqual([]);
});

describe('the page the employer opens', () => {
  it('does not carry the reading the worker turned down', () => {
    const handed = JSON.stringify(pageOf(run(answered, differs, first, shown(), yes)));
    expect(handed).toContain(line);
    expect(handed).not.toContain('fifty');
  });
  it('carries no line without a yes', () => expect(pageOf(run(answered, agrees)).answers).toEqual([]));
});
