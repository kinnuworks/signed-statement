// The example case. We wrote it, and Sign-Speak's avatar signs for the worker. The page says both.
export const EXAMPLE = {
  worker: 'Renee Carter',
  paper: `WRITTEN WARNING

Employee: Renee Carter, packing, night shift
Date: 29 December 2026

On Monday 28 December, Renee left her machine without permission. When I called her, Renee ignored me and kept walking. She was gone for twenty minutes.

Leaving your post without asking is against company rules. Another incident may lead to dismissal.

Please sign below to show you have read this.`,
  /** Which recorded answer goes with which line of the paper, and what to sign if the first reading is wrong. */
  clips: [
    { about: 'left her machine', first: '/sample/left.mp4', again: '/sample/left.mp4' },
    { about: 'ignored me', first: '/sample/ignored.mp4', again: '/sample/ignored.mp4' },
    { about: 'twenty minutes', first: '/sample/twenty.mp4', again: '/sample/twenty-again.mp4' },
  ],
  yes: '/sample/yes.mp4',
  no: '/sample/no.mp4',
} as const;
