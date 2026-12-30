import { describe, expect, it } from 'vitest';
import { keepReal, locate, speaksAsBoss } from '../lib/claims.ts';
import { readVerdict } from '../lib/yes-no.ts';

const paper = 'WRITTEN WARNING\nOn Monday 28 December, Renee left her\nmachine without permission. She didn’t answer me.';

describe('accusations come from the paper', () => {
  it('finds a quote across a line break and returns the paper’s own characters', () => {
    expect(locate(paper, 'Renee left her machine without permission.')?.text).toBe('Renee left her\nmachine without permission.');
  });
  it('accepts a straight apostrophe for a curly one', () => {
    expect(locate(paper, "She didn't answer me.")?.text).toBe('She didn’t answer me.');
  });
  it('drops an accusation the paper does not make', () => {
    expect(keepReal(paper, [{ quote: 'Renee was drunk.', to_you: 'you were drunk' }])).toEqual([]);
  });
  it('keeps the paper’s order and drops overlaps', () => {
    const claims = keepReal(paper, [
      { quote: "She didn't answer me.", to_you: 'b' },
      { quote: 'Renee left her machine without permission.', to_you: 'a' },
      { quote: 'machine without permission.', to_you: 'a again' },
    ]);
    expect(claims.map((claim) => claim.toYou)).toEqual(['a', 'b']);
  });
});

describe('a signed yes is never guessed', () => {
  it.each([
    ['Yes, that is right.', 'yes'],
    ["That's right.", 'yes'],
    ['Yes.', 'yes'],
    ["No, that's wrong.", 'no'],
    ['No.', 'no'],
    ['That is not right.', 'no'],
    ["Yes, no, that isn't it.", 'unclear'],
    ['This is my name sign.', 'unclear'],
    ["That's where I'm going to", 'unclear'],
    ['That is right next to the office where I was working on Monday night.', 'unclear'],
    ['', 'unclear'],
  ])('%s -> %s', (signed, verdict) => expect(readVerdict(signed)).toBe(verdict));
});

it('the interviewer never speaks as the boss', () => {
  expect(speaksAsBoss('you ignored me when I called you')).toBe(true);
  expect(speaksAsBoss('you ignored your boss when he called you')).toBe(false);
  expect(speaksAsBoss('you left your machine')).toBe(false);
});
