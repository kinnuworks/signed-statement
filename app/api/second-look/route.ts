import { compareReadings } from '@/lib/compare';
import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readRecording } from '@/lib/server/sign-speak';

export const maxDuration = 60;

/** Read the recorded answer again with a second model and say whether the facts agree. The clip is not kept. */
export async function POST(request: Request) {
  if (tooMany(request, 'second-look', 60, 60)) return slowDown();
  try {
    const form = await request.formData();
    const clip = form.get('clip');
    const first = String(form.get('first') ?? '');
    if (!(clip instanceof File)) return Response.json({ error: 'No recording.' }, { status: 400 });
    const second = await readRecording(Buffer.from(await clip.arrayBuffer()), clip.type.split(';')[0]);
    return Response.json({ second, ...(await compareReadings(first, second)) });
  } catch (error) {
    return failed('second look', error);
  }
}
