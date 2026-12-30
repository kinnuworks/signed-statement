// Lock the finished statement in this browser, send the locked bytes, and build the links.
import { newKey, open, openJson, seal, sealJson } from './seal.ts';
import type { Reply, Statement } from './statement.ts';

/** What the employer's link opens. `replyWord` lets that page write one reply and nothing else. */
export type Handed = { statement: Statement; replyWord: string };
export type Kept = { id: string; key: string; owner: string };

const at = (id: string, part = '') => `/api/statements/${id}${part && `/${part}`}`;

async function put(id: string, part: string, word: string, sealed: Uint8Array<ArrayBuffer>) {
  const response = await fetch(at(id, part), { method: 'PUT', headers: { 'x-word': word }, body: sealed });
  if (response.status === 204) return;
  const body = await response.json().catch(() => null);
  throw new Error(body?.error ?? 'It could not be sent. Nothing was shared. Try again.');
}

async function get(id: string, part: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const response = await fetch(at(id, part), { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('The statement could not be loaded. Try again.');
  return new Uint8Array(await response.arrayBuffer());
}

export async function handOver(statement: Statement, clips: Map<string, Blob>): Promise<Kept> {
  const made = await fetch('/api/statements', { method: 'POST' });
  const doors = await made.json();
  if (!made.ok) throw new Error(doors.error);
  const key = newKey();
  await Promise.all(
    [...statement.answers, ...statement.witnesses.filter((one) => one.how === 'signed')].map(async ({ id }) => {
      const clip = clips.get(id);
      if (!clip) throw new Error('One of the videos is missing.');
      await put(doors.id, `clip-${id}`, doors.owner, await seal(key, new Uint8Array(await clip.arrayBuffer())));
    }),
  );
  // The page goes last, so a link never opens on a half-sent statement.
  await put(doors.id, 'page', doors.owner, await sealJson(key, { statement, replyWord: doors.reader } satisfies Handed));
  return { id: doors.id, key, owner: doors.owner };
}

export async function openHanded(id: string, key: string): Promise<Handed | null> {
  const sealed = await get(id, 'page');
  return sealed && openJson<Handed>(key, sealed);
}

export async function openClip(id: string, key: string, answerId: string): Promise<Blob | null> {
  const sealed = await get(id, `clip-${answerId}`);
  if (!sealed) return null;
  const bytes = await open(key, sealed);
  // MP4 files say "ftyp" at byte 4; the other format we record is WebM.
  const type = new TextDecoder().decode(bytes.slice(4, 8)) === 'ftyp' ? 'video/mp4' : 'video/webm';
  return new Blob([bytes], { type });
}

export const sendReply = async (id: string, key: string, word: string, reply: Reply) => put(id, 'reply', word, await sealJson(key, reply));

export async function openReply(id: string, key: string): Promise<Reply | null> {
  const sealed = await get(id, 'reply');
  return sealed && openJson<Reply>(key, sealed);
}

export async function takeBack({ id, owner }: Kept) {
  const response = await fetch(at(id), { method: 'DELETE', headers: { 'x-word': owner } });
  if (response.status !== 204) throw new Error('It could not be deleted. Try again.');
}
