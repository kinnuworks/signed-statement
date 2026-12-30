import { expect, it } from 'vitest';
import { SayAgain } from '../lib/say-again.ts';

it('marks only the sentences this call has signed before', () => {
  const call = new SayAgain();
  expect(call.next('Your boss says you left. Please tell me what happened.')).toBe('Your boss says you left. Please tell me what happened.');
  expect(call.next('Your boss says you were gone. Please tell me what happened.')).toBe('Your boss says you were gone. \u200bPlease tell me what happened.');
  expect(call.next('please tell me what happened')).toBe('\u200b\u200bplease tell me what happened');
});
it('changes nothing a person can read', () => {
  const call = new SayAgain();
  const line = 'The meeting is at 2:00 p.m. on Monday. I was gone 1.5 hours!';
  call.next(line);
  expect(call.next(line).replaceAll('\u200b', '')).toBe(line);
});
