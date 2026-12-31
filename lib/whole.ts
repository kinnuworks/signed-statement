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
 * The same goes for a sentence cut so that one part is only a scrap ("kept walking").
 */
export function wholeSentences(paper: string, claims: Claim[]): Claim[] {
  const ends = endsOf(paper);
  const sentence = (at: number) => {
    const from = ends.filter((end) => end <= at).at(-1) ?? 0;
    const to = ends.find((end) => end > at) ?? paper.length;
    // A photo may be read with a heading on the same line: "Reasons for this warning: Renee ignored me".
    const heading = paper.slice(from, at).match(/^.*:\s+(?=\p{Lu}|$)/su)?.[0].length ?? 0;
    const start = from + (heading || (paper.slice(from).match(/^\s*/)?.[0].length ?? 0));
    return { start, end: Math.max(start, to) };
  };
  const taken = new Set<number>();
  return claims.flatMap((claim) => {
    const { start, end } = sentence(claim.start);
    const parts = claims.filter((other) => other.start >= start && other.start < end);
    if (parts.some((part) => part.start + part.text.length > end)) return [claim];
    if (parts.length > 1 && !parts.some(isScrap)) return [claim];
    if (taken.has(start)) return [];
    taken.add(start);
    return [{ ...claim, start, text: paper.slice(start, end).trimEnd() }];
  });
}

/** "kept walking" cannot be answered without the words before it. "He left" can. */
const isScrap = ({ text }: Claim) => text.split(/\s+/).length <= 3 && !/^(\p{Lu}|(he|she|they|it|you|the|a|an|his|her|their|your|no)\b)/u.test(text);
