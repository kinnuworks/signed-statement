// A later check, not the test in EVAL_PLAN.md: today's lib/ on the readings and letters that run already saved.
// We had seen those results by then, so this shows whether the app got better or worse, and nothing about new answers.
//
//   node --env-file=.env.local evidence/again.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findClaims } from '../lib/claims.ts';
import { compareReadings } from '../lib/compare.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const json = (path) => JSON.parse(readFileSync(HERE + path, 'utf8'));
const answers = json('answers.json');
const warnings = json('warnings.json');
const marks = json('data/verdicts.json').readings;
const share = (k, n) => execFileSync('python3', [HERE + 'interval.py', 'wilson', String(k), String(n)], { encoding: 'utf8' }).trim();

async function all(list, work, atOnce = 3) {
  const rows = [];
  const todo = list.map((one, i) => [one, i]);
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      for (let attempt = 1; ; attempt++) {
        try { rows[job[1]] = await work(job[0]); break; }
        catch (error) {
          if (attempt === 4) { rows[job[1]] = { id: job[0].id, failed: error.message }; break; }
          await new Promise((resolve) => setTimeout(resolve, 5000 * attempt));
        }
      }
    }
  }));
  return rows;
}

const readings = await all(answers, async ({ id }) => {
  const { view, gaze } = json(`data/readings/${id}.json`);
  const wrong = marks[id].view.facts.some((fact) => (fact.hand ?? (fact.result === 'kept' ? 'right' : 'wrong')) === 'wrong');
  const { differ, firstPart, secondPart } = await compareReadings(view.text, gaze.text);
  return { id, wrong, asked: differ, firstPart, secondPart };
});
const plain = (text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const letters = await all(warnings, async ({ id, text, accusations }) => {
  const { claims } = await findClaims(text);
  const missed = accusations.filter((one) => {
    const from = plain(text).indexOf(plain(one));
    return !claims.some((claim) => {
      const start = plain(text).indexOf(plain(claim.text));
      return Math.min(start + plain(claim.text).length, from + plain(one).length) - Math.max(start, from) >= plain(one).length / 2;
    });
  });
  return { id, accusations: accusations.length, listed: claims.length, missed, unworded: claims.filter(({ toYou }) => !toYou).length };
});

writeFileSync(HERE + 'data/again.json', JSON.stringify({ commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), readings, letters }, null, 2) + '\n');
const wrong = readings.filter((row) => row.wrong);
const right = readings.filter((row) => !row.wrong);
const total = letters.reduce((sum, row) => sum + row.accusations, 0);
const found = total - letters.reduce((sum, row) => sum + (row.missed?.length ?? row.accusations), 0);
console.log('failed', [...readings, ...letters].filter((row) => row.failed).map(({ id, failed }) => `${id}: ${failed}`));
console.log('caught  ', share(wrong.filter((row) => row.asked).length, wrong.length));
console.log('needless', share(right.filter((row) => row.asked).length, right.length));
console.log('accusations', share(found, total), letters.flatMap((row) => row.missed ?? []));
console.log('listed', letters.reduce((sum, row) => sum + (row.listed ?? 0), 0), 'lines without a safe wording', letters.reduce((sum, row) => sum + (row.unworded ?? 0), 0));
