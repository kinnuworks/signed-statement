// The picture of the signer that is sent and recorded: the camera, or a sample clip, drawn on a canvas
// with the signer in the middle and large enough to read. Browser only.
import { findFace } from './find-face.ts';
import { frameFor, middle, type Box } from './framing.ts';

const WIDTH = 640;
const HEIGHT = 480;
const FRAMES = 30;
/** How often to look where the signer is, between turns. */
const FRAME_MS = 1_000;

export class SignerPicture {
  readonly stream: MediaStream;
  /** Set while someone signs, so the picture holds still. */
  still = false;
  private source?: HTMLVideoElement;
  private painter: number;
  private framer = 0;
  /** The part of the camera picture that is sent. */
  private frame?: Box;
  private seen = '';

  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.stream = canvas.captureStream(FRAMES);
    this.painter = window.setInterval(() => this.paint(), 1000 / FRAMES);
  }

  /** Show a camera or a sample clip. Resolves once the signer has been looked for. */
  async use(source: HTMLVideoElement) {
    this.source = source;
    window.clearInterval(this.framer);
    this.frame = undefined;
    const camera = source.srcObject instanceof MediaStream ? source.srcObject.getVideoTracks()[0] : undefined;
    if (!camera) return;
    // A sharper camera picture leaves enough detail when only a part of it is sent.
    void camera.applyConstraints({ width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: FRAMES } }).catch(() => undefined);
    this.framer = window.setInterval(() => void this.aim(), FRAME_MS);
    await this.aim();
  }

  stop() {
    window.clearInterval(this.painter);
    window.clearInterval(this.framer);
    this.stream.getTracks().forEach((track) => track.stop());
    // The camera light goes off with the call. Opening another call asks for the camera again.
    if (this.source?.srcObject instanceof MediaStream) this.source.srcObject.getTracks().forEach((track) => track.stop());
  }

  private async aim() {
    const from = this.source;
    if (!from?.videoWidth || this.still) return;
    try {
      const face = await findFace(from);
      if (from !== this.source || this.still) return;
      // The camera may change size a moment after it starts; the old place then means nothing.
      const size = `${from.videoWidth}x${from.videoHeight}`;
      if (size !== this.seen) this.frame = undefined;
      this.seen = size;
      this.frame = frameFor(face, { width: from.videoWidth, height: from.videoHeight }, this.frame);
    } catch {
      window.clearInterval(this.framer); // without the finder the middle of the picture is sent
    }
  }

  private paint() {
    const from = this.source;
    if (!from?.videoWidth) return;
    const part = this.frame ?? middle({ width: from.videoWidth, height: from.videoHeight });
    const scale = HEIGHT / part.height;
    const context = this.canvas.getContext('2d')!;
    context.fillStyle = '#000';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.drawImage(from, -part.x * scale, -part.y * scale, from.videoWidth * scale, from.videoHeight * scale);
  }
}

/** The camera, framed the same way, for a page without a live call. It keeps following, since people press the button and then step back. */
export async function framedCamera(): Promise<{ stream: MediaStream; stop: () => void }> {
  const camera = await navigator.mediaDevices.getUserMedia({ video: { width: WIDTH, height: HEIGHT, frameRate: FRAMES } });
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: camera });
  await video.play();
  const signer = new SignerPicture(document.createElement('canvas'));
  void signer.use(video);
  return {
    stream: signer.stream,
    stop: () => {
      signer.stop();
      camera.getTracks().forEach((track) => track.stop());
    },
  };
}
