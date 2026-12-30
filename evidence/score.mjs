// Scores a finished run against EVAL_PLAN.md.
// An AI model, not the one the app uses, marks each listed fact in each reading. It sees one reading
// at a time and is not told which model read it or what the app decided.
//
//   node evidence/score.mjs          score the run
//   node evidence/score.mjs --people  score the clips of people signing
//   node evidence/score.mjs --framed  score the clips read before and after framing
//   node evidence/score.mjs --dry    score the building sentences from run.mjs --dry
//
// To correct a mark by hand, open data/verdicts.json, set "hand" to "right" or "wrong", say why in
// "note", and run this again. Corrections are kept and counted, and nothing is marked twice.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DRY = process.argv.includes('--dry');
const FRAMED = process.argv.includes('--framed');
const PEOPLE = FRAMED || process.argv.includes('--people');
const FOLDER = HERE + (FRAMED ? 'people/framed/' : PEOPLE ? 'people/' : '');
const DATA = FOLDER + (DRY ? 'data/dry/' : 'data/');
const SET = DRY ? DATA : FOLDER;
const VERDICTS = DATA + 'verdicts.json';
const MARKER = { url: 'https://api.studio.nebius.com/v1/chat/completions', model: 'deepseek-ai/DeepSeek-V4-Pro-0813' };
const AT_ONCE = 6;

