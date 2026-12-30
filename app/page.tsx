import Link from 'next/link';
import { InAsl } from '@/components/in-asl';

export default function Home() {
  return (
    <main className="start">
      <h1>Signed Statement</h1>
      <p className="lead">Answer a written warning at work in ASL.</p>
      <p>Sign your side of each line. Your boss gets it in English, beside your own video, with a request for an interpreter.</p>
      <InAsl clip="home" />
      <p className="small">Sign-Speak’s avatar signs what this page says. In the example an avatar also signs for the worker, and IRIS 5 reads it live, so you need no camera.</p>
      <div className="buttons">
        <Link className="button go" href="/answer?example">
          See the example
        </Link>
        <Link className="button" href="/answer">
          Answer my own warning
        </Link>
      </div>
    </main>
  );
}
