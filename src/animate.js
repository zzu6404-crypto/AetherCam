// Procedural animation + gesture engine. A gesture is chosen from the prompt
// text. Every frame, update(group, pose, t) moves the character's pivots.
import * as THREE from 'three';

export const GESTURES = [
  { id: 'idle', label: 'Idle' },
  { id: 'wave', label: 'Wave' },
  { id: 'walk', label: 'Walk' },
  { id: 'jump', label: 'Jump' },
  { id: 'dance', label: 'Dance' },
  { id: 'spin', label: 'Spin' },
  { id: 'bow', label: 'Bow' },
  { id: 'cheer', label: 'Cheer' },
  { id: 'float', label: 'Float' },
  { id: 'sleep', label: 'Sleep' },
];

const RULES = [
  ['dance', /\b(dance|dancing|boogie|party|groove|disco)\b/i],
  ['jump', /\b(jump|jumping|leap|hop|bounce|pounce|explode|rocket)\b/i],
  ['spin', /\b(spin|spinning|twirl|turn around|rotate)\b/i],
  ['wave', /\b(wave|hello|hi |greet|say hi|waving|friendly)\b/i],
  ['bow', /\b(bow|bows|bowing|thank|respect)\b/i],
  ['cheer', /\b(cheer|celebrate|victory|win|excited|happy|yay|roar|power)\b/i],
  ['sleep', /\b(sleep|sleeping|tired|nap|rest|snore)\b/i],
  ['float', /\b(float|floating|flies|fly|flying|hover|levitate|drift|swim)\b/i],
  ['walk', /\b(walk|walking|run|running|march|step|stride|coming|approaches|move)\b/i],
];

export function gestureFromText(text) {
  const t = text || '';
  for (const [id, re] of RULES) if (re.test(t)) return id;
  return 'idle';
}

const easeInOut = (t) => t * t * (3 - 2 * t);
const pulse = (t, period) => 0.5 - 0.5 * Math.cos((t / period) * Math.PI * 2);

// Sway list in a prompt: "from left to right", "left to right" -> pans the camera.
export function cameraMoveFromText(text) {
  const t = (text || '').toLowerCase();
  const lr = /\b(left to right|right to left|truck|pan|slide)\b/.test(t);
  const dolly = /\b(push in|zoom in|dolly|closer|push-in)\b/.test(t);
  const pull = /\b(pull back|zoom out|back away|pull-out)\b/.test(t);
  const orbit = /\b(orbit|circle around|around it|360)\b/.test(t);
  if (lr || dolly || pull || orbit) return { lr, dolly: dolly ? 1 : pull ? -1 : 0, orbit };
  return { lr: false, dolly: 0, orbit: false };
}

export function createPose() {
  return {
    gesture: 'idle',
    speed: 1,
    amplitude: 1,
    base: { y: 0, face: 0, scale: 1 },
    time: 0,
  };
}

/**
 * Apply the gesture for `pose.time` to the character group.
 * Rest states are restored each call, so gestures never accumulate.
 */
