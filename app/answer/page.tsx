'use client';
import { useEffect, useState } from 'react';
import { Start, THE_EXAMPLE, type Brought } from '@/components/start';
import { Studio } from '@/components/studio';
import { dropDraft, findDraft, type Draft } from '@/lib/draft';

export default function AnswerPage() {
  const [brought, setBrought] = useState<Brought | null>(null);
  const [before, setBefore] = useState<{ words: string; worker: string }>();
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft>();

  useEffect(() => {
    findDraft().then(setSaved, () => undefined);
    if (new URLSearchParams(location.search).has('example')) setBrought(THE_EXAMPLE);
  }, []);

  if (!brought) {
    return (
      <>
        {saved && (
          <section className="start unfinished">
            <h2>You have an unfinished statement</h2>
            <p>
              {saved.statement.answers.length} signed {saved.statement.answers.length === 1 ? 'answer' : 'answers'}, kept in this browser since {new Date(saved.saved).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}.
            </p>
            <div className="buttons">
              <button
                className="go"
                onClick={() => {
                  setDraft(saved);
                  setBrought(saved.statement);
                }}
              >
                Go on with it
              </button>
              <button onClick={() => dropDraft().then(() => setSaved(null))}>Delete it</button>
            </div>
          </section>
        )}
        <Start
          before={before}
          onPaper={(paper) => {
            setDraft(undefined);
            setBrought(paper);
          }}
        />
      </>
    );
  }
  const leave = (words?: string) => {
    setBefore(words ? { words, worker: brought.worker } : undefined);
    setBrought(null);
  };
  return <Studio brought={brought} draft={draft} onLeave={leave} />;
}
