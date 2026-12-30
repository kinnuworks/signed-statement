import { failed } from '@/lib/server/limits';
import { sweep } from '@/lib/server/store';

/** Vercel calls this once a day (vercel.json) with the word it was given. */
export async function GET(request: Request) {
  const word = process.env.CRON_SECRET;
  if (!word || request.headers.get('authorization') !== `Bearer ${word}`) return new Response(null, { status: 404 });
  try {
    return Response.json({ deleted: await sweep(14) });
  } catch (error) {
    return failed('sweep', error);
  }
}
