// The statement is locked in the browser before it is sent anywhere. The key travels only in the
// part of the link after "#", which browsers never send to a server. We store bytes we cannot read.
const toText = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const toBytes = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));

export const randomWord = (bytes = 16) => toText(crypto.getRandomValues(new Uint8Array(bytes)));

export const newKey = () => randomWord(32);

const importKey = (key: string) => crypto.subtle.importKey('raw', toBytes(key), 'AES-GCM', false, ['encrypt', 'decrypt']);

/** Lock some bytes. The first 12 bytes of the result are the one-time number AES-GCM needs. */
export async function seal(key: string, plain: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), plain);
  const out = new Uint8Array(12 + locked.byteLength);
  out.set(iv);
  out.set(new Uint8Array(locked), 12);
  return out;
}

/** Unlock bytes made by seal(). Throws if the key is wrong or a single byte was changed. */
export async function open(key: string, sealed: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12) }, await importKey(key), sealed.slice(12));
  return new Uint8Array(plain);
}

export const sealJson = (key: string, value: unknown) => seal(key, new TextEncoder().encode(JSON.stringify(value)));
export const openJson = async <T>(key: string, sealed: Uint8Array<ArrayBuffer>) =>
  JSON.parse(new TextDecoder().decode(await open(key, sealed))) as T;
