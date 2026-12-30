// Runs the test in EVAL_PLAN.md: an avatar signs each answer, two IRIS 5 models read the clip,
// and the app's own code compares the readings and lists the accusations in each warning.
// This costs money. It saves after every step, so running it again picks up where it stopped.
//
// Needs Node 26 and ffmpeg, and the keys in .env.local.
//
//   node evidence/run.mjs          the 60 answers and 20 warnings
//   node evidence/run.mjs --people the 60 clips of people signing, from people/PLAN.md
//   node evidence/run.mjs --framed 40 more clips of people, before and after framing, from people/framed/PLAN.md
//   node evidence/run.mjs --dry    two building sentences and one building warning, to prove the plumbing
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DRY = process.argv.includes('--dry');
const FRAMED = process.argv.includes('--framed'); // more people, read before and after the app frames them, see people/framed/PLAN.md
const PEOPLE = FRAMED || process.argv.includes('--people'); // people sign instead of an avatar, see people/PLAN.md
const SET = HERE + (FRAMED ? 'people/framed/' : PEOPLE ? 'people/' : '');
const DATA = SET + (DRY ? 'data/dry/' : 'data/');
const PUBLIC_CLIPS = 'https://huggingface.co/datasets/facebook/2M-Flores-ASL/resolve/b450c1a427738e78f06362fc4619674f5d74f774/';
const API = 'https://api.sign-speak.com/v1';
const AT_ONCE = 6;
const POLL_MS = 2000; // 6 answers with 2 readings each stay well under 600 requests a minute
const JOB_LIMIT_MS = 5 * 60_000;
const READERS = { view: 'iris.5.view', gaze: 'iris.5.gaze', ...(FRAMED && { before: 'iris.5.view' }) };
const AVATARS = ['v2-subject-2', 'v2-subject-3']; // taken in turn, so each signs half

// Sentences from the prototype. They are not in the test set.
const DRY_ANSWERS = [
  {
    id: 'D01',
    text: 'I never ignored my boss. Nobody told me he was calling me.',
    facts: [
      { kind: 'not', fact: 'The worker never ignored the boss.' },
      { kind: 'not', fact: 'Nobody told the worker that the boss was calling.' },
    ],
  },
  {
    id: 'D02',
    text: 'I wrote a note about the machine and gave it to my boss. He did not read it.',
    facts: [
      { kind: 'what', fact: 'The worker wrote a note about the machine.' },
      { kind: 'who', fact: 'The worker gave the note to the boss.' },
      { kind: 'not', fact: 'The boss did not read the note.' },
    ],
  },
];
const DRY_WARNINGS = [
  {
    id: 'DW1',
    text: 'Written warning. On Monday you left your machine without permission. You ignored your supervisor when he called you. All staff must ask before they leave their place. A second warning may lead to a suspension.',
    accusations: ['you left your machine without permission', 'You ignored your supervisor when he called you'],
  },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const run = promisify(execFile);
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

/** Write to a side file first, so a crash never leaves half a file. */
function save(path, content) {
  const body = Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2) + '\n';
  writeFileSync(path + '.part', body);
  renameSync(path + '.part', path);
}

/** A problem that trying again cannot fix, such as a used-up quota. It ends the whole run. */
class Stop extends Error {}

/** One API request. Busy servers and network errors are tried again, waiting longer each time. */
async function request(method, path, body) {
  // The same key on every try, so a repeated request never makes or bills a second job.
  const headers = { Authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'Content-Type': 'application/json' };
  if (method === 'POST') headers['Idempotency-Key'] = randomUUID();
  for (let attempt = 1; ; attempt++) {
    let problem;
    let pause = 1000 * 2 ** (attempt - 1);
    try {
      const response = await fetch(API + path, {
        method,
        headers,
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
      const json = await response.json().catch(() => null);
      if (response.ok && json) return json;
      const code = json?.error?.code ?? '';
      problem = `${method} ${path.split('/').slice(0, 3).join('/')} ${response.status} ${code}`.trim();
      if ([401, 402, 403].includes(response.status) || code === 'quota_exceeded') throw new Stop(problem);
      if (response.status < 500 && response.status !== 429 && !response.ok) throw new Error(problem, { cause: 'final' });
      pause = Math.max(pause, 1000 * (Number(response.headers.get('retry-after')) || 0));
    } catch (error) {
      if (error instanceof Stop || error.cause === 'final') throw error;
      problem ??= [error.message, error.cause?.message].filter(Boolean).join(': ');
    }
    if (attempt === 6) throw new Error(problem);
    await wait(pause);
  }
}

/** Start a job and wait for it. A job that fails or hangs is sent again, three times in all. */
async function runJob(path, body) {
  let problem;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const deadline = Date.now() + JOB_LIMIT_MS;
    let job = await request('POST', path, body);
    while (!['completed', 'failed', 'canceled'].includes(job.status) && Date.now() < deadline) {
      await wait(POLL_MS);
      job = await request('GET', `${path}/${job.id}`);
    }
    if (job.status === 'completed') return job;
    problem = `${path} ended as ${job.status} ${job.error?.code ?? ''}`.trim();
  }
  throw new Error(problem);
}

/** Try something else that can fail for a moment: a download, or a call to the app's own code. */
async function threeTimes(work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(4000 * attempt);
    }
  }
}

