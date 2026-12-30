/** With little to go on, a reading is sometimes a subtitle credit ("Captioned by aslcaptions.com"). Nobody signed that. */
export const withoutCredits = (text: string) => (/^(captions?|captioned|subtitles?|subtitled) by\b|aslcaptions/i.test(text.trim()) ? '' : text.trim());
