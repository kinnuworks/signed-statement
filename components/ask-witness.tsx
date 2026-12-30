'use client';
// Ask somebody who was there, wait for their words, and have them signed to the worker.
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Claim } from '@/lib/claims';
import type { LiveCall } from '@/lib/live-call';
import type { Witness } from '@/lib/statement';
import { askWitness, closeBox, saidBy, type Box, type Said } from '@/lib/witness';

const LOOK_EVERY_MS = 4_000;

type Props = { worker: string; claim: Claim; name: string; call: LiveCall; stillHere: () => void; onKeep: (witness: Witness) => void; onClose: () => void };

export function AskWitness({ worker, claim, name, call, stillHere, onKeep, onClose }: Props) {
  const [box, setBox] = useState<Box | null>(null);
  const [code, setCode] = useState('');
  const [said, setSaid] = useState<Said | null>(null);
  const [note, setNote] = useState('');
  const asked = useRef(false);
  const link = box && `${location.origin}/w/${box.id}#${box.key}`;

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    askWitness({ worker, name, claim: claim.text })
      .then(async (made) => {
        setBox(made);
        const svg = await QRCode.toString(`${location.origin}/w/${made.id}#${made.key}`, { type: 'svg', margin: 1 });
        setCode(`data:image/svg+xml,${encodeURIComponent(svg)}`);
      })
      .catch((error) => setNote((error as Error).message));
  }, [worker, name, claim]);

  useEffect(() => {
    if (!box || said) return;
    const look = window.setInterval(async () => {
      const found = await saidBy(box).catch(() => null);
      if (!found) return;
      window.clearInterval(look);
      stillHere();
      setSaid(found);
      void call.sign(`${name} says. ${found.words}`).catch((error) => setNote((error as Error).message));
    }, LOOK_EVERY_MS);
    return () => window.clearInterval(look);
  }, [box, said, name, call, stillHere]);

  const finish = (keep: boolean) => {
    call.hush();
    if (keep && said && box) onKeep({ id: box.id.slice(0, 8), claimId: claim.id, name, ...said });
    if (box) void closeBox(box);
    onClose();
  };

  if (said) {
    return (
      <section className="ask-witness">
        <h2>{name} says</h2>
        <p className="words">{said.words}</p>
        <div className="buttons">
          <button className="go" onClick={() => finish(true)}>
            Put it on the page
          </button>
          <button onClick={() => finish(false)}>Leave it out</button>
        </div>
        {note && <p role="alert">{note}</p>}
      </section>
    );
  }
  return (
    <section className="ask-witness">
      <h2>Ask {name} what they saw</h2>
      <p>{name} sees only what the warning says, not your answer. Their words will be signed to you, and you decide whether they go on the page.</p>
      {link ? (
        <>
          {code && <img src={code} alt={`Code that opens the question for ${name}`} width={150} height={150} />}
          <div className="buttons">
            <button onClick={() => navigator.clipboard.writeText(link).then(() => setNote('Copied. Send it to them.'))}>Copy the link</button>
            <a className="button" href={link} target="_blank" rel="noreferrer">
              Open it here
            </a>
            <button onClick={() => finish(false)}>Close the link</button>
          </div>
          <p role="status">Waiting for {name}…</p>
        </>
      ) : (
        <p role="status">Making a link…</p>
      )}
      {note && <p role="status">{note}</p>}
    </section>
  );
}

export function WitnessCard({ witness, children }: { witness: Witness; children?: React.ReactNode }) {
  return (
    <div className="witness-card">
      <p className="said">{witness.words}</p>
      <p className="status">
        {witness.name}, a witness, {witness.how === 'spoken' ? 'said this in English' : 'wrote this in English'}.
      </p>
      {children}
    </div>
  );
}
