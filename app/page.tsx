import Link from 'next/link';
import { Exchange } from '@/components/exchange';
import { InAsl } from '@/components/in-asl';
import { Paper } from '@/components/paper';
import { AnswerCard } from '@/components/answer-card';
import { EXAMPLE } from '@/lib/example';
import type { Answer } from '@/lib/statement';

const last = EXAMPLE.claims[2];
const answer: Answer = {
  id: 'home', claimId: last.id, line: 'I left for five minutes, not twenty. My coworker Maria saw me.', question: 'What happened?',
  step: 'yes', second: 'agrees', names: [], seen: [], tookOther: false, corrected: [{ from: 'Mary', to: 'Maria' }], shown: 'I left for five minutes, not twenty. My coworker Maria saw me.',
};

export default function Home() {
  return (
    <main className="home">
      <section className="hero">
        <Exchange />
        <div className="line-up">
          <h1>Your side, signed.</h1>
          <p>
            For Deaf workers: answer a written warning at work in ASL. Your boss gets your video and only the English you said yes to.
          </p>
          <div className="buttons">
            <Link className="button see" href="/answer?example">
              See the example live <i aria-hidden>→</i>
            </Link>
            <Link className="button mine" href="/answer">
              Answer my own warning
            </Link>
          </div>
          <p className="small">In the example, an avatar signs for Renee and Sign-Speak’s IRIS 5 reads it live. No camera needed.</p>
        </div>
      </section>

      <section className="band two">
        <InAsl clip="home" />
        <div>
          <h2>Sign your side of each line.</h2>
          <p>Then hand your boss one page, with a request for an interpreter at the top.</p>
          <ol>
            <li>Bring the paper. A photo is enough.</li>
            <li>Sign your answer to each line. It is signed back to you, and only your yes puts it on the page.</li>
            <li>Send your boss one link, or print it for your file.</li>
          </ol>
        </div>
      </section>

      <section className="band">
        <h2>What your boss opens</h2>
        <Paper
          paper={last.text}
          claims={[{ ...last, start: 0 }]}
          top={
            <div className="request">
              <p className="ask">I ask to meet with you and a qualified ASL interpreter about this warning.</p>
            </div>
          }
          side={() => <AnswerCard answer={answer} video="/sample/twenty.mp4#t=0.9" who="Renee, played by an avatar" status="Corrected and confirmed by the signer." />}
        />
        <p className="small">Example case written by us; an avatar signs. This does not replace an interpreter. The page asks for one.</p>
      </section>
    </main>
  );
}
