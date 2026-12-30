import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { openSession, usedUpToday } from '@/lib/server/sign-speak';

export async function POST(request: Request) {
  if (tooMany(request, 'session', 30, 60)) return slowDown();
  try {
    if (await usedUpToday()) return Response.json({ error: 'Today’s signing time for this demo is used up. It starts again at midnight UTC.' }, { status: 429 });
    const session = await openSession();
    return Response.json({ secret: session.client_secret.value, iceServers: session.ice_servers });
  } catch (error) {
    return failed('session', error);
  }
}
