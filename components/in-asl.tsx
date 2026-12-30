// What the page says in English, signed by Sign-Speak's avatar. Recorded once, so it needs no live call.
const TITLES = {
  before: 'What to know before you answer, in ASL',
  doubt: 'Two readings do not match, in ASL',
  'hand-over': 'What the link does, in ASL',
  home: 'What this is, in ASL',
} as const;

export const InAsl = ({ clip }: { clip: keyof typeof TITLES }) => (
  <video className="in-asl" src={`/asl/${clip}.mp4`} autoPlay muted playsInline controls preload="auto" aria-label={TITLES[clip]} />
);
