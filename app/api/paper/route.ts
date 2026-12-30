import { findClaims, wordLine } from '@/lib/claims';
import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { readPhoto } from '@/lib/server/photo';

const LONGEST = 6_000;

/** The warning as pasted text, or as a photo of the paper. */
export async function POST(request: Request) {
  if (tooMany(request, 'paper', 60, 60)) return slowDown();
  try {
    const form = await request.formData();
    const photo = form.get('photo');
    const paper = (photo instanceof File ? await readPhoto(photo) : String(form.get('text') ?? '')).trim();
    if (!paper) return Response.json({ error: 'No words found on that paper.' }, { status: 422 });
    if (paper.length > LONGEST) return Response.json({ error: 'That is longer than a warning letter. Use the part about you.' }, { status: 413 });
    const line = form.get('line');
    if (typeof line === 'string') return Response.json({ toYou: await wordLine(paper, line) });
    const { claims } = await findClaims(paper);
    return Response.json({ paper, claims: claims });
  } catch (error) {
    return failed('paper', error);
  }
}