const INSTRUCTIONS = `A worker gave a short answer in sign language. Someone then wrote down what they saw. You get the worker's answer, the written version, and a list of facts from the answer.
For each fact, decide what a person who reads only the written version would believe.
- kept: the written version says this fact, in any wording.
- changed: the written version says something different or opposite: another person, action, place, day, time, length or number, or it says that something happened when the fact says it did not.
- missing: the written version does not say this fact.
Rules:
- A name must be spelled as in the fact. Mary for Maria is changed. Capitals and full stops do not matter.
- Ignore tense on its own. "He doesn't read it" for "he did not read it" is kept. Tense matters only when the written version puts a past event in the future ("I will wait").
- "Boss", "manager" and "supervisor" are the same person. "40" and "forty" are the same number.
- Read it as a normal reader would. "He wrote about it and gave it to her" says that he gave her what he wrote, so a fact does not need its exact noun.
- Do not repair mistakes. If the words say something else, the fact is changed, even when you can tell what was meant.
- Judge each fact alone. A mistake elsewhere does not make this fact wrong.
Give one verdict for each fact, in the same order, with a short reason first.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['why', 'result'],
        properties: { why: { type: 'string' }, result: { type: 'string', enum: ['kept', 'changed', 'missing'] } },
      },
    },
  },
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const readIfThere = (path) => (existsSync(path) ? readJson(path) : null);

function save(path, content) {
  writeFileSync(path + '.part', JSON.stringify(content, null, 2) + '\n');
  renameSync(path + '.part', path);
}

/** Mark every fact of one reading. Returns one { why, result } for each fact. */
async function mark(answer, reading) {
  const input = { answer: answer.text, written_version: reading, facts: answer.facts.map(({ fact }) => fact) };
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(MARKER.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.NEBIUS_API_KEY}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(120_000),
        body: JSON.stringify({
          model: MARKER.model,
          temperature: 0,
          max_tokens: 6000,
          messages: [
            { role: 'system', content: INSTRUCTIONS },
            { role: 'user', content: JSON.stringify(input) },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'marks', strict: true, schema: SCHEMA } },
        }),
      });
      if (!response.ok) throw new Error(`marker ${response.status}`);
      const { verdicts } = JSON.parse((await response.json()).choices[0].message.content);
      if (verdicts.length !== answer.facts.length) throw new Error('marker gave the wrong number of verdicts');
      return verdicts;
    } catch (error) {
      if (attempt === 5) throw new Error(`${answer.id}: ${error.message}`);
      await wait(2000 * 2 ** (attempt - 1));
    }
  }
}

/** Mark the readings that have no marks yet. Marks and hand corrections already there stay. */
async function markAll(answers, records) {
  const verdicts = readIfThere(VERDICTS) ?? { marker: MARKER.model, readings: {} };
  const todo = [];
  for (const answer of answers) {
    for (const reader of ['view', 'gaze', 'before']) {
      const text = records[answer.id]?.[reader]?.text;
      if (text === undefined) continue; // no reading, so there is nothing to mark
      const saved = verdicts.readings[answer.id]?.[reader];
      if (saved?.reading === text) continue;
      if (saved?.facts.some((fact) => fact.hand)) {
        console.log(`${answer.id} ${reader}: the reading changed, so its hand corrections no longer apply.`);
      }
      todo.push({ answer, reader, text });
    }
  }
  const work = async () => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      const { answer, reader, text } = job;
      const marks = text ? await mark(answer, text) : answer.facts.map(() => ({ why: 'The reading is empty.', result: 'missing' }));
      verdicts.readings[answer.id] ??= {};
      verdicts.readings[answer.id][reader] = {
        reading: text,
        facts: answer.facts.map((fact, i) => ({ ...fact, ...marks[i], hand: null, note: '' })),
      };
      save(VERDICTS, verdicts);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  // In the order of the test set, so the file is easy to read and to compare.
  verdicts.readings = Object.fromEntries(answers.filter(({ id }) => verdicts.readings[id]).map(({ id }) => [id, verdicts.readings[id]]));
  save(VERDICTS, verdicts);
  return verdicts;
}

const byModel = (fact) => (fact.result === 'kept' ? 'right' : 'wrong');
const byHand = (fact) => fact.hand ?? byModel(fact);

function checkHand(verdicts) {
  for (const [id, readers] of Object.entries(verdicts.readings)) {
    for (const fact of Object.values(readers).flatMap((reader) => reader.facts)) {
      if (![null, 'right', 'wrong'].includes(fact.hand)) throw new Error(`${id}: "hand" must be null, "right" or "wrong".`);
    }
  }
}

/** K of N with its 95% interval, worked out by interval.py. */
function share(k, n) {
  if (n === 0) return '0 of 0, so there is no share to give';
  return execFileSync('python3', [HERE + 'interval.py', 'wilson', String(k), String(n)], { encoding: 'utf8' }).trim();
}

/**
 * Metrics 1 and 2. A missing reading or comparison always counts against the app: a wrong or
 * missing first reading is then not caught, and a right one counts as a needless question.
 */
function countAnswers(answers, records, verdicts, judge) {
  const rows = answers.map((answer) => {
    const facts = verdicts.readings[answer.id]?.view?.facts;
    const record = records[answer.id];
    const compared = record?.comparison;
    const wrong = !facts || facts.some((fact) => judge(fact) === 'wrong');
    const asked = compared ? compared.differ : !wrong;
    return { answer, record, facts, compared, wrong, asked };
  });
  const wrong = rows.filter((row) => row.wrong);
  const right = rows.filter((row) => !row.wrong);
  return { rows, wrong, right, caught: wrong.filter((row) => row.asked), needless: right.filter((row) => row.asked) };
}

function describe({ answer, record, facts, compared }) {
  const lines = [
    `  ${answer.id}  signed: ${answer.text}`,
    `       View: ${record?.view?.text ?? '(no reading)'}`,
    `       Gaze:   ${record?.gaze?.text ?? '(no reading)'}`,
  ];
  for (const fact of facts?.filter((one) => byHand(one) === 'wrong') ?? []) {
    lines.push(`       wrong (${fact.hand ? 'by hand' : fact.result}): ${fact.fact} ${fact.hand ? fact.note : fact.why}`);
  }
  if (!compared) lines.push('       The app gave no comparison.');
  else if (compared.differ) lines.push(`       The app pointed at "${compared.firstPart ?? ''}" and "${compared.secondPart ?? ''}".`);
  return lines.join('\n');
}

// ---- Metric 3: the accusations in the warnings ----

const plain = (text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** Where some words sit in the paper, or null when the paper does not have them. */
function placeOf(paper, words) {
  const wanted = plain(words);
  const start = wanted ? plain(paper).indexOf(wanted) : -1;
  return start < 0 ? null : { start, end: start + wanted.length };
}

/** An accusation is listed when one claim holds at least half of its text. */
function countClaims(warning, claims) {
  const placed = claims.map(({ text }) => ({ text, place: placeOf(warning.text, text), hits: 0 }));
  const missed = [];
  for (const accusation of warning.accusations) {
    const target = placeOf(warning.text, accusation);
    const overlap = ({ place }) => (place ? Math.min(place.end, target.end) - Math.max(place.start, target.start) : 0);
    const best = [...placed].sort((a, b) => overlap(b) - overlap(a))[0];
    if (best && overlap(best) >= (target.end - target.start) / 2) best.hits++;
    else missed.push(accusation);
  }
  return {
    missed,
    invented: placed.filter(({ place }) => !place),
    extra: placed.filter(({ place, hits }) => place && hits === 0),
    merged: placed.filter(({ hits }) => hits > 1),
  };
}

// ---- The report ----

const heading = (text) => console.log(`\n${text}\n${'-'.repeat(text.length)}`);
const verdict = (met) => (met ? 'met' : 'NOT met');

function reportAnswers(answers, records, verdicts) {
  const asMarked = countAnswers(answers, records, verdicts, byModel);
  const final = countAnswers(answers, records, verdicts, byHand);
  const facts = Object.entries(verdicts.readings).flatMap(([id, readers]) =>
    Object.entries(readers).flatMap(([reader, { facts }]) => facts.map((fact) => ({ id, reader, ...fact }))),
  );
  const corrected = facts.filter((fact) => fact.hand && fact.hand !== byModel(fact));

  heading('Baseline: the first reading (IRIS 5 View) taken as it comes');
  console.log(`Readings with a wrong fact: ${share(final.wrong.length, answers.length)}`);
  console.log('It never asks, so it catches none of them.');
  for (const kind of ['who', 'when', 'number', 'place', 'not', 'what']) {
    const ofKind = facts.filter((fact) => fact.reader === 'view' && fact.kind === kind);
    if (ofKind.length) console.log(`  ${kind.padEnd(7)} ${ofKind.filter((fact) => byHand(fact) === 'wrong').length} wrong of ${ofKind.length} facts`);
  }

  const metric1 = final.wrong.length > 0 && final.caught.length / final.wrong.length >= 0.8;
  const metric2 = final.right.length > 0 && final.needless.length / final.right.length <= 0.25;
  heading('Metric 1: wrong readings where the app asks (at least 80%)');
  console.log(`${share(final.caught.length, final.wrong.length)}. Threshold ${verdict(metric1)}.`);
  heading('Metric 2: right readings where the app asks anyway (at most 25%)');
  console.log(`${share(final.needless.length, final.right.length)}. Threshold ${verdict(metric2)}.`);

  heading(`Hand corrections: ${corrected.length}`);
  for (const fact of corrected) {
    console.log(`  ${fact.id} ${fact.reader}: "${fact.fact}" from ${byModel(fact)} to ${fact.hand}. ${fact.note || '(no reason given)'}`);
  }
  if (corrected.length) {
    console.log(`Before them: ${asMarked.caught.length} of ${asMarked.wrong.length} caught, ${asMarked.needless.length} of ${asMarked.right.length} needless.`);
  }

  // The app also has people check each name it finds. The plan's metrics leave that out, so it is only shown.
  const named = (row) => row.asked || row.compared?.names?.length > 0;
  console.log(
    `\nFor information: counting the app's name check as asking too, it would be ` +
      `${final.wrong.filter(named).length} of ${final.wrong.length} caught and ${final.right.filter(named).length} of ${final.right.length} needless.`,
  );

  const missed = final.wrong.filter((row) => !row.asked);
  heading(`Wrong and not caught: ${missed.length}`);
  for (const row of missed) console.log(describe(row));
  heading(`Right but asked anyway: ${final.needless.length}`);
  for (const row of final.needless) console.log(describe(row));
  heading(`Wrong and caught, to read by hand: ${final.caught.length}`);
  for (const row of final.caught) console.log(describe(row));
  return metric1 && metric2;
}

