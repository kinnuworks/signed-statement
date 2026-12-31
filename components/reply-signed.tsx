'use client';
import { useEffect, useRef, useState } from 'react';
import type { Reply } from '@/lib/statement';
import { useCall } from '@/lib/use-call';
import { signingLive } from './one-signer';
import { replyInWords } from './reader';

/** Some English, signed by the avatar when asked. `aside` is for a page whose main button is another one. */
/** `onDone` also runs when the avatar cannot be reached, so nobody is stuck behind it. */
export function SignIt({ words, ask, aside, onDone }: { words: string; ask: string; aside?: boolean; onDone?: (signed: boolean) => void }) {
  const live = useCall();
  const nothing = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'idle' | 'opening' | 'signing' | 'done'>('idle');
  const [problem, setProblem] = useState('');

  useEffect(() => (state === 'signing' ? signingLive() : undefined), [state]);

  async function play() {
    setProblem('');
    try {
      setState('opening');
      const call = live.call.current ?? (await live.open(nothing.current!));
      await call.sign(words, () => setState('signing'));
      setState('done');
      onDone?.(true);
    } catch (error) {
      setProblem((error as Error).message);
      setState('idle');
      onDone?.(false);
    }
  }

  return (
    <>
      <video ref={live.avatar} className="signs" autoPlay playsInline muted hidden={state === 'idle' || state === 'opening'} aria-label="The avatar that signs to you" />
      {(state === 'signing' || state === 'done') && <p className="small">An avatar signs the English on this page.</p>}
      <canvas ref={live.picture} hidden />
      <video ref={nothing} hidden muted playsInline />
      <button className={state === 'done' || aside ? '' : 'go'} disabled={state === 'opening' || state === 'signing'} onClick={play}>
        {state === 'done' ? 'Sign it again' : state === 'opening' ? 'Opening…' : state === 'signing' ? 'Signing…' : ask}
      </button>
      {problem && <p role="alert">{problem}</p>}
    </>
  );
}

/** The employer's reply, signed to the worker by the avatar. */
export const ReplySigned = ({ reply }: { reply: Reply }) => (
  <section className="reply no-print">
    <h2>{reply.from}, replied</h2>
    <p className="words">{replyInWords(reply)}</p>
    <p className="small">Anyone with the link can reply. The name is as they typed it.</p>
    <SignIt words={replyInWords(reply)} ask="Sign it to me" />
  </section>
);
