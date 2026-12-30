'use client';
import { useState } from 'react';
import { handOver, takeBack, type Kept } from '@/lib/hand-over';
import type { Statement } from '@/lib/statement';

/** The last step is always the worker's own: make the link, open it, send it themselves. */
export function HandOver({ statement, clips, onSent, onClose }: { statement: Statement; clips: Map<string, Blob>; onSent: () => void; onClose: () => void }) {
  const [kept, setKept] = useState<Kept | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const link = kept && `${location.origin}/s/${kept.id}#${kept.key}`;

  async function make() {
    setBusy(true);
    setNote('');
    try {
      const made = await handOver(statement, clips);
      localStorage.setItem(`mine:${made.id}`, made.owner);
      setKept(made);
      onSent();
    } catch (error) {
      setNote((error as Error).message);
    }
    setBusy(false);
  }

  async function undo() {
    setBusy(true);
    try {
      await takeBack(kept!);
      setKept(null);
      setNote('Deleted. The link no longer opens.');
    } catch (error) {
      setNote((error as Error).message);
    }
    setBusy(false);
  }

  return (
    <dialog open className="hand">
      {!link ? (
        <>
          <h2>Make the page for your employer</h2>
          <p>Your page and videos are locked in this browser first. The key is only inside the link, so we cannot read them. Anyone with the link can.</p>
          <button className="go" disabled={busy} onClick={make}>
            {busy ? 'Locking and sending…' : 'Make my link'}
          </button>
        </>
      ) : (
        <>
          <h2>Your statement is ready</h2>
          <p>Show it to your steward or lawyer first if you can. Then send this link, or print the page.</p>
          <input readOnly value={link} aria-label="Your private link" onFocus={(event) => event.target.select()} />
          <button className="go" onClick={() => navigator.clipboard.writeText(link).then(() => setNote('Copied.'))}>
            Copy the link
          </button>
          <a className="button" href={link} target="_blank" rel="noreferrer">
            Open it and see what they will see
          </a>
          <button disabled={busy} onClick={undo}>
            {busy ? 'Deleting…' : 'Take it back and delete it'}
          </button>
        </>
      )}
      {note && <p role="status">{note}</p>}
      <button onClick={onClose}>Close</button>
    </dialog>
  );
}
