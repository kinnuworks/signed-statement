import { compareReadings } from '@/lib/compare';
import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readRecording } from '@/lib/server/sign-speak';

export const maxDuration = 60;
const LONGEST = 2_000;

/** Words the worker corrected by hand. */
function corrections(value: FormDataEntryValue | null): string[] {
  const found: unknown = typeof value === 'string' ? JSON.parse(value) : [];
  if (!Array.isArray(found) || found.length > 20) throw new Error('Corrections of an unknown shape');
  return found.map((one) => String(one).slice(0, 80));
}

/**
 * Read the recorded answer with a second model and say whether both tell the same facts. The clip is not kept. After a hand
 * correction the page sends the `second` reading it already has, and only the comparison runs again.
 */
export async function POST(request: Request) {
  if (tooMany(request, 'second-look', 60, 60)) return slowDown();
  try {
    const form = await request.formData();
    const first = String(form.get('first') ?? '').slice(0, LONGEST);
    const clip = form.get('clip');
    const known = form.get('second');
    if (!(clip instanceof File) && typeof known !== 'string') return Response.json({ error: 'No recording.' }, { status: 400 });
    const second = clip instanceof File ? await readRecording(Buffer.from(await clip.arrayBuffer()), clip.type.split(';')[0]) : String(known).slice(0, LONGEST);
    return Response.json({ first, second, ...(await compareReadings(first, second, corrections(form.get('settled')))) });
  } catch (error) {
    return failed('second look', error);
  }
}
