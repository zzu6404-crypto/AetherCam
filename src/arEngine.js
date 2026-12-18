// AR engine (ARCore via WebXR) + fallback camera mode.
// It keeps: the Recycler, Renderer, resize, camera control, character
// placement, and frame compositing. Frame capture lives in CaptureStage.jsx.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildCharacter } from './characters.js';
import { createPose, update } from './animate.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.02, 100);
    this.camera.position.set(0, 1.35, 3.2);
    this.camera.lookAt(0, 1.0, 0);

    this.mode = 'camera'; // 'camera' | 'ar'
    this.xrSession = null;
    this.hitTest = null;
    this.hitSource = null;
    this.anchor = null;
    this.anchorMatrices = [];
    this.anchors = [];
    this.planeFound = false;
    this.arSupported = false;

    // lights
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444455, 1.15);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff4e6, 2.2);
    this.sun.position.set(2.5, 5, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -3; this.sun.shadow.camera.right = 3;
    this.sun.shadow.camera.top = 3; this.sun.shadow.camera.bottom = -3;
    this.sun.shadow.camera.near = 0.5; this.sun.shadow.camera.far = 15;
    this.sun.shadow.bias = -0.001;
    this.scene.add(this.sun);
    this.fill = new THREE.DirectionalLight(0x9fb8ff, 0.6);
    this.fill.position.set(-3, 2, -2);
    this.scene.add(this.fill);

    // ground: shadow catcher plane, only visible in camera mode
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.28 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = 0;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.character = null;
    this.pose = createPose();
    this._camMove = false;
    this.characterHeight = 1.9;
    this.arScale = 1;
    this._raf = 0;
    this._last = performance.now();
    this.onFrame = null;
    if (import.meta.env && import.meta.env.DEV) window.__acStage = this;
    this.fps = 60; this._fpsAcc = 0; this._fpsN = 0;
  }

  setSize(w, h) {
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    if (this.mode === 'camera') {
      this.camera.aspect = w / h;
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
      this.fitCamera();
    } else if (this.xrSession) {
      this.xrSession.updateRenderState({ baseLayer: new XRWebGLLayer(this.xrSession, this.renderer.getContext()) });
    }
  }

  /** Distance so that the character's height fills about half the screen. */
  fitCamera() {
    const h = this.characterHeight || 1.9;
    const fov = (this.camera.fov * Math.PI) / 180;
    const dist = Math.max(1.2, (h / 0.5) / (2 * Math.tan(fov / 2)));
    const targetY = h * 0.5;
    this.camera.position.set(0, targetY + 0.25, dist);
    this.camera.lookAt(0, targetY, 0);
  }

  // ---------- character ----------
  setCharacter(id, heightMetres) {
    this.disposeCharacter();
    const g = buildCharacter(id);
    const natural = g.userData.height || 1.9;
    g.userData.natural = natural;
    this.character = g;
    this.scene.add(g);
    // user height in metres => the character is about that tall
    this.characterHeight = heightMetres || natural;
    g.scale.multiplyScalar(this.characterHeight / natural);
    g.position.set(0, 0, 0);
    this._applyBaseScale();
    if (this.mode === 'camera') this.fitCamera();
  }

  setCustomCharacter(g, heightMetres) {
    this.disposeCharacter();
    const natural = g.userData.height || 1.9;
    g.userData.natural = natural;
    g.userData.id = 'custom';
    this.character = g;
    this.scene.add(g);
    this.characterHeight = heightMetres || natural;
    g.scale.multiplyScalar(this.characterHeight / natural);
    g.position.set(0, 0, 0);
    this._applyBaseScale();
    if (this.mode === 'camera') this.fitCamera();
  }

  disposeCharacter() {
    if (!this.character) return;
    this.scene.remove(this.character);
    this.character.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); }
    });
    this.character = null;
  }

  _applyBaseScale() {
    if (this.character) this.pose.base.scale = this.character.scale.x;
  }

  onCamEnd(done) {
    if (!done || this._camIdle) return;
    const stage = this;
    const started = performance.now();
    this._camIdle = setInterval(() => {
      if (stage.mode === 'camera') stage.fitCamera();
      if (performance.now() - started > 1500) { clearInterval(stage._camIdle); stage._camIdle = null; }
    }, 33);
  }

  setPose({ gesture, speed, face }) {
    if (gesture) this.pose.gesture = gesture;
    if (typeof speed === 'number') this.pose.speed = speed;
    if (typeof face === 'number') {
      // two different units: camera mode radian, AR mode degrees
      if (this.mode === 'ar') this.pose.base.face = THREE.MathUtils.degToRad(face);
      else this.pose.base.face = face;
    }
  }

  // transform in camera mode
  setTransform({ scale, x, y, z, rotation }) {
    if (this.mode === 'ar' || !this.character) return;
    if (typeof scale === 'number') this.character.scale.setScalar(scale);
    if (typeof x === 'number') this.character.position.x = x;
    if (typeof y === 'number') this.character.position.y = y;
    if (typeof z === 'number') this.character.position.z = z;
    if (typeof rotation === 'number') this.character.rotation.y = rotation;
  }

  getTransform() {
    if (!this.character) return null;
    const p = this.character.position;
    return { x: p.x, y: p.y, z: p.z, scale: this.character.scale.x, rotation: this.character.rotation.y };
  }

  setGroundVisible(v) { this.ground.visible = v; }

  setExposure(exposure) { this.renderer.toneMappingExposure = exposure; }

  // ---------- AR ----------
  async checkAR() {
    if (!navigator.xr) return false;
    try { this.arSupported = await navigator.xr.isSessionSupported('immersive-ar'); } catch { this.arSupported = false; }
    return this.arSupported;
  }

  async startAR() {
    if (!this.arSupported) await this.checkAR();
    if (!this.arSupported) throw new Error('AR not supported');
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'anchors', 'local-floor'],
      domOverlay: { root: document.getElementById('ar-overlay') },
    });
    this.xrSession = session;
    this.mode = 'ar';
    this.anchor = null;
    this.character && (this.character.visible = false);
    this.ground.visible = false;

    this.renderer.xr.setReferenceSpaceType('local');
    await this.renderer.xr.setSession(session);
    this.gl = this.renderer.getContext();
    // ARCore provides the camera image as a WebGL texture
    session.addEventListener('end', () => {
      this.mode = 'camera';
      this.xrSession = null;
      this.anchor = null;
      this.hitSource = null;
      if (!this.character) return;
      // bring the character back into camera mode at the origin
      this.character.visible = true;
      this.ground.visible = true;
      const s = this.character.scale.x;
      this.character.rotation.set(0, 0, 0);
      this.onARSessionEnd && this.onARSessionEnd();
      void s;
    });
    try { this.renderer.xr.setFramebufferScaleFactor(1); } catch { /* ignore */ }
    // render loop is controlled by renderer.setAnimationLoop while in AR
    this.renderer.setAnimationLoop((t, frame) => this._onXRFrame(t, frame));
  }

  async endAR() {
    if (this.xrSession) await this.xrSession.end();
  }

  _onXRFrame(t, frame) {
    if (!frame || !this.xrSession) return;
    try {
      const session = this.xrSession;
      const pose = frame.getViewerPose(frame.requestedReferenceSpace || this.renderer.xr.getReferenceSpace());
      const ref = pose ? frame.getPose(this.renderer.xr.getReferenceSpace(), this.renderer.xr.getReferenceSpace()) : null;
      void ref;
    } catch { /* ignore */ }
    try {
      const referenceSpace = this.renderer.xr.getReferenceSpace();
      const viewerPose = frame.getViewerPose(referenceSpace);
      if (!viewerPose) return;
      // reticle + hit test
      if (!this.hitSource) {
        this.hitSource = session.requestHitTestSource({ space: viewerPose.views[0] });
      }
      const hits = frame.getHitTestResults(this.hitSource);
      if (hits.length > 0) {
        const hitPose = hits[0].getPose(referenceSpace);
        this.planeFound = true;
        this._hitMatrix = hitPose.transform.matrix;
        this.onARHit && this.onARHit(true);
      } else {
        this.onARHit && this.onARHit(false);
      }
      if (this.anchor && this.character) {
        const apose = frame.getPose(this.anchor.anchorSpace, referenceSpace);
        if (apose) {
          const m = new THREE.Matrix4().fromArray(apose.transform.matrix);
          const pos = new THREE.Vector3().setFromMatrixPosition(m);
          // keep only the anchor position; rotation + scale come from user controls
          const s = (this.arScale || 1) * (this.characterHeight / (this.character.userData.natural || 1.9));
          this.character.scale.setScalar(s);
          this.character.position.copy(pos);
          this.character.position.y += (this.arLift || 0);
        }
      }
    } catch (e) { /* hit test can fail while the session starts */ }

    // tick animation
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    if (this.character) update(this.character, this.pose, dt);

    // clear + render the AR scene on top of the camera (alpha:true, clearColor 0 -> ARCore passthrough)
    this.renderer.clear();
    if (this.character) this.renderer.render(this.scene, this.camera);
    this._countFps(dt);
  }

  /** Place the character on the floor point that ARCore found. */
  placeAtHit() {
    if (this.xrSession && this._hitMatrix) {
      const m = new THREE.Matrix4().fromArray(this._hitMatrix);
      // a floor hit: use its position, keep our yaw controls
      const pos = new THREE.Vector3().setFromMatrixPosition(m);
      const session = this.xrSession;
      try {
        const ref = this.renderer.xr.getReferenceSpace();
        const viewerPos = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(
          session.renderState.baseLayer ? new THREE.Matrix4().elements : [],
        ));
        void viewerPos;
        // create an anchor at the hit pose so the object stays anchored to the floor
        session.requestHitTestSource && null;
        const anchorPose = new XRRigidTransform({ x: pos.x, y: pos.y, z: pos.z });
        if (session.createAnchor && ref) {
          if (!this.anchors) this.anchors = [];
          for (const a of this.anchors) { try { a.delete(); } catch { /* ignore */ } }
          this.anchors = [];
          session.createAnchor(anchorPose, ref).then((a) => {
            this.anchors.push(a);
            this.anchor = a;
            if (this.character) this.character.visible = true;
          }).catch(() => {
            // fallback: place without an anchor
            this.anchor = null;
            if (this.character) {
              this.character.position.copy(pos);
              const s = (this.arScale || 1) * (this.characterHeight / (this.character.userData.natural || 1.9));
              this.character.scale.setScalar(s);
            }
          });
        } else if (this.character) {
          this.character.position.copy(pos);
          this.character.visible = true;
        }
      } catch { /* ignore */ }
      return true;
    }
    // no session: camera mode uses origin
    return false;
  }

  setARControls({ scale, yawDeg, lift }) {
    if (typeof scale === 'number') this.arScale = scale;
    if (typeof yawDeg === 'number') this.pose.base.face = THREE.MathUtils.degToRad(yawDeg);
    if (typeof lift === 'number') this.arLift = lift;
    if (this.character) {
      const s = (this.arScale || 1) * (this.characterHeight / (this.character.userData.natural || 1.9));
      this.character.scale.setScalar(s);
    }
  }

  // ---------- camera mode loop ----------
  startLoop() {
    const tick = () => {
      this._raf = requestAnimationFrame(tick);
      if (this.mode === 'ar') return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this._last) / 1000);
      this._last = now;
      if (this.character) update(this.character, this.pose, dt);
      this.renderer.render(this.scene, this.camera);
      this._countFps(dt);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _countFps(dt) {
    this._fpsAcc += dt; this._fpsN++;
    if (this._fpsAcc >= 0.5) { this.fps = Math.round(this._fpsN / this._fpsAcc); this._fpsAcc = 0; this._fpsN = 0; }
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this.renderer.setAnimationLoop(null);
    if (this.xrSession) { this.xrSession.end().catch(() => {}); this.xrSession = null; }
  }
}

// ---------- camera-mode camera moves ----------
export function applyCameraMove(camera, move, progress, height) {
  const p = clamp(progress, 0, 1);
  const e = p * p * (3 - 2 * p);
  const h = height || 1.9;
  const dist = Math.max(1.2, (h / 0.5) / (2 * Math.tan((55 * Math.PI) / 360)));
  let x = 0, z = dist, y = h * 0.5 + 0.25, lookX = 0;
  if (move.lr) { x = -0.9 + e * 1.8; lookX = 0; }
  if (move.dolly === 1) z = dist - e * 1.3;
  if (move.dolly === -1) z = dist + e * 1.5;
  if (move.orbit) {
    const a = e * Math.PI * 1.0 - Math.PI * 0.5;
    x = Math.sin(a) * dist; z = Math.cos(a) * dist;
  }
  camera.position.x += (x - camera.position.x) * 0.2;
  camera.position.y += (y - camera.position.y) * 0.2;
  camera.position.z += (z - camera.position.z) * 0.2;
  camera.lookAt(lookX, h * 0.5, 0);
}
