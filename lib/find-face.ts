// Finds the signer's face in the camera picture. It runs in the browser; no picture leaves for it.
// The model is BlazeFace (full range) by Google, Apache 2.0, about 1 MB, served from public/face.
import type { FaceDetector } from '@mediapipe/tasks-vision';
import type { Box } from './framing.ts';

let loading: Promise<FaceDetector> | undefined;

const load = async () => {
  const { FaceDetector } = await import('@mediapipe/tasks-vision');
  const files = { wasmLoaderPath: '/face/vision_wasm_internal.js', wasmBinaryPath: '/face/vision_wasm_internal.wasm' };
  return FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: '/face/face.tflite' }, runningMode: 'IMAGE', minDetectionConfidence: 0.5 });
};

/** The largest face, or null. Rejects when the finder can't be loaded; the call then goes on without it. */
export async function findFace(video: HTMLVideoElement): Promise<Box | null> {
  loading ??= load();
  const detector = await loading;
  const faces = detector.detect(video).detections.map(({ boundingBox }) => boundingBox).filter((box) => box !== undefined);
  const largest = faces.sort((a, b) => b.height - a.height)[0];
  return largest ? { x: largest.originX, y: largest.originY, width: largest.width, height: largest.height } : null;
}
