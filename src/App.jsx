import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Stage, applyCameraMove } from './arEngine.js';
import { CHARACTERS } from './characters.js';
import { GESTURES, createPose, gestureFromText, cameraMoveFromText } from './animate.js';
import { listCharacters, saveCharacter, deleteCharacter, listTakes, saveTake, deleteTake, downloadBlob, fileToSquarePng, uid } from './studio.js';
import { samplePeople, selectPeople, drawBehindPerson } from './people.js';
import { renderLibraryThumbs } from './thumbs.js';

const ICON = {
  x: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>,
  grid: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>,
  spark: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zm7 12l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z"/></svg>,
  image: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 4 3 3-2 4 3"/></svg>,
  video: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10l5-3v10l-5-3z"/></svg>,
  gallery: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6.5" y="6.5" width="14" height="14" rx="3"/><path d="M17.5 3.5H6.5a3 3 0 00-3 3v11"/></svg>,
  plus: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>,
  trash: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>,
  download: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>,
  share: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></svg>,
  ar: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V5a1 1 0 011-1h3M20 8V5a1 1 0 00-1-1h-3M4 16v3a1 1 0 001 1h3M20 16v3a1 1 0 01-1 1h-3"/><path d="M12 8l5 3v4l-5 3-5-3v-4z"/><path d="M12 8v5m0 0l5-2m-5 2l-5-2"/></svg>,
  flip: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 0113.7-5.7L20 8M20 4v4h-4M20 12a8 8 0 01-13.7 5.7L4 16M4 20v-4h4"/></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>,
  back: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7"/></svg>,
};

