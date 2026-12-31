// One live call to Sign-Speak: the worker's camera goes out, IRIS 5's reading comes back as text,
// and the avatar that signs to the worker comes back as video. Browser only.
import { withoutCredits } from './credits.ts';
import { InOrder } from './in-order.ts';
import { Motion, SMALL } from './motion.ts';
import { SayAgain } from './say-again.ts';
import { SignerPicture } from './signer-picture.ts';

export type Reading = {
  text: string;
  confidence: number;
  /** Whether Sign-Speak's detector saw signing, or only the picture moved. */
  noticed: boolean;
  clip: Blob;
};

/** One turn at signing. */
export type Turn = { reading: Promise<Reading>; begin: () => void; done: () => void; cancel: () => void };
export const CANCELLED = 'cancelled';

type ServerEvent = {
  type: string;
  text?: string;
  /** Which transcript this is, counted from the start of the call. */
  number?: number;
  state?: 'signing' | 'idle';
  confidence?: number;
  error?: { code?: string; message?: string };
  queue_position?: number | null;
};

type Hooks = {
  onAvatar: (stream: MediaStream) => void;
  onWaiting?: (position: number | null) => void;
  onLost?: () => void;
};

const CALLS = 'https://api.sign-speak.com/v1/realtime/calls';
const FRAMES = 30;
/** After a button press, keep sending for a moment so the last sign is not cut off. */
const TAIL_MS = 500;
/**
 * Moving hands are reported 1.2 to 1.8 seconds late (measured), so reading starts two seconds back.
 * With less, the first signs of every answer were lost.
 */
