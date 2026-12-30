// The example case. We wrote it, and Sign-Speak's avatar signs for the worker. The page says both.
const LEFT = 'On Monday night, my machine stopped working. I went to the office to ask for help, but nobody was there.';
const IGNORED = 'My boss was behind me. He called me. I am deaf, so I did not hear him.';

export const EXAMPLE = {
  worker: 'Renee Carter',
  paper: `WRITTEN WARNING

Employee: Renee Carter, packing, night shift
Date: 29 December 2026

On Monday 28 December, Renee left her machine without permission. When I called her, Renee ignored me and kept walking. She was gone for twenty minutes.

Leaving your post without asking is against company rules. Another incident may lead to dismissal.

Please sign below to show you have read this.`,
  /** Which clip answers which line, the English it was made from, and what to sign after a “no”. */
  clips: [
    { about: 'left her machine', first: { video: '/sample/left.mp4', signs: LEFT }, again: { video: '/sample/left.mp4', signs: LEFT } },
    { about: 'ignored me', first: { video: '/sample/ignored.mp4', signs: IGNORED }, again: { video: '/sample/ignored.mp4', signs: IGNORED } },
    { about: 'twenty minutes', first: { video: '/sample/twenty.mp4', signs: 'I was gone for five minutes, not twenty minutes. My coworker Maria saw me.' },
      again: { video: '/sample/twenty-again.mp4', signs: 'I was gone for five minutes, not twenty. My coworker Maria saw me leave and come back.' } },
  ],
  yes: '/sample/yes.mp4',
  no: '/sample/no.mp4',
} as const;
