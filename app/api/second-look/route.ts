import { compareReadings } from '@/lib/compare';
import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readRecording } from '@/lib/server/sign-speak';

export const maxDuration = 60;

/**
 * Read the recorded answer and say whether two models tell the same facts. The clip is not kept.
 * With `first` (the live reading), the recording gets one more reading. Without it, the line was too
 * slow for a live reading, so both models read the recording and the stronger one's line comes first.
 */
export async function POST(request: Request) {
  if (tooMany(request, 'second-look', 60, 60)) return slowDown();
  try {
    const form = await request.formData();
    const clip = form.get('clip');
    if (!(clip instanceof File)) return Response.json({ error: 'No recording.' }, { status: 400 });
    const video = Buffer.from(await clip.arrayBuffer());
    const kind = clip.type.split(';')[0];
    const live = form.get('first');
    const [first, second] =
      typeof live === 'string'
        ? [live, await readRecording(video, kind, 'iris.5.gaze')]
        : await Promise.all([readRecording(video, kind, 'iris.5.gaze'), readRecording(video, kind, 'iris.5.glance')]);
    return Response.json({ first, second, ...(await compareReadings(first, second)) });
  } catch (error) {
    return failed('second look', error);
  }
}
