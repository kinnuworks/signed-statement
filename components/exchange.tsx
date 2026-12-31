'use client';
// The first thing on the home page: the boss's line and the empty box under it, then the answer.
import { useEffect, useRef, useState } from 'react';

/** Where "I didn't hear him" starts in the clip; the empty box is struck out there. */
const ANSWERS_AT = 3;

export function Exchange() {
  const video = useRef<HTMLVideoElement>(null);
  const [answered, setAnswered] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setAnswered(true);
    else void video.current?.play().catch(() => setAnswered(true));
  }, []);

  return (
    <div className="exchange">
      <div className="clipboard">
        <div className="typed">
          <p>Written warning</p>
          <p className="says">Renee ignored me when I called her and kept walking.</p>
          <p className={answered ? 'empty struck' : 'empty'}>No statement taken.</p>
        </div>
      </div>
      <figure>
        <video
          ref={video}
          src="/sample/ignored.mp4#t=1"
          muted
          playsInline
          loop
          preload="auto"
          data-visual="footage"
          aria-label="Renee signs her answer"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => event.currentTarget.currentTime > ANSWERS_AT && setAnswered(true)}
        />
        <figcaption>
          <q>I’m deaf. He called me, but I didn’t hear him.</q>
          <span>Renee, played by an avatar. We wrote this case.</span>
          <button type="button" onClick={() => (playing ? video.current?.pause() : void video.current?.play())}>
            {playing ? 'Pause' : 'Play'}
          </button>
        </figcaption>
      </figure>
    </div>
  );
}
