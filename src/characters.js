// Starter characters for AetherCam. Each builder returns a THREE.Group
// standing on y = 0, about 1 unit tall, facing +Z. No rig, no external assets:
// every character is animated procedurally by src/animate.js.
import * as THREE from 'three';

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.05, ...opts });
const glowMat = (color, intensity = 1) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.3 });

function part(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function sphere(r, seg = 20) {
  return new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.6)));
}
function capsule(r, len) {
  return new THREE.CapsuleGeometry(r, len, 6, 14);
}

function pivot(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}

function makeHumanoid({ skin, top, bottoms, shoes, hair, hairStyle = 'short', scale = 1, accessory }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92;
  root.add(body);

  const mSkin = mat(skin, { roughness: 0.55 });
  const mTop = mat(top, { roughness: 0.85 });
  const mBot = mat(bottoms, { roughness: 0.85 });
  const mShoe = mat(shoes, { roughness: 0.4 });
  const mHair = mat(hair, { roughness: 0.9 });

  const hipL = pivot(body, 0.11, 0, 0);
  const hipR = pivot(body, -0.11, 0, 0);
  part(capsule(0.075, 0.42), mBot, hipL, 0, -0.27, 0);
  part(capsule(0.075, 0.42), mBot, hipR, 0, -0.27, 0);
  part(new THREE.BoxGeometry(0.15, 0.09, 0.28), mShoe, hipL, 0, -0.86, 0.05);
  part(new THREE.BoxGeometry(0.15, 0.09, 0.28), mShoe, hipR, 0, -0.86, 0.05);

  const torso = pivot(body, 0, 0, 0);
  part(capsule(0.2, 0.3), mTop, torso, 0, 0.28, 0);
  part(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 14), mSkin, torso, 0, 0.56, 0);
  part(new THREE.SphereGeometry(0.21, 18, 12), mBot, body, 0, 0.02, 0);

  const shoulderL = pivot(torso, 0.25, 0.5, 0);
  const shoulderR = pivot(torso, -0.25, 0.5, 0);
  part(capsule(0.06, 0.2), mTop, shoulderL, 0, -0.14, 0);
  part(capsule(0.06, 0.2), mTop, shoulderR, 0, -0.14, 0);
  const elbowL = pivot(shoulderL, 0, -0.3, 0);
  const elbowR = pivot(shoulderR, 0, -0.3, 0);
  part(capsule(0.052, 0.18), mTop, elbowL, 0, -0.13, 0);
  part(capsule(0.052, 0.18), mTop, elbowR, 0, -0.13, 0);
  part(sphere(0.065, 14), mSkin, elbowL, 0, -0.29, 0);
  part(sphere(0.065, 14), mSkin, elbowR, 0, -0.29, 0);

  const head = pivot(torso, 0, 0.62, 0);
  part(sphere(0.15, 24), mSkin, head, 0, 0.14, 0);
  const mEye = mat(0x1b1b1f);
  part(sphere(0.022, 10), mEye, head, 0.055, 0.16, 0.135);
  part(sphere(0.022, 10), mEye, head, -0.055, 0.16, 0.135);
  part(sphere(0.035, 10), mSkin, head, 0.15, 0.14, 0);
  part(sphere(0.035, 10), mSkin, head, -0.15, 0.14, 0);

  if (hairStyle === 'short') {
    part(new THREE.SphereGeometry(0.158, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mHair, head, 0, 0.155, -0.005);
  } else if (hairStyle === 'bun') {
    part(new THREE.SphereGeometry(0.158, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mHair, head, 0, 0.155, -0.005);
    part(sphere(0.085, 16), mHair, head, 0, 0.3, -0.06);
  } else if (hairStyle === 'bob') {
    part(new THREE.SphereGeometry(0.17, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), mHair, head, 0, 0.15, -0.01);
    part(new THREE.CylinderGeometry(0.17, 0.19, 0.2, 20, 1, true, 0, Math.PI), mHair, head, 0, 0.03, -0.02).material.side = THREE.DoubleSide;
  } else if (hairStyle === 'spiky') {
    part(new THREE.SphereGeometry(0.158, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mHair, head, 0, 0.155, -0.005);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const cone = part(new THREE.ConeGeometry(0.05, 0.16, 8), mHair, head, Math.cos(a) * 0.09, 0.27, Math.sin(a) * 0.09);
      cone.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    }
  } else if (hairStyle === 'mushroom') {
    part(new THREE.SphereGeometry(0.22, 24, 16), mHair, head, 0, 0.24, -0.01).scale.set(1, 0.72, 1);
  }

  if (accessory) accessory({ head, torso, body, shoulderL, shoulderR, elbowL, elbowR, hipL, hipR, part, mat, glowMat, sphere });

  body.position.y = 0.92 * scale;
  root.scale.setScalar(scale);
  root.userData.parts = { body, torso, head, shoulderL, shoulderR, elbowL, elbowR, hipL, hipR };
  root.userData.height = 1.9 * scale;
  return root;
}

function explorer() {
  const c = makeHumanoid({
    skin: 0xe0a982, top: 0xd9582a, bottoms: 0x3c4a5a, shoes: 0x2a2420, hair: 0x3a2418, hairStyle: 'short',
    accessory({ head, torso, part }) {
      part(new THREE.TorusGeometry(0.12, 0.035, 10, 20), mat(0xf2c14e), torso, 0, 0.55, 0.01).rotation.x = Math.PI / 2;
      part(new THREE.BoxGeometry(0.3, 0.36, 0.16), mat(0x5c6b3c, { roughness: 0.95 }), torso, 0, 0.3, -0.22);
      part(new THREE.CylinderGeometry(0.14, 0.15, 0.03, 20), mat(0x6b5b3a), head, 0, 0.24, 0);
      part(new THREE.CylinderGeometry(0.1, 0.14, 0.1, 20), mat(0x6b5b3a), head, 0, 0.3, 0);
    },
  });
  return c;
}

function fox() {
  const root = new THREE.Group();
  const fur = mat(0xe0622b, { roughness: 0.95 });
  const cream = mat(0xf6e6cf, { roughness: 0.95 });
  const dark = mat(0x2a1a12);
  const body = pivot(root, 0, 0, 0);
  part(sphere(0.26, 22), fur, body, 0, 0.48, 0).scale.set(1, 1.25, 0.9);
  part(sphere(0.17, 18), cream, body, 0, 0.4, 0.12).scale.set(1, 1.25, 0.75);
  part(sphere(0.17, 18), fur, body, 0.16, 0.16, -0.04);
  part(sphere(0.17, 18), fur, body, -0.16, 0.16, -0.04);
  part(sphere(0.07, 12), dark, body, 0.17, 0.05, 0.1);
  part(sphere(0.07, 12), dark, body, -0.17, 0.05, 0.1);
  const head = pivot(body, 0, 0.86, 0.02);
  part(sphere(0.19, 22), fur, head, 0, 0.05, 0);
  part(new THREE.ConeGeometry(0.09, 0.2, 14), cream, head, 0, 0.0, 0.2).rotation.x = Math.PI / 2;
  part(sphere(0.03, 10), dark, head, 0, 0.0, 0.3);
  for (const s of [1, -1]) {
    const ear = part(new THREE.ConeGeometry(0.07, 0.18, 10), fur, head, s * 0.12, 0.22, 0);
    ear.rotation.z = -s * 0.25;
    part(new THREE.ConeGeometry(0.035, 0.1, 8), dark, ear, 0, -0.01, 0.035);
    part(sphere(0.025, 10), dark, head, s * 0.075, 0.09, 0.16);
  }
  const tail1 = pivot(body, 0, 0.22, -0.2);
  part(capsule(0.09, 0.3), fur, tail1, 0, 0.05, -0.16).rotation.x = -0.9;
  const tail2 = pivot(tail1, 0, 0.2, -0.34);
  part(capsule(0.08, 0.26), fur, tail2, 0, 0.08, -0.12).rotation.x = -0.5;
  part(sphere(0.085, 14), cream, tail2, 0, 0.16, -0.24);
  const armL = pivot(body, 0.14, 0.5, 0.1);
  const armR = pivot(body, -0.14, 0.5, 0.1);
  part(capsule(0.055, 0.22), fur, armL, 0, -0.15, 0.05);
  part(capsule(0.055, 0.22), fur, armR, 0, -0.15, 0.05);
  part(sphere(0.06, 12), dark, armL, 0, -0.3, 0.09);
  part(sphere(0.06, 12), dark, armR, 0, -0.3, 0.09);
  root.userData.parts = { body, head, tail1, tail2, armL, armR };
  root.userData.height = 1.05;
  return root;
}

function robot() {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  const metal = mat(0xb9c4cf, { roughness: 0.3, metalness: 0.85 });
  const darkMetal = mat(0x2d3742, { roughness: 0.4, metalness: 0.7 });
  const eye = glowMat(0x39e1ff, 2.2);
  part(new THREE.CylinderGeometry(0.22, 0.16, 0.1, 24), darkMetal, body, 0, 0.28, 0);
  part(new THREE.TorusGeometry(0.2, 0.03, 10, 28), glowMat(0x39e1ff, 1.6), body, 0, 0.24, 0).rotation.x = Math.PI / 2;
  const torso = pivot(body, 0, 0.34, 0);
  part(new THREE.BoxGeometry(0.5, 0.38, 0.32), metal, torso, 0, 0.22, 0);
  part(new THREE.BoxGeometry(0.3, 0.14, 0.02), darkMetal, torso, 0, 0.25, 0.17);
  part(new THREE.BoxGeometry(0.22, 0.04, 0.02), eye, torso, 0, 0.25, 0.18);
  const head = pivot(torso, 0, 0.48, 0);
  part(new THREE.BoxGeometry(0.36, 0.26, 0.3), metal, head, 0, 0.14, 0);
  part(new THREE.BoxGeometry(0.3, 0.1, 0.02), darkMetal, head, 0, 0.16, 0.155);
  part(sphere(0.035, 12), eye, head, 0.07, 0.16, 0.165);
  part(sphere(0.035, 12), eye, head, -0.07, 0.16, 0.165);
  part(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), darkMetal, head, 0.1, 0.33, 0);
  part(sphere(0.03, 10), glowMat(0xff5a2e, 1.8), head, 0.1, 0.42, 0);
  const shoulderL = pivot(torso, 0.3, 0.36, 0);
  const shoulderR = pivot(torso, -0.3, 0.36, 0);
  part(capsule(0.055, 0.2), darkMetal, shoulderL, 0, -0.15, 0);
  part(capsule(0.055, 0.2), darkMetal, shoulderR, 0, -0.15, 0);
  const elbowL = pivot(shoulderL, 0, -0.3, 0);
  const elbowR = pivot(shoulderR, 0, -0.3, 0);
  part(capsule(0.045, 0.18), metal, elbowL, 0, -0.13, 0);
  part(capsule(0.045, 0.18), metal, elbowR, 0, -0.13, 0);
  part(new THREE.BoxGeometry(0.1, 0.1, 0.1), darkMetal, elbowL, 0, -0.28, 0);
  part(new THREE.BoxGeometry(0.1, 0.1, 0.1), darkMetal, elbowR, 0, -0.28, 0);
  root.userData.parts = { body, torso, head, shoulderL, shoulderR, elbowL, elbowR, hover: true };
  root.userData.height = 1.35;
  return root;
}

