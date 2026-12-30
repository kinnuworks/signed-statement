import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { create } from '@/lib/server/store';

export async function POST(request: Request) {
  if (tooMany(request, 'statement', 10, 60)) return slowDown();
  try {
    return Response.json(await create());
  } catch (error) {
    return failed('statement', error);
  }
}