const PREROLL_FRAMES = 60;
/** Still hands are reported about two seconds late, which already allows for a pause. Wait only a little more. */
const STILL_MS = 700;
/** Hands still in the picture itself for this long also end the turn. Signers pause inside a story, so not too short. */
const AT_REST_MS = 2_000;
/** A yes or a no has no pause in it. */
export const SHORT_REST_MS = 900;
/** Movement this long starts a turn when the detector still believes the last one is going on. */
const MOVING_MS = 700;
const LOOK_MS = 100;
/** The avatar signs one sentence at a time. This much quiet after a sentence means it has finished. */
const AVATAR_QUIET_MS = 900;
/** It usually starts within two seconds. Once in a while a line never starts, and asking again works. */
const AVATAR_LATE_MS = 7_000;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class LiveCall {
  /** What the worker sees of themselves, and exactly what is sent and recorded. */
  readonly picture: HTMLCanvasElement;
  private peer?: RTCPeerConnection;
  private events?: RTCDataChannel;
  private signer: SignerPicture;
  private order = new InOrder();
  private sayAgain = new SayAgain();
  private listeners = new Set<(event: ServerEvent) => void>();
  private hangUpUrl?: URL;
  private secret = '';
  /** Set by hangUp(), which may come while the call is still opening. */
  private over = false;
  private giveUp?: (why: Error) => void;
  /** What the detector last said. It can stay on "signing" long after the hands have stopped. */
  private detector = 'idle';
  private small = Object.assign(document.createElement('canvas'), SMALL);

  constructor(
    picture: HTMLCanvasElement,
    private hooks: Hooks,
  ) {
    this.picture = picture;
    this.signer = new SignerPicture(picture);
  }

  /** Show a camera or a sample clip. Both go through the same picture, so both are read the same way. */
  use = (source: HTMLVideoElement) => void this.signer.use(source);

  /** Opens the call. Hanging up while it opens ends this at once and leaves no call behind. */
  async connect() {
    const left = new Promise<never>((_, reject) => (this.giveUp = reject));
    await Promise.race([this.reach(), left]);
  }

  private stillWanted() {
    if (this.over) throw new Error(CANCELLED);
  }

  private async reach() {
    const opened = await fetch('/api/session', { method: 'POST' });
    const session = await opened.json();
    if (!opened.ok) throw new Error(session.error);
    this.stillWanted();
    this.secret = session.secret;

    const peer = (this.peer = new RTCPeerConnection({ iceServers: session.iceServers }));
    const events = (this.events = peer.createDataChannel('sign-speak-events'));
    events.onmessage = (message) => {
      const event = JSON.parse(message.data) as ServerEvent;
      if (event.type === 'sign_activity_detection.activity') this.detector = event.state ?? 'idle';
      if (event.type === 'slr.transcript.done') event.number = this.order.arrived();
      for (const listener of this.listeners) listener(event);
    };
    peer.ontrack = ({ track }) => {
      if (track.kind === 'video') this.hooks.onAvatar(new MediaStream([track]));
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') this.hooks.onLost?.();
    };
    peer.addTransceiver('audio');
    for (const track of this.signer.stream.getVideoTracks()) peer.addTrack(track, this.signer.stream);

    const admitted = this.next((event) => {
      if (event.type === 'session.waiting') this.hooks.onWaiting?.(event.queue_position ?? null);
      return event.type === 'session.admitted';
    }, 120_000);
    admitted.catch(() => undefined); // if the next line fails, that is the reason to show
    await this.negotiate(peer);
    await admitted;
  }

  private async negotiate(peer: RTCPeerConnection) {
    const early: (RTCIceCandidate | null)[] = [];
    let send = (candidate: RTCIceCandidate | null): void => void early.push(candidate);
    peer.onicecandidate = ({ candidate }) => send(candidate);

    await peer.setLocalDescription(await peer.createOffer());
    const answer = await fetch(CALLS, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.secret}`, 'Content-Type': 'application/sdp' },
      body: peer.localDescription!.sdp,
    });
    if (answer.status !== 201) throw new Error(`The live call was refused (${answer.status})`);
    const call = (this.hangUpUrl = new URL(answer.headers.get('Location')!, CALLS));
    if (this.over) this.endCall();
    this.stillWanted();
    await peer.setRemoteDescription({ type: 'answer', sdp: startFast(await answer.text()) });
    await this.sendGoodPicture(peer);

    // Tell the other side how to reach us, as each route is found (WHIP trickle ICE).
    send = (candidate) => {
      const lines = candidate?.candidate
        ? [`m=${kindOf(peer, candidate.sdpMid)} 9 UDP/TLS/RTP/SAVPF 0`, `a=mid:${candidate.sdpMid}`, `a=${candidate.candidate}`]
        : ['a=end-of-candidates'];
      void fetch(call, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${this.secret}`, 'Content-Type': 'application/trickle-ice-sdpfrag' },
        body: `${lines.join('\r\n')}\r\n`,
      }).catch(() => undefined);
    };
    early.forEach((candidate) => send(candidate));
  }

  /** The picture, very small, to see whether anything in it moves. */
  private glance() {
    const context = this.small.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(this.picture, 0, 0, SMALL.width, SMALL.height);
    return context.getImageData(0, 0, SMALL.width, SMALL.height).data;
  }

  /** Fingers blur first when the picture is squeezed, so ask for a high bitrate and keep the frame rate. */
  private async sendGoodPicture(peer: RTCPeerConnection) {
    const sender = peer.getSenders().find((one) => one.track?.kind === 'video');
    const settings = sender?.getParameters();
    if (!sender || !settings?.encodings[0]) return;
    settings.encodings[0].maxBitrate = 2_500_000;
    settings.encodings[0].maxFramerate = FRAMES;
    settings.degradationPreference = 'maintain-framerate';
    await sender.setParameters(settings);
  }

  /** How many thousand bits a second the line can carry now. */
  async lineSpeed(): Promise<number> {
    let speed = 0;
    (await this.peer?.getStats())?.forEach((report) => {
      if (report.type === 'candidate-pair' && report.nominated) speed = Math.round((report.availableOutgoingBitrate ?? 0) / 1000);
    });
    return speed;
  }

  /** Have the avatar sign a line. Resolves when it has finished signing. */
  async sign(line: string, onStart?: () => void): Promise<void> {
    let open = 0;
    let lastDone = 0;
    let started = false;
    const watch = (event: ServerEvent) => {
      if (event.type === 'slg.render.started') {
        open += 1;
        started = true;
        onStart?.();
        onStart = undefined;
      }
      if (event.type === 'slg.render.done') {
        open -= 1;
        lastDone = performance.now();
      }
    };
    this.listeners.add(watch);
    this.send({ type: 'slg.render', text: this.sayAgain.next(line) });
    const giveUp = performance.now() + 45_000;
    let askAgain = performance.now() + AVATAR_LATE_MS;
    while (performance.now() < giveUp && !(lastDone && open <= 0 && performance.now() - lastDone > AVATAR_QUIET_MS)) {
      if (!started && performance.now() > askAgain) {
        askAgain = giveUp;
        this.send({ type: 'slg.cancel' });
        this.send({ type: 'slg.render', text: this.sayAgain.next(line) });
      }
      await pause(80);
    }
    this.listeners.delete(watch);
    if (!lastDone) throw new Error('The avatar did not answer');
  }

  hush() {
    if (this.events?.readyState === 'open') this.send({ type: 'slg.cancel' });
  }

  /**
   * The worker's turn. Recording runs from the start. Reading starts when their hands start and ends
   * when they have been still for a moment, so nobody has to reach for a button between signs.
   * The buttons call begin() and done() and always win.
   * onWords gets the text so far while the hands still move. It is a faster model's first guess (IRIS 5
   * Glimpse), for showing only: the answer is the reading, never this.
   */
  turn(onState: (state: 'watching' | 'signing' | 'reading') => void, handsFree = true, restMs = AT_REST_MS, onWords?: (soFar: string) => void): Turn {
    const type = ['video/mp4;codecs=avc3.42E01F', 'video/mp4;codecs=avc1.42E01F', 'video/webm;codecs=vp9', 'video/webm'].find((one) => MediaRecorder.isTypeSupported(one));
    const recorder = new MediaRecorder(this.signer.stream, { mimeType: type, videoBitsPerSecond: 1_200_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
    recorder.start();
    this.signer.still = true;

    let phase: 'watching' | 'signing' | 'reading' | 'over' = 'watching';
    let still = 0;
    let settle!: { resolve: (reading: Reading) => void; reject: (error: Error) => void };
    const reading = new Promise<Reading>((resolve, reject) => (settle = { resolve, reject }));

    const motion = new Motion();
    let noticed = false;
    const look = window.setInterval(() => {
      if (!handsFree) return;
      const now = performance.now();
      motion.add(this.glance(), now);
      if (phase === 'watching' && this.detector === 'signing' && motion.movingFor(now) > MOVING_MS) begin();
      if (phase === 'signing' && motion.stillFor(now) > restMs) void done(0);
    }, LOOK_MS);

    const end = () => {
      phase = 'over';
      this.signer.still = false;
      window.clearInterval(look);
      window.clearTimeout(still);
      this.listeners.delete(watch);
      this.listeners.delete(hear);
      if (recorder.state !== 'inactive') recorder.stop();
    };
    const begin = () => {
      if (phase !== 'watching') return;
      phase = 'signing';
      onState('signing');
      mine = this.order.since();
      this.send({ type: 'slr.start', preroll_frames: PREROLL_FRAMES });
    };
    const done = async (tail = TAIL_MS) => {
      if (phase !== 'signing') return;
      phase = 'reading';
      onState('reading');
      window.clearTimeout(still);
      try {
        await pause(tail);
        const number = this.stopReading();
        const finished = this.next((event) => event.type === 'slr.transcript.done' && event.number === number, 25_000);
        const recorded = new Promise((resolve) => (recorder.onstop = resolve));
        recorder.stop();
        const [event] = await Promise.all([finished, recorded]);
        end();
        settle.resolve({
          text: withoutCredits(event.text ?? ''),
          confidence: event.confidence ?? 0,
          noticed,
          clip: new Blob(parts, { type: recorder.mimeType.split(';')[0] }),
        });
      } catch (error) {
        end();
        // Without its transcript the count is off, so nothing after this could be trusted.
        this.hooks.onLost?.();
        settle.reject(error as Error);
      }
    };
    const watch = (event: ServerEvent) => {
      if (event.type !== 'sign_activity_detection.activity') return;
      window.clearTimeout(still);
      if (event.state === 'signing') {
        noticed = true;
        begin();
      }
      else if (phase === 'signing') still = window.setTimeout(() => void done(0), STILL_MS);
    };
    let mine = () => false;
    const hear = (event: ServerEvent) => {
      if (event.type !== 'slr.transcript.delta' || !mine()) return;
      const words = withoutCredits(event.text ?? '');
      if (words) onWords?.(words);
    };
    this.listeners.add(hear);
    if (handsFree) this.listeners.add(watch);
    onState('watching');
    const cancel = () => {
      // On a dropped call there is nothing left to stop, but the recording still has to end.
      if (phase === 'signing' && this.events?.readyState === 'open') this.stopReading();
      end();
      settle.reject(new Error(CANCELLED));
    };
    return { reading, begin, done: () => void done(), cancel };
  }

  private stopReading(): number {
    this.send({ type: 'slr.stop' });
    return this.order.stopped();
  }

  hangUp() {
    this.over = true;
    this.signer.stop();
    this.endCall();
    this.peer?.close();
    this.giveUp?.(new Error(CANCELLED));
  }

  private endCall() {
    if (this.hangUpUrl) void fetch(this.hangUpUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${this.secret}` }, keepalive: true }).catch(() => undefined);
  }

  private send(event: Record<string, unknown>) {
    if (this.events?.readyState !== 'open') throw new Error('The live call is not open');
    this.events.send(JSON.stringify({ event_id: crypto.randomUUID(), ...event }));
  }

  /** Wait for the first event that passes the test. A server error or a long silence ends the wait. */
  private next(test: (event: ServerEvent) => boolean, waitMs: number): Promise<ServerEvent> {
    return new Promise((resolve, reject) => {
      const stop = () => {
        window.clearTimeout(timer);
        this.listeners.delete(listener);
      };
      const listener = (event: ServerEvent) => {
        if (event.type === 'error') {
          stop();
          reject(new Error(event.error?.message ?? 'The live call reported a problem'));
        } else if (test(event)) {
          stop();
          resolve(event);
        }
      };
      const timer = window.setTimeout(() => {
        stop();
        reject(new Error('The live call went quiet'));
      }, waitMs);
      this.listeners.add(listener);
    });
  }
}

const kindOf = (peer: RTCPeerConnection, mid: string | null) =>
  peer.getTransceivers().find((one) => one.mid === mid)?.receiver.track.kind ?? 'audio';

const SPEED = 'x-google-start-bitrate=1800;x-google-min-bitrate=900';
/**
 * Chrome starts a video call at about 300 kbps and climbs slowly, which blurs the first signs. These
 * settings start it higher. VP8, the usual choice, comes with no settings line, so it gets one.
 */
const startFast = (sdp: string) =>
  sdp.replace(/^a=rtpmap:(\d+) (VP8|VP9|H264)\/90000\r\n/gm, (line, id: string) => {
    const has = sdp.match(new RegExp(`^a=fmtp:${id} (.*)$`, 'm'));
    return has ? line : `${line}a=fmtp:${id} ${SPEED}\r\n`;
  }).replace(/^a=fmtp:(\d+) (?!apt|x-google)(.*?)(\r?)$/gm, (line, id: string, settings: string, end: string) =>
    /minptime|useinbandfec/.test(settings) ? line : `a=fmtp:${id} ${settings};${SPEED}${end}`,
  );
