'use client';
// What the witness opens, often on a phone: one question, and room for their own words.
import { useEffect, useRef, useState } from 'react';
import { Clip } from './clip';
import { InAsl } from './in-asl';
import { SignIt } from './reply-signed';
import { framedCamera } from '@/lib/signer-picture';
import { openAsk, sendSaid, type Asked, type Said } from '@/lib/witness';

/** Long enough for what one person saw, and small enough to send. */
const LONGEST_MS = 40_000;

export function WitnessPage({ id }: { id: string }) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [words, setWords] = useState('');
  const [how, setHow] = useState<Said['how']>('typed');
  const [state, setState] = useState<'opening' | 'ready' | 'recording' | 'signing' | 'writing' | 'sending' | 'sent' | 'gone'>('opening');
  const [problem, setProblem] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const camera = useRef<HTMLVideoElement>(null);
  /** A signed answer: the video itself, and whether its English was signed back before sending. */
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    openAsk(id, location.hash.slice(1))
      .then((found) => {
        setAsked(found);
        setState(found ? 'ready' : 'gone');
      })
      .catch(() => setState('gone'));
  }, [id]);

  async function speak() {
    setProblem('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const parts: Blob[] = [];
      const one = (recorder.current = new MediaRecorder(stream));
      one.ondataavailable = ({ data }) => parts.push(data);
      one.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setState('writing');
        try {
          const form = new FormData();
          form.set('sound', new Blob(parts, { type: one.mimeType }), 'said');
          const response = await fetch('/api/speech', { method: 'POST', body: form });
          const found = await response.json();
          if (!response.ok) throw new Error(found.error);
          setWords((before) => [before, found.words].filter(Boolean).join(' '));
          setHow('spoken');
        } catch (error) {
          setProblem((error as Error).message);
        }
        setState('ready');
      };
      one.start();
      setState('recording');
    } catch {
      setProblem('The microphone is off for this page. You can type instead.');
    }
  }

  async function sign() {
    setProblem('');
    try {
      const { stream, stop } = await framedCamera();
      setState('signing');
      camera.current!.srcObject = stream;
      const type = ['video/mp4;codecs=avc3.42E01F', 'video/mp4;codecs=avc1.42E01F', 'video/webm;codecs=vp9', 'video/webm'].find((name) => MediaRecorder.isTypeSupported(name));
      const parts: Blob[] = [];
      const one = (recorder.current = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 700_000 }));
      const limit = window.setTimeout(() => one.state !== 'inactive' && one.stop(), LONGEST_MS);
      one.ondataavailable = ({ data }) => parts.push(data);
      one.onstop = async () => {
        window.clearTimeout(limit);
        stop();
        setState('writing');
        try {
          const blob = new Blob(parts, { type: one.mimeType.split(';')[0] });
          const form = new FormData();
          form.set('clip', blob, 'signed');
          const response = await fetch('/api/signing', { method: 'POST', body: form });
          const found = await response.json();
          if (!response.ok) throw new Error(found.error);
          setClip({ blob, url: URL.createObjectURL(blob) });
          setChecked(false);
          setWords(found.words);
          setHow('signed');
        } catch (error) {
          setProblem((error as Error).message);
        }
        setState('ready');
      };
      one.start();
    } catch {
      setState('ready');
      setProblem('The camera is off for this page. You can type instead.');
    }
  }

  async function send() {
    setState('sending');
    try {
      await sendSaid(id, location.hash.slice(1), asked!.replyWord, { words: words.trim(), how, date: new Date().toLocaleDateString('en-CA') }, clip?.blob);
      setState('sent');
    } catch (error) {
      setProblem((error as Error).message);
      setState('ready');
    }
  }

  if (state === 'opening') return <main className="start"><p role="status">Opening…</p></main>;
  if (!asked) return <main className="start"><p role="alert">Nothing opens here. The link may be cut short, or it was closed.</p></main>;
  if (state === 'sent') return <main className="start witness"><h1>Sent to {asked.worker}</h1><blockquote className="mine-said">{words.trim()}</blockquote><p>{clip ? `${asked.worker} will see your video.` : `Your words will be signed to ${asked.worker} in ASL.`} {asked.worker} decides whether they go on the statement.</p></main>;
  return (
    <main className={state === 'signing' ? 'start witness filming' : 'start witness'}>
      <h1>{asked.name}, what did you see?</h1>
      {state !== 'signing' && <InAsl clip="witness" />}
      <p>{asked.worker} is answering a warning at work and says you were there. The warning says:</p>
      <blockquote>{asked.claim}</blockquote>
      {state !== 'signing' && <SignIt words={asked.claim} ask="See this in ASL" aside />}
      <p>Say only what you saw yourself. You do not have to answer. If you do, your name, your words and your video, if you sign, may be shown to the employer.</p>
      <p className="small">
        If you sign or speak, Sign-Speak reads it. By doing so you accept their{' '}
        <a href="https://develop.sign-speak.com/eula" target="_blank" rel="noreferrer">
          terms
        </a>{' '}
        and{' '}
        <a href="https://develop.sign-speak.com/privacy" target="_blank" rel="noreferrer">
          privacy policy
        </a>
        .
      </p>
      <video ref={camera} className="signs" autoPlay muted playsInline hidden={state !== 'signing'} aria-label="You, signing" />
      {clip && state !== 'signing' && <Clip className="signs" src={clip.url} who="You, signing" label="Your signed answer" />}
      <label>
        {clip ? 'What your signing was read as. Change anything that is wrong.' : 'In your own words'}
        <textarea
          rows={5}
          maxLength={600}
          value={words}
          onChange={(event) => {
            setWords(event.target.value);
            setChecked(false);
          }}
        />
      </label>
      {clip && state === 'ready' && <SignIt words={words} ask="Sign it back to me" onDone={() => setChecked(true)} />}
      <div className="buttons">
        {state === 'recording' || state === 'signing' ? (
          <button className="go" onClick={() => recorder.current?.stop()}>
            I’m finished
          </button>
        ) : (
          <>
            <button disabled={state !== 'ready'} onClick={sign}>
              {clip ? 'Sign it again' : 'Sign it in ASL'}
            </button>
            {!clip && (
              <button disabled={state !== 'ready'} onClick={speak}>
                Say it out loud
              </button>
            )}
          </>
        )}
        <button className="go" disabled={state !== 'ready' || words.trim().length < 3 || (Boolean(clip) && !checked)} onClick={send}>
          {state === 'sending' ? 'Sending…' : `Send to ${asked.worker}`}
        </button>
      </div>
      {state === 'writing' && <p role="status">{'Reading what you said…'}</p>}
      {clip && !checked && state === 'ready' && <p>See it signed back before you send it.</p>}
      {problem && <p role="alert">{problem}</p>}
    </main>
  );
}
