// 包裝 3D 摺疊預覽：把展開圖的設計切成各面貼圖，依 package-core.js 的摺線樹摺成立體。
// 幾何（面、摺線、角度、順序）全部來自 buildDieline／foldTransforms，這裡只負責畫面與控制。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.171.0/build/three.module.js';
import {OrbitControls} from 'https://cdn.jsdelivr.net/npm/three@0.171.0/examples/jsm/controls/OrbitControls.js';
import {foldTransforms, foldSchedule, applyMat4, to3D} from './package-core.js?v=7931bd99c2';
import {toPx} from './vector-core.js?v=7931bd99c2';
import {withExportMode, download} from './vector-export.js?v=7931bd99c2';

const PAPER = {white: '#FFFFFF', kraft: '#C9A27A'};
const BASE_SECONDS = 5;

/** 把展開圖（含出血、不含刀模線）輸出成貼圖用的 dataURL。 */
function captureDesign(ed, d) {
  const o = ed.pkg.origin();
  const bleed = ed.doc.package.params.bleed ?? 0;
  const b = toPx(bleed, 'mm');
  const w = toPx(d.bounds.w, 'mm') + 2 * b, h = toPx(d.bounds.h, 'mm') + 2 * b;
  const multiplier = Math.min(4, 2048 / Math.max(w, h));
  const url = withExportMode(ed, {}, () => ed.canvas.toDataURL({format: 'png', left: o.x - b, top: o.y - b, width: w, height: h, multiplier}));
  return {url, bleed};
}

function faceGeometry(f, d, bleed) {
  const shape = new THREE.Shape(f.polygon.map(([x, y]) => new THREE.Vector2(x, -y)));
  const g = new THREE.ShapeGeometry(shape);
  const pos = g.attributes.position, uv = g.attributes.uv;
  const W = d.bounds.w + 2 * bleed, H = d.bounds.h + 2 * bleed;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + bleed) / W, 1 - (-pos.getY(i) + bleed) / H);
  }
  uv.needsUpdate = true;
  return g;
}

