// Calls to the Sign-Speak API that need our secret key. The key never leaves the server.
import { withoutCredits } from '../credits.ts';

const API = 'https://api.sign-speak.com/v1';

async function call(method: 'GET' | 'POST', path: string, body?: unknown, preview?: string) {
  const response = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'Content-Type': 'application/json', ...(preview && { 'Sign-Speak-Beta': preview }) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25_000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Sign-Speak ${path} ${response.status} ${json?.error?.code ?? ''}`.trim());
  return json;
}

/** Credits one day may use, so one visitor cannot spend what the others need. Not set: no daily limit. */
const DAILY = Number(process.env.SIGN_SPEAK_DAILY_CREDITS) || Infinity;
let spent = { at: 0, credits: 0 };

export async function usedUpToday(): Promise<boolean> {
  if (DAILY === Infinity) return false;
  if (Date.now() - spent.at > 60_000) {
    const midnight = Math.floor(Date.now() / 86_400_000) * 86_400;
    const usage = await call('GET', `/usage?start_time=${midnight}`).catch(() => null);
    // If the count cannot be read, the last one stands.
    if (usage) spent = { at: Date.now(), credits: usage.data.reduce((sum: number, row: { credits: number }) => sum + row.credits, 0) };
  }
  return spent.credits >= DAILY;
}

/** One live call that both reads the worker's signing (IRIS 5 View) and carries the avatar that signs back. */
export function openSession() {
  const session = {
    session: {
      modalities: ['slr', 'slg'],
      slr: {
        // The best of the four on short answers, and still about two seconds after the last sign.
        model: 'iris.5.view',
        fps: 30,
        interim: { model: 'iris.5.glimpse' },
        // Tells us when hands start and stop. We decide when to read, so a pause does not cut an answer in two.
        sign_activity_detection: { enabled: true },
      },
      // The avatar must sign the whole line. Shortening it would hide what the English says.
      slg: { model: 'slg.3.md', avatar: 'v2-subject-1', discourse_management: false, fps: 29, bitrate: 1_800_000 },
    },
  };
  return call('POST', '/realtime/client_secrets', session, 'sign-activity-detection');
}

/** Read a recorded answer with IRIS 5 Gaze, the slower and stronger model. */
export const readRecording = (clip: Buffer, mimeType: string) => readFile('/sign/translations', 'iris.5.gaze', clip, mimeType);

/** Write down what a hearing witness said out loud. */
export const readSpeech = (sound: Buffer, mimeType: string) => readFile('/audio/transcriptions', 'asr.1', sound, mimeType);

async function readFile(path: string, model: string, file: Buffer, mimeType: string): Promise<string> {
  const deadline = Date.now() + 55_000;
  let job = await call('POST', path, { model, input: { data: file.toString('base64'), mime_type: mimeType } });
  while (!['completed', 'failed'].includes(job.status) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    job = await call('GET', `${path}/${job.id}`);
  }
  if (job.status !== 'completed') throw new Error(`The recording was not read (${job.status})`);
  return withoutCredits(String(job.text ?? job.output?.text ?? ''));
}
