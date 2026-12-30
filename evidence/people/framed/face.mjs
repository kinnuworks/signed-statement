// Finds the face in a clip with the same model, and the same settings, as lib/find-face.ts. It needs a browser.
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', mp4: 'video/mp4' };
let ready;

async function start() {
  const server = createServer((request, response) => {
    if (request.url === '/') return response.setHeader('content-type', 'text/html').end('<video muted></video>');
    const file = ROOT + decodeURIComponent(request.url.slice(1));
    if (!existsSync(file)) return response.writeHead(404).end();
    response.setHeader('content-type', TYPES[file.split('.').pop()] ?? 'application/octet-stream');
    createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    const { FaceDetector } = await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs');
    window.finder = await FaceDetector.createFromOptions(
      { wasmLoaderPath: '/public/face/vision_wasm_internal.js', wasmBinaryPath: '/public/face/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: '/public/face/face.tflite' }, runningMode: 'IMAGE', minDetectionConfidence: 0.5 },
    );
  });
  return { server, browser, page };
}

let line = Promise.resolve();
/** The largest face one second into the clip, or null, and the clip's size. One clip at a time. */
export function faceIn(file) {
  const found = line.then(async () => {
    const { page } = await (ready ??= start());
    return page.evaluate(async (path) => {
      const video = document.querySelector('video');
      video.src = URL.createObjectURL(await (await fetch(path)).blob());
      await new Promise((resolve, reject) => ((video.onloadeddata = resolve), (video.onerror = reject)));
      video.currentTime = 1;
      await new Promise((resolve) => (video.onseeked = resolve));
      const boxes = window.finder.detect(video).detections.map(({ boundingBox }) => boundingBox).sort((a, b) => b.height - a.height);
      const face = boxes[0] ? { x: boxes[0].originX, y: boxes[0].originY, width: boxes[0].width, height: boxes[0].height } : null;
      return { face, video: { width: video.videoWidth, height: video.videoHeight } };
    }, '/' + file.slice(ROOT.length));
  });
  line = found.catch(() => undefined);
  return found;
}

export async function close() {
  if (!ready) return;
  const { server, browser } = await ready;
  await browser.close();
  server.close();
}
