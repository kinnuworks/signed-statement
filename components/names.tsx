'use client';
import { useState } from 'react';

type Props = { name: string; onRight: () => void; onFix: (to: string) => void };

/** A name the large words did not show. Signed names are easily misspelled, and a wrong one points at the wrong person. */
export function NameCheck({ name, onRight, onFix }: Props) {
  const [spelling, setSpelling] = useState(name);
  const to = spelling.trim();
  return (
    <form
      className="names"
      onSubmit={(event) => {
        event.preventDefault();
        if (to === name) onRight();
        else if (to) onFix(to);
      }}
    >
      <label>
        Is this name right?
        <input value={spelling} autoComplete="off" onChange={(event) => setSpelling(event.target.value)} />
      </label>
      <button>{to === name ? 'That’s right' : 'Change it'}</button>
    </form>
  );
}
