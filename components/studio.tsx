'use client';
// The conversation: the avatar signs a line of the warning, the worker answers in ASL, the answer
// is signed back, and only a yes puts it on the page.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { sayToWorker, type Claim } from '@/lib/claims';
import type { Comparison } from '@/lib/compare';
import { dropDraft, saveDraft, type Draft } from '@/lib/draft';
import { EXAMPLE } from '@/lib/example';
import { CANCELLED, SHORT_REST_MS, type LiveCall, type Turn } from '@/lib/live-call';
import { answersTo, asksAbout, change, readyToHand, witnessesTo, type Answer, type Statement } from '@/lib/statement';
import { useCall, type CallState } from '@/lib/use-call';
import { readVerdict } from '@/lib/yes-no';
import { findFacts } from '@/lib/facts';
import { AnswerCard, Marked } from './answer-card';
import { AskWitness, WitnessCard } from './ask-witness';
import { Clash, Facts } from './facts';
import type { Kept } from '@/lib/hand-over';
import type { Box } from '@/lib/witness';
import { HandOver } from './hand-over';
import { InAsl } from './in-asl';
import { signingLive } from './one-signer';
import { NameCheck } from './names';
import { Paper } from './paper';
import type { Brought } from './start';
import type { Shown } from '@/lib/states';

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
export type Moment =
  | { at: 'before' }
  | { at: 'hello' }
  | { at: 'choose' }
  | { at: 'reading out'; claim: string; words: string }
  | { at: 'asking'; claim: string; words: string }
  | { at: 'answering'; claim: string; words: string; hands: TurnState; /** The first guess at what is being signed. For showing only. */ soFar?: string }
  | { at: 'signing back'; answer: string }
  | { at: 'witness'; claim: string; name: string }
  | { at: 'deciding'; answer: string; hands: TurnState | 'off'; unclear: boolean };

const TURN_WORDS: Record<TurnState, string> = {
  watching: 'Your turn. Sign when you are ready.',
  signing: 'IRIS 5 is reading your signing live.',
  reading: 'Reading…',
};