function ghost() {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  const shell = new THREE.MeshStandardMaterial({ color: 0xf5f7ff, roughness: 0.25, transparent: true, opacity: 0.85, emissive: 0x6f8cff, emissiveIntensity: 0.25 });
  const bottom = part(new THREE.SphereGeometry(0.3, 24, 16), shell, body, 0, 0.42, 0);
  bottom.scale.set(1, 1.35, 1);
  part(new THREE.CylinderGeometry(0.3, 0.26, 0.36, 24, 1, true), shell, body, 0, 0.2, 0).material.side = THREE.DoubleSide;
  const armL = pivot(body, 0.3, 0.5, 0);
  const armR = pivot(body, -0.3, 0.5, 0);
  part(sphere(0.09, 12), shell, armL, 0.06, 0, 0);
  part(sphere(0.09, 12), shell, armR, -0.06, 0, 0);
  const face = mat(0x1b2140);
  const head = pivot(body, 0, 0.62, 0);
  part(sphere(0.05, 12), face, head, 0.1, 0.05, 0.24).scale.set(1, 1.3, 0.4);
  part(sphere(0.05, 12), face, head, -0.1, 0.05, 0.24).scale.set(1, 1.3, 0.4);
  part(new THREE.TorusGeometry(0.055, 0.022, 8, 16, Math.PI), face, head, 0, -0.06, 0.27).rotation.z = Math.PI;
  root.userData.parts = { body, head, armL, armR, ghost: true };
  root.userData.height = 1.1;
  return root;
}

export const CHARACTERS = [
  { id: 'explorer', name: 'Explorer', height: 1.9, build: explorer },
  { id: 'fox', name: 'Fox', height: 1.05, build: fox },
  { id: 'robot', name: 'Hoverbot', height: 1.35, build: robot },
  { id: 'ghost', name: 'Ghost', height: 1.1, build: ghost },
];

export function buildCharacter(id) {
  const def = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
  const group = def.build();
  group.userData.id = def.id;
  group.userData.height = group.userData.height || def.height;
  return group;
}
