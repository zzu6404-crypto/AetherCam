// Optional real-people background matte.
// During a recording we take snapshots, find the person with MediaPipe Tasks
// Vision (or a skin-colour fallback if the model cannot load) and build a soft
// silhouette matte. The matte is applied to the recorded video in the gallery
// so the character can appear behind the person.
// Models are bundled in public/models by scripts/fetch-models.mjs; if they are
// missing the fallback runs and everything still works.
const MP_BASE = ['./models/'].map((p) => new URL(p, window.location.href).href)[0];

let segmenter = null;
let segmenterTried = false;

async function loadSegmenter() {
  if (segmenterTried) return segmenter;
  segmenterTried = true;
  try {
    const vision = await import('@mediapipe/tasks-vision');
    if (!vision || !vision.FilesetResolver || !vision.ImageSegmenter) return null;
    const fileset = await vision.FilesetResolver.forVisionTasks(MP_BASE);
    segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MP_BASE + 'selfie_segmenter.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE',
      outputCategoryMask: true,
      outputConfidenceMasks: true,
    });
  } catch (e) {
    segmenter = null;
  }
  return segmenter;
}

export function peopleSupported() { return true; }

/** Build a grayscale matte (white = person, black = background) for one frame. */
function matteCanvasFromMask(mask, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const arr = mask.getAsUint8Array();
  const img = g.createImageData(w, h);
  for (let i = 0; i < arr.length; i++) {
    const v = mask.getCategoryMask ? (arr[i] > 0 ? 255 : 0) : arr[i];
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Simple skin-colour fallback: works for hands and faces in good light.
function skinMatte(source, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const img = g.createImageData(w, h);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    const y = 0.299 * r + 0.587 * gg + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * gg + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * gg - 0.081312 * b;
    const skin = y > 60 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173;
    const v = skin ? 255 : 0;
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // soften: blur
  const c2 = document.createElement('canvas');
  c2.width = w; c2.height = h;
  const g2 = c2.getContext('2d');
  g2.filter = 'blur(3px)';
  g2.drawImage(c, 0, 0);
  g2.filter = 'none';
  return c2;
}

/**
 * Sample `count` snapshots while recording.
 * Returns an array { t, matte: canvas } where matte is normalized (0..1) to
 * the frame size, or null when no person was found in any frame.
 */
export async function samplePeople(videoEl, count, onProgress) {
  const seg = await loadSegmenter();
  const isArray = Array.isArray(videoEl);
  const w = 320, h = isArray ? videoEl[0].height : Math.max(1, Math.round(320 * (videoEl.videoHeight || 9) / (videoEl.videoWidth || 16)));
  const snap = document.createElement('canvas');
  snap.width = w; snap.height = h;
  const sg = snap.getContext('2d', { willReadFrequently: true });
  const out = [];
  for (let i = 0; i < count; i++) {
    try {
      if (isArray) sg.drawImage(videoEl[Math.min(videoEl.length - 1, i)], 0, 0, w, h);
      else sg.drawImage(videoEl, 0, 0, w, h);
      let matte = null;
      if (seg) {
        const res = seg.segment(snap);
        const mask = res.categoryMask || res.confidenceMasks?.[0];
        if (mask) {
          matte = matteCanvasFromMask(mask, mask.width, mask.height);
          mask.close && mask.close();
        }
        res.close && res.close();
      }
      if (!matte) matte = skinMatte(snap, w, h);
      // quick presence check: a small share of bright pixels
      const px = matte.getContext('2d').getImageData(0, 0, matte.width, matte.height).data;
      let on = 0;
      for (let j = 0; j < px.length; j += 4 * 7) if (px[j] > 128) on++;
      const share = on / (px.length / (4 * 7));
      out.push({ t: count <= 1 ? 0.5 : i / (count - 1), matte, share });
      onProgress && onProgress((i + 1) / count);
    } catch (e) { out.push({ t: i / Math.max(1, count - 1), matte: null, share: 0 }); }
  }
  return out;
}

/** Pick the best person frames and drop empty ones. */
export function selectPeople(samples) {
  const good = (samples || []).filter((s) => s.matte && s.share > 0.02);
  if (!good.length) return null;
  return good;
}

/** Blend step for one output frame: repaint the person's pixels of the camera
 *  frame on top of the target so the character appears *behind* the person. */
export function drawBehindPerson(ctx, video, people, timeFrac, W, H) {
  if (!people || !people.length) return;
  W = W || ctx.canvas.width; H = H || ctx.canvas.height;
  // find the two neighbouring samples
  let a = people[0], b = people[people.length - 1];
  if (timeFrac <= a.t) { b = a; }
  else if (timeFrac >= b.t) { a = b; }
  else {
    for (let i = 0; i < people.length - 1; i++) {
      if (timeFrac >= people[i].t && timeFrac <= people[i + 1].t) { a = people[i]; b = people[i + 1]; break; }
    }
  }
  const span = Math.max(1e-4, b.t - a.t);
  const k = Math.min(1, Math.max(0, (timeFrac - a.t) / span));
  if (!drawBehindPerson.cv || drawBehindPerson.cv.width !== W || drawBehindPerson.cv.height !== H) {
    drawBehindPerson.cv = document.createElement('canvas');
    drawBehindPerson.cv.width = W; drawBehindPerson.cv.height = H;
  }
  const tmp = drawBehindPerson.cv;
  const tg = tmp.getContext('2d');
  // source camera frame (cover-fit like the compose step)
  tg.globalCompositeOperation = 'source-over';
  tg.globalAlpha = 1;
  tg.clearRect(0, 0, W, H);
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
  const scale = Math.max(W / vw, H / vh);
  tg.drawImage(video, (W - vw * scale) / 2, (H - vh * scale) / 2, vw * scale, vh * scale);
  // keep only the person area (matte), dropping everything else
  tg.globalCompositeOperation = 'destination-in';
  tg.globalAlpha = 1 - k;
  tg.drawImage(a.matte, 0, 0, W, H);
  tg.globalAlpha = k;
  tg.drawImage(b.matte, 0, 0, W, H);
  tg.globalAlpha = 1;
  tg.globalCompositeOperation = 'source-over';
  ctx.drawImage(tmp, 0, 0);
}
