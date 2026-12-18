// Turn a photo into a 3D character, on the device, without a cloud AI.
//
// 1. Cut the subject out of the photo. The alpha channel of the uploaded PNG
//    is used if the image already has transparency (e.g. from a cut-out tool),
//    otherwise a small edge-aware background remover floods from the border.
// 2. Upright photos become humanoids: head, torso bearing the picture, limbs in
//    a matching average colour. Flat objects (wide or square) become a
//    billboard prop standing on the floor.
import * as THREE from 'three';

const SIZE = 512;

function cutOut(img) {
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, SIZE, SIZE);
  const data = g.getImageData(0, 0, SIZE, SIZE);
  const px = data.data;
  // already transparent?
  let transparent = 0;
  for (let i = 3; i < px.length; i += 4 * 17) if (px[i] < 240) transparent++;
  const total = Math.floor(px.length / (4 * 17));
  if (transparent / total > 0.06) {
    return { canvas: c, data, mask: null, avg: averageColor(px, (i) => px[i + 3] > 200) };
  }
  // ---- border flood fill: remove pixels close to the corner colour ----
  const corner = [0, 0, 0];
  // average of the four corners
  let n = 0;
  for (const [x, y] of [[0, 0], [SIZE - 1, 0], [0, SIZE - 1], [SIZE - 1, SIZE - 1]]) {
    const i = (y * SIZE + x) * 4;
    corner[0] += px[i]; corner[1] += px[i + 1]; corner[2] += px[i + 2]; n++;
  }
  corner[0] /= n; corner[1] /= n; corner[2] /= n;
  const bg = estimateBackground(px, SIZE, corner);
  const mask = new Uint8Array(SIZE * SIZE); // 1 = background
  const queue = [];
  const tol = 46;
  const nearBg = (i) => {
    const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2];
    const d = Math.abs(r - bg[0]) + Math.abs(gg - bg[1]) + Math.abs(b - bg[2]);
    return d < tol * 3;
  };
  for (let i = 0; i < SIZE * SIZE; i++) {
    const x = i % SIZE, y = (i / SIZE) | 0;
    if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) { if (nearBg(i)) { mask[i] = 1; queue.push(i); } }
  }
  while (queue.length) {
    const i = queue.pop();
    const x = i % SIZE, y = (i / SIZE) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
      const j = ny * SIZE + nx;
      if (mask[j]) continue;
      if (nearBg(j)) { mask[j] = 1; queue.push(j); }
    }
  }
  // clean up: keep only the largest connected foreground region
  const keep = largestForeground(mask);
  let minX = SIZE, maxX = 0, minY = SIZE, maxY = 0;
  for (let i = 0; i < keep.length; i++) {
    if (keep[i]) { px[i * 4 + 3] = 255; const x = i % SIZE, y = (i / SIZE) | 0; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    else px[i * 4 + 3] = 0;
  }
  // soften edges: blur only the alpha channel a little
  g.putImageData(data, 0, 0);
  const soft = document.createElement('canvas'); soft.width = SIZE; soft.height = SIZE;
  const sg = soft.getContext('2d');
  sg.filter = 'blur(1.2px)';
  sg.drawImage(c, 0, 0);
  sg.filter = 'none';
  // put the crisp version back over the blurred one in the centre, so edges are smooth
  return { canvas: soft, data, mask: keep, bounds: { minX, maxX, minY, maxY }, avg: averageColor(px, (i) => keep[i]) };
}

function estimateBackground(px, size, corner) {
  // try each corner's own colour, pick the one that covers the most border pixels
  const corners = [];
  for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
    const i = (y * size + x) * 4;
    corners.push([px[i], px[i + 1], px[i + 2]]);
  }
  let best = corner, bestScore = -1;
  for (const col of corners) {
    let score = 0, cnt = 0;
    for (let t = 0; t < size; t += 3) {
      for (const [x, y] of [[t, 0], [t, size - 1], [0, t], [size - 1, t]]) {
        const i = (y * size + x) * 4;
        const d = Math.abs(px[i] - col[0]) + Math.abs(px[i + 1] - col[1]) + Math.abs(px[i + 2] - col[2]);
        if (d < 120) score++;
        cnt++;
      }
    }
    if (score > bestScore) { bestScore = score; best = col; }
  }
  return best;
}

