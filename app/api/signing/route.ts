import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readRecording } from '@/lib/server/sign-speak';

export const maxDuration = 60;

/** A Deaf witness signs instead of typing. The clip is read once and not kept here. */
export async function POST(request: Request) {
  if (tooMany(request, 'signing', 20, 60)) return slowDown();
  try {
    const clip = (await request.formData()).get('clip');
    if (!(clip instanceof File)) return Response.json({ error: 'No recording.' }, { status: 400 });
    const words = await readRecording(Buffer.from(await clip.arrayBuffer()), clip.type.split(';')[0]);
    if (!words.trim()) return Response.json({ error: 'No signing was read. Come a little closer, check the light and that both hands are in the picture, then try again.' }, { status: 422 });
    return Response.json({ words });
  } catch (error) {
    return failed('signing', error);
  }
}
