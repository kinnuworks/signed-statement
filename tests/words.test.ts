import { describe, expect, it } from 'vitest';
import { keepReal, locate, sayToWorker, speaksAsBoss, strays } from '../lib/claims.ts';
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
    expect(keepReal(paper, [{ quote: 'Renee was drunk.' }])).toEqual([]);
  });
  it('keeps the paper’s order and drops overlaps', () => {
    const claims = keepReal(paper, [
      { quote: "She didn't answer me." },
      { quote: 'Renee left her machine without permission.' },
      { quote: 'machine without permission.' },
    ]);
    expect(claims.map((claim) => claim.text)).toEqual(['Renee left her\nmachine without permission.', 'She didn’t answer me.']);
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
    // A yes with anything else in it may be a correction, so it is asked again.
    ['Yes, but it was Tuesday.', 'unclear'],
    ['Yeah, five minutes.', 'unclear'],
    ['Right after lunch.', 'unclear'],
    ["That's right, except the name.", 'unclear'],
    ["Yes, that's what I said.", 'yes'],
    ['Yes, yes, correct!', 'yes'],
    ['Exactly right.', 'yes'],
  ])('%s -> %s', (signed, verdict) => expect(readVerdict(signed)).toBe(verdict));
});

it('the interviewer never speaks as the boss', () => {
  expect(speaksAsBoss('you ignored me when I called you')).toBe(true);
  expect(speaksAsBoss('you ignored your boss when he called you')).toBe(false);
  expect(speaksAsBoss('you left your machine')).toBe(false);
});

it('does not take a bare yes from a movement the detector did not call signing', () => {
  expect(readVerdict('Yes.', false)).toBe('unclear');
  expect(readVerdict("Yeah, that's right.", false)).toBe('yes');
});

describe('the signed wording says what the paper says', () => {
  it.each([
    ['When I called her, Renee ignored me and kept walking.', 'you ignored your boss and kept walking when he called you', true],
    ['When I called her, Renee ignored me and kept walking.', 'you ignored your boss', false],
    ['She was gone for twenty minutes.', 'you were gone for twenty minutes', true],
    ['She was gone for twenty minutes.', 'you were gone for thirty minutes', false],
    ['Renee left without permission.', 'you left with permission', false],
    ['u didnt answer ur phone 3 times on Dec 3', 'you didn’t answer your phone three times on December 3', true],
    ['The walk-in was left open all night.', 'the walk-in was left open all night', true],
    ['The walk-in was left open on Monday.', 'you left the walk-in open on Monday', false],
    ['Renee was late on Tuesday.', 'you were late on Tuesday and you stole cash from the till', false],
    ['The gate was left unlocked.', 'you were drunk and the gate was left unlocked', false],
    ['You were away for twenty-five minutes.', 'you were away for twenty‑five minutes', true],
    ['I had to run the shop by myself.', 'your boss had to run the shop by yourself', false],
    ['Renee left early.', 'you hit your boss and left early', false],
    ['Renee ignored me when I called her and kept walking.', 'you ignored your boss when he called you, and you kept walking', true],
  ])('%s -> %s: %s', (quote, told, right) => expect(strays(quote, told, 'Renee Carter').length === 0).toBe(right));
  it('signs the paper itself when no wording is safe', () => {
    expect(sayToWorker({ id: 'c1', text: 'She was gone.', start: 0, toYou: '' })).toBe('The paper says: She was gone.');
  });
});

it.each(['no, yes', 'yes, no', "No, that's right."])('%s is neither a yes nor a no', (said) => expect(readVerdict(said)).toBe('unclear'));
