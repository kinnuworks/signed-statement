import type { Claim } from './claims.ts';

const END = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|No))[.!?](?=\s|$)|\n\s*\n|\n(?=\s*\p{Lu})/gu;
const endsOf = (paper: string) => [...paper.matchAll(END)].map((found) => found.index + (/[.!?]/.test(found[0]) ? 1 : 0));

/** The sentences and heading lines of a stretch of the paper, with where each starts. */
export function sentencesOf(words: string): { text: string; start: number }[] {
  let from = 0;
  return [...new Set([...endsOf(words), words.length])].flatMap((end) => {
    const text = words.slice(from, end);
    const start = from + text.length - text.trimStart().length;
    from = end;
    return text.trim() ? [{ text: text.trim(), start }] : [];
  });
}

/**
 * A model sometimes lists half a sentence ("Renee ignored me"). When a sentence holds only one
 * accusation, show the sentence whole: the paper's words read better uncut, and nothing is added.
 */
export function wholeSentences(paper: string, claims: Claim[]): Claim[] {
  const ends = endsOf(paper);
  const sentence = (at: number) => {
    const from = ends.filter((end) => end <= at).at(-1) ?? 0;
    const to = ends.find((end) => end > at) ?? paper.length;
    const start = from + (paper.slice(from).match(/^\s*/)?.[0].length ?? 0);
    return { start, end: Math.max(start, to) };
  };
  return claims.map((claim) => {
    const { start, end } = sentence(claim.start);
    const alone = claims.every((other) => other === claim || other.start < start || other.start >= end);
    if (!alone || claim.start + claim.text.length > end) return claim;
    return { ...claim, start, text: paper.slice(start, end).trimEnd() };
  });
}
