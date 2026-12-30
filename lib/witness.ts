// Ask somebody who was there. They get a link of their own, which shows what the paper says and
// nothing of the worker's answer, so their words are theirs. Only the worker can read what comes back.
import { newKey, open, openJson, seal, sealJson } from './seal.ts';

export type Asked = { worker: string; name: string; claim: string; replyWord: string };
export type Said = { words: string; how: 'typed' | 'spoken' | 'signed'; date: string };
export type Box = { id: string; key: string; owner: string };

const at = (id: string, part = '') => `/api/statements/${id}${part && `/${part}`}`;

async function put(id: string, part: string, word: string, sealed: Uint8Array<ArrayBuffer>) {
  const response = await fetch(at(id, part), { method: 'PUT', headers: { 'x-word': word }, body: sealed });
  if (response.status !== 204) throw new Error('It could not be sent. Try again.');
}

async function get<T>(id: string, part: string, key: string): Promise<T | null> {
  const response = await fetch(at(id, part), { cache: 'no-store' });
  if (!response.ok) return null;
  return openJson<T>(key, new Uint8Array(await response.arrayBuffer()));
}

export async function askWitness(ask: Omit<Asked, 'replyWord'>): Promise<Box> {
  const made = await fetch('/api/statements', { method: 'POST' });
  const doors = await made.json();
  if (!made.ok) throw new Error(doors.error);
  const key = newKey();
  await put(doors.id, 'page', doors.owner, await sealJson(key, { ...ask, replyWord: doors.reader } satisfies Asked));
  return { id: doors.id, key, owner: doors.owner };
}

export const openAsk = (id: string, key: string) => get<Asked>(id, 'page', key);
export const saidBy = (box: Box) => get<Said>(box.id, 'reply', box.key);
export async function sendSaid(id: string, key: string, word: string, said: Said, clip?: Blob) {
  // The video goes first, so the words never arrive without it.
  if (clip) await put(id, 'clip-reply', word, await seal(key, new Uint8Array(await clip.arrayBuffer())));
  await put(id, 'reply', word, await sealJson(key, said));
}

/** The witness's own signing, when they signed. */
export async function clipBy(box: Box): Promise<Blob | null> {
  const response = await fetch(at(box.id, 'clip-reply'), { cache: 'no-store' });
  if (!response.ok) return null;
  const bytes = await open(box.key, new Uint8Array(await response.arrayBuffer()));
  return new Blob([bytes], { type: new TextDecoder().decode(bytes.slice(4, 8)) === 'ftyp' ? 'video/mp4' : 'video/webm' });
}

/** Close the witness's link and delete what was in it. */
export const closeBox = (box: Box) => fetch(at(box.id), { method: 'DELETE', headers: { 'x-word': box.owner } }).catch(() => undefined);
