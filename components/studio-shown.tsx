'use client';
import { useEffect } from 'react';
import { STUDIO, VIDEOS } from '@/lib/states';
import { Studio } from './studio';

/** A screen without a call. Recorded clips stand in for the two live pictures. */
export function StudioShown({ name }: { name: string }) {
  useEffect(() => {
    const avatar = document.querySelector<HTMLVideoElement>('.stage > video');
    if (avatar) avatar.src = '/asl/home.mp4#t=3';
    const picture = document.querySelector<HTMLCanvasElement>('.stage > canvas');
    const worker = document.createElement('video');
    worker.muted = true;
    worker.src = '/sample/twenty.mp4#t=0.9';
    worker.onseeked = worker.onloadeddata = () => {
      if (!picture) return;
      picture.width = worker.videoWidth;
      picture.height = worker.videoHeight;
      picture.getContext('2d')?.drawImage(worker, 0, 0);
    };
  }, []);
  const { moment } = STUDIO[name];
  // Made up for this screen: the state holds no first guess.
  const guess = moment?.at === 'answering' && moment.hands === 'signing' ? { moment: { ...moment, soFar: 'I left for five minutes, not' } } : {};
  return <Studio brought={STUDIO[name].statement} shown={{ ...STUDIO[name], ...guess, videos: VIDEOS }} onLeave={() => undefined} />;
}
