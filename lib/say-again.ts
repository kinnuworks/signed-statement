/**
 * In one live call the avatar signs each sentence once: the same sentence sent again is dropped without
 * a word (measured on 31 Dec 2026). That lost the question after the first answer and every "sign it
 * again". An invisible mark in front makes a repeated sentence new to the service.
 */
const MARK = '\u200b';

export class SayAgain {
  private said = new Map<string, number>();

  next(line: string): string {
    return line.replace(/[^.!?]+[.!?]*/g, (sentence) => {
      const words = sentence.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (!words) return sentence;
      const times = this.said.get(words) ?? 0;
      this.said.set(words, times + 1);
      return sentence.replace(/\S/, (first) => MARK.repeat(times) + first);
    });
  }
}
