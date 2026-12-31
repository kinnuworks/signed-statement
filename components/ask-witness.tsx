'use client';
// Ask somebody who was there, wait for their words, and have them signed to the worker.
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Claim } from '@/lib/claims';
import { Clip } from './clip';
import { signingLive } from './one-signer';
import type { LiveCall } from '@/lib/live-call';
import type { Witness } from '@/lib/statement';
import { askWitness, clipBy, closeBox, saidBy, type Box, type Said } from '@/lib/witness';

const LOOK_EVERY_MS = 4_000;

type Props = { worker: string; claim: Claim; name: string; call: LiveCall | null; /** For looking at this screen without a call. */ shown?: { box: Box; said?: Said }; stillHere: () => void; onKeep: (witness: Witness, clip?: Blob) => void; onClose: () => void };

/** A name read from the signing opens the link at once. Otherwise the worker types who it was. */
export function AskWitness(props: Props) {
  const [name, setName] = useState(props.name);
  if (name) return <Asking {...props} name={name} />;
  return (
    <form
      className="ask-witness"
      onSubmit={(event) => {
        event.preventDefault();
        setName(String(new FormData(event.currentTarget).get('name')).trim());
      }}
    >
      <h2>Ask somebody who was there</h2>
      <label>
        Their name
        <input name="name" required maxLength={60} autoComplete="off" />
      </label>
      <div className="buttons">
        <button className="go">Make a link for them</button>
        <button type="button" onClick={props.onClose}>
          Close
        </button>
      </div>
    </form>
  );
}

function Asking({ worker, claim, name, call, shown, stillHere, onKeep, onClose }: Props) {
  const [box, setBox] = useState<Box | null>(shown?.box ?? null);
  const [code, setCode] = useState('');
  const [said, setSaid] = useState<Said | null>(shown?.said ?? null);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState('');
  const asked = useRef(Boolean(shown));
  const link = box && `${typeof location === 'undefined' ? '' : location.origin}/w/${box.id}#${box.key}`;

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
    if (!box || said || shown) return;
    const look = window.setInterval(async () => {
      const found = await saidBy(box).catch((error) => {
        if (error?.name === 'ZodError') setNote(`What came back could not be read. Close the link and ask ${name} again.`);
        return null;
      });
      if (!found) return;
      window.clearInterval(look);
      stillHere();
      const signed = found.how === 'signed' ? await clipBy(box).catch(() => null) : null;
      // Without the video it is only words.
      if (!signed && found.how === 'signed') found.how = 'typed';
      if (signed) setClip({ blob: signed, url: URL.createObjectURL(signed) });
      setSaid(found);
      // Another Deaf person's own signing needs no avatar.
      if (signed || !call) return;
      const over = signingLive();
      void call.sign(`${name} says. ${found.words}`).catch((error) => setNote((error as Error).message)).finally(over);
    }, LOOK_EVERY_MS);
    return () => window.clearInterval(look);
  }, [box, said, name, call, shown, stillHere]);

  const finish = (keep: boolean) => {
    call?.hush();
    if (keep && said && box) onKeep({ ...said, id: crypto.randomUUID().slice(0, 8), claimId: claim.id, name }, clip?.blob);
    if (box) void closeBox(box);
    onClose();
  };

  if (said) {
    return (
      <section className="ask-witness">
        <h2>{clip ? `${name} says` : `${name} says, signed by the avatar`}</h2>
        {clip && <Clip className="signs" src={clip.url} auto who={`${name}, signing`} label={`${name}, signing`} />}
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
      <h2>Ask {name}</h2>
      <p>{name} sees this line of the warning, not your answer. {name} can sign, speak or type. You see it in ASL. Then you decide if it goes on the page.</p>
      {link ? (
        <>
          {code && <img src={code} alt={`Code that opens the question for ${name}`} width={150} height={150} />}
          <div className="buttons">
            <button className="go" onClick={() => navigator.clipboard.writeText(link).then(() => setNote(`Copied. Send it to ${name}.`))}>Copy the link</button>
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

const HOW = { typed: 'wrote this in English', spoken: 'said this in English', signed: 'signed this in ASL. The English is a machine translation that they checked' } as const;

export function WitnessCard({ witness, video, children }: { witness: Witness; video?: string; children?: React.ReactNode }) {
  return (
    <div className="witness-card">
      {video && <Clip className="signs" src={video} who={`${witness.name}, signing`} label={`${witness.name}, signing`} />}
      <p className="by">
        {witness.name}, a witness, {HOW[witness.how]}:
      </p>
      <p className="said">{witness.words}</p>
      {children}
    </div>
  );
}
