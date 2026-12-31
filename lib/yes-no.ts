// A signed "yes" puts words on someone's record, so it has to be unmistakable.
// Single signs are often misread. Anything that is not clearly one or the other is "unclear",
// and unclear never counts as a yes.
export type Verdict = 'yes' | 'no' | 'unclear';

const NEGATIVE = /\b(no|not|never|wrong|incorrect|isn't|wasn't|didn't|don't|nope|again)\b/i;
const WHOLE = /\bthat('s| is) (right|correct|true|what i said)\b/i;
/** The whole message has to be a yes. "Yes, but it was Tuesday" is a correction, and a correction is not a yes. */
const POSITIVE = /^((yes|yeah|yep|right|correct|exactly|true|(that|it)('s| is) (exactly )?(right|correct|true|what i said))([\s,.!]+|$))+$/i;

/** `sure` is false when only the picture moved. Then a bare "yes", the likeliest misreading of a small movement, does not count. */
export function readVerdict(signed: string, sure = true): Verdict {
  const said = signed.replace(/[‘’]/g, "'").trim();
  if (said.split(/\s+/).length > 8) return 'unclear';
  if (NEGATIVE.test(said) && (/\b(yes|yeah|yep)\b/i.test(said) || WHOLE.test(said))) return 'unclear';
  if (NEGATIVE.test(said)) return /^no\b|\b(wrong|incorrect|not (right|correct|what i said)|isn't right)\b/i.test(said) ? 'no' : 'unclear';
  if (!sure && !WHOLE.test(said)) return 'unclear';
  return POSITIVE.test(said) ? 'yes' : 'unclear';
}
