import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readSpeech } from '@/lib/server/sign-speak';

export const maxDuration = 60;

/** A hearing witness may say it instead of typing. The sound is not kept. */
export async function POST(request: Request) {
  if (tooMany(request, 'speech', 20, 60)) return slowDown();
  try {
    const sound = (await request.formData()).get('sound');
    if (!(sound instanceof File)) return Response.json({ error: 'No sound.' }, { status: 400 });
    return Response.json({ words: await readSpeech(Buffer.from(await sound.arrayBuffer()), sound.type.split(';')[0]) });
  } catch (error) {
    return failed('speech', error);
  }
}
