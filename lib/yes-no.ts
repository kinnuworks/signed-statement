// A signed "yes" puts words on someone's record, so it has to be unmistakable.
// Single signs are often misread. Anything that is not clearly one or the other is "unclear",
// and unclear never counts as a yes.
export type Verdict = 'yes' | 'no' | 'unclear';

const NEGATIVE = /\b(no|not|never|wrong|incorrect|isn't|wasn't|didn't|don't|nope|again)\b/i;
const POSITIVE = /^(yes|yeah|yep|right|correct|exactly)\b|\bthat('s| is) (right|correct|true|what i said)\b/i;

export function readVerdict(signed: string): Verdict {
  const said = signed.replace(/[‘’]/g, "'").trim();
  if (said.split(/\s+/).length > 8) return 'unclear';
  if (NEGATIVE.test(said)) return /^no\b|\b(wrong|incorrect|not (right|correct|what i said)|isn't right)\b/i.test(said) ? 'no' : 'unclear';
  return POSITIVE.test(said) ? 'yes' : 'unclear';
}