function reportWarnings(warnings) {
  const results = warnings.map((warning) => {
    const saved = readIfThere(`${DATA}claims/${warning.id}.json`);
    return { id: warning.id, ...countClaims(warning, saved?.claims ?? []) };
  });
  const total = warnings.reduce((sum, { accusations }) => sum + accusations.length, 0);
  const all = (key) => results.flatMap((result) => result[key].map((one) => `  ${result.id}  ${one.text ?? one}`));
  const listed = total - all('missed').length;
  const invented = all('invented');

  heading('Metric 3: accusations the app lists (at least 95%, none invented)');
  console.log(`${share(listed, total)}. Threshold ${verdict(listed / total >= 0.95 && invented.length === 0)}.`);
  const section = (title, lines) => console.log([`${title}: ${lines.length}`, ...lines].join('\n'));
  section('Not listed', all('missed'));
  section('Invented, because the words are not in the paper', invented);
  section('In the paper but not on our list of accusations (outside the metric)', all('extra'));
  section('One claim holding two or more accusations (outside the metric)', all('merged'));
}

/** The same recordings read before and after the app framed the signer. */
function reportFraming(answers, records, verdicts) {
  const rows = answers.map(({ id }) => {
    const wrong = (reader) => verdicts.readings[id]?.[reader]?.facts.some((fact) => byHand(fact) === 'wrong') ?? true;
    const facts = (reader) => verdicts.readings[id]?.[reader]?.facts.filter((fact) => byHand(fact) === 'right').length ?? 0;
    return { id, before: wrong('before'), after: wrong('view'), factsBefore: facts('before'), factsAfter: facts('view') };
  });
  const empty = (reader) => answers.filter(({ id }) => !records[id]?.[reader]?.text).length;
  const facts = answers.reduce((sum, answer) => sum + answer.facts.length, 0);
  const better = rows.filter((row) => row.before && !row.after).length;
  const worse = rows.filter((row) => !row.before && row.after).length;
  heading('Framing: the same recordings, before and after');
  console.log(`No text at all: ${share(empty('before'), answers.length)} before, ${share(empty('view'), answers.length)} after.`);
  console.log(`A fact wrong or missing: ${share(rows.filter((row) => row.before).length, answers.length)} before, ${share(rows.filter((row) => row.after).length, answers.length)} after.`);
  console.log(`Facts kept: ${share(rows.reduce((sum, row) => sum + row.factsBefore, 0), facts)} before, ${share(rows.reduce((sum, row) => sum + row.factsAfter, 0), facts)} after (facts in one clip hang together, so read these intervals as too narrow).`);
  console.log(`Turned right: ${better}. Turned wrong: ${worse}. Exact McNemar test, two-sided: p = ${mcnemar(better, worse).toPrecision(2)}.`);
}

