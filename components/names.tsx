'use client';
import { useState } from 'react';

/** Signed names are easily misspelled, and a wrong name points at the wrong person. */
export function Names({ names, onChecked }: { names: string[]; onChecked: (spelling: Record<string, string>) => void }) {
  const [spelling, setSpelling] = useState(() => Object.fromEntries(names.map((name) => [name, name])));
  return (
    <form
      className="names"
      onSubmit={(event) => {
        event.preventDefault();
        onChecked(spelling);
      }}
    >
      {names.map((name) => (
        <label key={name}>
          Is this name right?
          <input value={spelling[name]} autoComplete="off" onChange={(event) => setSpelling({ ...spelling, [name]: event.target.value })} />
        </label>
      ))}
      <button>That’s right</button>
    </form>
  );
}
