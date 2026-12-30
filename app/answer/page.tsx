'use client';
import { useState } from 'react';
import { Start, type Brought } from '@/components/start';
import { Studio } from '@/components/studio';

export default function AnswerPage() {
  const [brought, setBrought] = useState<Brought | null>(null);
  return brought ? <Studio brought={brought} onLeave={() => setBrought(null)} /> : <Start onPaper={setBrought} />;
}
