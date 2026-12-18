// Library thumbnails: render each starter character once to a tiny offscreen
// stage and return data URLs. Cached per session.
import * as THREE from 'three';
import { buildCharacter, CHARACTERS } from './characters.js';

let cache = null;

export async function renderLibraryThumbs(size = 160) {
  if (cache) return cache;
  cache = {};
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setSize(size, size, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 20);
  cam.position.set(0.4, 1.15, 3.0);
  cam.lookAt(0, 0.8, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.4); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1e0, 2.4); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x66d9ff, 0.9); rim.position.set(-3, 2, -2); scene.add(rim);

  for (const def of CHARACTERS) {
    const g = buildCharacter(def.id);
    // frame the character: fit its height into the view
    const h = g.userData.height || def.height;
    const k = 1.9 / h;
    g.scale.multiplyScalar(k);
    g.rotation.y = 0.25;
    scene.add(g);
    renderer.render(scene, cam);
    cache[def.id] = canvas.toDataURL('image/png');
    scene.remove(g);
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); } });
  }
  renderer.dispose();
  return cache;
}