export function Studio({ brought, draft, shown, onLeave }: { brought: Brought; draft?: Draft; shown?: Shown; onLeave: (words?: string) => void }) {
  const [statement, dispatch] = useReducer(change, null, (): Statement => draft?.statement ?? shown?.statement ?? ({ ...brought, answers: [], witnesses: [], date: new Date().toLocaleDateString('en-CA') }));
  const [moment, setMoment] = useState<Moment>(shown?.moment ?? { at: 'before' });
  const [problem, setProblem] = useState(shown?.problem ?? '');
  /** The worker is choosing a line of the paper that was not taken for an accusation. */
  const [picking, setPicking] = useState(false);
  const [kept, setKept] = useState<Kept | null>(shown?.kept ?? null);
  const [handing, setHanding] = useState(shown?.handing ?? false);
  const live = useCall();
  const line: CallState = shown ? (shown.place ? { at: 'opening', place: shown.place } : shown.lost ? { at: 'lost', why: shown.lost } : { at: 'open' }) : live.state;
  const source = useRef<HTMLVideoElement>(null);
  const turn = useRef<Turn | null>(null);
  const clips = useRef(new Map<string, Blob>(draft?.clips));
  /** The second model's words for each answer, so a correction need not read the video again. */
  const seconds = useRef(new Map<string, Promise<string>>());
  /** In the example only: the English each clip was made from, so a visitor who does not sign can check the reading. */
  const [scripts, setScripts] = useState<Record<string, string>>(shown?.script ? { a1: shown.script } : {});
  const [videos, setVideos] = useState<Record<string, string>>(shown?.videos ?? {});
  /** Each new action makes older ones stale, so a slow answer never jumps in over a newer one. */
  const run = useRef(0);
  /** From the press until the call is open, so a second press cannot open a second call. */
  const [starting, setStarting] = useState(false);
  const started = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);

  useEffect(() => () => Object.values(videos).forEach((url) => URL.revokeObjectURL(url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pick up where a closed tab left off: show the saved videos, and finish any second reading.
  useEffect(() => {
    if (!draft) return;
    setVideos(Object.fromEntries([...draft.clips].map(([id, clip]) => [id, URL.createObjectURL(clip)])));
    for (const { id, line, second } of draft.statement.answers) {
      const clip = draft.clips.get(id);
      if (second === 'reading' && clip) void noteLook(id, line, readAgain(line, { clip }));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The example is never kept. A browser that refuses to store (a private window) still works.
  const sent = useRef(false);
  const hadAnswers = useRef(Boolean(draft));
  useEffect(() => {
    if (statement.example || shown || sent.current) return;
    const kept = statement.answers.length > 0;
    if (kept) void saveDraft(statement, clips.current).catch(() => undefined);
    else if (hadAnswers.current) void dropDraft().catch(() => undefined);
    hadAnswers.current = kept;
  }, [statement, shown]);

  // A call that closes ends whatever was going on in it. A line on show stays, and so does a question to a witness.
  const lost = live.state.at === 'lost';
  useEffect(() => {
    if (!lost) return;
    run.current += 1;
    turn.current?.cancel();
    turn.current = null;
    setMoment((now) => (now.at === 'before' || now.at === 'witness' ? now : now.at === 'deciding' ? { ...now, hands: 'off' } : { at: 'choose' }));
  }, [lost]);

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
    if (started.current) return;
    started.current = true;
    setStarting(true);
    try {
      await openCall();
    } finally {
      started.current = false;
      setStarting(false);
    }
  }

  async function openCall() {
    setProblem('');
    let calling = false;
    try {
      const video = source.current!;
      if (statement.example) {
        video.src = EXAMPLE.clips[0].first.video;
        await video.play();
        video.pause();
      } else {
        const camera = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: 30 } });
        // They left the page while the browser was asking.
        if (!here.current) return camera.getTracks().forEach((track) => track.stop());
        video.srcObject = camera;
        await video.play();
      }
      if (!here.current) return;
      calling = true;
      const call = await live.open(video);
      // The example goes straight to the first line. A worker is greeted first.
      if (statement.example && !statement.answers.length) return void ask(statement.claims[0], 'happened');
      // After a dropped call, go back to the paper.
      if (statement.answers.length) return setMoment((now) => (now.at === 'witness' ? now : { at: 'choose' }));
      setMoment({ at: 'hello' });
      void call.sign(HELLO).catch(() => undefined).then(() => setMoment((now) => (now.at === 'hello' ? { at: 'choose' } : now)));
    } catch (error) {
      if (calling) return; // The lost call says why itself.
      const refused = (error as Error).name === 'NotAllowedError';
      setProblem(refused ? 'The camera is off for this page. Allow it in your browser, or open the example.' : (error as Error).message);
    }
  }

  const ask = (claim: Claim, question: Ask) =>
    go(async (call, fresh) => {
      const words = question === 'happened' ? `${sayToWorker(claim)} Please tell me what happened.` : QUESTIONS[question];
      setMoment({ at: 'asking', claim: claim.id, words });
      await call.sign(words);
      if (fresh()) await listen(call, fresh, claim, QUESTIONS[question], words);
    });

  /** The whole paper in ASL, line by line, before any question is asked. */
  const readOut = () =>
    go(async (call, fresh) => {
      for (const claim of statement.claims) {
        const words = sayToWorker(claim);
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
    const mine = (turn.current = call.turn(
      (hands) => fresh() && setMoment((now) => ({ at: 'answering', claim: claim.id, words, hands, soFar: now.at === 'answering' ? now.soFar : undefined })),
      !statement.example,
      undefined,
      (soFar) => fresh() && setMoment((now) => (now.at === 'answering' ? { ...now, soFar } : now)),
    ));
    const clip = sample(claim) ?? EXAMPLE.clips[0];
    const played = again ? clip.again : clip.first;
    if (statement.example) void playSample(played.video, mine);
    const reading = await mine.reading;
    if (!fresh()) return;
    const id = again ?? crypto.randomUUID().slice(0, 8);
    const line = reading.text;
    if (!line) throw new Error('No signing was read. Come a little closer, check the light and that both hands are in the picture, then try again.');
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
      const found = await look;
      dispatch({ type: 'second reading', id, of: line, line: found.compared, differ: found.differ, firstPart: found.firstPart, secondPart: found.secondPart, names: found.names });
      // A yes to a line in dispute could mean either reading, so the choice comes first.
      const [now, answer] = [momentNow.current, answerNow.current.answers.find((one) => one.id === id)];
      const asked = (now.at === 'signing back' || now.at === 'deciding') && now.answer === id;
      if (found.differ && asked && answer?.line === line && !answer.tookOther && !answer.keptFirst) stop();
    } catch {
      dispatch({ type: 'second reading failed', id, of: line });
    }
  }

  /** The worker fixed one part. The corrected line is signed back like any other, and compared again. */
  const correct = (answer: Answer, line: string, from: string, to: string) =>
    go(async (call, fresh) => {
      call.hush();
      dispatch({ type: 'corrected', id: answer.id, line, from, to });
      // After a reload only the video is left of the second reading, so it is read once more.
      const clip = clips.current.get(answer.id);
      const second = seconds.current.get(answer.id) ?? (clip && readAgain(answer.line, { clip }).then((found) => found.second));
      const settled = [...answer.corrected.map((one) => one.to), to];
      if (second && !answer.tookOther && !answer.keptFirst) void noteLook(answer.id, line, second.then((words) => readAgain(line, { second: words, settled })));
      await signBack(call, fresh, answer.id, line);
    });

  async function signBack(call: LiveCall, fresh: () => boolean, id: string, line: string) {
    setMoment({ at: 'signing back', answer: id });
    await call.sign(line);
    if (!fresh()) return;
    dispatch({ type: 'signed back', id, line });
    await call.sign('Is that what you said?');
    if (fresh()) await hearVerdict(call, fresh, id, false);
  }

  async function hearVerdict(call: LiveCall, fresh: () => boolean, id: string, unclear: boolean) {
    if (statement.example) return setMoment({ at: 'deciding', answer: id, hands: 'off', unclear: false });
    const mine = (turn.current = call.turn((hands) => fresh() && setMoment({ at: 'deciding', answer: id, hands, unclear }), true, SHORT_REST_MS));
    const { text, noticed } = await mine.reading;
    if (!fresh()) return;
    const verdict = readVerdict(text, noticed);
    if (verdict === 'yes') sayYes(id);
    else if (verdict === 'no') sayNo(id);
    else await hearVerdict(call, fresh, id, true);
  }

  /** The reader of the paper can miss something. The worker can answer any sentence of it. */
  async function addLine(text: string, start: number) {
    setPicking(false);
    const form = new FormData();
    form.set('text', statement.paper);
    form.set('line', text);
    const toYou = await fetch('/api/paper', { method: 'POST', body: form }).then((response) => response.json()).then((found) => found.toYou ?? '', () => '');
    dispatch({ type: 'added line', claim: { id: `own${start}`, text, start, toYou } });
  }

  const askedAbout = moment.at === 'witness' ? moment.claim : '';
  const onAsked = useCallback((name: string, box: Box) => dispatch({ type: 'asked witness', ask: { claimId: askedAbout, name, box } }), [askedAbout]);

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
  const momentNow = useRef(moment);
  momentNow.current = moment;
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
  const useFirst = (answer: Answer) =>
    go(async (call, fresh) => {
      dispatch({ type: 'chose the first reading', id: answer.id });
      await signBack(call, fresh, answer.id, answer.line);
    });
  const useOther = (answer: Answer) =>
    go(async (call, fresh) => {
      dispatch({ type: 'chose the other reading', id: answer.id });
      await signBack(call, fresh, answer.id, answer.other!.line);
    });

  const inHand = moment.at === 'signing back' || moment.at === 'deciding' ? statement.answers.find((answer) => answer.id === moment.answer) : undefined;
  /** A yes counts only for a line the worker has seen signed back to the end. */
  const wasShown = inHand?.shown === inHand?.line;
  const nowClaim = 'claim' in moment ? moment.claim : inHand?.claimId;
  const idle = moment.at === 'choose' && line.at === 'open';
  /** The avatar or the worker is signing, or it is about to be their turn. */
  const someoneSigns = !['before', 'choose', 'witness'].includes(moment.at);
  useEffect(() => (someoneSigns ? signingLive() : undefined), [someoneSigns]);
  const next = statement.claims.find((claim) => !answersTo(statement, claim.id).length);
  const hand = readyToHand(statement);
  /** An answer whose two readings differ comes before any new line. */
  const unsettled = idle ? statement.answers.find((answer) => answer.step === 'doubt')?.claimId : undefined;
  const inFocus = nowClaim ?? unsettled;
  useEffect(() => {
    const now = inFocus && matchMedia('(min-width: 901px)').matches ? document.querySelector<HTMLElement>('.line[aria-current]') : null;
    now?.scrollIntoView({ block: now.offsetHeight > innerHeight - 24 ? 'start' : 'center' });
  }, [inFocus]);
  const first = statement.worker.split(' ')[0];
  const signer = statement.example ? `${first}, played by an avatar` : 'You';
  /** One person at a time fills the picture: whoever is signing now. */
  const inView = moment.at === 'answering' ? 'worker' : moment.at === 'deciding' && moment.hands !== 'off' ? 'both' : 'avatar';
  const whoSigns =
    inView === 'worker' ? (statement.example ? signer : 'You, signing') : inHand ? (statement.example ? `The avatar signs ${first}’s answer back` : 'The avatar signs your answer back') : 'The avatar signs to you';

  const side = (claim: Claim) => {
    const answers = answersTo(statement, claim.id);
    const canAskSomebody = !people(answers).length && !witnessesTo(statement, claim.id).length && !asksAbout(statement, claim.id).length;
    return (
      <>
        {!answers.length && <p className="none">No statement taken.</p>}
        {answers.map((answer) => (
          <AnswerCard key={answer.id} answer={answer} video={videos[answer.id]} who={signer} status={statusOf(answer)}>
            {answer.step === 'doubt' && answer.other && (
              <div className="doubt">
                <InAsl clip="doubt" />
                <p>Two readings of your video do not match. Press one to see it signed.</p>
                <button disabled={!idle} onClick={() => useFirst(answer)}>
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
            {idle && answer.step === 'yes' && answer.names[0] && (
              <NameCheck
                key={answer.names[0]}
                name={answer.names[0]}
                onRight={() => dispatch({ type: 'name is right', id: answer.id, name: answer.names[0] })}
                onFix={(to) => correct(answer, answer.line.replaceAll(answer.names[0], to), answer.names[0], to)}
              />
            )}
            {idle && answer.step === 'waiting' && (
              <button onClick={() => go((call, fresh) => signBack(call, fresh, answer.id, answer.line))}>Show me what it says</button>
            )}
            {idle && answer.step === 'yes' && <button className="quiet" onClick={() => leaveOut(answer.id)}>Remove</button>}
          </AnswerCard>
        ))}
        {witnessesTo(statement, claim.id).map((witness) => (
          <WitnessCard key={witness.id} witness={witness} video={videos[witness.id]}>
            {idle && <button className="quiet" onClick={() => dispatch({ type: 'removed witness', id: witness.id })}>Remove</button>}
          </WitnessCard>
        ))}
        {idle && (
          <div className="asks">
            {!answers.length ? (
              <button className={claim === next && !unsettled ? 'go' : ''} onClick={() => ask(claim, 'happened')}>
                Answer this
              </button>
            ) : (
              <>
                {asksAbout(statement, claim.id).map(({ name, box }) => (
                  <button key={box.id} onClick={() => setMoment({ at: 'witness', claim: claim.id, name })}>
                    See if {name} has answered
                  </button>
                ))}
                {people(answers).filter((name) => ![...witnessesTo(statement, claim.id), ...asksAbout(statement, claim.id)].some((one) => one.name === name)).map((name) => (
                  <button key={name} onClick={() => setMoment({ at: 'witness', claim: claim.id, name })}>
                    Ask {name}
                  </button>
                ))}
                {(!statement.example || canAskSomebody) && (
                  <details className="more">
                    <summary>Add to this answer</summary>
                    <div className="buttons">
                      {/* The example’s signer has one answer to each line, so these two are for a worker with a camera. */}
                      {!statement.example && <button onClick={() => ask(claim, 'more')}>Say more</button>}
                      {!statement.example && <button onClick={() => ask(claim, 'seen')}>{QUESTIONS.seen}</button>}
                      {canAskSomebody && <button onClick={() => setMoment({ at: 'witness', claim: claim.id, name: '' })}>Ask somebody who was there</button>}
                    </div>
                  </details>
                )}
              </>
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <main className="studio" data-at={moment.at}>
      <Paper paper={statement.paper} claims={statement.claims} now={inFocus} side={side} onPick={picking && idle ? addLine : undefined} />
      <aside className="room">
        <figure className={`signer ${inView}`} hidden={moment.at === 'before' || line.at === 'closed' || line.at === 'lost'}>
          <div className="stage">
            <video ref={live.avatar} autoPlay playsInline muted aria-label="The avatar that signs to you" />
            <canvas ref={live.picture} aria-label={statement.example ? 'The example signer' : 'You'} />
            <video ref={source} playsInline muted hidden />
          </div>
          <figcaption>
            {inView === 'both' ? (
              <>
                <span>The avatar</span>
                <span>{statement.example ? signer : 'You'}</span>
              </>
            ) : (
              whoSigns
            )}
          </figcaption>
        </figure>

        {moment.at === 'answering' && (
          <div className="draft">
            {moment.soFar && (
              <>
                <small>First guess while {statement.example ? `${first} signs` : 'you sign'}. It will change.</small>
                <p className="guess">
                  <span>{moment.soFar}</span>
                </p>
              </>
            )}
          </div>
        )}

        {moment.at === 'before' && (
          <section className="before">
            <h2>{line.at === 'opening' ? 'Watch this while the call opens' : 'Before you answer'}</h2>
            <InAsl key={line.at} clip="before" />
            {line.at === 'opening' && (
              <p className="opening" role="status">
                {line.place ? `Waiting for a free call. You are number ${line.place}.` : 'Opening the live call. It usually takes 17 to 25 seconds.'}
              </p>
            )}
            <ul>
              {!statement.example && <li>Stand where both hands fit. The picture moves in on you by itself.</li>}
              <li>What you say here can also be used against you. If you can, show the warning to a union steward or a lawyer first.</li>
              <li>You can stop at any time. Your employer sees nothing until you hand it over yourself.</li>
              {!statement.example && <li>Until then it is kept in this browser for 14 days, so you can come back. On a shared computer, delete it when you leave.</li>}
              <li>This does not replace an interpreter. The page you make asks for one.</li>
            </ul>
            <div className="agree">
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
            <div className="buttons">
              <button className="go" disabled={starting || line.at === 'opening'} onClick={begin}>
                {statement.example ? 'Start the example' : 'Turn on my camera'}
              </button>
              {!statement.example && <button onClick={() => onLeave(statement.paper)}>Fix the words</button>}
              <button className="quiet" onClick={() => onLeave()}>
                Use another paper
              </button>
            </div>
            </div>
          </section>
        )}

        <div aria-live="polite" className="now">
          {line.at === 'opening' && moment.at !== 'before' && <p>{line.place ? `Waiting for a free call. You are number ${line.place}.` : 'Opening the live call…'}</p>}
          {line.at === 'lost' && (
            <p role="alert">
              {line.why} {statement.example && !statement.answers.length && <a href={EXAMPLE.recording}>Watch a recording.</a>}
              <button className={next ? 'go' : ''} disabled={starting} onClick={begin}>Connect again</button>
            </p>
          )}
          {problem && <p role="alert">{problem}</p>}
          {moment.at === 'hello' && <p className="words">{HELLO}</p>}
          {(moment.at === 'asking' || moment.at === 'reading out') && <p className="words">{moment.words}</p>}
          {moment.at === 'answering' && (
            <>
              <p className="words">{moment.words}</p>
              <p className={`hands ${moment.hands}`}>{statement.example && moment.hands !== 'reading' ? `${first} is signing. IRIS 5 is reading it live.` : TURN_WORDS[moment.hands]}</p>
            </>
          )}
          {inHand && (
            <>
              <h2>Is this what you said?</h2>
              <p className="words">
                <Clash line={inHand.line} claim={claimOf(inHand.claimId).text} />
              </p>
            </>
          )}
          {moment.at === 'deciding' && moment.hands !== 'off' && (
            <p className={`hands ${moment.hands}`}>{moment.unclear ? 'That was not clear. ' : ''}Sign “yes, that is right” or “no, that is wrong”, or press a button.</p>
          )}
        </div>

        {moment.at === 'witness' && (
          <AskWitness
            worker={statement.worker || 'Your coworker'}
            claim={claimOf(moment.claim)}
            name={moment.name}
            call={live.state.at === 'open' ? live.call.current : null}
            box={asksAbout(statement, moment.claim).find((one) => one.name === moment.name)?.box}
            onAsked={onAsked}
            onClosed={(box) => dispatch({ type: 'closed question', id: box.id })}
            stillHere={live.stillHere}
            shown={shown?.witness}
            onKeep={(witness, clip) => {
              if (clip) {
                clips.current.set(witness.id, clip);
                setVideos((all) => ({ ...all, [witness.id]: URL.createObjectURL(clip) }));
              }
              dispatch({ type: 'kept witness', witness });
            }}
            onClose={() => setMoment({ at: 'choose' })}
          />
        )}
        {moment.at === 'answering' && !statement.example && (
          <div className="buttons">
            {moment.hands === 'watching' && <button onClick={() => turn.current?.begin()}>Start now</button>}
            {moment.hands === 'signing' && <button className="go" onClick={() => turn.current?.done()}>I’m finished</button>}
            <button className="stop" onClick={stop}>Stop</button>
          </div>
        )}
        {inHand && (
          <>
            <div className="verdict">
              {moment.at === 'deciding' && !wasShown ? (
                <button onClick={() => go((call, fresh) => signBack(call, fresh, inHand.id, inHand.line))}>Sign it back to me</button>
              ) : (
                <button disabled={!wasShown} onClick={() => sayYes(inHand.id)}>
                  {wasShown ? 'Yes, put it on the page' : 'Watch it signed first'}
                </button>
              )}
              <button onClick={() => sayNo(inHand.id)}>No, let me sign it again</button>
            </div>
            <Facts
              key={inHand.line}
              line={inHand.line}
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
              <details className="script">
                <summary>You do not sign? Check the reading</summary>
                <p>
                  The avatar was given this to sign as {first}: “{scripts[inHand.id]}” Press No if the reading above got it wrong.
                </p>
              </details>
            )}
            <button className="quiet" onClick={() => leaveOut(inHand.id)}>
              Leave it out
            </button>
          </>
        )}
        {(moment.at === 'hello' || moment.at === 'reading out' || moment.at === 'asking' || (moment.at === 'answering' && statement.example)) && <button className="stop" onClick={stop}>{moment.at === 'hello' ? 'Skip' : 'Stop'}</button>}
        {line.at === 'closed' && moment.at === 'choose' && (
          <section className="sent">
            <h2>{kept ? 'Your statement is ready' : 'The live call is closed'}</h2>
            <div className="buttons">
              {kept && (
                <button className="go" onClick={() => setHanding(true)}>
                  Show my links
                </button>
              )}
              {!kept && <button disabled={starting} onClick={begin}>Go on answering</button>}
            </div>
          </section>
        )}
        {idle && <p className="words">{!statement.answers.length ? 'Press “Answer this” under a line of the warning.' : !hand.ready ? hand.why : next ? 'Answer the next line. Or stop here and press “Hand it over”.' : 'Every line has your answer.'}</p>}
        {line.at === 'lost' && moment.at === 'choose' && hand.ready && (
          <div className="buttons">
            <button className={next ? '' : 'go'} onClick={() => setHanding(true)}>
              Hand it over
            </button>
          </div>
        )}
        {idle && statement.answers.length > 0 && hand.ready && (
          <div className="buttons">
            <button className={next ? '' : 'go'} onClick={() => setHanding(true)}>
              Hand it over
            </button>
          </div>
        )}
        {idle && (
          <div className="buttons picking">
            {!statement.answers.length && <button onClick={readOut}>Sign the whole warning to me</button>}
            <button className="quiet" aria-pressed={picking} onClick={() => setPicking(!picking)}>
              {picking ? 'Press the line you want to answer' : 'Answer another sentence on the paper'}
            </button>
          </div>
        )}
      </aside>
      {handing && (
        <HandOver
          statement={statement}
          clips={clips.current}
          kept={kept}
          onKept={(made) => {
            setKept(made);
            // Taken back: what they add from here on is kept in this browser again.
            sent.current = Boolean(made);
            if (!made) return;
            live.close();
            if (!statement.example) void dropDraft().catch(() => undefined);
          }}
          onClose={() => setHanding(false)}
        />
      )}
    </main>
  );
}

type Look = Comparison & { first: string; second: string };

/** Have the recording read once more. It is made in the browser, so a slow line does not blur it. */
async function readAgain(line: string, from: { clip: Blob } | { second: string; settled: string[] }): Promise<Look> {
  const form = new FormData();
  form.set('first', line);
  if ('clip' in from) form.set('clip', from.clip, 'answer');
  else {
    form.set('second', from.second);
    form.set('settled', JSON.stringify(from.settled));
  }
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
  if (answer.step === 'yes' && answer.corrected.length && answer.second !== 'reading') return 'You corrected this, saw it signed back and said yes.';
  if (answer.step === 'waiting') return 'Not on the page until you say yes.';
  if (answer.step === 'doubt') return 'Not on the page until you choose.';
  if (answer.second === 'reading') return 'You saw this signed back and said yes. Reading your video a second time…';
  if (answer.second === 'failed') return 'You saw this signed back and said yes. The second reading did not work, so only one model has read it.';
  if (answer.second === 'differs') return 'Two readings of your video differed. You saw this one signed back and said yes.';
  return 'You saw this signed back and said yes. A second reading agrees.';
}
