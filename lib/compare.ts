// Two IRIS 5 models read the same recorded answer. When they tell different facts,
// the worker is asked. The app never picks a side and never rewrites a line.
import { askModel, list, shape, text, yesNo } from './model.ts';

export type Comparison = {
  /** True when the two readings tell different facts. */
  differ: boolean;
  /** The words that disagree, copied from each reading. */
  firstPart: string;
  secondPart: string;
  /** People's names in either reading. Signed names are easily misspelled, so each is checked. */
  names: string[];
};

const INSTRUCTIONS = `Two readings, a and b, of the same signed answer. It will go into a written statement about something at work.
differ is true when a reader would believe different facts: another person, action, place, day, time, length or number; or one says it happened and the other says it did not; or one leaves out a person, a time, a number or a "not" that the other has.
differ is false when only the wording, the word order, the tense, or he/she/they changes, or when one is just less detailed about what somebody was doing.
a_part and b_part: the words that disagree, copied exactly from each reading, or "" when that reading has nothing there.
names: every person's name that appears in a or b, copied exactly. Not job titles.`;

type Answer = { why: string; a_part: string; b_part: string; differ: boolean; names: string[] };

export async function compareReadings(first: string, second: string): Promise<Comparison> {
  const a = first.trim();
  const b = second.trim();
  // One model saw nothing: that is a disagreement, and needs no model to say so.
  if (!a || !b) return { differ: true, firstPart: a, secondPart: b, names: [] };
  const answer = await askModel<Answer>(
    INSTRUCTIONS,
    JSON.stringify({ a, b }),
    shape({ why: text, a_part: text, b_part: text, differ: yesNo, names: list(text) }),
  );
  return {
    differ: answer.differ,
    firstPart: a.includes(answer.a_part) ? answer.a_part : '',
    secondPart: b.includes(answer.b_part) ? answer.b_part : '',
    names: [...new Set(answer.names)].filter((name) => name && (a.includes(name) || b.includes(name))),
  };
}
