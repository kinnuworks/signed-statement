'use client';
import { useState } from 'react';
import { Start, type Brought } from '@/components/start';
import { Studio } from '@/components/studio';

export default function AnswerPage() {
  const [brought, setBrought] = useState<Brought | null>(null);
  const [before, setBefore] = useState<{ words: string; worker: string }>();
  if (!brought) return <Start onPaper={setBrought} before={before} />;
  const leave = (words?: string) => {
    setBefore(words ? { words, worker: brought.worker } : undefined);
    setBrought(null);
  };
  return <Studio brought={brought} onLeave={leave} />;
}
