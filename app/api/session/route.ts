import { failed, slowDown, tooMany } from '@/lib/server/limits';
import { openSession } from '@/lib/server/sign-speak';

export async function POST(request: Request) {
  if (tooMany(request, 'session', 12, 60)) return slowDown();
  try {
    const session = await openSession();
    return Response.json({ secret: session.client_secret.value, iceServers: session.ice_servers });
  } catch (error) {
    return failed('session', error);
  }
}