export function update(group, pose, dt) {
  const p = group.userData.parts || {};
  const ghost = !!p.ghost;
  const hover = !!p.hover || ['rocket', 'drone', 'jellyfish', 'crystal', 'ghost'].includes(group.userData.id);
  pose.time += dt * pose.speed;
  const t = pose.time;
  const g = pose.gesture;

  // Reset common pivots
  const reset = (n, rx = 0, ry = 0, rz = 0) => { if (p[n]) p[n].rotation.set(rx, ry, rz); };
  const rot = (n, rx = 0, ry = 0, rz = 0) => { if (p[n]) p[n].rotation.set(rx, ry, rz); };
  group.rotation.set(0, pose.base.face || 0, 0);
  group.scale.setScalar(pose.base.scale || 1);

  if (g === 'idle' || !g) {
    // gentle breathing bob and arm sway
    const b = Math.sin(t * 2.1);
    group.position.y = pose.base.y + (hover ? 0.05 + Math.sin(t * 1.6) * 0.04 : 0);
    reset('torso', 0, 0, 0);
    if (p.body) p.body.position.y = 0.92 + b * 0.006;
    if (p.head) p.head.rotation.set(Math.sin(t * 0.9) * 0.06, Math.sin(t * 0.6) * 0.25, 0);
    armSwing(p, 0.06 * Math.sin(t * 2.1), 0.1);
    legSwing(p, 0, 0);
    special(group, p, t, 'idle');
    return;
  }

  if (g === 'wave') {
    group.position.y = pose.base.y + (hover ? 0.05 + Math.sin(t * 1.6) * 0.04 : 0);
    if (p.body) p.body.position.y = 0.92;
    reset('torso');
    if (p.head) p.head.rotation.set(0.05, 0, Math.sin(t * 2.6) * 0.12);
    reset('hipL'); reset('hipR');
    if (p.shoulderL && p.shoulderR) {
      // the character's left arm (screen right when it faces the camera)
      p.shoulderL.rotation.set(0, 0, 2.55 + Math.sin(t * 9) * 0.45 * pose.amplitude);
      rot('elbowL', 0, 0, Math.sin(t * 9) * 0.5 * pose.amplitude + 0.2);
      p.shoulderR.rotation.set(0.05, 0, -0.12);
      rot('elbowR', 0.1);
    } else if (p.armL && p.armR) {
      p.armL.rotation.set(0, 0, 0.6 + Math.sin(t * 9) * 0.4);
    } else armSwing(p, 0, 0.3);
    special(group, p, t, 'wave');
    return;
  }

  if (g === 'walk') {
    const w = t * 6.2 * pose.amplitude;
    group.position.y = pose.base.y + (hover ? 0.05 : Math.abs(Math.sin(w)) * 0.02);
    if (p.body) p.body.position.y = 0.92 + Math.abs(Math.sin(w)) * 0.025;
    reset('torso'); reset('head');
    if (p.head) p.head.rotation.set(0.03, Math.sin(w * 0.5) * 0.08, 0);
    if (p.hipL && p.hipR) {
      p.hipL.rotation.x = Math.sin(w) * 0.65;
      p.hipR.rotation.x = -Math.sin(w) * 0.65;
    }
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.x = -Math.sin(w) * 0.55;
      p.shoulderR.rotation.x = Math.sin(w) * 0.55;
      p.shoulderL.rotation.z = 0.08;
      p.shoulderR.rotation.z = -0.08;
      rot('elbowL', -0.35); rot('elbowR', -0.35);
    }
    // dino / quadruped legs
    if (p.legFL) {
      p.legFL.rotation.x = Math.sin(w) * 0.6; p.legBR.rotation.x = Math.sin(w) * 0.6;
      p.legFR.rotation.x = -Math.sin(w) * 0.6; p.legBL.rotation.x = -Math.sin(w) * 0.6;
    }
    special(group, p, t, 'walk');
    return;
  }

  if (g === 'jump') {
    const period = 0.95;
    const u = (t % period) / period; // 0..1 per hop
    const air = Math.sin(Math.min(1, u * 1.6) * Math.PI); // up then down
    const squash = u < 0.12 ? 1 - 0.18 * Math.sin((u / 0.12) * Math.PI) : 1;
    group.position.y = pose.base.y + Math.max(0, air) * 0.55 * pose.amplitude;
    group.scale.set(pose.base.scale * (1 / Math.sqrt(squash)), pose.base.scale * squash, pose.base.scale * (1 / Math.sqrt(squash)));
    if (p.body) p.body.position.y = 0.92;
    reset('torso'); reset('head');
    armSwing(p, 0, 0.2);
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.z = 0.6 + air * 1.3; p.shoulderR.rotation.z = -0.6 - air * 1.3;
      p.shoulderL.rotation.x = 0; p.shoulderR.rotation.x = 0;
      rot('elbowL', -0.3); rot('elbowR', -0.3);
    }
    if (p.hipL && p.hipR) {
      p.hipL.rotation.x = -air * 0.7; p.hipR.rotation.x = -air * 0.7;
    }
    if (p.legFL) {
      for (const k of ['legFL', 'legFR', 'legBL', 'legBR']) if (p[k]) p[k].rotation.x = -air * 0.5;
    }
    special(group, p, t, 'jump');
    return;
  }

  if (g === 'dance') {
    const b = t * 5.6;
    group.position.y = pose.base.y + (hover ? 0.08 : Math.abs(Math.sin(b)) * 0.04);
    group.rotation.z = Math.sin(b) * 0.08;
    if (p.body) p.body.position.y = 0.92 + Math.abs(Math.sin(b)) * 0.03;
    reset('torso');
    if (p.torso) p.torso.rotation.y = Math.sin(b) * 0.35;
    if (p.head) p.head.rotation.set(Math.sin(b * 2) * 0.08, Math.sin(b) * -0.3, Math.sin(b) * 0.15);
    if (p.hipL && p.hipR) {
      p.hipL.rotation.x = Math.sin(b) * 0.35; p.hipR.rotation.x = -Math.sin(b) * 0.35;
      p.hipL.rotation.z = 0.05; p.hipR.rotation.z = -0.05;
    }
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.set(0, 0, 1.4 + Math.sin(b * 2) * 0.6);
      p.shoulderR.rotation.set(0, 0, -1.4 + Math.sin(b * 2) * 0.6);
      rot('elbowL', -0.6); rot('elbowR', -0.6);
    }
    if (p.legFL) {
      const s = Math.sin(b * 2) * 0.4;
      p.legFL.rotation.x = s; p.legBR.rotation.x = s; p.legFR.rotation.x = -s; p.legBL.rotation.x = -s;
    }
    special(group, p, t, 'dance');
    return;
  }

  if (g === 'spin') {
    group.position.y = pose.base.y + (hover ? 0.06 : 0);
    const u = (t % 1.6) / 1.6;
    group.rotation.y = (pose.base.face || 0) + easeInOut(u) * Math.PI * 2;
    if (p.body) p.body.position.y = 0.92;
    reset('torso'); reset('head');
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.set(0, 0, 0.5 + Math.sin(u * Math.PI) * 1.0);
      p.shoulderR.rotation.set(0, 0, -0.5 - Math.sin(u * Math.PI) * 1.0);
    }
    special(group, p, t, 'spin');
    return;
  }

  if (g === 'bow') {
    group.position.y = pose.base.y + (hover ? 0.06 : 0);
    const u = (t % 2.2) / 2.2;
    const bent = Math.sin(Math.min(1, u * 2) * Math.PI) * 0.85;
    if (p.body) p.body.position.y = 0.92;
    reset('head');
    if (p.torso) p.torso.rotation.x = bent;
    if (p.head) p.head.rotation.x = bent * 0.4;
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.set(bent * 0.3, 0, 0.15); p.shoulderR.rotation.set(bent * 0.3, 0, -0.15);
      rot('elbowL', -0.2); rot('elbowR', -0.2);
    }
    special(group, p, t, 'bow');
    return;
  }

  if (g === 'cheer') {
    const b = t * 7;
    group.position.y = pose.base.y + Math.abs(Math.sin(b)) * 0.06;
    if (p.body) p.body.position.y = 0.92;
    reset('torso');
    if (p.head) p.head.rotation.x = -0.15 + Math.sin(b) * 0.06;
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.set(0, 0, 2.7 + Math.sin(b) * 0.25);
      p.shoulderR.rotation.set(0, 0, -2.7 - Math.sin(b) * 0.25);
      rot('elbowL', 0, 0, 0.2); rot('elbowR', 0, 0, -0.2);
    }
    if (p.armL && p.armR && !p.shoulderL) {
      p.armL.rotation.set(0, 0, 0.9 + Math.sin(b) * 0.3); p.armR.rotation.set(0, 0, -0.9 - Math.sin(b) * 0.3);
    }
    special(group, p, t, 'cheer');
    return;
  }

  if (g === 'float') {
    group.position.y = pose.base.y + 0.22 + Math.sin(t * 1.3) * 0.12;
    group.rotation.z = Math.sin(t * 0.9) * 0.07;
    reset('head'); reset('torso');
    if (p.head) p.head.rotation.y = Math.sin(t * 0.7) * 0.3;
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.set(0, 0, 0.9 + Math.sin(t * 1.3) * 0.2);
      p.shoulderR.rotation.set(0, 0, -0.9 - Math.sin(t * 1.3) * 0.2);
    }
    if (p.armL && p.armR && !p.shoulderL) {
      p.armL.rotation.set(0, 0, 0.7 + Math.sin(t * 1.3) * 0.2); p.armR.rotation.set(0, 0, -0.7 - Math.sin(t * 1.3) * 0.2);
    }
    if (p.hipL && p.hipR) { p.hipL.rotation.x = 0.15 + Math.sin(t * 1.3) * 0.1; p.hipR.rotation.x = -0.1 + Math.sin(t * 1.3) * 0.1; }
    special(group, p, t, 'float');
    return;
  }

  if (g === 'sleep') {
    group.position.y = pose.base.y + (hover ? 0.04 : 0);
    if (p.body) p.body.position.y = 0.92;
    if (p.torso) p.torso.rotation.x = 0.12 + Math.sin(t * 1.1) * 0.03;
    if (p.head) p.head.rotation.set(0.45 * Math.sin(t * 0.3) + 0.25, 0.2, 0.25);
    if (p.shoulderL && p.shoulderR) {
      p.shoulderL.rotation.set(0.1, 0, 0.1); p.shoulderR.rotation.set(0.1, 0, -0.1);
      rot('elbowL', 0); rot('elbowR', 0);
    }
    reset('hipL'); reset('hipR');
    special(group, p, t, 'sleep');
    return;
  }
}

