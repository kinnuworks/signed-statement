import Link from 'next/link';

export default function Home() {
  return (
    <main className="start">
      <h1>Signed Statement</h1>
      <p>Answer a written warning at work in ASL.</p>
      <Link className="button go" href="/answer">
        Answer a warning
      </Link>
    </main>
  );
}
