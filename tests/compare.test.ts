import { expect, it } from 'vitest';
import { settle } from '../lib/compare.ts';

it('settles only the word the signer corrected', () => {
  // The case our own review found: one name was fixed, and "or" for "not" went to the employer.
  expect(settle('I was gone for five or twenty minutes. Maria saw me.', 'I was gone for five minutes, not twenty. Mary saw me.', ['Maria'])).toBe(
    'I was gone for five minutes, not twenty. Maria saw me.',
  );
});
it('puts a corrected day where the other reading has another day', () => {
  expect(settle('On Monday I went to the office.', 'On Tuesday I went home.', ['Monday'])).toBe('On Monday I went home.');
});
it('leaves the other reading alone when it has no such word', () => {
  expect(settle('Maria saw me.', 'Nobody saw me.', ['Maria'])).toBe('Nobody saw me.');
});
