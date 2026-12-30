// The statement: what the paper says, and the worker's answers beside it.
// Plain data and plain functions, so the rules that protect the worker can be tested.
import type { Claim } from './claims.ts';

export type Step =
  /** The avatar is signing the line back; the worker has not decided. */
  | 'waiting'
  /** The two readings tell different facts; the worker has to look again. */
  | 'doubt'
  /** The worker saw it signed back and said yes. Only these go on the page. */
  | 'yes';

export type Answer = {
  id: string;
  claimId: string;
  question: string;
  /** English as a model read it, except for the parts the worker corrected. */
  line: string;
  step: Step;
  /** Whether the second model has read the recording yet, and what it made of it. */
  second: 'reading' | 'agrees' | 'differs' | 'failed';
  other?: { line: string; firstPart: string; secondPart: string };
  names: string[];
  /** People's names the worker has not had in front of them yet. A wrong name points at the wrong person. */
  namesChecked: boolean;
  seen: string[];
  /** What the worker corrected by hand, as read and as corrected. The employer sees both. */
  corrected: { from: string; to: string }[];
};

/** What somebody else saw, in their own words. The worker decides whether it goes on the page. */
export type Witness = { id: string; claimId: string; name: string; words: string; how: 'typed' | 'spoken'; date: string };

export type Statement = {
  worker: string;
  paper: string;
  claims: Claim[];
  answers: Answer[];
  witnesses: Witness[];
  /** True for the example, whose signer is an avatar and whose case we wrote. */
  example: boolean;
  date: string;
};

export type Reply = { words: string; meeting: string; interpreter: 'booked' | 'booking' | 'no'; from: string; date: string };

export type Change =
  | { type: 'answered'; answer: Pick<Answer, 'id' | 'claimId' | 'question' | 'line'> }
  | { type: 'signed again'; id: string; line: string }
  | { type: 'second reading'; id: string; line: string; differ: boolean; firstPart: string; secondPart: string; names: string[]; of: string }
  | { type: 'second reading failed'; id: string; of: string }
  /** `seen` is what was shown large when they said yes. */
  | { type: 'said yes'; id: string; seen?: string[] }
  | { type: 'corrected'; id: string; line: string; from: string; to: string }
  | { type: 'chose the other reading'; id: string }
  | { type: 'checked names'; id: string; spelling: Record<string, string> }
  | { type: 'left out'; id: string }
  | { type: 'kept witness'; witness: Witness }
  | { type: 'removed witness'; id: string };

/** "Boss" is not a name to spell, even when a model lists it as one. */
const JOBS = /^(the |my )?(boss|manager|supervisor|co-?worker|colleague|steward|lawyer|owner|security|hr|human resources)$/i;
const isName = (name: string) => /^\p{Lu}/u.test(name) && !JOBS.test(name.trim());
/** Names in the line that the worker has not looked at yet. */
const unseen = (answer: Answer, names: string[]) => names.filter((name) => isName(name) && answer.line.includes(name) && !answer.seen.includes(name));

const newAnswer = { step: 'waiting', second: 'reading', other: undefined, names: [], namesChecked: false, seen: [], corrected: [] } satisfies Partial<Answer>;

export function change(statement: Statement, action: Change): Statement {
  if (action.type === 'answered') return { ...statement, answers: [...statement.answers, { ...action.answer, ...newAnswer }] };
  if (action.type === 'left out') return { ...statement, answers: statement.answers.filter((answer) => answer.id !== action.id) };
  if (action.type === 'kept witness') return { ...statement, witnesses: [...statement.witnesses.filter((one) => one.id !== action.witness.id), action.witness] };
  if (action.type === 'removed witness') return { ...statement, witnesses: statement.witnesses.filter((one) => one.id !== action.id) };
  return {
    ...statement,
    answers: statement.answers.map((answer) => (answer.id === action.id ? changeAnswer(answer, action) : answer)),
  };
}

function changeAnswer(answer: Answer, action: Exclude<Change, { type: 'answered' | 'left out' | 'kept witness' | 'removed witness' }>): Answer {
  switch (action.type) {
    case 'signed again':
      return { ...answer, ...newAnswer, line: action.line };
    case 'second reading': {
      // It may arrive after the worker signed the line again. Then it is about an old recording.
      if (action.of !== answer.line) return answer;
      const other = { line: action.line, firstPart: action.firstPart, secondPart: action.secondPart };
      // A disagreement takes back an earlier yes: the worker said yes before anyone knew.
      // Once they have corrected the line by hand, their word settles it.
      const names = unseen(answer, action.names);
      if (action.differ) return { ...answer, step: answer.corrected.length ? answer.step : 'doubt', second: 'differs', other, names };
      return { ...answer, second: 'agrees', other, names };
    }
    case 'second reading failed':
      return action.of === answer.line ? { ...answer, second: 'failed' } : answer;
    case 'said yes':
      return { ...answer, step: 'yes', seen: [...answer.seen, ...(action.seen ?? [])], names: answer.names.filter((name) => !action.seen?.includes(name)) };
    case 'corrected': {
      const before = answer.corrected.find((one) => one.to === action.from);
      const corrected = [...answer.corrected.filter((one) => one !== before), { from: before?.from ?? action.from, to: action.to }];
      // A corrected line is a new line: it is signed back again and needs a new yes.
      return { ...answer, line: action.line, step: 'waiting', second: 'reading', corrected: corrected.filter((one) => one.from !== one.to) };
    }
    case 'chose the other reading':
      return answer.other ? { ...answer, line: answer.other.line, step: 'waiting', second: 'agrees' } : answer;
    case 'checked names': {
      let line = answer.line;
      const corrected: Answer['corrected'] = [];
      const names = answer.names.map((name) => {
        const to = action.spelling[name]?.trim() || name;
        if (to !== name) {
          line = line.replaceAll(name, to);
          corrected.push({ from: name, to });
        }
        return to;
      });
      return { ...answer, line, names, corrected: [...answer.corrected, ...corrected], namesChecked: true };
    }
  }
}

/** What may leave the browser: only lines the worker said yes to, and only when nothing is still open. */
export function readyToHand(statement: Statement): { ready: boolean; why: string } {
  const open = statement.answers.filter((answer) => answer.step !== 'yes').length;
  const reading = statement.answers.filter((answer) => answer.second === 'reading').length;
  if (!statement.answers.length) return { ready: false, why: 'Answer at least one line first.' };
  if (open) return { ready: false, why: open === 1 ? 'One answer still needs your yes.' : `${open} answers still need your yes.` };
  if (reading) return { ready: false, why: 'Still reading your video a second time.' };
  if (statement.answers.some((answer) => answer.names.length && !answer.namesChecked)) return { ready: false, why: 'Check how the names are spelled.' };
  return { ready: true, why: '' };
}

export const witnessesTo = (statement: Statement, claimId: string) => statement.witnesses.filter((witness) => witness.claimId === claimId);
export const answersTo = (statement: Statement, claimId: string) => statement.answers.filter((answer) => answer.claimId === claimId);
