import { failed } from '@/lib/server/limits';
import { erase, isId } from '@/lib/server/store';

type Context = { params: Promise<{ id: string }> };

/** The worker takes the statement back: the page, every video and any reply. */
export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isId(id)) return new Response(null, { status: 404 });
  try {
    const erased = await erase(id, request.headers.get('x-word') ?? '');
    return new Response(null, { status: erased ? 204 : 403 });
  } catch (error) {
    return failed('erase', error);
  }
}
