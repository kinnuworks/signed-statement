// Watches the picture for moving hands. Sign-Speak's detector is quick to say that signing has
// started, but sometimes reports the end many seconds late (we saw 7 and 67), and until then it
// cannot report the next start. This notices both from the picture alone, in the browser.

export const SMALL = { width: 64, height: 48 };
/** A pixel this much lighter or darker has changed. Shrinking the picture first averages out camera noise. */
const CHANGED = 18;
/** Share of the picture that changes when a person signs; breathing and blinking stay well under it. */
const MOVING = 0.015;
/** Small movements after big ones are hands coming to rest. */
const RESTING = 0.2;

export class Motion {
  private before?: Uint8ClampedArray;
  private peak = 0;
  private lastMoved = 0;
  private movingSince = 0;

  /** Take the next small picture (RGBA) and the time it was taken. Call about ten times a second. */
  add(pixels: Uint8ClampedArray, at: number) {
    const before = this.before;
    this.before = pixels;
    if (!before) return void (this.lastMoved = at);
    let changed = 0;
    // Green carries most of the brightness, and one channel is enough.
    for (let i = 1; i < pixels.length; i += 4) if (Math.abs(pixels[i] - before[i]) > CHANGED) changed += 1;
    const share = changed / (pixels.length / 4);
    this.peak = Math.max(this.peak, share);
    if (share < Math.max(MOVING, this.peak * RESTING)) {
      // Signs have holds between them, so a short stop does not end a stretch of movement.
      if (at - this.lastMoved > 400) this.movingSince = 0;
      return;
    }
    this.lastMoved = at;
    this.movingSince ||= at;
  }

  stillFor = (at: number) => at - this.lastMoved;
  movingFor = (at: number) => (this.movingSince ? at - this.movingSince : 0);
}
