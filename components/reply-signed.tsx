'use client';
import { useRef, useState } from 'react';
import type { Reply } from '@/lib/statement';
import { useCall } from '@/lib/use-call';
import { replyInWords } from './reader';

/** The employer's reply, signed to the worker by the avatar. */
export function ReplySigned({ reply }: { reply: Reply }) {
  const live = useCall();
  const nothing = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'idle' | 'opening' | 'signing' | 'done'>('idle');
  const [problem, setProblem] = useState('');

  async function play() {
    setProblem('');
    try {
      setState('opening');
      const call = live.call.current ?? (await live.open(nothing.current!));
      await call.sign(replyInWords(reply), () => setState('signing'));
      setState('done');
    } catch (error) {
      setProblem((error as Error).message);
      setState('idle');
    }
  }

  return (
    <section className="reply no-print">
      <h2>{reply.from} replied</h2>
      <video ref={live.avatar} autoPlay playsInline muted hidden={state === 'idle' || state === 'opening'} aria-label="The reply, signed" />
      <canvas ref={live.picture} hidden />
      <video ref={nothing} hidden muted playsInline />
      <p>{replyInWords(reply)}</p>
      <button className="go" disabled={state === 'opening' || state === 'signing'} onClick={play}>
        {state === 'done' ? 'Sign it again' : state === 'opening' ? 'Opening…' : state === 'signing' ? 'Signing…' : 'Sign it to me'}
      </button>
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
