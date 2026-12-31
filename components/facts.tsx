'use client';
import { useState } from 'react';
import { DAYS, findFacts, fix, paperSays, step, type Fact } from '@/lib/facts';

type Props = { line: string; onOpen: () => void; onFix: (line: string, from: string, to: string) => void };

/** The answer, with any day or number the paper gives differently marked in place, and what the paper says right under it. */
export function Clash({ line, claim }: { line: string; claim: string }) {
  const odd = findFacts(line).flatMap((fact) => {
    const paper = paperSays(fact, claim);
    return paper ? [{ ...fact, paper }] : [];
  });
  let at = 0;
  return (
    <>
      {odd.map((fact) => {
        const before = line.slice(at, fact.at);
        at = fact.at + fact.text.length;
        return (
          <span key={fact.at}>
            {before}
            <mark className="odd">{fact.text}</mark>
          </span>
        );
      })}
      {line.slice(at)}
      {odd.map((fact) => (
        <small key={fact.at} className="clash">
          The paper says {fact.paper}. Did you sign {fact.text}?
        </small>
      ))}
    </>
  );
}

/** Days, numbers and names, large. These are what a reading gets wrong most, and a tap fixes one without signing it all again. */
export function Facts({ line, onOpen, onFix }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const [any, setAny] = useState(false);
  const facts = findFacts(line);
  return (
    <div className="facts">
      {facts.length > 0 && <h3>Is a word wrong? Tap it.</h3>}
      <ul>
        {facts.map((fact) => {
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
            </li>
          );
        })}
      </ul>
      <button
        className="any"
        aria-expanded={any}
        onClick={() => {
          onOpen();
          setAny(!any);
          setOpen(null);
        }}
      >
        Another word is wrong
      </button>
      {any && (
        <p className="every">
          {wordsOf(line).map((word) => (
            <button key={word.at} aria-expanded={open === word.at} onClick={() => setOpen(word.at)}>
              {word.text}
            </button>
          ))}
        </p>
      )}
      {(any ? wordsOf(line) : facts).map((fact) => open === fact.at && <Fixer key={fact.at} fact={fact} onFix={(to) => onFix(fix(line, fact, to), fact.text, to)} />)}
    </div>
  );
}

/** Every word on its own, for the ones the large ones leave out, such as "or" where the worker signed "not". */
const wordsOf = (line: string): Fact[] => [...line.matchAll(/[\p{L}\d'’-]+/gu)].map((found) => ({ kind: 'name', text: found[0], at: found.index }));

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
