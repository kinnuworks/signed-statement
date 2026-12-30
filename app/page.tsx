import Link from 'next/link';
import { InAsl } from '@/components/in-asl';

export default function Home() {
  return (
    <main className="start">
      <h1>Signed Statement</h1>
      <p>Answer a written warning at work in ASL.</p>
      <InAsl clip="home" />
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
