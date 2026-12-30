// The warning itself, in its own order and its own words. Each accusation opens a space in the
// margin for the worker's side.
import type { ReactNode } from 'react';
import type { Claim } from '@/lib/claims';

type Piece = { claim: Claim } | { words: string; at: number };

export function pieces(paper: string, claims: Claim[]): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const claim of claims) {
    if (paper.slice(at, claim.start).trim()) out.push({ words: paper.slice(at, claim.start).trim(), at });
    out.push({ claim });
    at = claim.start + claim.text.length;
  }
  if (paper.slice(at).trim()) out.push({ words: paper.slice(at).trim(), at });
  return out;
}

type Props = { paper: string; claims: Claim[]; now?: string; side: (claim: Claim) => ReactNode; top?: ReactNode };

export function Paper({ paper, claims, now, side, top }: Props) {
  return (
    <article className="paper">
      {top}
      {pieces(paper, claims).map((piece) =>
        'claim' in piece ? (
          <section key={piece.claim.id} className="line" aria-current={piece.claim.id === now ? 'step' : undefined}>
            <p className="theirs">
              <mark>{piece.claim.text}</mark>
            </p>
            <div className="yours">{side(piece.claim)}</div>
          </section>
        ) : (
          <p key={piece.at} className="rest">
            {piece.words}
          </p>
        ),
      )}
    </article>
  );
}
