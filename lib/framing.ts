// Keeps the signer large enough to be read. IRIS 5 returns no text at all, and no warning, when the
// person is small in the picture: in 60 public clips shrunk to 640 by 360, every empty reading had a face
// under 15% of the picture's height (evidence/people). So we find the face and send the part around it.

export type Box = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };

/** What we send is 4 wide by 3 high. */
const SHAPE = 4 / 3;
/** The face fills this share of the height we send. Hands then have room above the head and down to the waist. */
const FACE = 0.21;
/** Where the middle of the face goes, from the top. */
const FACE_FROM_TOP = 0.27;
/** A change smaller than this is not worth moving the picture for. */
const WORTH_IT = 0.12;

/** The largest middle part of the right shape: what is sent when no face is found. */
export function middle({ width, height }: Size): Box {
  const wide = Math.min(width, height * SHAPE);
  return { x: (width - wide) / 2, y: (height - wide / SHAPE) / 2, width: wide, height: wide / SHAPE };
}

/**
 * The part of the camera's picture to send. It never cuts closer than the whole height when the face is
 * already large. In an upright phone picture it can be wider than the camera sees; the sides stay black,
 * which keeps both hands in.
 */
export function frameFor(face: Box | null, video: Size, now?: Box): Box {
  if (!face) return now ?? middle(video);
  const height = Math.min(face.height / FACE, video.height);
  const width = height * SHAPE;
  const keepIn = (start: number, size: number, limit: number) => (size >= limit ? (limit - size) / 2 : Math.min(Math.max(start, 0), limit - size));
  const next = {
    x: keepIn(face.x + face.width / 2 - width / 2, width, video.width),
    y: keepIn(face.y + face.height / 2 - height * FACE_FROM_TOP, height, video.height),
    width,
    height,
  };
  if (!now) return next;
  const moved = Math.max(Math.abs(next.x - now.x), Math.abs(next.y - now.y), Math.abs(next.height - now.height));
  return moved > now.height * WORTH_IT ? next : now;
}