function armSwing(p, x, z) {
  if (p.shoulderL && p.shoulderR) {
    p.shoulderL.rotation.set(x, 0, z);
    p.shoulderR.rotation.set(-x, 0, -z);
    rot('elbowL', 0); rot('elbowR', 0);
  } else if (p.armL && p.armR) {
    p.armL.rotation.set(x, 0, z * 0.4);
    p.armR.rotation.set(-x, 0, -z * 0.4);
  }
}
function legSwing(p, l, r) {
  if (p.hipL) p.hipL.rotation.x = l;
  if (p.hipR) p.hipR.rotation.x = r;
}

// Character-specific parts: tails, rotors, tentacles, flames, aliens...
function special(group, p, t, g) {
  const id = group.userData.id;
  if (id === 'fox') {
    if (p.tail1) p.tail1.rotation.set(0.1 + Math.sin(t * 3) * 0.2, Math.sin(t * 4) * 0.5, 0);
    if (p.tail2) p.tail2.rotation.set(0, Math.sin(t * 4 - 0.6) * 0.5, 0);
    if (p.head) p.head.rotation.x = Math.sin(t * 1.5) * 0.08;
    if (p.body) p.body.rotation.z = Math.sin(t * 1.5) * 0.04;
  }
  if (id === 'robot') {
    if (p.head) p.head.rotation.y = Math.sin(t * 1.4) * 0.45;
    if (p.torso) p.torso.rotation.y = Math.sin(t * 0.8) * 0.15;
  }
  if (id === 'wizard') {
    // orb bobbing is handled by the parent staff; make the hat tip wobble
    if (p.head) p.head.rotation.z = Math.sin(t * 1.8) * 0.08;
  }
  if (id === 'ghost') {
    if (p.body) p.body.rotation.z = Math.sin(t * 2.2) * 0.08;
    if (p.armL) p.armL.rotation.z = 0.3 + Math.sin(t * 3) * 0.4;
    if (p.armR) p.armR.rotation.z = -0.3 - Math.sin(t * 3 + 1) * 0.4;
    if (p.head) p.head.rotation.z = Math.sin(t * 2.2) * 0.1;
  }
  if (id === 'rocket') {
    if (p.flame) {
      const f = 1 + Math.sin(t * 24) * 0.25 + (g === 'jump' || g === 'float' ? 0.6 : 0);
      p.flame.scale.set(1 + Math.sin(t * 31) * 0.15, f, 1);
      p.flame.rotation.y = t * 5;
    }
    if (p.body && g !== 'spin') p.body.rotation.z = Math.sin(t * 1.5) * 0.06;
  }
  if (id === 'dinosaur') {
    if (p.tail1) p.tail1.rotation.y = Math.sin(t * 2.8) * 0.35;
    if (p.tail2) p.tail2.rotation.y = Math.sin(t * 2.8 - 0.8) * 0.5;
    if (p.head) p.head.rotation.x = Math.sin(t * 1.8) * 0.1;
    if (p.neck) p.neck.rotation.x = Math.sin(t * 1.8) * 0.08;
  }
  if (id === 'jellyfish') {
    if (p.body) p.body.scale.set(1 + Math.sin(t * 2.4) * 0.06, 1 - Math.sin(t * 2.4) * 0.06, 1 + Math.sin(t * 2.4) * 0.06);
    if (p.tentacles) p.tentacles.forEach((tn, i) => { tn.rotation.x = Math.sin(t * 2.4 + i) * 0.18; tn.rotation.z = Math.cos(t * 2.4 + i * 1.3) * 0.18; });
  }
  if (id === 'crystal') {
    if (p.ring) p.ring.rotation.y = t * 0.9;
    if (p.main) p.main.rotation.y = t * 0.5;
  }
  if (id === 'drone') {
    if (p.rotors) p.rotors.forEach((r, i) => { r.rotation.y = t * (i % 2 ? -40 : 40); });
    if (p.body) p.body.rotation.z = Math.sin(t * 1.7) * 0.06;
  }
  if (id === 'slime') {
    if (p.body) p.body.scale.set(1 + Math.sin(t * 3.5) * 0.05, 1 - Math.sin(t * 3.5) * 0.07, 1 + Math.sin(t * 3.5) * 0.05);
  }
}

// --- splice: render the character and the background, then blend them ---

/**
 * Draw `source` (camera or video frame) and the character onto `ctx` at full
 * size. The character is rendered by `renderer` to `renderCanvas`.
 * Blending modes: normal, shadow (soft dark halo on the background), soft.
 */
export function composite(ctx, source, renderer, w, h, opts = {}) {
  const { opacity = 1, shadow = 0.35, brightness = 1, filter = 'none' } = opts;
  // background
  if (brightness !== 1) ctx.filter = `brightness(${brightness})`;
  ctx.drawImage(source, 0, 0, w, h);
  ctx.filter = 'none';

  // character layer
  ctx.save();
  if (filter && filter !== 'none') ctx.filter = filter;
  ctx.globalAlpha = opacity;
  // soft contact shadow: draw a blurred, darkened copy of the character first
  if (shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${shadow})`;
    ctx.shadowBlur = Math.max(8, w * 0.03);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(4, h * 0.01);
    ctx.drawImage(renderer.domElement, 0, 0, w, h);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.globalAlpha = Math.max(0, opacity - 0.0);
  }
  ctx.drawImage(renderer.domElement, 0, 0, w, h);
  ctx.restore();
}

export { THREE };
