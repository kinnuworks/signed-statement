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
  return <Studio brought={STUDIO[name].statement} shown={{ ...STUDIO[name], videos: VIDEOS }} onLeave={() => undefined} />;
}
