import { expect, it } from 'vitest';
import { wholeSentences } from '@/lib/whole';

const paper = 'WARNING\n\nEmployee: Renee\n\nWhen I called her, Renee ignored me and kept walking. She was gone for twenty minutes.\n\nHe left and he waved his hand at me.';
const claim = (text: string) => ({ id: text, text, start: paper.indexOf(text), toYou: '' });
const texts = (...parts: string[]) => wholeSentences(paper, parts.map(claim)).map((one) => one.text);

it('shows the whole sentence when it holds one accusation', () => {
  expect(texts('Renee ignored me', 'She was gone for twenty minutes.')).toEqual(['When I called her, Renee ignored me and kept walking.', 'She was gone for twenty minutes.']);
});
it('leaves two accusations in one sentence apart', () => {
  expect(texts('He left', 'he waved his hand at me')).toEqual(['He left', 'he waved his hand at me']);
});
it('does not cut off a scrap that says nothing on its own', () => {
  expect(texts('Renee ignored me', 'kept walking')).toEqual(['When I called her, Renee ignored me and kept walking.']);
});
it('keeps apart longer accusations that share a subject', () => {
  const letter = 'Luis came late on Monday, left early on Tuesday and swore at a customer.';
  const parts = ['Luis came late on Monday', 'left early on Tuesday', 'swore at a customer'].map((text) => ({ id: text, text, start: letter.indexOf(text), toYou: '' }));
  expect(wholeSentences(letter, parts)).toHaveLength(3);
});
it('keeps the exact place in the paper', () => {
  for (const one of wholeSentences(paper, [claim('Renee ignored me')])) expect(paper.slice(one.start, one.start + one.text.length)).toBe(one.text);
});

it('does not run into a heading line or stop at "Mr."', () => {
  const letter = 'Employee: Luis Ortega\nMr. Ortega left early. He was seen.';
  const [one] = wholeSentences(letter, [{ id: 'c1', text: 'left early', start: letter.indexOf('left early'), toYou: '' }]);
  expect(one.text).toBe('Mr. Ortega left early.');
});

it('leaves a heading on the same line out of the accusation', () => {
  const letter = 'Reasons for this warning: Renee ignored me when I called her. She was gone at 5:00 PM.';
  const read = (text: string) => wholeSentences(letter, [{ id: 'c1', text, start: letter.indexOf(text), toYou: '' }])[0].text;
  expect(read('Renee ignored me')).toBe('Renee ignored me when I called her.');
  expect(read('ignored me')).toBe('Renee ignored me when I called her.');
  expect(read('gone at 5:00 PM')).toBe('She was gone at 5:00 PM.');
});
