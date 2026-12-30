import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { create } from '@/lib/server/store';

export async function POST(request: Request) {
  if (tooMany(request, 'statement', 30, 60)) return slowDown();
  try {
    return Response.json(await create(new URL(request.url).searchParams.get('for') === 'witness'));
  } catch (error) {
    return failed('statement', error);
  }
}
