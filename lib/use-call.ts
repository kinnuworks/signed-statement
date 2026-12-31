'use client';
// Holds the live call for a page: opens it, hangs up when the page goes away or is left alone.
import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveCall } from './live-call.ts';

export type CallState = { at: 'closed' } | { at: 'opening'; place: number | null } | { at: 'open' } | { at: 'lost'; why: string };

/** A call has no time limit of its own, and an unwatched one still costs. */
const IDLE_MS = 4 * 60_000;

export function useCall() {
  const picture = useRef<HTMLCanvasElement>(null);
  const avatar = useRef<HTMLVideoElement>(null);
  const call = useRef<LiveCall | null>(null);
  const idle = useRef(0);
  const [state, setState] = useState<CallState>({ at: 'closed' });

  const close = useCallback((next: CallState = { at: 'closed' }) => {
    window.clearTimeout(idle.current);
    call.current?.hangUp();
    call.current = null;
    setState(next);
  }, []);

  const stillHere = useCallback(() => {
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => close({ at: 'lost', why: 'The call was closed after four quiet minutes.' }), IDLE_MS);
  }, [close]);

  const open = useCallback(
    async (source: HTMLVideoElement) => {
      // One call at a time: an older one would go on costing with nobody watching.
      call.current?.hangUp();
      setState({ at: 'opening', place: null });
      const mine = () => call.current === next;
      const next: LiveCall = new LiveCall(picture.current!, {
        onAvatar: (stream) => {
          if (avatar.current) avatar.current.srcObject = stream;
        },
        onWaiting: (place) => mine() && setState({ at: 'opening', place }),
        onLost: () => mine() && close({ at: 'lost', why: 'The connection dropped. Your answers are still here.' }),
      });
      call.current = next;
      next.use(source);
      try {
        await next.connect();
        setState({ at: 'open' });
        stillHere();
        return next;
      } catch (error) {
        if (!mine()) throw error; // closed or replaced while it was opening
        // The browser's own words for this are "Failed to fetch".
        const why = error instanceof TypeError ? 'We could not reach Sign-Speak. Your network may block live calls.' : (error as Error).message;
        close({ at: 'lost', why });
        throw new Error(why);
      }
    },
    [close, stillHere],
  );

  useEffect(() => {
    const leave = () => close();
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      close();
    };
  }, [close]);

  return { picture, avatar, call, state, open, close, stillHere };
}
