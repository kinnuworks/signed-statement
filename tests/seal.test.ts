import { expect, it } from 'vitest';
import { newKey, openJson, sealJson } from '../lib/seal.ts';

const statement = { name: 'Renee', line: 'I came back after five minutes.' };

it('opens with the key from the link', async () => {
  const key = newKey();
  expect(await openJson(key, await sealJson(key, statement))).toEqual(statement);
});
it('does not open with another key', async () => {
  await expect(openJson(newKey(), await sealJson(newKey(), statement))).rejects.toThrow();
});
it('notices one changed byte', async () => {
  const key = newKey();
  const sealed = await sealJson(key, statement);
  sealed[20] ^= 1;
  await expect(openJson(key, sealed)).rejects.toThrow();
});
it('never shows the words in what is stored', async () => {
  const sealed = await sealJson(newKey(), statement);
  expect(new TextDecoder().decode(sealed)).not.toContain('five minutes');
});
