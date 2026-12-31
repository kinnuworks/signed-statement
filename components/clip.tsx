'use client';
// A signed video. Its button sits under the picture, so nothing ever covers the hands or the face.
import { useEffect, useRef, useState } from 'react';
import { pauseClips, playByItself } from './one-signer';

type Props = { src: string; /** Who is signing, in words. */ who: string; label: string; auto?: boolean; className?: string };

export function Clip({ src, who, label, auto, className }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'still' | 'playing' | 'ended'>('still');

  useEffect(() => {
    if (auto && video.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) return playByItself(video.current);
  }, [auto, src]);

  const press = () => (state === 'playing' ? video.current?.pause() : void video.current?.play().catch(() => undefined));
  return (
    <figure className="clip">
      <video
        ref={video}
        className={className}
        src={src.includes('#') ? src : `${src}#t=0.1`}
        muted
        playsInline
        preload={auto ? 'auto' : 'metadata'}
        aria-label={label}
        onClick={press}
        onPlay={(event) => {
          pauseClips(event.currentTarget);
          setState('playing');
        }}
        onPause={() => setState((now) => (now === 'ended' ? now : 'still'))}
        onEnded={() => setState('ended')}
      />
      <figcaption>
        <button type="button" onClick={press}>
          {state === 'playing' ? 'Pause' : state === 'ended' ? 'Play again' : 'Play'}
        </button>
        <span>{who}</span>
      </figcaption>
    </figure>
  );
}
