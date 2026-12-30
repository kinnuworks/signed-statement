import { compareReadings } from '@/lib/compare';
import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readRecording } from '@/lib/server/sign-speak';

export const maxDuration = 60;

/** Read the recorded answer with a second model and say whether both tell the same facts. The clip is not kept. */
export async function POST(request: Request) {
  if (tooMany(request, 'second-look', 60, 60)) return slowDown();
  try {
    const form = await request.formData();
    const clip = form.get('clip');
    if (!(clip instanceof File)) return Response.json({ error: 'No recording.' }, { status: 400 });
    const first = String(form.get('first') ?? '');
    const second = await readRecording(Buffer.from(await clip.arrayBuffer()), clip.type.split(';')[0]);
    return Response.json({ first, second, ...(await compareReadings(first, second)) });
  } catch (error) {
    return failed('second look', error);
  }
}
