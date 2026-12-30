import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { isId, isPart, load, save } from '@/lib/server/store';

type Context = { params: Promise<{ id: string; part: string }> };

const LARGEST = 4_400_000;

export async function GET(_request: Request, { params }: Context) {
  const { id, part } = await params;
  if (!isId(id) || !isPart(part)) return new Response(null, { status: 404 });
  const bytes = await load(id, part);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store' } });
}

export async function PUT(request: Request, { params }: Context) {
  const { id, part } = await params;
  if (!isId(id) || !isPart(part)) return new Response(null, { status: 404 });
  if (tooMany(request, 'save', 120, 60)) return slowDown();
  try {
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > LARGEST) return Response.json({ error: 'That video is too long to send.' }, { status: 413 });
    const saved = await save(id, part, request.headers.get('x-word') ?? '', bytes);
    if (saved === 'answered') return Response.json({ error: 'A reply was already sent. It cannot be changed.' }, { status: 409 });
    return new Response(null, { status: saved === 'saved' ? 204 : 403 });
  } catch (error) {
    return failed('save', error);
  }
}
