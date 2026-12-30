import { expect, it } from 'vitest';
import { withoutCredits } from '@/lib/credits';

it('a made-up subtitle credit is not something the worker said', () => {
  expect(withoutCredits('Captioned by aslcaptions.com')).toBe('');
  expect(withoutCredits(' Subtitles by the community')).toBe('');
  expect(withoutCredits('The video was captioned by my boss. ')).toBe('The video was captioned by my boss.');
});
