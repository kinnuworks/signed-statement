'use client';
// What the link opens. The employer reads and replies; the worker, on their own device, sees the
// reply signed to them.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { openClip, openHanded, openReply, sendReply, takeBack, type Handed } from '@/lib/hand-over';
import { answersTo, witnessesTo, type Reply, type Statement } from '@/lib/statement';
import { AnswerCard } from './answer-card';
import { WitnessCard } from './ask-witness';
import { Paper } from './paper';
import { ReplySigned } from './reply-signed';

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

const BOOKED: Record<Reply['interpreter'], string> = {
  booked: 'A qualified ASL interpreter is booked.',
  booking: 'A qualified ASL interpreter is being booked.',
  no: 'No interpreter is booked.',
};

export function Reader({ id }: { id: string }) {
  const [handed, setHanded] = useState<Handed | null>(null);
  const [videos, setVideos] = useState<Record<string, string>>({});
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<Reply | null>(null);
  const [problem, setProblem] = useState('');
  const [mine, setMine] = useState(false);
  const [looking, setLooking] = useState(false);
  const [key, setKey] = useState('');

  useEffect(() => {
    const parts = new URLSearchParams(`k=${location.hash.slice(1)}`);
    const word = parts.get('k') ?? '';
    const wanted = parts.get('a');
    setKey(word);
    // The worker's own link carries the word that marks the statement as theirs. Keep it here and take it out of the address bar.
    const own = parts.get('o');
    if (own) {
      localStorage.setItem(`mine:${id}`, own);
      history.replaceState(null, '', `#${word}`);
    }
    // The worker looking at what the employer will see. The mark leaves the address bar too, so a copied link is the plain one.
    const look = parts.get('v') === 'employer';
    if (look) history.replaceState(null, '', `#${word}`);
    setLooking(look);
    setMine(!look && Boolean(localStorage.getItem(`mine:${id}`)));
    (async () => {
      const found = word && (await openHanded(id, word));
      if (!found) throw new Error('Nothing opens here. The link may be cut short, or the statement was taken back.');
      setHanded(found);
      setReply(await openReply(id, word));
      const show = (part: string) =>
        openClip(id, word, part, found.pieces?.[part]).then((clip) => {
          if (clip) setVideos((all) => ({ ...all, [part]: URL.createObjectURL(clip) }));
        });
      for (const witness of found.statement.witnesses) if (witness.how === 'signed') void show(witness.id);
      for (const answer of found.statement.answers) {
        const url = `${location.origin}/s/${id}#${word}&a=${answer.id}`;
        const code = await QRCode.toString(url, { type: 'svg', margin: 0 });
        setCodes((all) => ({ ...all, [answer.id]: `data:image/svg+xml,${encodeURIComponent(code)}` }));
        void show(answer.id);
      }
      if (wanted) requestAnimationFrame(() => document.getElementById(wanted)?.scrollIntoView({ block: 'center' }));
    })().catch((error) => setProblem((error as Error).name === 'OperationError' ? 'This link’s key does not fit the statement. Copy the whole link again.' : (error as Error).message));
  }, [id]);

  if (problem) return <main className="start"><p role="alert">{problem}</p></main>;
  if (!handed) return <main className="start"><p role="status">Opening the statement…</p></main>;

  const send = (words: Reply) => sendReply(id, key, handed.replyWord, words).then(() => setReply(words));
  const undo = () =>
    takeBack({ id, key, owner: localStorage.getItem(`mine:${id}`) ?? '' }).then(() => setProblem('Deleted. The link no longer opens.'));
  return <ReaderView statement={handed.statement} videos={videos} codes={codes} reply={reply} mine={mine} looking={looking} send={send} undo={undo} />;
}

type View = { statement: Statement; videos: Record<string, string>; codes: Record<string, string>; reply: Reply | null; mine: boolean; looking?: boolean; send?: (reply: Reply) => Promise<void>; undo?: () => Promise<void> };

