'use client';
// The conversation: the avatar signs a line of the warning, the worker answers in ASL, the answer
// is signed back, and only a yes puts it on the page.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Claim } from '@/lib/claims';
import type { Comparison } from '@/lib/compare';
import { EXAMPLE } from '@/lib/example';
import { CANCELLED, type LiveCall, type Turn } from '@/lib/live-call';
import { answersTo, change, readyToHand, witnessesTo, type Answer, type Statement } from '@/lib/statement';
import { useCall } from '@/lib/use-call';
import { readVerdict } from '@/lib/yes-no';
import { findFacts } from '@/lib/facts';
import { AnswerCard, Marked } from './answer-card';
import { AskWitness, WitnessCard } from './ask-witness';
import { Facts } from './facts';
import { HandOver } from './hand-over';
import { Names } from './names';
import { Paper } from './paper';
import type { Brought } from './start';

/** The same few neutral questions for everyone. No model chooses what to ask. */
const QUESTIONS = {
  happened: 'What happened?',
  seen: 'Did anyone see what happened?',
  more: 'Is there anything else you want to say about this?',
  again: 'Please tell me that part again.',
} as const;
const HELLO = 'Hello. I will sign what the paper says about you. Then you tell me what happened. You can stop at any time.';
type Ask = keyof typeof QUESTIONS;

type TurnState = 'watching' | 'signing' | 'reading';
type Moment =
  | { at: 'before' }
  | { at: 'hello' }
  | { at: 'choose' }
  | { at: 'reading out'; claim: string; words: string }
  | { at: 'asking'; claim: string; words: string }
  | { at: 'answering'; claim: string; words: string; hands: TurnState }
  | { at: 'signing back'; answer: string }
  | { at: 'witness'; claim: string; name: string }
  | { at: 'deciding'; answer: string; hands: TurnState | 'off'; unclear: boolean };

const TURN_WORDS: Record<TurnState, string> = {
  watching: 'Your turn. Sign when you are ready.',
  signing: 'Watching you sign…',
  reading: 'Reading…',
};

