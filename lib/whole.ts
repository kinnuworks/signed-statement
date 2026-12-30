import type { Claim } from './claims.ts';

/**
 * A model sometimes lists half a sentence ("Renee ignored me"). When a sentence holds only one
 * accusation, show the sentence whole: the paper's words read better uncut, and nothing is added.
 */
export function wholeSentences(paper: string, claims: Claim[]): Claim[] {
  const ends = [...paper.matchAll(/[.!?](?=\s|$)|\n\s*\n/g)].map((found) => found.index + (/[.!?]/.test(found[0]) ? 1 : 0));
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
