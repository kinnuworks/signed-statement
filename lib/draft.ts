// An unfinished statement, kept in this browser only, so a closed tab doesn't lose signed answers.
import type { Statement } from './statement.ts';

export type Draft = { statement: Statement; clips: Map<string, Blob>; saved: number };

const KEEP_MS = 14 * 24 * 60 * 60_000;
const SPOT = 'unfinished';

const opened = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const asked = indexedDB.open('signed-statement', 1);
    asked.onupgradeneeded = () => asked.result.createObjectStore('drafts');
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error);
  });

async function run<T>(mode: IDBTransactionMode, work: (drafts: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await opened();
  try {
    return await new Promise((resolve, reject) => {
      const asked = work(db.transaction('drafts', mode).objectStore('drafts'));
      asked.onsuccess = () => resolve(asked.result);
      asked.onerror = () => reject(asked.error);
    });
  } finally {
    db.close();
  }
}

export const saveDraft = (statement: Statement, clips: Map<string, Blob>) =>
  run('readwrite', (drafts) => drafts.put({ statement, clips: new Map(clips), saved: Date.now() } satisfies Draft, SPOT));

export const dropDraft = () => run('readwrite', (drafts) => drafts.delete(SPOT));

export async function findDraft(): Promise<Draft | null> {
  const draft = await run<Draft | undefined>('readonly', (drafts) => drafts.get(SPOT));
  if (!draft) return null;
  if (Date.now() - draft.saved < KEEP_MS) return draft;
  await dropDraft();
  return null;
}
