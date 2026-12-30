// The parts of a line a reading gets wrong most often, in our test: days, numbers and names.
// They are found by plain rules, shown large, and fixed with a tap, so checking them takes little English.

export type Fact = { kind: 'day' | 'date' | 'time' | 'number' | 'name'; text: string; at: number; unit?: string };

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const WORDS = 'zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred'.split('|');
const WORD = WORDS.join('|');
const UNIT = 'minutes?|hours?|days?|weeks?|months?|years?|times?|people|boxes|box|floors?';

/** In order: an earlier rule keeps its words from a later one, so "December 28" is one date, not a number. */
const RULES: [Fact['kind'], RegExp][] = [
  ['date', new RegExp(`\\b(?:(?:${MONTHS}) \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:${MONTHS}))\\b`, 'g')],
  ['time', new RegExp(`\\b(?:\\d{1,2}:\\d{2}(?: ?[ap]\\.?m\\.?)?|\\d{1,2} ?[ap]\\.?m\\b\\.?|(?:\\d{1,2}|${WORD}) o'clock)`, 'gi')],
  ['day', new RegExp(`\\b(?:${DAYS.join('|')})\\b`, 'g')],
  // "One" is only a number when it counts something: "one hour", but not "no one was there".
  // "1,000" and "2.5" are one number each.
  ['number', new RegExp(`\\b(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(?:${WORD})|one(?= (?:${UNIT})\\b)|(?!one\\b)(?:${WORD}))\\b`, 'gi')],
];
/** A capital inside a sentence, or a first word that signed, saw or did something, is taken for a name. */
const NAME = /(?<=[a-z,;] )\p{Lu}[\p{L}'’-]+|(?<=^|[.!?] )\p{Lu}\p{Ll}+(?= (?:saw|told|said|gave|took|knows|knew|was|is|signed|asked|helped|changed|works)\b)/gu;
const NOT_NAMES = new RegExp(`^(?:${DAYS.join('|')}|${MONTHS}|Deaf|ASL|English|God|I['’]?\\w*|He|She|They|We|You|It|This|That|There|Nobody|Someone|Everyone|Who|What|Boss|Manager|Nothing|Everything)$`);

export function findFacts(line: string): Fact[] {
  const facts: Fact[] = [];
  const free = (at: number, length: number) => facts.every((fact) => at + length <= fact.at || at >= fact.at + fact.text.length);
  const add = (kind: Fact['kind'], text: string, at: number) => {
    if (!free(at, text.length)) return;
    const unit = kind === 'number' ? line.slice(at + text.length).match(new RegExp(`^ (${UNIT})\\b`, 'i'))?.[1] : undefined;
    facts.push({ kind, text, at, ...(unit && { unit }) });
  };
  for (const [kind, rule] of RULES) for (const found of line.matchAll(rule)) add(kind, found[0], found.index);
  for (const found of line.matchAll(NAME)) if (!NOT_NAMES.test(found[0])) add('name', found[0], found.index);
  return facts.sort((a, b) => a.at - b.at);
}

export const fix = (line: string, fact: Fact, to: string) => line.slice(0, fact.at) + to + line.slice(fact.at + fact.text.length);

export const valueOf = (text: string) => {
  const [tens, ones] = text.toLowerCase().split('-').map((word) => (/^\d/.test(word) ? Number(word.replaceAll(',', '')) : wordValue(word)));
  return tens + (ones ?? 0);
};
const wordValue = (word: string) => {
  const place = WORDS.indexOf(word);
  return place <= 20 ? place : place === WORDS.length - 1 ? 100 : (place - 18) * 10;
};
/** One more or one less, written the way the line writes it. */
export function step(text: string, by: 1 | -1): string {
  const value = Math.max(0, Number((valueOf(text) + by).toFixed(3)));
  if (/^\d/.test(text) || value > 20) return text.includes(',') ? value.toLocaleString('en-US') : String(value);
  return WORDS[value];
}

/** What the paper says in the same place, when it is not the same. Either may be right; the worker decides. */
export function paperSays(fact: Fact, claim: string): string | undefined {
  const same = (other: Fact) => other.kind === fact.kind && (fact.kind === 'day' || (fact.kind === 'number' && fact.unit && other.unit && single(other.unit) === single(fact.unit)));
  const others = findFacts(claim).filter(same);
  const equal = (other: Fact) => (fact.kind === 'day' ? other.text === fact.text : valueOf(other.text) === valueOf(fact.text));
  if (!others.length || others.some(equal)) return undefined;
  return others.map((other) => [other.text, other.unit].filter(Boolean).join(' ')).join(', ');
}
const single = (unit: string) => unit.toLowerCase().replace(/(?<=x)es$|s$/, '');