export function ReaderView({ statement, videos, codes, reply, mine, looking, send, undo }: View) {
  const [undoing, setUndoing] = useState('');
  const name = statement.worker || 'The worker';
  const first = name === statement.worker ? name.split(' ')[0] : name;
  return (
    <main className="reader">
      {looking && <p className="no-print" role="status">This is what your employer sees. Only they can send the reply.</p>}
      {reply && (mine ? <ReplySigned reply={reply} /> : <section className="reply"><h2>Your reply was sent</h2><p>{reply.words}</p></section>)}
      <Paper
        paper={statement.paper}
        claims={statement.claims}
        top={
          <header className="request">
            <h1>{name}’s signed statement</h1>
            <p className="ask">
              I ask to meet with you and a qualified ASL interpreter about this warning. This page does not replace that meeting. Please attach it to my personnel file with the warning.
            </p>
            <p className="how">
              {day(statement.date)}. {name} answered in ASL. The English is a machine translation. {name} saw each line signed back and said yes to it. The signed video is what {name} said.
              {statement.example && ' Example case written by us; an avatar signs.'}
            </p>
          </header>
        }
        side={(claim) => {
          const answers = answersTo(statement, claim.id);
          if (!answers.length && !witnessesTo(statement, claim.id).length) return <p className="later">Still to answer, in the meeting with an interpreter.</p>;
          return [
            ...answers.map((answer) => (
            <div id={answer.id} key={answer.id}>
              <AnswerCard
                answer={answer}
                video={videos[answer.id]}
                who={statement.example ? `${first}, played by an avatar` : `${first}, signing`}
                status={answer.corrected.length ? 'Corrected and confirmed by the signer.' : answer.second === 'agrees' ? 'Read by two models that agree. Confirmed by the signer.' : answer.second === 'differs' ? 'Two readings differed. The signer saw this one signed and chose it.' : 'Read by one model. Confirmed by the signer.'}
              >
                {codes[answer.id] && <img className="code" src={codes[answer.id]} alt="Scan to watch this answer signed" />}
              </AnswerCard>
            </div>
            )),
            ...witnessesTo(statement, claim.id).map((witness) => <WitnessCard key={witness.id} witness={witness} video={videos[witness.id]} />),
          ];
        }}
      />
      <div className="buttons no-print">
        <button onClick={() => print()}>Print it</button>
        {mine && (
          <button
            onClick={() => {
              if (confirm('Delete this page, its videos and any reply? This cannot be undone.')) void undo?.().catch((error) => setUndoing(error.message));
            }}
          >
            Take it back and delete it
          </button>
        )}
        {undoing && <p role="alert">{undoing}</p>}
      </div>
      {!reply && !mine && <ReplyForm name={name} off={looking} send={send ?? (async () => undefined)} />}
      {!reply && mine && <p className="no-print">No reply yet. When your employer writes back, open your own link again and the reply will be signed to you.</p>}
    </main>
  );
}

function ReplyForm({ name, off, send }: { name: string; off?: boolean; send: (reply: Reply) => Promise<void> }) {
  const [note, setNote] = useState('');
  return (
    <form
      className="reply no-print"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const value = (key: string) => String(form.get(key) ?? '').trim();
        setNote('Sending…');
        send({ words: value('words'), meeting: value('meeting'), interpreter: value('interpreter') as Reply['interpreter'], from: value('from'), date: new Date().toLocaleDateString('en-CA') }).catch((error) => setNote(error.message));
      }}
    >
      <h2>Reply to {name}</h2>
      <p>Your reply will be signed to {name} in ASL. Short, plain sentences are signed best.</p>
      <label>
        Your reply
        <textarea name="words" rows={4} maxLength={600} required />
      </label>
      <label>
        Meeting
        <input name="meeting" type="datetime-local" />
      </label>
      <label>
        Interpreter
        <select name="interpreter" defaultValue="" required>
          <option value="" disabled>
            Choose one
          </option>
          <option value="booked">A qualified ASL interpreter is booked</option>
          <option value="booking">We are booking one now</option>
          <option value="no">Not booked</option>
        </select>
      </label>
      <label>
        Your name and role
        <input name="from" required maxLength={80} />
      </label>
      <button className="go" disabled={off}>Send the reply</button>
      {note && <p role="status">{note}</p>}
    </form>
  );
}

export const replyInWords = (reply: Reply) =>
  [
    reply.words,
    reply.meeting && `The meeting is ${new Date(reply.meeting).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`,
    BOOKED[reply.interpreter],
  ]
    .filter(Boolean)
    .join(' ');
