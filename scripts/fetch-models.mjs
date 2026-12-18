// Optional: download the MediaPipe selfie segmenter model into public/models.
// Used for the behind-the-person matte. If the download fails the app still works.
import fs from 'node:fs';
const url = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
try {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync('public/models', { recursive: true });
  fs.writeFileSync('public/models/selfie_segmenter.tflite', buf);
  console.log('wrote public/models/selfie_segmenter.tflite', buf.length);
} catch (e) {
  console.log('model download skipped:', e.message);
}
