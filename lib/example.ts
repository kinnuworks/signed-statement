// The example case. We wrote it, and Sign-Speak's avatar signs for the worker. The page says both.
import type { Claim } from './claims.ts';

const LEFT = 'On Monday night, my machine stopped working. I went to the office to ask for help, but nobody was there.';
const IGNORED = 'I am deaf. He called me, but I did not hear him.';

const PAPER = `WRITTEN WARNING

Employee: Renee Carter, packing, night shift
Date: 29 December 2026

Reasons for this warning:
Renee ignored me when I called her and kept walking.
On Monday 28 December, she left her machine without permission.
She was gone for twenty minutes.

Leaving your post without asking is against company rules. Another incident may lead to dismissal.

Please sign below to show you have read this.`;
const line = (id: string, text: string, toYou: string): Claim => ({ id, text, start: PAPER.indexOf(text), toYou });

export const EXAMPLE = {
  worker: 'Renee Carter',
  paper: PAPER,
  /** Written down, so the example is the same every time. A real letter is read by a model (lib/claims.ts). */
  claims: [
    line('c1', 'Renee ignored me when I called her and kept walking.', 'you ignored him when he called you, and you kept walking'),
    line('c2', 'On Monday 28 December, she left her machine without permission.', 'you left your machine without permission on Monday 28 December'),
    line('c3', 'She was gone for twenty minutes.', 'you were gone for twenty minutes'),
  ],
  /** Which clip answers which line, the English it was made from, and what to sign after a “no”. */
  clips: [
    { about: 'left her machine', first: { video: '/sample/left.mp4', signs: LEFT }, again: { video: '/sample/left.mp4', signs: LEFT } },
    { about: 'ignored me', first: { video: '/sample/ignored.mp4', signs: IGNORED }, again: { video: '/sample/ignored.mp4', signs: IGNORED } },
    { about: 'twenty minutes', first: { video: '/sample/twenty.mp4', signs: 'I left for five minutes, not twenty. My coworker Maria saw me.' },
      again: { video: '/sample/twenty-again.mp4', signs: 'I came back after five minutes, not twenty. My coworker Maria saw me.' } },
  ],
  /** For a visitor whose network blocks live calls, or a day when the credits have run out. */
  recording: 'https://youtu.be/7ex3ZKmET8k',
  yes: '/sample/yes.mp4',
  no: '/sample/no.mp4',
};