export function openFold3D(ed) {
  const d = ed.pkg.dieline();
  if (!d) return;
  if (!d.fold3d) {
    ed.openModal('3D 摺疊預覽', '<p>枕頭盒是曲面摺疊，目前只提供展開圖，尚不支援 3D 預覽。</p>');
    return;
  }
  const {url, bleed} = captureDesign(ed, d);
  ed.openModal('3D 摺疊預覽', `
    <div class="v-fold">
      <div class="v-fold-stage" id="vf-stage" aria-label="3D 摺疊預覽，可拖曳旋轉、滾輪縮放"></div>
      <div class="v-fold-bar">
        <button type="button" id="vf-play" class="primary">▶ 摺疊</button>
        <button type="button" id="vf-unfold">◀ 展開</button>
        <button type="button" id="vf-replay">↺ 重播</button>
        <input id="vf-t" type="range" min="0" max="1000" value="0" aria-label="摺疊進度">
        <output id="vf-pct">0%</output>
      </div>
      <div class="v-fold-bar">
        <label>速度 <select id="vf-speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>
        <label class="v-check"><input id="vf-step" type="checkbox"> 逐步（一次摺一個面）</label>
        <label>紙背 <select id="vf-paper"><option value="white">白色</option><option value="kraft">牛皮紙</option></select></label>
        <button type="button" id="vf-png">匯出 PNG</button>
        <button type="button" id="vf-webm" ${typeof MediaRecorder === 'undefined' ? 'disabled' : ''}>錄製 WebM</button>
      </div>
      <p class="note">拖曳旋轉、滾輪縮放、右鍵平移。設計出現在紙張正面；黏貼邊與插舌會摺到盒內。</p>
    </div>`);
  const modal = document.getElementById('modal');
  modal?.classList.add('v-fold-modal');
  const q = s => modal.querySelector(s);
  const stage = q('#vf-stage');

  // ---- 場景 ----
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F8F6F0');
  // 鏡頭帶著主光，任何角度看過去的面都夠亮；側面靠半球光保留立體感
  scene.add(new THREE.HemisphereLight('#ffffff', '#e4ddd6', 1.5));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  sun.position.set(0.4, 0.6, 1);
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 10000);
  camera.add(sun);
  scene.add(camera);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  const root = new THREE.Group();
  scene.add(root);
  const texture = new THREE.TextureLoader().load(url, () => render());
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const frontMat = new THREE.MeshStandardMaterial({map: texture, side: THREE.FrontSide, roughness: 0.85});
  const backMat = new THREE.MeshStandardMaterial({color: PAPER.white, side: THREE.BackSide, roughness: 0.95});
  const geos = [];
  const meshes = d.faces.map(f => {
    const g = faceGeometry(f, d, bleed);
    geos.push(g);
    const node = new THREE.Group();
    node.matrixAutoUpdate = false;
    node.add(new THREE.Mesh(g, frontMat), new THREE.Mesh(g, backMat));
    root.add(node);
    return {f, node};
  });

  // 鏡頭：以攤平的紙張大小決定距離
  const span = Math.max(d.bounds.w, d.bounds.h);
  camera.position.set(span * 0.35, -span * 0.55, span * 1.5);
  camera.near = span / 100;
  camera.far = span * 20;
  camera.updateProjectionMatrix();

  // ---- 狀態 ----
  let t = 0, dir = 0, target = null, raf = 0, last = 0, recorder = null;
  const mode = () => (q('#vf-step').checked ? 'step' : 'together');
  const speed = () => Number(q('#vf-speed').value) || 1;
  const box = new THREE.Box3();

  function pose() {
    const m = foldTransforms(d, t, {mode: mode()});
    box.makeEmpty();
    const v = new THREE.Vector3();
    for (const {f, node} of meshes) {
      node.matrix.fromArray(m[f.id]);
      node.matrixWorldNeedsUpdate = true;
      for (const p of f.polygon) box.expandByPoint(v.fromArray(applyMat4(m[f.id], to3D(p))));
    }
    // 讓目前的形狀永遠置中，方便旋轉查看
    const c = box.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -c.y, -c.z);
    q('#vf-t').value = String(Math.round(t * 1000));
    q('#vf-pct').textContent = `${Math.round(t * 100)}%`;
    q('#vf-play').textContent = dir > 0 ? '❚❚ 暫停' : '▶ 摺疊';
    q('#vf-unfold').textContent = dir < 0 ? '❚❚ 暫停' : '◀ 展開';
  }
  function render() { renderer.render(scene, camera); }
  function resize() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    render();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (dir) {
      t += dir * dt * speed() / BASE_SECONDS * (mode() === 'step' ? foldSchedule(d, 'step').steps / 3 : 1);
      const stop = target ?? (dir > 0 ? 1 : 0);
      if ((dir > 0 && t >= stop) || (dir < 0 && t <= stop)) {
        t = stop;
        dir = 0;
        target = null;
        if (recorder && t >= 1) recorder.stop();
      }
      pose();
    }
    controls.update();
    render();
  }

  /** 逐步模式下一次只摺到下一個階段的終點。 */
  function nextStop(direction) {
    if (mode() !== 'step') return null;
    const n = foldSchedule(d, 'step').steps;
    const k = direction > 0 ? Math.floor(t * n + 1e-6) + 1 : Math.ceil(t * n - 1e-6) - 1;
    return Math.max(0, Math.min(1, k / n));
  }
  function play(direction) {
    if (dir === direction) { dir = 0; target = null; pose(); return; }
    if (direction > 0 && t >= 1) t = 0;
    if (direction < 0 && t <= 0) t = 1;
    dir = direction;
    target = nextStop(direction);
    pose();
  }

  q('#vf-play').addEventListener('click', () => play(1));
  q('#vf-unfold').addEventListener('click', () => play(-1));
  q('#vf-replay').addEventListener('click', () => { t = 0; dir = 0; play(1); });
  q('#vf-t').addEventListener('input', e => { dir = 0; target = null; t = Number(e.target.value) / 1000; pose(); });
  q('#vf-step').addEventListener('change', () => { dir = 0; target = null; pose(); });
  q('#vf-paper').addEventListener('change', e => { backMat.color.set(PAPER[e.target.value] || PAPER.white); render(); });
  q('#vf-png').addEventListener('click', () => {
    render();
    download(`${(ed.doc.name || 'package').replace(/[\\/:*?"<>|]+/g, '_')}-3d.png`, renderer.domElement.toDataURL('image/png'), 'image/png');
    ed.toast('已匯出目前視角的 PNG。');
  });
  q('#vf-webm').addEventListener('click', () => {
    if (recorder) return;
    let stream;
    try { stream = renderer.domElement.captureStream(30); } catch { ed.toast('這個瀏覽器不支援錄製畫布。'); return; }
    const type = ['video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    const chunks = [];
    recorder = new MediaRecorder(stream, type ? {mimeType: type} : {});
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      recorder = null;
      q('#vf-webm').disabled = false;
      download(`${(ed.doc.name || 'package').replace(/[\\/:*?"<>|]+/g, '_')}-fold.webm`, new Blob(chunks, {type: 'video/webm'}), 'video/webm');
      ed.toast('摺疊動畫已錄成 WebM。');
    };
    q('#vf-webm').disabled = true;
    q('#vf-step').checked = false;
    recorder.start();
    t = 0;
    dir = 1;
    target = null;
    ed.toast('錄製中：從攤平摺到完成後會自動下載。');
  });

  function dispose() {
    cancelAnimationFrame(raf);
    ro.disconnect();
    if (recorder?.state === 'recording') recorder.stop();
    controls.dispose();
    geos.forEach(g => g.dispose());
    frontMat.dispose();
    backMat.dispose();
    texture.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
    modal?.classList.remove('v-fold-modal');
    modal?.removeEventListener('close', dispose);
  }
  modal?.addEventListener('close', dispose);

  pose();
  resize();
  raf = requestAnimationFrame(loop);
  // 開啟後自動摺一次
  setTimeout(() => { if (t === 0 && !dir) play(1); }, 400);
  return {dispose};
}
