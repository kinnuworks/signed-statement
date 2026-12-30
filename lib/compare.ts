// Two IRIS 5 models read the same recorded answer. When they tell different facts,
// the worker is asked. The app never picks a side and never rewrites a line.
import { findFacts, fix } from './facts.ts';
import { askModel, list, shape, text, yesNo } from './model.ts';

export type Comparison = {
  /** True when the two readings tell different facts. */
  differ: boolean;
  /** The words that disagree, copied from each reading. */
  firstPart: string;
  secondPart: string;
  /** The second reading with the signer's corrections in it. */
  compared: string;
  /** People's names in either reading. Signed names are easily misspelled, so each is checked. */
  names: string[];
};

const INSTRUCTIONS = `Two readings, a and b, of the same signed answer. It will go into a written statement about something at work. Decide whether a manager who read only a would believe different facts from one who read only b.
differ is true when:
- a person, action, thing, place, day, time, length or number is different;
- one says it happened and the other says it did not;
- one names a person, a time, a number, a "not", or a reason ("because", "I'm deaf, so") that is missing from the other.
differ is false when the only differences are:
- wording, word order, or 5 against five;
- a unit said once in one and twice in the other: "five minutes, not twenty" and "5 minutes, not 20 minutes" are the same;
- the tense: "sees" and "saw", "is" and "was" are the same here;
- he, she or they;
- how somebody stood, moved or called, when who did what stays the same.
a_part and b_part: the words that disagree, copied exactly from each reading, or "" when that reading has nothing there. Both are "" when differ is false.
names: every person's name that appears in a or b, copied exactly. Not job titles.`;

type Answer = { why: string; a_part: string; b_part: string; differ: boolean; names: string[] };

/**
 * Put the signer's corrections into the other reading, in the same place: the second day for the
 * second day, the first name for the first name. What is left to compare is what they have not settled.
 */
export function settle(first: string, second: string, settled: string[]): string {
  let now = second;
  for (const word of settled) {
    const mine = findFacts(first);
    const fact = mine.find((one) => one.text === word);
    if (!fact) continue;
    const place = mine.filter((one) => one.kind === fact.kind).indexOf(fact);
    const theirs = findFacts(now).filter((one) => one.kind === fact.kind);
    // With more or fewer of them there is no "same place", and the difference is worth asking about.
    if (theirs.length === mine.filter((one) => one.kind === fact.kind).length) now = fix(now, theirs[place], word);
  }
  return now;
}

/** `settled` holds the words the signer corrected by hand. Their word stands, but only for those words. */
export async function compareReadings(first: string, second: string, settled: string[] = []): Promise<Comparison> {
  const a = first.trim();
  const b = settle(a, second.trim(), settled);
  // One model saw nothing: that is a disagreement, and needs no model to say so.
  if (!a || !b) return { differ: true, firstPart: a, secondPart: b, compared: b, names: [] };
  const answer = await askModel<Answer>(
    INSTRUCTIONS,
    JSON.stringify({ a, b }),
    shape({ why: text, a_part: text, b_part: text, differ: yesNo, names: list(text) }),
  );
  const firstPart = a.includes(answer.a_part) ? answer.a_part : '';
  const secondPart = b.includes(answer.b_part) ? answer.b_part : '';
  return {
    // A difference nobody can point to is not one the worker can settle.
    differ: answer.differ && Boolean(firstPart || secondPart),
    firstPart,
    secondPart,
    compared: b,
    names: [...new Set(answer.names)].filter((name) => name && (a.includes(name) || b.includes(name))),
  };
}