async function makeClip(text, avatar, file) {
  const job = await runJob('/sign/generations', { model: 'slg.3.md', input: { text }, avatar });
  const video = await threeTimes(async () => {
    const response = await fetch(job.output.url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`clip download ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  });
  // The avatar arrives as about 20 MB for 5 seconds, and uploads that big were cut off.
  // This makes it the size of a webcam recording.
  save(file + '.raw', video);
  const small = ['-vf', 'scale=640:-2,fps=30', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20'];
  await run('ffmpeg', ['-v', 'error', '-y', '-i', file + '.raw', '-an', ...small, '-f', 'mp4', file + '.part']);
  renameSync(file + '.part', file);
  rmSync(file + '.raw');
  const { url, ...output } = job.output; // the link expires, so it is not worth keeping
  return { ...job, output };
}

/** A public recording of a person, made the size of a webcam picture. */
async function fetchClip(source, file) {
  const small = ['-vf', 'scale=640:-2,fps=30', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20'];
  if (FRAMED) return frameClip(source, file);
  await threeTimes(() => run('ffmpeg', ['-v', 'error', '-y', '-i', PUBLIC_CLIPS + source, '-an', ...small, '-f', 'mp4', file + '.part']));
  renameSync(file + '.part', file);
  return { source };
}

/** The same recording twice, as the app sent it before (the middle) and as it sends it now (around the face). */
async function frameClip(source, file) {
  const { frameFor, middle } = await import('../lib/framing.ts');
  const { faceIn } = await import('./people/framed/face.mjs');
  const large = file.replace('.mp4', '.large.mp4');
  await threeTimes(() => run('ffmpeg', ['-v', 'error', '-y', '-i', PUBLIC_CLIPS + source, '-an', '-vf', 'scale=1280:-2,fps=30', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', '-f', 'mp4', large + '.part']));
  renameSync(large + '.part', large);
  const { face, video } = await faceIn(large);
  const cut = async (part, to) => {
    const [x, y, width, height] = [part.x, part.y, part.width, part.height].map(Math.round);
    const side = Math.max(0, -x); // black at the sides, as in the app
    const filter = `pad=iw+${2 * side}:ih:${side}:0,crop=${width}:${height}:${x + side}:${y},scale=640:480`;
    await run('ffmpeg', ['-v', 'error', '-y', '-i', large, '-an', '-vf', filter, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20', '-f', 'mp4', to + '.part']);
    renameSync(to + '.part', to);
  };
  await cut(middle(video), file.replace('.mp4', '.before.mp4'));
  await cut(frameFor(face, video), file);
  rmSync(large);
  return { source, video, face, sent: frameFor(face, video) };
}

async function readClip(file, model) {
  const data = readFileSync(file).toString('base64');
  const job = await runJob('/sign/translations', { model, input: { data, mime_type: 'video/mp4' } });
  return { text: String(job.text ?? job.output?.text ?? '').trim(), raw: job };
}

/** Everything for one answer. What is already saved is not done again. */
async function doAnswer(answer, avatar, compareReadings) {
  const file = `${DATA}readings/${answer.id}.json`;
  const clip = `${DATA}clips/${answer.id}.mp4`;
  const record = existsSync(file) ? readJson(file) : { id: answer.id, avatar };
  record.errors = [];
  const step = async (name, work) => {
    if (record[name]) return;
    try {
      record[name] = await work();
    } catch (error) {
      record.errors.push(`${name}: ${error.message}`);
      if (error instanceof Stop) throw error;
    } finally {
      save(file, record);
    }
  };

  const unread = Object.keys(READERS).filter((name) => !record[name]);
  if (unread.length && !existsSync(clip)) {
    delete record.clip;
    await step('clip', () => (answer.file ? fetchClip(answer.file, clip) : makeClip(answer.text, avatar, clip)));
  }
  if (existsSync(clip)) {
    // Both readings finish, or fail, before a Stop is passed on.
    const results = await Promise.allSettled(unread.map((name) => step(name, () => readClip(name === 'before' ? clip.replace('.mp4', '.before.mp4') : clip, READERS[name]))));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  }
  if (record.view && record.gaze) {
    await step('comparison', () => threeTimes(() => compareReadings(record.view.text, record.gaze.text)));
  }
  return record.errors;
}

async function doWarning(warning, findClaims) {
  const file = `${DATA}claims/${warning.id}.json`;
  if (existsSync(file)) return [];
  try {
    const { claims } = await threeTimes(() => findClaims(warning.text));
    save(file, { id: warning.id, claims });
    return [];
  } catch (error) {
    return [`claims: ${error.message}`];
  }
}

/** Run the tasks a few at a time. A Stop lets the running ones finish and starts no more. */
async function inPool(tasks) {
  let next = 0;
  let stop = null;
  let done = 0;
  const failures = [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (next < tasks.length && !stop) {
        const task = tasks[next++];
        try {
          const errors = await task.work();
          if (errors.length) failures.push(`${task.id}  ${errors.join('; ')}`);
          console.log(`${String(++done).padStart(3)} of ${tasks.length}  ${task.id}  ${errors.length ? 'NOT FINISHED' : 'ok'}`);
        } catch (error) {
          failures.push(`${task.id}  ${error.message}`);
          stop = error;
        }
      }
    }),
  );
  return { failures, stop };
}

/** The real run only starts from committed files, and only continues on the same test set. */
function checkStart() {
  const tested = PEOPLE ? [SET + 'answers.json', SET + 'PLAN.md', 'evidence/run.mjs', 'lib'] : ['evidence/EVAL_PLAN.md', 'evidence/answers.json', 'evidence/warnings.json', 'evidence/run.mjs', 'lib'];
  const changed = git('status', '--porcelain', '--', ...tested);
  if (changed) throw new Error(`Commit these before the run, so the record shows what was tested:\n${changed}`);

  const now = {
    time: new Date().toISOString(),
    commit: git('rev-parse', 'HEAD'),
    answers_sha256: sha256(SET + 'answers.json'),
    warnings_sha256: PEOPLE ? undefined : sha256(HERE + 'warnings.json'),
  };
  const file = DATA + 'run.json';
  const record = existsSync(file) ? readJson(file) : { starts: [] };
  const first = record.starts[0];
  if (first && (first.answers_sha256 !== now.answers_sha256 || first.warnings_sha256 !== now.warnings_sha256)) {
    throw new Error('The test set changed after the run began. Put it back, or move evidence/data aside for a new run.');
  }
  record.starts.push(now);
  save(file, record);
}

async function main() {
  process.loadEnvFile(ROOT + '.env.local');
  if (!process.env.SIGN_SPEAK_API_KEY) throw new Error('SIGN_SPEAK_API_KEY is not in .env.local');
  execFileSync('ffmpeg', ['-version']); // stops here if ffmpeg is missing
  // Loaded before anything is paid for, so a broken import costs nothing.
  const { compareReadings } = await import('../lib/compare.ts');
  const { findClaims } = await import('../lib/claims.ts');

  for (const folder of ['clips', 'readings', 'claims']) mkdirSync(DATA + folder, { recursive: true });
  if (DRY) {
    save(DATA + 'answers.json', DRY_ANSWERS);
    save(DATA + 'warnings.json', DRY_WARNINGS);
  } else {
    checkStart();
  }
  const answers = DRY ? DRY_ANSWERS : readJson(SET + 'answers.json');
  const warnings = DRY ? DRY_WARNINGS : PEOPLE ? [] : readJson(HERE + 'warnings.json');

  const began = Date.now();
  const { failures, stop } = await inPool([
    ...answers.map((answer, i) => ({
      id: answer.id,
      work: () => doAnswer(answer, AVATARS[i % 2], compareReadings),
    })),
    ...warnings.map((warning) => ({ id: warning.id, work: () => doWarning(warning, findClaims) })),
  ]);
  console.log(`\nTook ${Math.round((Date.now() - began) / 1000)} s. Saved in ${DATA}`);
  if (failures.length || stop) {
    console.log(`Not finished:\n  ${failures.join('\n  ')}\nRun the same command again to do only what is missing.`);
    process.exitCode = 1;
  } else {
    console.log(`Everything has a result. Next: node evidence/score.mjs${DRY ? ' --dry' : FRAMED ? ' --framed' : PEOPLE ? ' --people' : ''}`);
  }
}

main().then(() => FRAMED && import('./people/framed/face.mjs').then(({ close }) => close())).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
