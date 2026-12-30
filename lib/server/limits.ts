// A small brake on the paid routes. It counts per visitor inside one server instance, so it
// slows down a runaway page; the hard stop is the credit budget on the API key itself.
const seen = new Map<string, number[]>();

export function tooMany(request: Request, what: string, most: number, perMinutes: number): boolean {
  // Vercel sets this one itself, so a caller cannot make up a new address for every request.
  // Without it (another host, a local run) everybody shares one count.
  const visitor = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() ?? 'local';
  const key = `${what}:${visitor}`;
  const since = Date.now() - perMinutes * 60_000;
  const recent = (seen.get(key) ?? []).filter((time) => time > since);
  if (recent.length >= most) return true;
  if (seen.size > 5_000) seen.clear();
  seen.set(key, [...recent, Date.now()]);
  return false;
}

export const slowDown = () => Response.json({ error: 'Too many tries. Wait a few minutes.' }, { status: 429 });

export function failed(where: string, error: unknown) {
  console.error(where, (error as Error).message);
  return Response.json({ error: 'That did not work. Nothing was lost; try again.' }, { status: 502 });
}
