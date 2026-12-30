// Turn a written warning into the separate things it accuses someone of.
// Every accusation is shown in the paper's own words: anything the model did not copy
// exactly from the paper is thrown away.
import { askModel, list, shape, text } from './model.ts';

export type Claim = {
  id: string;
  /** The exact words from the paper. */
  text: string;
  /** Where those words start in the paper. */
  start: number;
  /** The same accusation said to the worker ("you left your machine"), for signing. */
  toYou: string;
};

const INSTRUCTIONS = `You read a written warning that an employer gave to a worker.
List every separate thing it says the worker did, failed to do, or how long or how often. A worker should be able to answer each one on its own.
- quote: copied character for character from the paper. Take the whole sentence, with its day and time. Only when one sentence makes two different accusations, take one clause for each. Never join, shorten or correct words.
- to_you: the quote told to the worker by a neutral interviewer, in short plain English, starting with "you", past tense. "You" is the worker. The writer and the supervisor are "your boss", then "he", "she" or "they" as the paper has it, or "your boss" again. Never write "I", "me" or "my". Keep every day, time, number, name and "not" that is in the quote. Add nothing that is not in the quote.
  Example: "I told Sam twice to stay and Sam left." becomes "you left after your boss told you twice to stay".
Leave out: the title, names and dates in the heading, company rules, what will happen next, praise, requests to sign.
If the paper says nothing against the worker, return an empty list.`;

type Found = { claims: { quote: string; to_you: string }[] };

/** Straight and curly quotes, and line breaks, may differ between the paper and the copy. */
const plain = (value: string) => value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s/g, ' ');

/** Find the quote in the paper and return the paper's own characters. */
export function locate(paper: string, quote: string): { text: string; start: number } | null {
  const wanted = plain(quote.trim());
  if (wanted.length < 4) return null;
  const start = plain(paper).indexOf(wanted);
  return start < 0 ? null : { text: paper.slice(start, start + wanted.length), start };
}

/** Keep only accusations that are really in the paper, in the paper's order, without overlaps. */
export function keepReal(paper: string, found: Found['claims']): Claim[] {
  const placed = found
    .map((claim) => ({ place: locate(paper, claim.quote), toYou: claim.to_you.trim() }))
    .filter((claim) => claim.place !== null)
    .map((claim) => ({ ...claim.place!, toYou: claim.toYou }))
    .sort((a, b) => a.start - b.start);
  const kept: Claim[] = [];
  for (const claim of placed) {
    const last = kept.at(-1);
    if (last && claim.start < last.start + last.text.length) continue;
    kept.push({ id: `c${kept.length + 1}`, ...claim });
  }
  return kept;
}

/** The interviewer must never sound like the accuser. */
export const speaksAsBoss = (line: string) => /\b(I|me|my|mine|we|us|our)\b/.test(line);

export async function findClaims(paper: string): Promise<{ claims: Claim[] }> {
  const schema = shape({ claims: list(shape({ quote: text, to_you: text })) });
  let found = await askModel<Found>(INSTRUCTIONS, paper, schema);
  if (found.claims.some((claim) => speaksAsBoss(claim.to_you))) {
    found = await askModel<Found>(INSTRUCTIONS, `${paper}\n\n(Reminder: to_you never uses "I", "me" or "my" for the boss.)`, schema);
  }
  // Better to say less than to sign a line as if the avatar were the boss.
  const safe = found.claims.map((claim) => (speaksAsBoss(claim.to_you) ? { ...claim, to_you: 'you did what this line says' } : claim));
  return { claims: keepReal(paper, safe) };
}