export function Studio({ brought, onLeave }: { brought: Brought; onLeave: (words?: string) => void }) {
  const [statement, dispatch] = useReducer(change, null, (): Statement => ({ ...brought, answers: [], witnesses: [], date: new Date().toLocaleDateString('en-CA') }));
  const [moment, setMoment] = useState<Moment>({ at: 'before' });
  const [problem, setProblem] = useState('');
  const [handing, setHanding] = useState(false);
  const live = useCall();
  const source = useRef<HTMLVideoElement>(null);
  const turn = useRef<Turn | null>(null);
  const clips = useRef(new Map<string, Blob>());
  /** The second model's words for each answer, so a correction need not read the video again. */
  const seconds = useRef(new Map<string, Promise<string>>());
  /** In the example only: the English each clip was made from, so a visitor who does not sign can check the reading. */
  const [scripts, setScripts] = useState<Record<string, string>>({});
  const [videos, setVideos] = useState<Record<string, string>>({});
  /** Each new action makes older ones stale, so a slow answer never jumps in over a newer one. */
  const run = useRef(0);

  useEffect(() => () => Object.values(videos).forEach((url) => URL.revokeObjectURL(url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const claimOf = (id: string) => statement.claims.find((claim) => claim.id === id)!;
  const sample = useMemo(
    () => (claim: Claim) => EXAMPLE.clips.find((clip) => claim.text.includes(clip.about)),
    [],
  );

  /** Run one stretch of the conversation. If something fails, say so and go back to a safe place. */
  async function go(stretch: (call: LiveCall, fresh: () => boolean) => Promise<void>) {
    const call = live.call.current;
    if (!call) return;
    const mine = ++run.current;
    turn.current?.cancel();
    turn.current = null;
    setProblem('');
    live.stillHere();
    try {
      await stretch(call, () => mine === run.current);
    } catch (error) {
      if (mine !== run.current || (error as Error).message === CANCELLED) return;
      setProblem((error as Error).message);
      setMoment({ at: 'choose' });
    }
  }

  async function begin() {
    setProblem('');
    try {
      const video = source.current!;
      if (statement.example) {
        video.src = EXAMPLE.clips[0].first.video;
        await video.play();
        video.pause();
      } else {
        video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: 30 } });
        await video.play();
      }
      const call = await live.open(video);
      setMoment({ at: 'hello' });
      await call.sign(HELLO).catch(() => undefined);
      setMoment((now) => (now.at === 'hello' ? { at: 'choose' } : now));
    } catch (error) {
      const refused = (error as Error).name === 'NotAllowedError';
      setProblem(refused ? 'The camera is off for this page. Allow it in your browser, or open the example.' : (error as Error).message);
    }
  }

  const ask = (claim: Claim, question: Ask) =>
    go(async (call, fresh) => {
      const words = question === 'happened' ? `Your boss says ${claim.toYou.replace(/[.\s]+$/, '')}. Please tell me what happened.` : QUESTIONS[question];
      setMoment({ at: 'asking', claim: claim.id, words });
      await call.sign(words);
      if (fresh()) await listen(call, fresh, claim, QUESTIONS[question], words);
    });

  /** The whole paper in ASL, line by line, before any question is asked. */
  const readOut = () =>
    go(async (call, fresh) => {
      for (const claim of statement.claims) {
        const words = `Your boss says ${claim.toYou.replace(/[.\s]+$/, '')}.`;
        setMoment({ at: 'reading out', claim: claim.id, words });
        await call.sign(words);
        if (!fresh()) return;
      }
      setMoment({ at: 'choose' });
    });

  const signAgain = (answer: Answer) =>
    go(async (call, fresh) => {
      setMoment({ at: 'asking', claim: answer.claimId, words: QUESTIONS.again });
      await call.sign(QUESTIONS.again);
      if (fresh()) await listen(call, fresh, claimOf(answer.claimId), answer.question, QUESTIONS.again, answer.id);
    });

  async function listen(call: LiveCall, fresh: () => boolean, claim: Claim, question: string, words: string, again?: string) {
    const mine = (turn.current = call.turn((hands) => fresh() && setMoment({ at: 'answering', claim: claim.id, words, hands }), !statement.example));
    const clip = sample(claim) ?? EXAMPLE.clips[0];
    const played = again ? clip.again : clip.first;
    if (statement.example) void playSample(played.video, mine);
    const reading = await mine.reading;
    if (!fresh()) return;
    const id = again ?? crypto.randomUUID().slice(0, 8);
    const line = reading.text;
    if (!line) throw new Error('No signing was read. Check the light and that both hands are in the picture, then try again.');
    clips.current.set(id, reading.clip);
    if (statement.example) setScripts((all) => ({ ...all, [id]: played.signs }));
    setVideos((all) => ({ ...all, [id]: URL.createObjectURL(reading.clip) }));
    if (again) dispatch({ type: 'signed again', id, line });
    else dispatch({ type: 'answered', answer: { id, claimId: claim.id, question, line } });
    void noteLook(id, line, readAgain(line, { clip: reading.clip }));
    await signBack(call, fresh, id, line);
  }

  /** The example’s signer: play the clip through the same picture the camera would use. */
  async function playSample(src: string, mine: Turn) {
    const video = source.current!;
    video.src = src;
    await video.play();
    mine.begin();
    await new Promise((resolve) => (video.onended = resolve));
    mine.done();

  }

  async function noteLook(id: string, line: string, look: Promise<Look>) {
    const words = look.then((found) => found.second);
    words.catch(() => undefined);
    seconds.current.set(id, words);
    try {
      const { second, ...found } = await look;
      dispatch({ type: 'second reading', id, of: line, line: second, differ: found.differ, firstPart: found.firstPart, secondPart: found.secondPart, names: found.names });
    } catch {
      dispatch({ type: 'second reading failed', id, of: line });
    }
  }

  /** The worker fixed one part. The corrected line is signed back like any other, and compared again. */
  const correct = (answer: Answer, line: string, from: string, to: string) =>
    go(async (call, fresh) => {
      call.hush();
      dispatch({ type: 'corrected', id: answer.id, line, from, to });
      const second = seconds.current.get(answer.id);
      if (second) void noteLook(answer.id, line, second.then((words) => readAgain(line, { second: words })));
      await signBack(call, fresh, answer.id, line);
    });

  async function signBack(call: LiveCall, fresh: () => boolean, id: string, line: string) {
    setMoment({ at: 'signing back', answer: id });
    await call.sign(line);
    if (!fresh()) return;
    await call.sign('Is that what you said?');
    if (fresh()) await hearVerdict(call, fresh, id, false);
  }

  async function hearVerdict(call: LiveCall, fresh: () => boolean, id: string, unclear: boolean) {
    if (statement.example) return setMoment({ at: 'deciding', answer: id, hands: 'off', unclear: false });
    const mine = (turn.current = call.turn((hands) => fresh() && setMoment({ at: 'deciding', answer: id, hands, unclear })));
    const { text } = await mine.reading;
    if (!fresh()) return;
    const verdict = readVerdict(text);
    if (verdict === 'yes') sayYes(id);
    else if (verdict === 'no') sayNo(id);
    else await hearVerdict(call, fresh, id, true);
  }

  const stop = () => {
    run.current += 1;
    turn.current?.cancel();
    turn.current = null;
    live.call.current?.hush();
    setMoment({ at: 'choose' });
  };
  const sayYes = (id: string) => {
    stop();
    const line = answerNow.current.answers.find((one) => one.id === id)?.line ?? '';
    dispatch({ type: 'said yes', id, seen: findFacts(line).map((fact) => fact.text) });
  };
  const answerNow = useRef(statement);
  answerNow.current = statement;
  const sayNo = (id: string) => {
    live.call.current?.hush();
    const answer = answerNow.current.answers.find((one) => one.id === id);
    if (answer) void signAgain(answer);
  };
  const leaveOut = (id: string) => {
    stop();
    clips.current.delete(id);
    dispatch({ type: 'left out', id });
  };
  const useOther = (answer: Answer) =>
    go(async (call, fresh) => {
      dispatch({ type: 'chose the other reading', id: answer.id });
      await signBack(call, fresh, answer.id, answer.other!.line);
    });

  const inHand = moment.at === 'signing back' || moment.at === 'deciding' ? statement.answers.find((answer) => answer.id === moment.answer) : undefined;
  const nowClaim = 'claim' in moment ? moment.claim : inHand?.claimId;
  const idle = moment.at === 'choose' && live.state.at === 'open';
  const next = statement.claims.find((claim) => !answersTo(statement, claim.id).length);
  const hand = readyToHand(statement);

  const side = (claim: Claim) => {
    const answers = answersTo(statement, claim.id);
    return (
      <>
        {!answers.length && <p className="none">No statement taken.</p>}
        {answers.map((answer) => (
          <AnswerCard key={answer.id} answer={answer} video={videos[answer.id]} status={statusOf(answer)}>
            {answer.step === 'doubt' && answer.other && (
              <div className="doubt">
                <p>Two readings of your video do not match. Press one to see it signed.</p>
                <button disabled={!idle} onClick={() => go((call, fresh) => signBack(call, fresh, answer.id, answer.line))}>
                  <Marked line={answer.line} part={answer.other.firstPart} />
                </button>
                <button disabled={!idle} onClick={() => useOther(answer)}>
                  <Marked line={answer.other.line} part={answer.other.secondPart} />
                </button>
                <button disabled={!idle} onClick={() => signAgain(answer)}>
                  Neither. Sign it again
                </button>
              </div>
            )}
            {answer.step === 'yes' && answer.names.length > 0 && !answer.namesChecked && (
              <Names names={answer.names} onChecked={(spelling) => dispatch({ type: 'checked names', id: answer.id, spelling })} />
            )}
            {idle && answer.step === 'waiting' && (
              <button onClick={() => go((call, fresh) => signBack(call, fresh, answer.id, answer.line))}>Show me what it says</button>
            )}
            {idle && answer.step === 'yes' && <button onClick={() => leaveOut(answer.id)}>Remove</button>}
          </AnswerCard>
        ))}
        {witnessesTo(statement, claim.id).map((witness) => (
          <WitnessCard key={witness.id} witness={witness}>
            {idle && <button onClick={() => dispatch({ type: 'removed witness', id: witness.id })}>Remove</button>}
          </WitnessCard>
        ))}
        {idle && (
          <div className="asks">
            {!answers.length ? (
              <button className={claim === next ? 'go' : ''} onClick={() => ask(claim, 'happened')}>
                Answer this
              </button>
            ) : (
              <>
                {people(answers).filter((name) => !witnessesTo(statement, claim.id).some((one) => one.name === name)).map((name) => (
                  <button key={name} onClick={() => setMoment({ at: 'witness', claim: claim.id, name })}>
                    Ask {name} what they saw
                  </button>
                ))}
                <button onClick={() => ask(claim, 'seen')}>{QUESTIONS.seen}</button>
                <button onClick={() => ask(claim, 'more')}>Say more</button>
              </>
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <main className="studio">
      <Paper paper={statement.paper} claims={statement.claims} now={nowClaim} side={side} />
      <aside className="room">
        <div className="signer" hidden={moment.at === 'before'}>
          <video ref={live.avatar} autoPlay playsInline muted aria-label="The avatar that signs to you" />
          <canvas ref={live.picture} className={statement.example && !(moment.at === 'answering' && moment.hands === 'signing') ? 'resting' : ''} aria-label={statement.example ? 'The example signer' : 'You'} />
          <video ref={source} playsInline muted hidden />
        </div>

        {moment.at === 'before' && (
          <section className="before">
            <h2>Before you answer</h2>
            <ul>
              <li>What you say here can also be used against you. If you can, show the warning to a union steward or a lawyer first.</li>
              <li>You can stop at any time. Nothing is shared until you hand it over yourself.</li>
              <li>This does not replace an interpreter. The page you make asks for one.</li>
            </ul>
            <p>
              Your signing is read by Sign-Speak. By going on you accept their{' '}
              <a href="https://develop.sign-speak.com/eula" target="_blank" rel="noreferrer">
                terms
              </a>{' '}
              and{' '}
              <a href="https://develop.sign-speak.com/privacy" target="_blank" rel="noreferrer">
                privacy policy
              </a>
              .
            </p>
            <button className="go" disabled={live.state.at === 'opening'} onClick={begin}>
              {statement.example ? 'Start the example' : 'Turn on my camera'}
            </button>
            {!statement.example && <button onClick={() => onLeave(statement.paper)}>Some words are wrong</button>}
            <button onClick={() => onLeave()}>Use another paper</button>
          </section>
        )}

        <div aria-live="polite" className="now">
          {live.state.at === 'opening' && <p>{live.state.place ? `Waiting for a free line. You are number ${live.state.place}.` : 'Opening the live call…'}</p>}
          {live.state.at === 'lost' && (
            <p role="alert">
              {live.state.why} <button onClick={begin}>Connect again</button>
            </p>
          )}
          {problem && <p role="alert">{problem}</p>}
          {moment.at === 'hello' && <p className="words">{HELLO}</p>}
          {(moment.at === 'asking' || moment.at === 'reading out') && <p className="words">{moment.words}</p>}
          {moment.at === 'answering' && (
            <>
              <p className="words">{moment.words}</p>
              <p className={`hands ${moment.hands}`}>{statement.example && moment.hands !== 'reading' ? `${statement.worker.split(' ')[0]} is answering…` : TURN_WORDS[moment.hands]}</p>
            </>
          )}
          {inHand && (
            <>
              <h2>Is this what you said?</h2>
              <p className="words">{inHand.line}</p>
              <Facts
                key={inHand.line}
                line={inHand.line}
                claim={claimOf(inHand.claimId).text}
                onOpen={() => {
                  // Stop signing and listening while they fix it; nothing they do now is a yes or a no.
                  run.current += 1;
                  turn.current?.cancel();
                  turn.current = null;
                  live.call.current?.hush();
                  setMoment({ at: 'deciding', answer: inHand.id, hands: 'off', unclear: false });
                }}
                onFix={(line, from, to) => correct(inHand, line, from, to)}
              />
              {scripts[inHand.id] && (
                <p className="script">
                  If you do not sign: the avatar was given this to sign as {statement.worker.split(' ')[0]}: “{scripts[inHand.id]}” Press No if the reading above got it wrong.
                </p>
              )}
            </>
          )}
          {moment.at === 'deciding' && moment.hands !== 'off' && (
            <p className={`hands ${moment.hands}`}>{moment.unclear ? 'That was not clear. ' : ''}Sign “yes, that is right” or “no, that is wrong”, or press a button.</p>
          )}
        </div>

        {moment.at === 'witness' && live.call.current && (
          <AskWitness
            worker={statement.worker || 'Your coworker'}
            claim={claimOf(moment.claim)}
            name={moment.name}
            call={live.call.current}
            stillHere={live.stillHere}
            onKeep={(witness) => dispatch({ type: 'kept witness', witness })}
            onClose={() => setMoment({ at: 'choose' })}
          />
        )}
        {moment.at === 'answering' && !statement.example && (
          <div className="buttons">
            {moment.hands === 'watching' && <button onClick={() => turn.current?.begin()}>Start now</button>}
            {moment.hands === 'signing' && <button onClick={() => turn.current?.done()}>I’m finished</button>}
          </div>
        )}
        {inHand && (
          <div className="buttons">
            <button className="go" onClick={() => sayYes(inHand.id)}>
              Yes, put it on the page
            </button>
            <button onClick={() => sayNo(inHand.id)}>No, let me sign it again</button>
            <button onClick={() => leaveOut(inHand.id)}>Leave it out</button>
          </div>
        )}
        {(moment.at === 'hello' || moment.at === 'reading out' || moment.at === 'asking' || moment.at === 'answering') && <button onClick={stop}>{moment.at === 'hello' ? 'Skip' : 'Stop'}</button>}
        {idle && !statement.answers.length && (
          <div className="buttons">
            <button onClick={readOut}>Sign the whole warning to me</button>
          </div>
        )}
        {idle && statement.answers.length > 0 && (
          <div className="buttons">
            <button className={next ? '' : 'go'} disabled={!hand.ready} onClick={() => setHanding(true)}>
              Hand it over
            </button>
            {!hand.ready && <p>{hand.why}</p>}
          </div>
        )}
      </aside>
      {handing && <HandOver statement={statement} clips={clips.current} onSent={() => live.close()} onClose={() => setHanding(false)} />}
    </main>
  );
}

type Look = Comparison & { first: string; second: string };

/** Have the recording read once more. It is made in the browser, so a slow line does not blur it. */
async function readAgain(line: string, from: { clip: Blob } | { second: string }): Promise<Look> {
  const form = new FormData();
  form.set('first', line);
  if ('clip' in from) form.set('clip', from.clip, 'answer');
  else form.set('second', from.second);
  const response = await fetch('/api/second-look', { method: 'POST', body: form });
  const found = await response.json();
  if (!response.ok) throw new Error(found.error);
  return found;
}

/** People named in lines the worker has said yes to, who are not on the page yet. */
const people = (answers: Answer[]) => [
  ...new Set(answers.filter((answer) => answer.step === 'yes').flatMap((answer) => findFacts(answer.line).filter((fact) => fact.kind === 'name').map((fact) => fact.text))),
];

function statusOf(answer: Answer): string {
  if (answer.step === 'yes' && answer.corrected.length) return 'You corrected this, saw it signed back and said yes.';
  if (answer.step === 'waiting') return 'Not on the page until you say yes.';
  if (answer.step === 'doubt') return 'Taken off the page until you choose.';
  if (answer.second === 'reading') return 'You saw this signed back and said yes. Reading your video a second time…';
  if (answer.second === 'failed') return 'You saw this signed back and said yes. The second reading did not work, so only one model has read it.';
  if (answer.second === 'differs') return 'You saw this signed back and said yes. A second reading said something else, and you kept this one.';
  return 'You saw this signed back and said yes. A second reading agrees.';
}