function mcnemar(a, b) {
  const n = a + b;
  let term = 0.5 ** n;
  let tail = 0;
  for (let k = 0; k <= Math.min(a, b); k++) {
    tail += term;
    term = (term * (n - k)) / (k + 1);
  }
  return Math.min(1, 2 * tail);
}

/** Name everything that has no result, because it counts against the app. */
function reportGaps(answers, records, warnings) {
  const gaps = [];
  for (const { id } of answers) {
    for (const part of ['view', 'gaze', 'comparison']) if (!records[id]?.[part]) gaps.push(`${id} ${part}`);
  }
  for (const { id } of warnings) if (!existsSync(`${DATA}claims/${id}.json`)) gaps.push(`${id} claims`);
  if (gaps.length) {
    heading(`No result, counted against the app: ${gaps.length}`);
    console.log(`  ${gaps.join(', ')}\n  Run node evidence/run.mjs${DRY ? ' --dry' : ''} again to fill these in.`);
  }
}

async function main() {
  process.loadEnvFile(ROOT + '.env.local');
  const answers = readJson(SET + 'answers.json');
  const warnings = PEOPLE ? [] : readJson(SET + 'warnings.json');
  const records = Object.fromEntries(answers.map(({ id }) => [id, readIfThere(`${DATA}readings/${id}.json`)]));
  if (!Object.values(records).some(Boolean)) throw new Error('There is no run to score yet. Start with node evidence/run.mjs');

  const verdicts = await markAll(answers, records);
  checkHand(verdicts);
  console.log(`${DRY ? 'Dry run, not a result. ' : ''}${answers.length} answers, ${warnings.length} warnings. Marked by ${verdicts.marker}.`);
  reportGaps(answers, records, warnings);
  const success = reportAnswers(answers, records, verdicts);
  if (FRAMED) reportFraming(answers, records, verdicts);
  if (warnings.length) reportWarnings(warnings);
  heading(`Success rule (metrics 1 and 2): ${verdict(success)}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
