'use client';
import { useState } from 'react';
import { DAYS, findFacts, fix, paperSays, step, type Fact } from '@/lib/facts';

type Props = { line: string; claim: string; onOpen: () => void; onFix: (line: string, from: string, to: string) => void };

/** Days, numbers and names, large. These are what a reading gets wrong most, and a tap fixes one without signing it all again. */
export function Facts({ line, claim, onOpen, onFix }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const facts = findFacts(line);
  if (!facts.length) return null;
  return (
    <div className="facts">
      <h3>Tap one if it is wrong</h3>
      <ul>
        {facts.map((fact) => {
          const paper = paperSays(fact, claim);
          return (
            <li key={fact.at}>
              <button
                className={`fact ${fact.kind}`}
                aria-expanded={open === fact.at}
                onClick={() => {
                  onOpen();
                  setOpen(open === fact.at ? null : fact.at);
                }}
              >
                {[fact.text, fact.unit].filter(Boolean).join(' ')}
              </button>
              {paper && <small>The paper says {paper}</small>}
            </li>
          );
        })}
      </ul>
      {facts.map((fact) => open === fact.at && <Fixer key={fact.at} fact={fact} onFix={(to) => onFix(fix(line, fact, to), fact.text, to)} />)}
    </div>
  );
}

function Fixer({ fact, onFix }: { fact: Fact; onFix: (to: string) => void }) {
  const [text, setText] = useState(fact.text);
  if (fact.kind === 'day') {
    return (
      <div className="fixer" role="group" aria-label="Pick the day">
        {DAYS.map((day) => (
          <button key={day} aria-pressed={day === fact.text} onClick={() => day !== fact.text && onFix(day)}>
            {day}
          </button>
        ))}
      </div>
    );
  }
  return (
    <form
      className="fixer"
      onSubmit={(event) => {
        event.preventDefault();
        const to = text.trim();
        if (to && to !== fact.text) onFix(to);
      }}
    >
      {fact.kind === 'number' && (
        <button type="button" aria-label="One less" onClick={() => setText(step(text, -1))}>
          −
        </button>
      )}
      <input value={text} aria-label="The right word" autoComplete="off" autoFocus={fact.kind !== 'number'} onChange={(event) => setText(event.target.value)} />
      {fact.kind === 'number' && (
        <button type="button" aria-label="One more" onClick={() => setText(step(text, 1))}>
          +
        </button>
      )}
      <button className="go" disabled={!text.trim() || text.trim() === fact.text}>
        Change it
      </button>
    </form>
  );
}
