'use client';
// Bring the paper: the example, a photo, or pasted words.
import { useState } from 'react';
import type { Claim } from '@/lib/claims';
import { EXAMPLE } from '@/lib/example';
import { InAsl } from './in-asl';

export type Brought = { worker: string; paper: string; claims: Claim[]; example: boolean };

export const THE_EXAMPLE: Brought = { worker: EXAMPLE.worker, paper: EXAMPLE.paper, claims: EXAMPLE.claims, example: true };

export function Start({ onPaper, before }: { onPaper: (paper: Brought) => void; before?: { words: string; worker: string } }) {
  const [words, setWords] = useState(before?.words ?? '');
  const [worker, setWorker] = useState(before?.worker ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function bring(form: FormData) {
    setBusy(true);
    setProblem('');
    try {
      const response = await fetch('/api/paper', { method: 'POST', body: form });
      const found = await response.json();
      if (!response.ok) throw new Error(found.error);
      if (!found.claims.length) throw new Error('That paper does not seem to say anything against you. Check the words, or paste the part about you.');
      onPaper({ worker: worker.trim(), paper: found.paper, claims: found.claims, example: false });
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
    }
  }
  const withText = (text: string) => {
    const form = new FormData();
    form.set('text', text);
    return form;
  };

  return (
    <main className="start">
      <h1>Bring the warning</h1>
      <InAsl clip="bring" />
      <section className="panel">
      <h2>Your own warning</h2>
      <p>An AI model reads the paper and finds each sentence about you.</p>
      <label>
        Your name
        <input value={worker} autoComplete="name" onChange={(event) => setWorker(event.target.value)} />
      </label>
      <label className="button">
        {busy ? 'Reading the paper…' : 'Photo of the paper'}
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            event.target.value = ''; // so the same photo can be picked again
            const photo = await smaller(file).catch(() => null);
            if (!photo) return setProblem('This browser cannot open that photo. Take a screenshot of it and pick that, or paste the words.');
            const form = new FormData();
            form.set('photo', photo, 'paper.jpg');
            void bring(form);
          }}
        />
      </label>
      <label>
        Or paste the words
        <textarea rows={6} value={words} onChange={(event) => setWords(event.target.value)} />
      </label>
      <button className="go" disabled={busy || words.trim().length < 20} onClick={() => bring(withText(words))}>
        Use these words
      </button>
      {busy && <p role="status">Reading the paper…</p>}
      {problem && <p role="alert">{problem}</p>}
      <p className="small">The AI model runs at Nebius or Groq. We store nothing until you make a link.</p>
      </section>
      <section className="panel">
        <h2>No warning? Try our example</h2>
        <p>An example case we wrote. Sign-Speak’s avatar signs for the worker, live, so you can try it with no camera.</p>
        <button disabled={busy} onClick={() => onPaper(THE_EXAMPLE)}>
          Open the example
        </button>
      </section>
    </main>
  );
}

/** Phone photos are far larger than reading needs. */
async function smaller(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
}
