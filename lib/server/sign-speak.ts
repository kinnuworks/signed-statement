// Calls to the Sign-Speak API that need our secret key. The key never leaves the server.
const API = 'https://api.sign-speak.com/v1';

async function call(method: 'GET' | 'POST', path: string, body?: unknown) {
  const response = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25_000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Sign-Speak ${path} ${response.status} ${json?.error?.code ?? ''}`.trim());
  return json;
}

/** One live call that both reads the worker's signing (IRIS 5 Glance) and carries the avatar that signs back. */
export function openSession() {
  return call('POST', '/realtime/client_secrets', {
    session: {
      modalities: ['slr', 'slg'],
      slr: { model: 'iris.5.glance', fps: 30, interim: { model: 'iris.5.glimpse' } },
      // The avatar must sign the whole line. Shortening it would hide what the English says.
      slg: { model: 'slg.3.md', avatar: 'v2-subject-1', discourse_management: false },
    },
  });
}

/** Read a recorded answer with IRIS 5 Gaze, the slower and stronger model. */
export async function readRecording(clip: Buffer, mimeType: string): Promise<string> {
  const deadline = Date.now() + 55_000;
  let job = await call('POST', '/sign/translations', {
    model: 'iris.5.gaze',
    input: { data: clip.toString('base64'), mime_type: mimeType },
  });
  while (!['completed', 'failed'].includes(job.status) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    job = await call('GET', `/sign/translations/${job.id}`);
  }
  if (job.status !== 'completed') throw new Error(`The second reading did not finish (${job.status})`);
  return String(job.text ?? job.output?.text ?? '').trim();
}