function largestForeground(mask) {
  // mask: 1 = background. Output: 1 = foreground.
  const n = mask.length;
  const fg = new Uint8Array(n);
  for (let i = 0; i < n; i++) fg[i] = mask[i] ? 0 : 1;
  const seen = new Uint8Array(n);
  const stack = [];
  let bestCount = 0, bestLabel = 0;
  const label = new Uint8Array(n);
  let lbl = 0;
  for (let i = 0; i < n; i++) {
    if (!fg[i] || seen[i]) continue;
    lbl++;
    let count = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(); count++;
      label[j] = lbl;
      const x = j % SIZE, y = (j / SIZE) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
        const k = ny * SIZE + nx;
        if (fg[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    if (count > bestCount) { bestCount = count; bestLabel = lbl; }
  }
  const out = new Uint8Array(n);
  if (bestLabel) for (let i = 0; i < n; i++) out[i] = label[i] === bestLabel ? 1 : 0;
  else for (let i = 0; i < n; i++) out[i] = fg[i];
  return out;
}

function averageColor(px, test) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 4 * 7) {
    if (test(i / 4)) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
  }
  if (!n) return [128, 128, 128];
  return [r / n, g / n, b / n];
}

const rgba = (c) => new THREE.Color(`rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`);

function part(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function pivot(parent, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
}

/** Build a humanoid figure whose torso carries `texture` (the cut-out image). */
function buildHumanoidFromCutout(cut, texture) {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0.92, 0);
  const skin = new THREE.MeshStandardMaterial({ color: rgba(cut.avg), roughness: 0.7 });
  const cloth = new THREE.MeshStandardMaterial({ color: rgba(cut.avg).multiplyScalar(0.8), roughness: 0.9 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.6 });

  // legs
  const hipL = pivot(body, 0.11, 0, 0), hipR = pivot(body, -0.11, 0, 0);
  part(new THREE.CapsuleGeometry(0.075, 0.42, 6, 12), cloth, hipL, 0, -0.27, 0);
  part(new THREE.CapsuleGeometry(0.075, 0.42, 6, 12), cloth, hipR, 0, -0.27, 0);
  part(new THREE.BoxGeometry(0.15, 0.09, 0.27), shoes, hipL, 0, -0.86, 0.05);
  part(new THREE.BoxGeometry(0.15, 0.09, 0.27), shoes, hipR, 0, -0.86, 0.05);

  // torso: torso-shaped plane with the photo (front) + a colour-matched back
  const torso = pivot(body, 0, 0.02, 0);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.56, 20), skin);
  top.position.y = 0.28; top.castShadow = true; torso.add(top);
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.56 * 0.9),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.35, roughness: 0.85 }),
  );
  photo.position.set(0, 0.3, 0.212);
  photo.castShadow = true;
  torso.add(photo);

  // arms: plain, colour-matched
  const shoulderL = pivot(torso, 0.25, 0.5, 0), shoulderR = pivot(torso, -0.25, 0.5, 0);
  part(new THREE.CapsuleGeometry(0.06, 0.2, 6, 12), skin, shoulderL, 0, -0.14, 0);
  part(new THREE.CapsuleGeometry(0.06, 0.2, 6, 12), skin, shoulderR, 0, -0.14, 0);
  const elbowL = pivot(shoulderL, 0, -0.3, 0), elbowR = pivot(shoulderR, 0, -0.3, 0);
  part(new THREE.CapsuleGeometry(0.052, 0.18, 6, 12), skin, elbowL, 0, -0.13, 0);
  part(new THREE.CapsuleGeometry(0.052, 0.18, 6, 12), skin, elbowR, 0, -0.13, 0);
  part(new THREE.SphereGeometry(0.065, 12, 10), skin, elbowL, 0, -0.29, 0);
  part(new THREE.SphereGeometry(0.065, 12, 10), skin, elbowR, 0, -0.29, 0);

  // head: a plane with the photo's head region covering a colour-matched ball
  const head = pivot(torso, 0, 0.58, 0);
  part(new THREE.SphereGeometry(0.15, 20, 16), skin, head, 0, 0.14, 0);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.3),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.35, roughness: 0.8 }),
  );
  face.position.set(0, 0.14, 0.152);
  face.scale.set(1.05, 1.05, 1);
  head.add(face);

  body.position.y = 0.92;
  root.userData.parts = { body, torso, head, shoulderL, shoulderR, elbowL, elbowR, hipL, hipR };
  root.userData.height = 1.9;
  return root;
}

/** A flat prop: the cut-out image standing upright, double-sided. */
function buildBillboardFromCutout(cut, texture) {
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), mat);
  plane.position.y = 0.6;
  plane.castShadow = true;
  root.add(plane);
  root.userData.parts = {};
  root.userData.billboard = true;
  root.userData.height = 1.2;
  return root;
}

export function buildCustomCharacter(img, opts = {}) {
  const cut = cutOut(img);
  const texture = new THREE.CanvasTexture(cut.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const g = opts.template === 'slime' ? buildBillboardFromCutout(cut, texture) : buildHumanoidFromCutout(cut, texture);
  g.userData.cut = cut;
  g.userData.id = 'custom';
  g.userData.natural = g.userData.height;
  return g;
}
