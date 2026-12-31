// Only one person signs at a time: nobody can watch two pairs of hands.
let live = 0;
const waiting = new Set<HTMLVideoElement>();

export const pauseClips = (except?: HTMLVideoElement) =>
  document.querySelectorAll<HTMLVideoElement>('.clip video').forEach((clip) => clip !== except && clip.pause());

/** Someone signs live. Clips stop, and clips that start by themselves wait, until the function it returns is called. */
export function signingLive() {
  live += 1;
  pauseClips();
  return () => {
    live -= 1;
    if (live) return;
    const [next] = waiting;
    waiting.clear();
    void next?.play().catch(() => undefined);
  };
}

/** Plays a clip nobody pressed: now, or when the live signing is over. Returns how to call it off. */
export function playByItself(clip: HTMLVideoElement) {
  if (live) waiting.add(clip);
  else void clip.play().catch(() => undefined);
  return () => void waiting.delete(clip);
}
