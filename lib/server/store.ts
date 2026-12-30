// Where sealed statements are kept. Every file is locked in the browser first (lib/seal.ts),
// so this code only ever sees bytes it cannot read, plus fingerprints of two passwords.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { del, get, list, put } from '@vercel/blob';

type Doors = { owner: string; reader: string };

const fingerprint = (word: string) => createHash('sha256').update(word).digest('hex');
const matches = (word: string, print: string) => timingSafeEqual(Buffer.from(fingerprint(word)), Buffer.from(print));
const place = (id: string, part: string) => `statements/${id}/${part}`;

export const isId = (id: string) => /^[A-Za-z0-9_-]{22}$/.test(id);
/** The page, each answer's video, and the employer's reply. */
export const isPart = (part: string) => /^(page|reply|clip-[a-z0-9]{1,12})$/.test(part);

async function read(path: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const found = await get(path, { access: 'private', useCache: false }).catch(() => null);
  if (!found || found.statusCode !== 200) return null;
  return new Uint8Array(await new Response(found.stream).arrayBuffer());
}

export async function create() {
  const id = randomBytes(16).toString('base64url');
  const owner = randomBytes(24).toString('base64url');
  const reader = randomBytes(24).toString('base64url');
  const doors: Doors = { owner: fingerprint(owner), reader: fingerprint(reader) };
  await put(place(id, 'doors'), JSON.stringify(doors), { access: 'private', addRandomSuffix: false });
  return { id, owner, reader };
}

async function mayWrite(id: string, part: string, word: string) {
  const bytes = await read(place(id, 'doors'));
  if (!bytes || !word) return false;
  const doors = JSON.parse(new TextDecoder().decode(bytes)) as Doors;
  // The person who opens the link can write a reply, signed or in words, and nothing else.
  return matches(word, part === 'reply' || part === 'clip-reply' ? doors.reader : doors.owner);
}

export async function save(id: string, part: string, word: string, bytes: Buffer): Promise<boolean> {
  if (!(await mayWrite(id, part, word))) return false;
  await put(place(id, part), bytes, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/octet-stream' });
  return true;
}

export const load = (id: string, part: string) => read(place(id, part));

export async function erase(id: string, word: string): Promise<boolean> {
  if (!(await mayWrite(id, 'page', word))) return false;
  const { blobs } = await list({ prefix: place(id, '') });
  if (blobs.length) await del(blobs.map((blob) => blob.pathname));
  return true;
}
