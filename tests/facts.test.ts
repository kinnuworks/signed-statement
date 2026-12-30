import { describe, expect, it } from 'vitest';
import { findFacts, fix, paperSays, step } from '@/lib/facts';

const seen = (line: string) => findFacts(line).map((fact) => `${fact.kind}:${fact.text}`);

describe('the parts a worker can check at a glance', () => {
  it('finds days, numbers and names', () => {
    expect(seen('On Monday night, my machine stopped working. I went to the office, but no one was there.')).toEqual(['day:Monday']);
    expect(seen('I was only gone for five minutes, not twenty. My co-worker, Mary, saw me.')).toEqual(['number:five', 'number:twenty', 'name:Mary']);
    expect(seen("My boss was behind me. He called me, but I'm Deaf.")).toEqual([]);
  });
  it('keeps a date or a time in one piece', () => {
    expect(seen('On December 28 I left at 6:30.')).toEqual(['date:December 28', 'time:6:30']);
    expect(seen("I came at six o'clock with twenty-five boxes for one hour.")).toEqual(["time:six o'clock", 'number:twenty-five', 'number:one']);
  });
  it('sees a name at the start of a sentence', () => expect(seen('Brian told me to go.')).toEqual(['name:Brian']));
});

it('fixes only the tapped one', () => {
  const line = 'Five boxes on Monday, five on Friday.';
  expect(fix(line, findFacts(line)[2], 'six')).toBe('Five boxes on Monday, six on Friday.');
});

it('steps a number the way it is written', () => {
  expect([step('five', -1), step('5', 1), step('twenty', 1), step('twenty-five', -1), step('30', -1), step('zero', -1)]).toEqual(['four', '6', '21', '24', '29', 'zero']);
});

describe('against the paper', () => {
  const claim = 'On Monday 28 December, Renee was gone for twenty minutes.';
  const says = (line: string) => findFacts(line).map((fact) => paperSays(fact, claim));
  it('points out another day or another count of the same thing', () => {
    expect(says('On Friday I left for five minutes.')).toEqual(['Monday', 'twenty minutes']);
  });
  it('says nothing when they match, or count other things', () => {
    expect(says('On Monday I left for 20 minutes with three boxes.')).toEqual([undefined, undefined, undefined]);
  });
});

it('a number with a comma or a point is one number', () => {
  expect(findFacts('I packed 1,250 boxes in 2.5 hours for $1,000.').map((fact) => fact.text)).toEqual(['1,250', '2.5', '1,000']);
  expect(step('1,000', -1)).toBe('999');
  expect(step('1,250', 1)).toBe('1,251');
  expect(step('2.3', -1)).toBe('1.3');
  expect(paperSays(findFacts('I packed 1250 boxes.')[0], 'She packed 1,250 boxes.')).toBeUndefined();
});
