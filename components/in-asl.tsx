// What the page says in English, signed by Sign-Speak's avatar. Recorded once, so it needs no live call.
import { Clip } from './clip';

const TITLES = {
  before: 'What to know before you answer, in ASL',
  doubt: 'Two readings do not match, in ASL',
  'hand-over': 'What the link does, in ASL',
  home: 'What this is, in ASL',
  bring: 'What to do first, in ASL',
  witness: 'What this page asks you, in ASL',
} as const;

export const InAsl = ({ clip }: { clip: keyof typeof TITLES }) => <Clip className="in-asl" src={`/asl/${clip}.mp4`} auto label={TITLES[clip]} who="An avatar signs this page" />;
