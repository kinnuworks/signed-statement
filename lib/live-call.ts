// One live call to Sign-Speak: the worker's camera goes out, IRIS 5's reading comes back as text,
// and the avatar that signs to the worker comes back as video. Browser only.

export type Reading = { text: string; confidence: number; clip: Blob };

type ServerEvent = { type: string; text?: string; confidence?: number; error?: { code?: string; message?: string }; queue_position?: number | null };

type Hooks = {
  onAvatar: (stream: MediaStream) => void;
  /** Words so far, while the worker is still signing. A draft: never shown as the answer. */
  onDraft?: (text: string) => void;
  onWaiting?: (position: number | null) => void;
  onLost?: () => void;
};

const CALLS = 'https://api.sign-speak.com/v1/realtime/calls';
const WIDTH = 640;
const HEIGHT = 480;
const FRAMES = 30;
/** Keep sending for a moment after the last sign, so its end is not cut off. */
const TAIL_MS = 500;
/** The avatar signs one sentence at a time. This much quiet after a sentence means it has finished. */
const AVATAR_QUIET_MS = 900;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class LiveCall {
  /** What the worker sees of themselves, and exactly what is sent and recorded. */
  readonly picture: HTMLCanvasElement;
  private peer?: RTCPeerConnection;
  private events?: RTCDataChannel;
  private stream: MediaStream;
  private source?: HTMLVideoElement;
  private painter: number;
  private listeners = new Set<(event: ServerEvent) => void>();
  private recorder?: MediaRecorder;
  private hangUpUrl?: URL;
  private secret = '';

  constructor(
    picture: HTMLCanvasElement,
    private hooks: Hooks,
  ) {
    this.picture = picture;
    picture.width = WIDTH;
    picture.height = HEIGHT;
    this.stream = picture.captureStream(FRAMES);
    this.painter = window.setInterval(() => this.paint(), 1000 / FRAMES);
  }

  /** Show a camera or a sample clip. Both go through the same picture, so both are read the same way. */
  use(source: HTMLVideoElement) {
    this.source = source;
  }

  private paint() {
    const from = this.source;
    if (!from?.videoWidth) return;
    const scale = Math.max(WIDTH / from.videoWidth, HEIGHT / from.videoHeight);
    const width = from.videoWidth * scale;
    const height = from.videoHeight * scale;
    this.picture.getContext('2d')!.drawImage(from, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
  }

  async connect() {
    const opened = await fetch('/api/session', { method: 'POST' });
    const session = await opened.json();
    if (!opened.ok) throw new Error(session.error);
    this.secret = session.secret;

    const peer = (this.peer = new RTCPeerConnection({ iceServers: session.iceServers }));
    const events = (this.events = peer.createDataChannel('sign-speak-events'));
    events.onmessage = (message) => {
      const event = JSON.parse(message.data) as ServerEvent;
      for (const listener of this.listeners) listener(event);
    };
    peer.ontrack = ({ track }) => {
      if (track.kind === 'video') this.hooks.onAvatar(new MediaStream([track]));
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') this.hooks.onLost?.();
    };
    peer.addTransceiver('audio');
    for (const track of this.stream.getVideoTracks()) peer.addTrack(track, this.stream);

    const admitted = this.next((event) => {
      if (event.type === 'session.waiting') this.hooks.onWaiting?.(event.queue_position ?? null);
      return event.type === 'session.admitted';
    }, 120_000);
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

  /** How many thousand bits a second the line can carry now. Below about 700, readings get poor. */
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
    const watch = (event: ServerEvent) => {
      if (event.type === 'slg.render.started') {
        open += 1;
        onStart?.();
        onStart = undefined;
      }
      if (event.type === 'slg.render.done') {
        open -= 1;
        lastDone = performance.now();
      }
    };
    this.listeners.add(watch);
    this.send({ type: 'slg.render', text: line });
    const giveUp = performance.now() + 45_000;
    while (performance.now() < giveUp && !(lastDone && open <= 0 && performance.now() - lastDone > AVATAR_QUIET_MS)) await pause(80);
    this.listeners.delete(watch);
    if (!lastDone) throw new Error('The avatar did not answer');
  }

  hush() {
    this.send({ type: 'slg.cancel' });
  }

  /** Start reading and recording. */
  listen() {
    const type = ['video/mp4;codecs=avc1.42E01F', 'video/webm;codecs=vp9', 'video/webm'].find((one) => MediaRecorder.isTypeSupported(one));
    const parts: Blob[] = [];
    this.recorder = new MediaRecorder(this.stream, { mimeType: type, videoBitsPerSecond: 1_200_000 });
    this.recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
    Object.assign(this.recorder, { parts });
    this.recorder.start();
    this.send({ type: 'slr.start' });
  }

  /** Stop, and wait for the finished reading of everything signed since listen(). */
  async finish(): Promise<Reading> {
    await pause(TAIL_MS);
    const recorder = this.recorder as MediaRecorder & { parts: Blob[] };
    const read = this.next((event) => {
      if (event.type === 'slr.transcript.delta' && event.text) this.hooks.onDraft?.(event.text);
      return event.type === 'slr.transcript.done';
    }, 25_000);
    const recorded = new Promise((resolve) => (recorder.onstop = resolve));
    this.send({ type: 'slr.stop' });
    recorder.stop();
    const [event] = await Promise.all([read, recorded]);
    return {
      text: event.text?.trim() ?? '',
      confidence: event.confidence ?? 0,
      clip: new Blob(recorder.parts, { type: recorder.mimeType.split(';')[0] }),
    };
  }

  hangUp() {
    window.clearInterval(this.painter);
    if (this.hangUpUrl) void fetch(this.hangUpUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${this.secret}` }, keepalive: true }).catch(() => undefined);
    this.peer?.close();
    this.stream.getTracks().forEach((track) => track.stop());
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

/** Browsers start video at a low bitrate and climb slowly. Start high, or the first answer is blurred. */
const startFast = (sdp: string) =>
  sdp.replace(/^a=fmtp:(\d+) (?!apt)(.*)$/gm, (line, _id, settings: string) =>
    /minptime|useinbandfec/.test(settings) ? line : `${line};x-google-start-bitrate=1800;x-google-min-bitrate=900`,
  );