const DEFAULT_PROMPT = 'Wave hello and look happy';
const STORE = {
  get(key, fallback) { try { const v = localStorage.getItem('ac_' + key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('ac_' + key, JSON.stringify(value)); } catch { /* ignore */ } },
};

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const cameraMoveRef = useRef({ lr: false, dolly: 0, orbit: false });
  const gestureTimerRef = useRef(null);
  const oneShotRef = useRef(null);
  const peopleRef = useRef(null); // matte samples from the last recording
  const recorderRef = useRef(null);
  const recChunksRef = useRef([]);
  const recStartRef = useRef(0);
  const recTimerRef = useRef(null);
  const recDrawRef = useRef(null);
  const peoplePromiseRef = useRef(null);
  const promptRef = useRef('');
  const wantRecordRef = useRef(false);

  const [onboarded, setOnboarded] = useState(() => STORE.get('onboarded', false));
  const [sheet, setSheet] = useState(null); // 'characters' | 'prompt' | 'gallery' | 'create' | null
  const [charId, setCharId] = useState(() => STORE.get('char', 'fox'));
  const [customChars, setCustomChars] = useState([]);
  const [height, setHeight] = useState(() => STORE.get('height', 0)); // 0 = natural height
  const [gesture, setGesture] = useState('idle');
  const [speed, setSpeed] = useState(1);
  const [prompt, setPrompt] = useState(() => STORE.get('prompt', DEFAULT_PROMPT));
  const [filter, setFilter] = useState('none');
  const [facing, setFacing] = useState('environment');
  const [shiftY, setShiftY] = useState(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [camError, setCamError] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const [preview, setPreview] = useState(null); // {url, kind, blob, prompt}
  const [takes, setTakes] = useState([]);
  const [toast, setToast] = useState(null);
  const [arOn, setArOn] = useState(false);
  const [arSupported, setArSupported] = useState(false);
  const [arHit, setArHit] = useState(false);
  const [arColor, setArColor] = useState('none');
  const [phase, setPhase] = useState(null); // 'recording' | 'rendering' | 'people'
  const [rerenderKey, setRerenderKey] = useState(0);
  promptRef.current = prompt;

  const allChars = useMemo(() => {
    const built = CHARACTERS.map((c) => ({ id: c.id, name: c.name, builtin: true }));
    const custom = customChars.map((c) => ({ id: 'user:' + c.id, name: c.name, builtin: false, imgUrl: c.url, height: c.height }));
    return [...built, ...custom];
  }, [customChars]);

  const currentChar = allChars.find((c) => c.id === charId) || allChars[0];

  // ---------- helpers ----------
  const say = useCallback((msg, ms = 2200) => {
    setToast(msg);
    clearTimeout(say.t);
    say.t = setTimeout(() => setToast(null), ms);
  }, []);

  // ---------- custom characters (from image) ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const items = await listCharacters();
        if (!alive) return;
        setCustomChars(items.map((i) => ({ ...i, url: URL.createObjectURL(i.image) })));
      } catch { /* no IndexedDB: custom library stays empty */ }
    })();
    return () => { alive = false; };
  }, []);

  const onAddCharacter = useCallback(async (file) => {
    if (!file) return;
    try {
      setSheet(null);
      setToast({ text: 'Building 3D character\u2026', busy: true });
      const [{ buildCustomCharacter }, { buildCharacter }] = await Promise.all([
        import('./customCharacter.js'),
        import('./characters.js'),
      ]);
      const png = await fileToSquarePng(file, 512);
      const img = new Image();
      img.src = URL.createObjectURL(png);
      await img.decode();
      // choose a template: people for upright images, slime for wide/flat objects
      const aspect = img.naturalWidth / img.naturalHeight;
      const template = aspect > 0.2 && aspect < 5 ? 'slime' : 'humanoid';
      // build to validate, and measure height
      const test = buildCustomCharacter(img, { template });
      const g = buildCharacter('explorer');
      void g;
      test.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); } });
      const item = await saveCharacter(png, (file.name || 'My character').replace(/\.[^.]+$/, '').slice(0, 28), template === 'slime' ? 1.0 : 1.7);
      item.template = template;
      const url = URL.createObjectURL(png);
      setCustomChars((prev) => [{ ...item, url }, ...prev]);
      setCharId('user:' + item.id);
      setSheet('characters');
      setToast(null);
      say('Character added to your library');
    } catch (e) {
      setToast(null);
      say('Could not read that image');
    }
  }, [say]);

  const onDeleteCharacter = useCallback(async (c) => {
    if (!c || c.builtin) return;
    const id = c.id.replace('user:', '');
    await deleteCharacter(id);
    setCustomChars((prev) => prev.filter((x) => 'user:' + x.id !== c.id));
    if (charId === c.id) setCharId('fox');
  }, [charId]);

  // ---------- photo filters ----------
  const applyFilter = useCallback((ctx, w, h) => {
    if (filter === 'none') return;
    ctx.save();
    ctx.globalCompositeOperation = filter === 'warm' ? 'overlay' : 'soft-light';
    if (filter === 'warm') { ctx.fillStyle = 'rgba(255,150,70,0.18)'; ctx.fillRect(0, 0, w, h); }
    if (filter === 'cool') { ctx.fillStyle = 'rgba(80,170,255,0.22)'; ctx.fillRect(0, 0, w, h); }
    if (filter === 'mono') { ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = 'rgba(128,128,128,0.85)'; ctx.fillRect(0, 0, w, h); }
    if (filter === 'vivid') { ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = 'rgba(255,0,0,0.25)'; ctx.fillRect(0, 0, w, h); }
    ctx.restore();
  }, [filter]);

  // ---------- camera start (non-AR) ----------
  const startCamera = useCallback(async (facingMode) => {
    const video = videoRef.current;
    if (!video) return;
    const constraints = {
      audio: false,
      video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
    };
    try {
      if (video.srcObject) { for (const t of video.srcObject.getTracks()) t.stop(); }
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      video.srcObject = stream;
      video.muted = true; video.playsInline = true;
      await video.play().catch(() => {});
      setCamError(null);
      setCameraOn(true);
    } catch (e) {
      setCameraOn(false);
      setCamError(e && e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow it in the browser settings and reload.' : 'No camera found. You can still pick a video or photo as your stage.');
    }
  }, []);

  useEffect(() => {
    if (sheet === 'gallery' || sheet === 'characters' || arOn) return;
    if (!onboarded && !preview) return;
    startCamera(facing);
    return () => {
      const v = videoRef.current;
      if (v && v.srcObject) { for (const t of v.srcObject.getTracks()) t.stop(); v.srcObject = null; }
    };
  }, [facing, onboarded, sheet === 'gallery', sheet === 'characters', arOn, preview, startCamera]);

  // is AR available?
  useEffect(() => {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return;
    navigator.xr.isSessionSupported('immersive-ar').then((ok) => setArSupported(!!ok)).catch(() => {});
  }, []);

  // thumbnail generation for the character sheet
  useEffect(() => {
    if (sheet !== 'characters') return;
    let alive = true;
    (async () => {
      try {
        const thumbs = await renderLibraryThumbs(160);
        if (!alive) return;
        for (const [id, url] of Object.entries(thumbs)) {
          const el = document.querySelector(`[data-thumb="${id}"]`);
          if (el) { el.innerHTML = ''; const img = new Image(); img.src = url; img.alt = ''; el.appendChild(img); }
        }
      } catch { /* thumbs are optional */ }
    })();
    return () => { alive = false; };
  }, [sheet]);

  // gallery list
  useEffect(() => {
    if (sheet !== 'gallery') return;
    listTakes().then((items) => setTakes(items.map((t) => ({ ...t, url: URL.createObjectURL(t.blob) })))).catch(() => setTakes([]));
  }, [sheet]);

  // gesture follow: when the prompt changes, pick the matching gesture
  useEffect(() => {
    const g = gestureFromText(prompt);
    const move = cameraMoveFromText(prompt);
    cameraMoveRef.current = move;
    // if the prompt says something the gesture table knows, use it; otherwise keep the chosen one
    if (g !== 'idle' || /idle|stand|wait|look/i.test(prompt)) {
      setGesture(g);
    }
  }, [prompt]);

  // ---------- stage lifecycle ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const stage = new Stage(canvas);
    stageRef.current = stage;
    if (import.meta.env && import.meta.env.DEV) window.__acStage = stage;
    const resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const pr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * pr); canvas.height = Math.round(h * pr);
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      if (stage.mode === 'camera') stage.setSize(Math.round(w * pr), Math.round(h * pr));
    };
    resize();
    window.addEventListener('resize', resize);
    stage.startLoop();
    stage.checkAR().then(setArSupported).catch(() => {});
    stage.onARSessionEnd = () => { setArOn(false); };
    return () => {
      window.removeEventListener('resize', resize);
      stage.stop();
      stageRef.current = null;
    };
  }, []);

  // character changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const natural = customChars.find((c) => 'user:' + c.id === charId)?.height || CHARACTERS.find((c) => c.id === charId)?.height || 1.9;
    const h = height > 0 ? height : natural;
    if (currentChar && !currentChar.builtin) {
      // custom image character: async import
      import('./customCharacter.js').then(({ buildCustomCharacter }) => {
        const img = new Image();
        img.src = currentChar.imgUrl;
        img.onload = () => {
          const g = buildCustomCharacter(img, { template: customChars.find((c) => 'user:' + c.id === charId)?.template || 'humanoid' });
          stage.setCustomCharacter(g, h);
        };
      }).catch(() => {});
    } else {
      stage.setCharacter(charId, h);
      // re-apply the current look
      stage.setPose({ gesture, speed, face: facing === 'user' ? 0 : 0 });
    }
    STORE.set('char', charId);
    STORE.set('height', height);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charId, height, customChars.length, facing]);

  // pose changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.setPose({ gesture, speed });
    STORE.set('prompt', prompt);
  }, [gesture, speed, prompt]);

  // ---------- capture one frame to a canvas (photo) ----------
  const capturePhotoCanvas = useCallback(() => {
    const stage = stageRef.current;
    const video = videoRef.current;
    const vw = video?.videoWidth || 1280, vh = video?.videoHeight || 720;
    const W = 1280, H = Math.round(W * vh / vw);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const mirror = facing === 'user';
    // 1. live video, cover-fit
    if (video && video.readyState >= 2) {
      const scale = Math.max(W / vw, H / vh);
      const dw = vw * scale, dh = vh * scale;
      ctx.save();
      if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0a0c0f'; ctx.fillRect(0, 0, W, H);
    }
    // 2. character layer: render the stage at the photo's aspect and cover-fit it
    if (stage && stage.character) {
      const layer = stage.renderer.domElement;
      const prevW = layer.width, prevH = layer.height;
      const prevCamAspect = stage.camera.aspect;
      const prevSize = [stage.width, stage.height];
      stage.renderer.setSize(W, H, false);
      stage.camera.aspect = W / H;
      stage.camera.updateProjectionMatrix();
      stage.renderer.render(stage.scene, stage.camera);
      // the 3D layer now exactly matches the photo frame
      ctx.drawImage(layer, 0, 0, W, H);
      // restore the live view
      stage.renderer.setSize(prevW, prevH, false);
      stage.width = prevSize[0]; stage.height = prevSize[1];
      stage.camera.aspect = prevCamAspect;
      stage.camera.updateProjectionMatrix();
    }
    applyFilter(ctx, W, H);
    return c;
  }, [facing, applyFilter]);

  // ---------- photo + video in one: "Capture" ----------
  const onCapture = useCallback(async () => {
    if (recording) { stopRecording(); return; }
    if (preview) return;
    const stage = stageRef.current;
    if (!stage || !stage.character) return;
    if (stage.mode === 'ar') return; // AR uses its own shutter
    const video = videoRef.current;
    if (wantRecordRef.current || !video || !video.srcObject) {
      // no camera: a still photo with the character
      const c = capturePhotoCanvas();
      c.toBlob((blob) => { setPreview({ url: URL.createObjectURL(blob), kind: 'image', blob, prompt: promptRef.current }); }, 'image/jpeg', 0.92);
      return;
    }
    // record video: picture of the stage + animation for 6 seconds (or until tap)
    startRecording();
  }, [recording, preview, capturePhotoCanvas]);

  // ---------- recording ----------
  const pickMime = () => {
    const c = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    for (const m of c) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
    return '';
  };

  const startRecording = useCallback(async () => {
    const stage = stageRef.current;
    const video = videoRef.current;
    if (!stage || !video) return;
    const c = capturePhotoCanvas();
    c.width = 1280; c.height = 720;
    const out = c.getContext('2d');
    const mime = pickMime();
    let rec;
    try {
      rec = new MediaRecorder(c.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined);
    } catch (e) {
      say('Video recording is not supported in this browser. Saving a photo instead.');
      c.toBlob((blob) => setPreview({ url: URL.createObjectURL(blob), kind: 'image', blob, prompt: promptRef.current }), 'image/jpeg', 0.92);
      return;
    }
    recorderRef.current = rec;
    recChunksRef.current = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) recChunksRef.current.push(e.data); };
    rec.onstop = () => finalizeRecording(recChunksRef.current, mime);
    recStartRef.current = performance.now();
    peopleRef.current = null;

    // pick a gesture from the prompt, or a one-shot action
    const g = gestureFromText(promptRef.current);
    oneShotRef.current = g;
    setGesture(g);
    setRecording(true); setPhase('recording'); setRecSecs(0);
    rec.start(200);
    const recTimer = setInterval(() => {
      const secs = Math.floor((performance.now() - recStartRef.current) / 1000);
      setRecSecs(secs);
      if (secs >= 10) stopRecording();
    }, 100);
    recTimerRef.current = recTimer;

    // per-frame compositor
    const draw = () => {
      if (!recorderRef.current) return;
      const W = c.width, H = c.height;
      const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
      const scale = Math.max(W / vw, H / vh);
      const dw = vw * scale, dh = vh * scale;
      const mirror = facing === 'user';
      out.save();
      if (mirror) { out.translate(W, 0); out.scale(-1, 1); }
      out.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
      out.restore();
      // render the character layer at exactly the video frame's aspect
      const layer = stage.renderer.domElement;
      const liveW = layer.width, liveH = layer.height;
      const prevAspect = stage.camera.aspect;
      stage.renderer.setSize(W, H, false);
      stage.camera.aspect = W / H;
      stage.camera.updateProjectionMatrix();
      stage.renderer.render(stage.scene, stage.camera);
      out.drawImage(layer, 0, 0, W, H);
      stage.renderer.setSize(liveW, liveH, false);
      stage.camera.aspect = prevAspect;
      stage.camera.updateProjectionMatrix();
      applyFilter(out, W, H);
      // person stays in front of the character: repaint the person's pixels from the camera
      if (peopleRef.current && peopleRef.current.length) {
        const secs = (performance.now() - recStartRef.current) / 1000;
        drawBehindPerson(out, video, peopleRef.current, Math.min(1, secs / 10), W, H);
      }
      // camera move from the prompt
      const move = cameraMoveRef.current;
      if (move && (move.lr || move.dolly || move.orbit)) {
        const p = (performance.now() - recStartRef.current) / 6000;
        applyCameraMove(stage.camera, move, Math.min(1, p), stage.characterHeight || 1.9);
        if (stage.onCamEnd) stage.onCamEnd(p >= 1);
      }
      if (rec._sampleT) rec._sampleT(performance.now() - recStartRef.current);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    // keep the recorder fed even when the tab is busy (rAF throttled)
    recDrawRef.current = setInterval(() => { if (recorderRef.current) draw(); }, 33);
    // people matte sampling in the background: grab a few camera snapshots at
    // fixed times, find the person with MediaPipe, then the compositor repaints
    // the person's pixels on top of the character (character appears behind them).
    const sampleAt = [300, 1400, 2500, 3600, 4700, 5800, 7000, 8200];
    let captured = null;
    rec._sampleT = (elapsed) => {
      if (rec._peoplePromise || recDrawRef.current === null) return;
      if (elapsed < 900) return; // give the first second to the recorder
      recDrawRef.current = null; // mark as started
      if (captured) return;
      captured = [];
      const sw = 320, sh = Math.max(1, Math.round(320 * (video.videoHeight || 9) / (video.videoWidth || 16)));
      const snap = document.createElement('canvas'); snap.width = sw; snap.height = sh;
      const sg = snap.getContext('2d', { willReadFrequently: true });
      rec._peoplePromise = peoplePromiseRef.current = (async () => {
        // take snapshots spread over the next seconds without blocking the encoder
        const times = [0, 900, 1800, 2700, 3600, 4500, 5400, 6300];
        const t0 = performance.now();
        for (let i = 0; i < times.length; i++) {
          const wait = times[i] - (performance.now() - t0);
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
          const c = document.createElement('canvas'); c.width = sw; c.height = sh;
          c.getContext('2d').drawImage(video, 0, 0, sw, sh);
          captured.push(c);
        }
        if (captured.length < 2) return;
        try {
          const samples = await samplePeople(captured, captured.length);
          const good = selectPeople(samples);
          peopleRef.current = good ? good.map((g) => ({ ...g, t: g.t })) : null;
        } catch (e) { peopleRef.current = null; }
        rec._peopleDone = true;
      })().catch(() => { rec._peopleDone = true; peopleRef.current = null; });
      void snap; void sg;
    };
  }, [capturePhotoCanvas, facing, applyFilter, say]);

  const stopRecording = useCallback(() => {
    clearInterval(recTimerRef.current);
    clearInterval(recDrawRef.current);
    recDrawRef.current = null;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
    recorderRef.current = null;
    setRecording(false);
  }, []);

  const finalizeRecording = useCallback(async (chunks, mime) => {
    setPhase(null);
    setRecording(false);
    if (peoplePromiseRef.current) { try { await Promise.race([peoplePromiseRef.current, new Promise((r) => setTimeout(r, 2500))]); } catch { /* ignore */ } }
    const blob = new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] });
    if (!chunks.length) { // recorder produced nothing: fall back to a still
      const c = capturePhotoRef.current();
      c.toBlob((b) => setPreview({ url: URL.createObjectURL(b), kind: 'image', blob: b, prompt: promptRef.current }), 'image/jpeg', 0.93);
      return;
    }
    // When the prompt names a movement, the camera drifts. Keep the character centered.
    setPreview({ url: URL.createObjectURL(blob), kind: 'video', blob, prompt: promptRef.current, people: peopleRef.current });
    peopleRef.current = null;
    return blob;
  }, []);

  // after a recording: optional "person in front" pass happens in the gallery preview
  const onRerenderBehind = useCallback(() => {
    // (kept simple: the preview plays the raw composite; behind-person is a gallery action)
    say('Behind-person compositing runs in the gallery (it is applied automatically when a person was found).');
  }, [say]);

  // ---------- preview: save / retry ----------
  const onSaveTake = useCallback(async () => {
    if (!preview) return;
    const blob = preview.blob;
    const take = { kind: preview.kind, prompt: preview.prompt, character: currentChar.name, date: Date.now(), fileType: blob.type || (preview.kind === 'image' ? 'image/jpeg' : 'video/webm'), blob };
    await saveTake(blob, { kind: take.kind, prompt: take.prompt, character: take.character, date: take.date, fileType: take.fileType });
    setPreview(null);
    say('Saved to your gallery');
  }, [preview, currentChar, say]);

  const onDownload = useCallback(async () => {
    if (!preview) return;
    const ext = preview.kind === 'image' ? 'jpg' : (preview.blob.type.includes('mp4') ? 'mp4' : 'webm');
    downloadBlob(preview.blob, `aethercam-${Date.now()}.${ext}`);
  }, [preview]);

  const onShare = useCallback(async () => {
    if (!preview) return;
    const file = new File([preview.blob], preview.kind === 'image' ? 'aethercam.jpg' : 'aethercam.webm', { type: preview.blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'AetherCam' }); return; } catch { /* cancelled */ }
    }
    say('Sharing is not available here. Use Download.');
  }, [preview, say]);

  const onTakePhoto = useCallback(() => {
    const c = capturePhotoCanvas();
    c.toBlob((blob) => {
      if (!blob) return;
      setPreview({ url: URL.createObjectURL(blob), kind: 'image', blob, prompt: promptRef.current });
    }, 'image/jpeg', 0.93);
  }, [capturePhotoCanvas]);

  // ---------- gallery actions ----------
  const onGalleryDelete = useCallback(async (t) => {
    await deleteTake(t.id);
    URL.revokeObjectURL(t.url);
    setTakes((prev) => prev.filter((x) => x.id !== t.id));
  }, []);
  const onGalleryDownload = useCallback((t) => {
    const ext = t.kind === 'image' ? 'jpg' : (t.fileType || '').includes('mp4') ? 'mp4' : 'webm';
    downloadBlob(t.blob, `aethercam-${t.id}.${ext}`);
  }, []);

  // ---------- AR mode ----------
  const enterAR = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    try {
      setSheet(null);
      if (preview) setPreview(null);
      const v = videoRef.current;
      if (v && v.srcObject) { for (const t of v.srcObject.getTracks()) t.stop(); v.srcObject = null; }
      setCameraOn(false);
      stage.setARControls({ scale: 1, yawDeg: 0, lift: 0 });
      await stage.startAR();
      setArOn(true);
      setArHit(false);
      stage.onARHit = (found) => setArHit(found);
    } catch (e) {
      setArOn(false);
      startCamera(facing);
      say('AR could not start on this phone. Using the camera instead.');
    }
  }, [preview, facing, startCamera, say]);

  const exitAR = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    await stage.endAR();
    setArOn(false);
    startCamera(facing);
  }, [facing, startCamera]);

  const onARPlace = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const ok = stage.placeAtHit();
    if (!ok) say('Point the phone at the floor first');
  }, [say]);

  const onARShutter = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage || stage.mode !== 'ar') return;
    setArColor('photo');
    say('AR stills: use your phone screenshot, or switch to Camera mode for direct saves');
  }, [say]);

  // ---------- onboarding ----------
  const finishOnboarding = useCallback(() => {
    STORE.set('onboarded', true);
    setOnboarded(true);
  }, []);

  const totalHeight = currentChar?.builtin ? (height || 0) : (height || customChars.find((c) => 'user:' + c.id === charId)?.height || 1.7);
  const charLabel = currentChar?.name || 'Character';
  const camOn = cameraOn && !arOn;

  // keep the capture canvas tall enough
  const capturePhotoRef = useRef(capturePhotoCanvas);
  capturePhotoRef.current = capturePhotoCanvas;

  // ---------- render ----------
  return (
    <div className="app">
      {/* live camera */}
      <video ref={videoRef} className={'camera-video' + (facing === 'user' && !arOn ? ' mirror' : '')} playsInline muted autoPlay />
      {/* WebGL character layer */}
      <canvas ref={canvasRef} className="camera-canvas" style={{ transform: `translateY(${shiftY}px)`, zIndex: 1 }} />
      <div className="vignette" />

      {/* AR overlay: XR session renders inside this root (DOM overlay) */}
      <div id="ar-overlay" className="ar-overlay">
        {arOn && (
          <React.Fragment>
            <div className="ar-top">
              <button className="pill icon" onClick={exitAR} aria-label="Close AR">{ICON.x}</button>
              <span className="pill">AR <span style={{ color: 'var(--ok)' }}>●</span></span>
            </div>
            <div className="ar-bottom">
              {!arHit && <div className="ar-tip">Move the phone slowly to find the floor</div>}
              {arHit && (
                <div className="ar-controls">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <label>Size</label>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="pill" onClick={() => { const s = Math.max(0.3, (stageRef.current?.arScale || 1) - 0.25); stageRef.current.setARControls({ scale: s }); setRerenderKey((k) => k + 1); }}>−</button>
                      <button className="pill" onClick={() => { const s = Math.min(4, (stageRef.current?.arScale || 1) + 0.25); stageRef.current.setARControls({ scale: s }); setRerenderKey((k) => k + 1); }}>+</button>
                      <button className="pill" onClick={() => { stageRef.current.setARControls({ scale: 1 }); setRerenderKey((k) => k + 1); }}>Reset</button>
                    </div>
                  </div>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <label>Turn</label>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="pill" onClick={() => { stageRef.current.setARControls({ yawDeg: (stageRef.current.pose.base.face * 180 / Math.PI) - 45 }); setRerenderKey((k) => k + 1); }}>↺</button>
                      <button className="pill" onClick={() => { stageRef.current.setARControls({ yawDeg: (stageRef.current.pose.base.face * 180 / Math.PI) + 45 }); setRerenderKey((k) => k + 1); }}>↻</button>
                    </div>
                  </div>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <label>Lift</label>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="pill" onClick={() => { stageRef.current.setARControls({ lift: (stageRef.current.arLift || 0) - 0.1 }); setRerenderKey((k) => k + 1); }}>↓</button>
                      <button className="pill" onClick={() => { stageRef.current.setARControls({ lift: (stageRef.current.arLift || 0) + 0.1 }); setRerenderKey((k) => k + 1); }}>↑</button>
                    </div>
                  </div>
                </div>
              )}
              <div className="row" style={{ gap: 22 }}>
                <button className="pill icon" onClick={() => setSheet('characters')} aria-label="Characters">{ICON.grid}</button>
                <button className={'round-btn' + (arHit ? ' accent' : '')} onClick={onARPlace} aria-label="Place character" style={{ width: 64, height: 64 }}>{ICON.check}</button>
                <button className="pill icon" onClick={onARShutter} aria-label="AR photo">{ICON.image}</button>
              </div>
            </div>
          </React.Fragment>
        )}
      </div>

      {/* normal camera UI */}
      {!arOn && (
        <React.Fragment>
          <div className="topbar">
            <div className="row" style={{ gap: 8 }}>
              <button className="pill" onClick={() => setSheet('characters')}>
                {ICON.grid}<span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{charLabel}</span>
              </button>
              <button className={'pill' + (gesture !== 'idle' ? ' active' : '')} onClick={() => setSheet('prompt')}>
                {ICON.spark}<span>{GESTURES.find((g) => g.id === gesture)?.label || 'Idle'}</span>
              </button>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="pill icon" onClick={() => setSheet('create')} aria-label="Create from photo">{ICON.plus}</button>
              <button className="pill icon" onClick={() => setSheet('gallery')} aria-label="Gallery">{ICON.gallery}</button>
            </div>
          </div>

          {recording && (
            <div className="rec-dot"><i /> REC {String(Math.floor(recSecs / 60)).padStart(2, '0')}:{String(recSecs % 60).padStart(2, '0')}</div>
          )}

          {camError && !cameraOn && (
            <div className="hint" style={{ position: 'absolute', top: 'calc(var(--safe-top) + 64px)', left: '50%', transform: 'translateX(-50%)', zIndex: 11, maxWidth: '86%' }}>{camError}</div>
          )}
          {cameraOn && !recording && (
            <div style={{ position: 'absolute', zIndex: 11, bottom: 'calc(var(--safe-bottom) + 142px)', left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
              <div className="hint"><b>Tap the white button</b> to act out your prompt · hold your phone steady</div>
            </div>
          )}

          <div className="shutter-wrap">
            <div className="shutter-row">
              <div className="left">
                <button className="round-btn accent" onClick={() => setSheet('prompt')} aria-label="Direct action" title="Direct action">{ICON.spark}</button>
              </div>
              <button className={'shutter' + (recording ? ' stop' : '')} onClick={recording ? stopRecording : onCapture} aria-label={recording ? 'Stop recording' : 'Capture'} />
              <div className="right" style={{ gap: 8 }}>
                <button className="round-btn" onClick={onTakePhoto} aria-label="Photo" title="Take a still photo">{ICON.image}</button>
                {arSupported ? (
                  <button className="round-btn" onClick={enterAR} aria-label="AR mode" title="Place in your room with AR">{ICON.ar}</button>
                ) : (
                  <button className="round-btn" onClick={() => setFacing(f => f === 'user' ? 'environment' : 'user')} aria-label="Flip camera">{ICON.flip}</button>
                )}
              </div>
            </div>
          </div>

          {!cameraOn && !camError && onboarded && (
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(var(--safe-bottom) + 110px)', display: 'flex', justifyContent: 'center', zIndex: 12 }}>
              <button className="pill" onClick={() => startCamera(facing)}>Turn camera on</button>
            </div>
          )}
        </React.Fragment>
      )}

      {/* sheets */}
      {sheet === 'characters' && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h3>Character</h3><button type="button" className="x-btn" onClick={() => setSheet(null)}>{ICON.x}</button></div>
            <div className="grid">
              <button className="char-tile add" onClick={() => { setSheet(null); document.getElementById('ac-file').click(); }}>
                {ICON.plus}<span>From photo</span>
              </button>
              {allChars.map((c) => (
                <div key={c.id} role="button" tabIndex={0} className={'char-tile' + (c.id === charId ? ' sel' : '')} onClick={() => { setCharId(c.id); }} onKeyDown={(e) => { if (e.key === 'Enter') setCharId(c.id); }}>
                  <div data-thumb={c.id} style={{ width: '100%', height: '100%' }}>
                    {c.imgUrl && <img src={c.imgUrl} alt="" />}
                  </div>
                  <span>{c.name}</span>
                  {!c.builtin && (
                    <button className="del" onClick={(e) => { e.stopPropagation(); onDeleteCharacter(c); }} aria-label="Delete">{ICON.trash}</button>
                  )}
                </div>
              ))}
            </div>
            <div className="label">Height</div>
            <div className="row between">
              <input className="slider" type="range" min="0" max="4" step="0.05" value={height || totalHeight || 1.9} onChange={(e) => setHeight(parseFloat(e.target.value))} />
              <span style={{ minWidth: 56, textAlign: 'right', fontWeight: 700 }}>{(height || totalHeight || 1.9).toFixed(2)} m</span>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 4 }}>
              {[0.5, 1, 1.6].map((v) => <button key={v} className="chip ghost" onClick={() => setHeight(v)}>{v === 0.5 ? 'Miniature' : v === 1 ? 'Tabletop' : 'Life size'}</button>)}
              <button className="chip ghost" onClick={() => setHeight(0)}>Natural</button>
            </div>
            <div className="label">Quick actions</div>
            <div className="chips">
              {GESTURES.map((g) => (
                <button key={g.id} className={'chip' + (gesture === g.id ? ' sel' : '')} onClick={() => { setGesture(g.id); }}>{g.label}</button>
              ))}
            </div>
            <div className="small" style={{ marginTop: 10 }}>Everything stays on your phone. No account, no credits, no upload.</div>
          </div>
        </div>
      )}

      {sheet === 'prompt' && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h3>Direct the action</h3><button type="button" className="x-btn" onClick={() => setSheet(null)}>{ICON.x}</button></div>
            <textarea className="prompt" placeholder="Describe what happens next, e.g. “Wave hello and jump for joy”" value={prompt} onChange={(e) => { setPrompt(e.target.value); STORE.set('prompt', e.target.value); }} />
            <div className="chips">
              {['Wave hello', 'Jump for joy', 'Dance', 'Walk around', 'Cheer', 'Bow', 'Float', 'Spin around', 'Sleep'].map((p) => (
                <button key={p} className={'chip' + (prompt === p ? ' sel' : '')} onClick={() => setPrompt(p)}>{p}</button>
              ))}
            </div>
            <div className="label">Speed</div>
            <input className="slider" type="range" min="0.4" max="2" step="0.1" value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))} />
            <div className="label">Look</div>
            <div className="chips">
              {[['none', 'Natural'], ['warm', 'Warm'], ['cool', 'Cool'], ['mono', 'Mono'], ['vivid', 'Vivid']].map(([id, label]) => (
                <button key={id} className={'chip' + (filter === id ? ' sel' : '')} onClick={() => setFilter(id)}>{label}</button>
              ))}
            </div>
            <div className="small" style={{ margin: '12px 0' }}>Camera moves: try “pan from left to right”, “push in” or “orbit around it”.</div>
            <button className="btn primary" onClick={() => setSheet(null)}>{ICON.check} Set the scene</button>
          </div>
        </div>
      )}

      {sheet === 'create' && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h3>Create a character</h3><button type="button" className="x-btn" onClick={() => setSheet(null)}>{ICON.x}</button></div>
            <p className="small" style={{ marginTop: 0 }}>Pick a photo from your phone. AetherCam cuts it out with a transparent-matting filter and turns it into a 3D character: upright photos become figures with arms and a head, flat objects become a prop. Free, on-device, no cloud.</p>
            <button className="btn primary" style={{ marginTop: 12 }} onClick={() => document.getElementById('ac-file').click()}>{ICON.image} Choose a photo</button>
            <div className="label">How to get the best result</div>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>One subject in the centre, plain background.</li>
              <li>Fill about 80% of the frame.</li>
              <li>Photos of people, pets, toys or drawings all work.</li>
            </ul>
          </div>
        </div>
      )}

      {sheet === 'gallery' && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h3>Gallery</h3><button type="button" className="x-btn" onClick={() => setSheet(null)}>{ICON.x}</button></div>
            {takes.length === 0 && (
              <div className="empty">{ICON.gallery}<div><b>No takes yet.</b><br />Capture a photo or a short clip and it shows up here.</div></div>
            )}
            {takes.map((t) => (
              <div className="take" key={t.id}>
                {t.kind === 'image' ? (
                  <img className="take-media" src={t.url} alt="" />
                ) : (
                  <video className="take-media" src={t.url} controls playsInline loop muted autoPlay />
                )}
                <div className="take-info">
                  <p><b style={{ color: 'var(--text)' }}>{t.character}</b> · {new Date(t.date || t.createdAt).toLocaleDateString()} · {t.prompt}</p>
                  <div className="take-actions">
                    <button className="round-btn" style={{ width: 38, height: 38 }} onClick={() => onGalleryDownload(t)} aria-label="Download">{ICON.download}</button>
                    <button className="round-btn" style={{ width: 38, height: 38 }} onClick={() => onGalleryDelete(t)} aria-label="Delete">{ICON.trash}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* preview after capture */}
      {preview && (
        <div className="preview">
          <div className="media">
            {preview.kind === 'image' ? <img src={preview.url} alt="" /> : <video src={preview.url} controls playsInline autoPlay loop muted />}
          </div>
          <div className="bar">
            <button className="btn" onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}>Retake</button>
            <button className="btn" onClick={onDownload} aria-label="Download">{ICON.download}</button>
            <button className="btn" onClick={onShare} aria-label="Share">{ICON.share}</button>
            <button className="btn primary" onClick={onSaveTake}>{ICON.check} Save</button>
          </div>
        </div>
      )}

      {/* onboarding */}
      {!onboarded && !sheet && (
        <div className="onboard">
          <div className="logo">
            <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="5"><circle cx="32" cy="32" r="18" /><circle cx="32" cy="32" r="6" fill="currentColor" stroke="none" /><path d="M32 6v7M32 51v7M6 32h7M51 32h7" strokeLinecap="round" /></svg>
          </div>
          <h1>AetherCam</h1>
          <p>The camera for your imagination. Place a character in your world, say what happens next, and capture it as a photo or clip.</p>
          <div className="feats">
            <span>14 free characters</span><span>AR placement</span><span>Make your own</span><span>No account · No credits</span>
          </div>
          <button className="btn primary" onClick={finishOnboarding}>Start creating</button>
          <div className="small">Works on your phone. Nothing is uploaded.</div>
        </div>
      )}

      {toast && (
        <div className="toast">
          {toast.busy && <span className="spinner" />}
          {toast.text || toast}
        </div>
      )}

      {/* hidden file input for custom characters */}
      <input id="ac-file" type="file" accept="image/*" className="sr" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onAddCharacter(f); }} />
    </div>
  );
}
