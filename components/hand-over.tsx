'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { handOver, takeBack, type Kept } from '@/lib/hand-over';
import type { Statement } from '@/lib/statement';
import { InAsl } from './in-asl';

type Props = {
  statement: Statement;
  clips: Map<string, Blob>;
  kept: Kept | null;
  onKept: (kept: Kept | null) => void;
  onClose: () => void;
};

/** The last step is always the worker's own: make the link, open it, send it themselves. */
export function HandOver({ statement, clips, kept, onKept, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [code, setCode] = useState('');
  const link = kept && `${location.origin}/s/${kept.id}#${kept.key}`;
  const mine = kept && `${link}&o=${kept.owner}`;

  useEffect(() => {
    if (mine) void QRCode.toString(mine, { type: 'svg', margin: 1 }).then((svg) => setCode(`data:image/svg+xml,${encodeURIComponent(svg)}`));
  }, [mine]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNote('');
    try {
      await work();
    } catch (error) {
      setNote((error as Error).message);
    }
    setBusy(false);
  }
  const make = () =>
    run(async () => {
      const made = await handOver(statement, clips);
      localStorage.setItem(`mine:${made.id}`, made.owner);
      onKept(made);
    });
  const undo = () =>
    run(async () => {
      await takeBack(kept!);
      onKept(null);
      setNote('Deleted. The link no longer opens.');
    });
  const copy = (words: string) => navigator.clipboard.writeText(words).then(() => setNote('Copied.'), () => setNote('Copying is off in this browser. Select the link and copy it.'));

  return (
    <dialog open className="hand">
      {!link || !mine ? (
        <>
          <h2>Make the page for your employer</h2>
          <InAsl clip="hand-over" />
          <p>Anyone with the link can read your page. Show it to your steward or lawyer first, if you can. You can delete it at any time.</p>
          <p>Your page and videos are locked before they leave this browser. Only people with the link can open them. We can’t.</p>
          <div className="buttons">
            <button className="go" disabled={busy} onClick={make}>
              {busy ? 'Locking and sending…' : 'Make my link'}
            </button>
            <button className="quiet" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      ) : (
        <>
          <h2>Your statement is ready</h2>
          <section>
            <h3>For your employer</h3>
            <input readOnly value={link} aria-label="Your private link" onFocus={(event) => event.target.select()} />
            <div className="buttons">
              <button className="go" onClick={() => copy(link)}>
                Copy the link
              </button>
              <a className="button" href={`${link}&v=employer`} target="_blank" rel="noreferrer">
                Open it and see what they will see
              </a>
            </div>
          </section>
          <section className="own">
            <h3>For you only</h3>
            <p>Your employer’s reply is signed to you here, on any phone or computer. Do not send this one to anybody.</p>
            <div className="buttons">
              {code && <p>Scan this with your phone to open it there.</p>}
              {code && <img src={code} alt="Code that opens your own link on your phone" width={120} height={120} />}
              <button onClick={() => copy(mine)}>Copy my own link</button>
            </div>
          </section>
          <div className="buttons">
            <button disabled={busy} onClick={undo}>
              {busy ? 'Deleting…' : 'Take it back and delete it'}
            </button>
            <button className="quiet" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      )}
      {note && <p role="status">{note}</p>}
    </dialog>
  );
}
