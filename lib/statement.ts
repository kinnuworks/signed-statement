// The statement: what the paper says, and the worker's answers beside it.
// Plain data and plain functions, so the rules that protect the worker can be tested.
import type { Claim } from './claims.ts';
import type { Box } from './witness.ts';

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
  /** The worker picked the second reading. From then on it cannot be called a second opinion. */
  tookOther: boolean;
  /** The two readings differed and the worker picked the first one. The matter is settled. */
  keptFirst?: boolean;
  other?: { line: string; firstPart: string; secondPart: string };
  /** People's names the worker has not had in front of them yet. A wrong name points at the wrong person. */
  names: string[];
  seen: string[];
  /** The exact line the avatar has finished signing back. A yes counts only for this line. */
  shown: string;
  /** What the worker corrected by hand, as read and as corrected. The employer sees both. */
  corrected: { from: string; to: string }[];
};

/** What somebody else saw, in their own words. The worker decides whether it goes on the page. */
export type Witness = { id: string; claimId: string; name: string; words: string; how: 'typed' | 'spoken' | 'signed'; date: string };

/** A question to a witness that is still open. Kept with the statement, so an answer that comes late is not lost. */
export type Ask = { claimId: string; name: string; box: Box };

export type Statement = {
  worker: string;
  paper: string;
  claims: Claim[];
  answers: Answer[];
  witnesses: Witness[];
  asks?: Ask[];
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
  | { type: 'signed back'; id: string; line: string }
  | { type: 'chose the other reading'; id: string }
  | { type: 'chose the first reading'; id: string }
  | { type: 'name is right'; id: string; name: string }
  | { type: 'left out'; id: string }
  | { type: 'added line'; claim: Claim }
  | { type: 'kept witness'; witness: Witness }
  | { type: 'removed witness'; id: string }
  | { type: 'asked witness'; ask: Ask }
  | { type: 'closed question'; id: string };

/** "Boss" is not a name to spell, even when a model lists it as one. */
const JOBS = /^(the |my )?(boss|manager|supervisor|co-?worker|colleague|steward|lawyer|owner|security|hr|human resources)$/i;
const isName = (name: string) => /^\p{Lu}/u.test(name) && !JOBS.test(name.trim());
/** Names in the line that the worker has not looked at yet. */
const unseen = (answer: Answer, names: string[]) => names.filter((name) => isName(name) && answer.line.includes(name) && !answer.seen.includes(name));

const newAnswer = { step: 'waiting', second: 'reading', other: undefined, tookOther: false, keptFirst: false, names: [], seen: [], shown: '', corrected: [] } satisfies Partial<Answer>;

export function change(statement: Statement, action: Change): Statement {
  if (action.type === 'answered') return { ...statement, answers: [...statement.answers, { ...action.answer, ...newAnswer }] };
  if (action.type === 'added line') return { ...statement, claims: [...statement.claims, action.claim].sort((a, b) => a.start - b.start) };
  if (action.type === 'left out') return { ...statement, answers: statement.answers.filter((answer) => answer.id !== action.id) };
  if (action.type === 'kept witness') return { ...statement, witnesses: [...statement.witnesses.filter((one) => one.id !== action.witness.id), action.witness] };
  if (action.type === 'removed witness') return { ...statement, witnesses: statement.witnesses.filter((one) => one.id !== action.id) };
  if (action.type === 'asked witness') return { ...statement, asks: [...(statement.asks ?? []), action.ask] };
  if (action.type === 'closed question') return { ...statement, asks: statement.asks?.filter((one) => one.box.id !== action.id) };
  return {
    ...statement,
    answers: statement.answers.map((answer) => (answer.id === action.id ? changeAnswer(answer, action) : answer)),
  };
}

function changeAnswer(answer: Answer, action: Exclude<Change, { type: 'answered' | 'left out' | 'added line' | 'kept witness' | 'removed witness' | 'asked witness' | 'closed question' }>): Answer {
  switch (action.type) {
    case 'signed again':
      return { ...answer, ...newAnswer, line: action.line };
    case 'second reading': {
      // It may arrive after the worker signed the line again. Then it is about an old recording.
      if (action.of !== answer.line || answer.tookOther || answer.keptFirst) return answer;
      const other = { line: action.line, firstPart: action.firstPart, secondPart: action.secondPart };
      // A disagreement takes back an earlier yes: the worker said yes before anyone knew.
      // Words they corrected by hand are already settled in the comparison (lib/compare.ts).
      const names = unseen(answer, action.names);
      if (action.differ) return { ...answer, step: 'doubt', second: 'differs', other, names };
      return { ...answer, second: 'agrees', other, names };
    }
    case 'second reading failed':
      return action.of === answer.line ? { ...answer, second: 'failed' } : answer;
    case 'signed back':
      return { ...answer, shown: action.line };
    case 'said yes':
      // While two readings differ, a yes could mean either. The worker picks one first.
      if (answer.shown !== answer.line || answer.step === 'doubt') return answer;
      return { ...answer, step: 'yes', seen: [...answer.seen, ...(action.seen ?? [])], names: answer.names.filter((name) => !action.seen?.includes(name)) };
    case 'corrected': {
      const before = answer.corrected.find((one) => one.to === action.from);
      const corrected = [...answer.corrected.filter((one) => one !== before), { from: before?.from ?? action.from, to: action.to }];
      // A corrected line is a new line: it is signed back again and needs a new yes.
      return { ...answer, line: action.line, step: 'waiting', second: answer.tookOther || answer.keptFirst ? 'differs' : 'reading', seen: [...answer.seen, action.to], corrected: corrected.filter((one) => one.from !== one.to) };
    }
    case 'chose the first reading':
      return { ...answer, step: 'waiting', keptFirst: true };
    case 'chose the other reading':
      // The page goes on saying that the two readings differed. The line they gave up becomes the other one.
      return answer.other
        ? {
            ...answer,
            line: answer.other.line,
            other: { line: answer.line, firstPart: answer.other.secondPart, secondPart: answer.other.firstPart },
            step: 'waiting',
            tookOther: true,
            corrected: answer.corrected.filter((one) => answer.other!.line.includes(one.to)),
          }
        : answer;
    case 'name is right':
      return { ...answer, seen: [...answer.seen, action.name], names: answer.names.filter((name) => name !== action.name) };
  }
}

/** What may leave the browser: only lines the worker said yes to, and only when nothing is still open. */
export function readyToHand(statement: Statement): { ready: boolean; why: string } {
  const open = statement.answers.filter((answer) => answer.step !== 'yes').length;
  const reading = statement.answers.filter((answer) => answer.second === 'reading').length;
  if (!statement.answers.length) return { ready: false, why: 'Answer at least one line first.' };
  if (open) return { ready: false, why: open === 1 ? 'One answer still needs your yes.' : `${open} answers still need your yes.` };
  if (reading) return { ready: false, why: 'Still reading your video a second time.' };
  if (statement.answers.some((answer) => answer.names.length)) return { ready: false, why: 'Check how the names are spelled.' };
  return { ready: true, why: '' };
}

/** What the employer's link carries: the lines the worker said yes to, and nothing they turned down.
 * Built field by field, so something added to an answer later stays home unless it is named here. */
export function pageOf(statement: Statement): Statement {
  const { worker, paper, example, date } = statement;
  return {
    worker,
    paper,
    example,
    date,
    claims: statement.claims.map(({ id, text, start }) => ({ id, text, start, toYou: '' })),
    answers: statement.answers
      .filter((answer) => answer.step === 'yes')
      .map(({ id, claimId, question, line, step, second, tookOther, corrected }) => ({
        id, claimId, question, line, step, second, tookOther, names: [], seen: [], shown: line,
        corrected: corrected.map(({ from, to }) => ({ from, to })),
      })),
    witnesses: statement.witnesses.map(({ id, claimId, name, words, how, date }) => ({ id, claimId, name, words, how, date })),
  };
}

export const witnessesTo = (statement: Statement, claimId: string) => statement.witnesses.filter((witness) => witness.claimId === claimId);
export const asksAbout = (statement: Statement, claimId: string) => (statement.asks ?? []).filter((ask) => ask.claimId === claimId);
export const answersTo = (statement: Statement, claimId: string) => statement.answers.filter((answer) => answer.claimId === claimId);
