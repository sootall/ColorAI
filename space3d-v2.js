import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.171.0/build/three.module.js';
import {OrbitControls} from 'https://cdn.jsdelivr.net/npm/three@0.171.0/examples/jsm/controls/OrbitControls.js';
import {TransformControls} from 'https://cdn.jsdelivr.net/npm/three@0.171.0/examples/jsm/controls/TransformControls.js';
import {GLTFLoader} from 'https://cdn.jsdelivr.net/npm/three@0.171.0/examples/jsm/loaders/GLTFLoader.js';
import {furnitureModels, furnitureCategories} from './furniture-manifest.js?v=7931bd99c2';
import {contrast} from './color.js?v=7931bd99c2';
import {
  CELL, STORAGE_KEY, KENNEY_SCALE, ROOM_LIMITS, WORKSPACE_LIMITS, PLAYER, ROLE_KEYS, ROLE_LABELS, OBJECT_ROLES,
  normalizeRoom, normalizeWorkspace, gridSize, cellKey, parseKey, cellCenter, worldToCell, rectCells, lineCells,
  applyBrush, applyFloorBrush, autoWalls, layoutRoom, resizeWorkspace, findFreeCell, occupiedCells,
  fitRect, photoFaceIndices, defaultPhotoSize, isHex, normalizeRoles, roleColors, applyPaletteToScene, defaultScene,
  cloneScene, newId, validateScene, serializeScene, snapshotOf, createHistory,
  MAX_LEVELS, SLAB, BEAM, levelCount, levelBase, levelMaps, setLevelMaps, levelClearHeight, addLevel, removeTopLevel,
  buildSolids, objectBox, structuralKind, cutsSolids, snapStructural, resolveObject, stepPlayer, spanBlocked, bodyHeight,
  stairsRamp, rampSample, isEmbedded, isTrapped, findStandSpot,
  COLUMN_SHAPES, COLUMN_DIAMETER, columnSize, makeColumn, wallPost,
} from './space3d-core.js?v=7931bd99c2';
import {buildColumn} from './space3d-columns.js?v=7931bd99c2';

const HISTORY_LIMIT = 50;
const SAVE_DELAY = 500;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const OBJECT_ROLE_LABELS = {primary: '主要家具', secondary: '次要家具', accent: '點綴'};
const FACE_LABELS = {front: '正面', back: '背面', both: '正反兩面', all: '全部六面'};
/** 工具列的筆刷：target＝作用在地板或方塊，mode＝加／刪，kind＝方塊種類。 */
const TOOLS = {
  floorAdd: {target: 'floor', mode: 'add', label: '加地板', color: '#E8A25C'},
  floorErase: {target: 'floor', mode: 'erase', label: '刪地板', color: '#7A4B2A'},
  wall: {target: 'block', mode: 'add', kind: 'wall', label: '加牆', color: '#F34D93'},
  column: {target: 'block', mode: 'add', kind: 'column', label: '加柱', color: '#F34D93'},
  beam: {target: 'block', mode: 'add', kind: 'beam', label: '加梁', color: '#F34D93'},
  erase: {target: 'block', mode: 'erase', label: '刪牆／柱／梁', color: '#9E294C'},
};
/** Kenney 模型的材質名稱 → 中文。 */
const MATERIAL_LABELS = {
  wood: '木頭', woodDark: '深色木頭', metal: '金屬', metalDark: '深色金屬', metalLight: '淺色金屬', metalMedium: '中灰金屬',
  glass: '玻璃', carpet: '布料', carpetWhite: '白色布料', carpetDarker: '深色布料', carpetBlue: '藍色布料',
  fur: '毛皮', plant: '植物', lamp: '燈罩／燈泡', _defaultMat: '主體', material: '主體',
};
const SCALE_RANGE = [0.1, 5];
const PREVIEW_SIZE = 144;
const FPS_SPEED = 1.6, FPS_CROUCH_SPEED = 0.8, FPS_TURN = 0.0042;
const DISPLAY_LABELS = {show: '顯示', ghost: '半透明', hide: '隱藏'};
const GHOST_OPACITY = 0.22;
const STRUCT_LABELS = {wall: '門／窗／牆片', floor: '地板片', stairs: '樓梯'};
/** 柱子造型的小剪影（36×56）。 */
const colSvg = body => `<svg viewBox="0 0 36 56" width="30" height="46" aria-hidden="true" fill="currentColor">${body}</svg>`;
const flutes = (x0, x1, y0, y1, n) => Array.from({length: n}, (_, i) => `<rect x="${x0 + (i + 0.5) * (x1 - x0) / n - 0.5}" y="${y0}" width="1" height="${y1 - y0}" fill="#fff" opacity=".55"/>`).join('');
const COLUMN_ICONS = {
  square: colSvg('<rect x="9" y="2" width="18" height="52"/>'),
  round: colSvg('<rect x="10" y="2" width="16" height="52" rx="2"/><rect x="13" y="2" width="3" height="52" fill="#fff" opacity=".35"/>'),
  octagon: colSvg('<rect x="9" y="2" width="18" height="52"/><rect x="14" y="2" width="1" height="52" fill="#fff" opacity=".6"/><rect x="21" y="2" width="1" height="52" fill="#fff" opacity=".6"/>'),
  tuscan: colSvg('<rect x="5" y="2" width="26" height="4"/><path d="M8 6h20l-3 4H11z"/><path d="M11.5 10h13l1.5 38h-16z"/><rect x="8" y="48" width="20" height="2.5" rx="1.2"/><rect x="5" y="50.5" width="26" height="3.5"/>'),
  doric: colSvg('<rect x="6" y="2" width="24" height="4"/><path d="M7 6h22l-5 5H12z"/><path d="M12 11h12l2.5 43h-17z"/>' + flutes(12, 24, 12, 54, 5)),
  ionic: colSvg('<rect x="7" y="2" width="22" height="2.5"/><rect x="8" y="4.5" width="20" height="4"/><circle cx="7" cy="8" r="4"/><circle cx="29" cy="8" r="4"/><circle cx="7" cy="8" r="1.6" fill="#fff" opacity=".6"/><circle cx="29" cy="8" r="1.6" fill="#fff" opacity=".6"/><path d="M12.5 12h11l1.5 34h-14z"/><path d="M10 46h16l2 4H8z"/><rect x="7" y="50" width="22" height="4" rx="1.5"/>' + flutes(12.5, 23.5, 13, 46, 4)),
  corinthian: colSvg('<path d="M4 2h28l-3 3H7z"/><path d="M9 5h18l-1 11H10z"/><path d="M8 16c2-4 4-5 5-9 1 4 3 5 5 9 2-4 4-5 5-9 1 4 3 5 5 9z" fill="#fff" opacity=".5"/><path d="M12.5 16h11l1.5 30h-14z"/><path d="M10 46h16l2 4H8z"/><rect x="7" y="50" width="22" height="4" rx="1.5"/>' + flutes(12.5, 23.5, 17, 46, 4)),
};
const COLUMN_NOTES = {
  square: '最常見的方形結構柱，適合現代空間與貼牆柱。',
  round: '光滑的圓柱，線條柔和，適合大廳、挑高空間。',
  octagon: '八角柱：介於方與圓之間，常見於東方建築與迴廊。',
  tuscan: '托斯卡尼式（古羅馬）：最樸素的古典柱式，柱身光滑，方形柱礎與圓盤柱頭。',
  doric: '多立克式（古希臘，如帕德嫩神廟）：沒有柱礎，柱身 20 道凹槽，柱頭是簡潔的圓盤加方形頂板，粗壯穩重。',
  ionic: '愛奧尼克式（古希臘，如雅典伊瑞克提翁神廟）：柱頭兩側有渦卷，柱身 24 道凹槽，柱礎有圓環線腳，比例較修長優雅。',
  corinthian: '科林斯式（古希臘，後由羅馬發揚）：鐘形柱頭包覆層層茛苕葉，四角有小渦卷，是最華麗的柱式。',
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const r2 = v => Math.round(v * 100) / 100;
const isField = el => ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName) || el?.isContentEditable;
const modelByName = new Map(furnitureModels.map(m => [m.name, m]));

/**
 * 掛載 3D 室內規劃。回傳 cleanup()，離開頁面時呼叫以釋放事件、observer、WebGL 與資源。
 * @param {HTMLElement} root
 * @param {{getPaletteSources:()=>Array<{id:string,name:string,colors:string[]}>, toast:Function, openModal:Function, closeModal:Function}} options
 */
export function mountSpace3D(root, {getPaletteSources = () => [], toast = () => {}, openModal, closeModal}) {
  const q = s => root.querySelector(s);
  const qa = s => [...root.querySelectorAll(s)];
  const host = q('#space3d-canvas');
  const abort = new AbortController();
  const on = (target, type, fn, opts = {}) => target.addEventListener(type, fn, {...opts, signal: abort.signal});
  let disposed = false;

  // ------------------------------------------------------------ 資料狀態
  let scene, assets = {};
  const history = createHistory(HISTORY_LIMIT);
  let tool = null, gizmoMode = 'translate', viewMode = 'persp', wallsSeeThrough = false;
  let selectedIds = [];   // 選取的物件（按住 Shift 點選可多選）
  let selectedId = null, lockRatio = true, saveTimer = 0, saveFailed = false, restored = false;
  let activeLevel = 0;   // 正在編輯的樓層（0 = 1F）

  (function restore() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch { /* 無法使用儲存 */ }
    if (raw) {
      try {
        const result = validateScene(JSON.parse(raw));
        scene = result.scene;
        assets = result.assets;
        restored = true;
        return;
      } catch (err) {
        try { localStorage.setItem(STORAGE_KEY + '-broken', raw); } catch { /* 忽略 */ }
        setTimeout(() => toast('上次的 3D 場景無法讀取（' + err.message + '），已建立新空間；原資料另存於 ' + STORAGE_KEY + '-broken。'), 0);
      }
    }
    scene = defaultScene({x: 6, z: 5, y: 3});
  })();
  history.reset(snapshotOf(scene));

  const findObj = id => scene.objects.find(o => o.id === id) || null;
  const selectedObj = () => (selectedId ? findObj(selectedId) : null);

  // ------------------------------------------------------------ Three.js 基本元件
  const world = new THREE.Scene();
  world.background = new THREE.Color('#E9E3EA');
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', '3D 室內規劃畫面');
  renderer.domElement.tabIndex = 0;

  const perspCam = new THREE.PerspectiveCamera(45, 1, 0.05, 500);
  const topCam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.05, 500);
  let camera = perspCam;

  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.maxPolarAngle = Math.PI / 2 - 0.02;

  const transform = new TransformControls(camera, renderer.domElement);
  transform.setSize(0.8);
  const gizmo = transform.getHelper();
  world.add(gizmo);
  // 移動／縮放把手外圈再加一個旋轉弧線（繞 Y 軸），不用切換模式就能直接旋轉
  const rotator = new TransformControls(camera, renderer.domElement);
  rotator.setMode('rotate');
  rotator.setSize(1.2);
  rotator.showX = false;
  rotator.showZ = false;
  const rotGizmo = rotator.getHelper();
  world.add(rotGizmo);
  // 兩組把手同時被點到時，以先按下的為準
  transform.addEventListener('mouseDown', () => { rotator.enabled = false; });
  transform.addEventListener('mouseUp', () => { rotator.enabled = true; });
  rotator.addEventListener('mouseDown', () => { transform.enabled = false; });
  rotator.addEventListener('mouseUp', () => { transform.enabled = true; });
  const gizmoBusy = () => transform.dragging || !!transform.axis || rotator.dragging || !!rotator.axis;

  const hemi = new THREE.HemisphereLight('#fff7fb', '#6a5a6e', 2.2);
  const keyLight = new THREE.DirectionalLight('#ffffff', 2.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0005;
  world.add(hemi, keyLight, keyLight.target);

  const roomGroup = new THREE.Group();
  const objectGroup = new THREE.Group();
  world.add(roomGroup, objectGroup);
  const selectionBox = new THREE.BoxHelper(undefined, '#F34D93');
  selectionBox.visible = false;
  world.add(selectionBox);
  // 多選時每個物件各一個外框
  const extraBoxes = [];
  function updateSelectionBoxes() {
    const list = selectedIds.map(id => views.get(id)).filter(v => v?.holder.visible !== false && v);
    list.forEach((view, i) => {
      let b = i ? extraBoxes[i - 1] : selectionBox;
      if (!b) { b = new THREE.BoxHelper(undefined, '#F34D93'); extraBoxes.push(b); world.add(b); }
      b.setFromObject(view.holder);
      b.visible = true;
    });
    if (!list.length) selectionBox.visible = false;
    extraBoxes.forEach((b, i) => { if (i + 1 >= list.length) b.visible = false; });
  }
  // 多選時的共用操作軸：放在各物件操作軸原點的中央
  const pivot = new THREE.Object3D();
  world.add(pivot);
  let groupStart = null;

  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // 每層各自一組材質，才能分別設定顯示／半透明／隱藏
  const levelMats = [];
  function matsOf(level) {
    if (!levelMats[level]) {
      const m = r => new THREE.MeshStandardMaterial({roughness: r});
      levelMats[level] = {wall: m(0.85), column: m(0.7), beam: m(0.7), slabTop: m(0.9), ceiling: m(0.95)};
      paintLevel(levelMats[level]);
    }
    return levelMats[level];
  }
  const floorMat = new THREE.MeshStandardMaterial({roughness: 0.9});
  const groundMat = new THREE.MeshStandardMaterial({color: '#DCD5DD', roughness: 1});
  const previewMat = new THREE.MeshBasicMaterial({color: '#F34D93', transparent: true, opacity: 0.45, depthWrite: false});
  const ghostMat = new THREE.MeshBasicMaterial({color: '#F34D93', transparent: true, opacity: 0.35, depthWrite: false});
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  let groundMesh = null, floorMesh = null, gridLines = null, previewMesh = null;
  let solids = [];              // buildSolids 的結果：畫面與碰撞共用
  const solidMeshes = [];       // InstancedMesh（userData: level, kind, keys）
  let builtRoomKey = '', solidsKey = '';
  const levelGroups = Array.from({length: MAX_LEVELS}, () => new THREE.Group());
  world.add(...levelGroups);

  const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ghostMat);
  ghost.visible = false;
  world.add(ghost);

  const H = () => scene.room.y;
  const displayOf = level => (level ? scene.levels[level - 1]?.display || 'show' : 'show');

  function disposeRoomView() {
    for (const child of [...roomGroup.children]) {
      roomGroup.remove(child);
      child.geometry?.dispose();
      if (child.isInstancedMesh) child.dispose();
      if (child.isLineSegments) child.material.dispose();
    }
    groundMesh = gridLines = previewMesh = null;
  }

  /** 依工作區域建立：工作區底板、1F 地板、格線與筆刷預覽；牆柱梁與樓板在 updateCells 依實體方塊重建。 */
  function buildRoomView() {
    disposeRoomView();
    const room = scene.room, {nx, nz} = gridSize(room), capacity = nx * nz;

    groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(room.x, room.z).rotateX(-Math.PI / 2), groundMat);
    groundMesh.position.y = -0.004;
    groundMesh.receiveShadow = true;
    roomGroup.add(groundMesh);

    if (floorMesh) { floorMesh.parent?.remove(floorMesh); floorMesh.geometry.dispose(); floorMesh.dispose(); }
    floorMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2), floorMat, capacity);
    floorMesh.receiveShadow = true;
    floorMesh.count = 0;
    levelGroups[0].add(floorMesh);

    const pts = [];
    for (let x = 0; x <= nx; x++) { const a = -room.x / 2 + x * CELL; pts.push(a, 0, -room.z / 2, a, 0, room.z / 2); }
    for (let z = 0; z <= nz; z++) { const a = -room.z / 2 + z * CELL; pts.push(-room.x / 2, 0, a, room.x / 2, 0, a); }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    gridLines = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({color: '#B9A5B5', transparent: true, opacity: 0.55}));
    roomGroup.add(gridLines);

    // 單位方塊，依筆刷種類縮放高度（牆＝層高、梁＝0.4m、地板＝薄片）
    previewMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL * 1.02, 1, CELL * 1.02).translate(0, 0.5, 0), previewMat, capacity);
    previewMesh.count = 0;
    previewMesh.renderOrder = 2;
    roomGroup.add(previewMesh);

    builtRoomKey = JSON.stringify(room);
    solidsKey = '';
    updateCells();
    updateSurfaces();
    updateTopCamera();
    placeLevelHelpers();
  }

  function updateLight() {
    const room = scene.room, span = Math.max(room.x, room.z), top = room.y * levelCount(scene);
    keyLight.position.set(span * 0.45, top + span * 0.9, span * 0.35);
    const sc = keyLight.shadow.camera;
    sc.left = sc.bottom = -span * 0.75;
    sc.right = sc.top = span * 0.75;
    sc.far = span * 4 + top + 20;
    sc.updateProjectionMatrix();
  }

  /** 格線、筆刷與拖放落點都在「正在編輯的樓層」地板高度。 */
  function placeLevelHelpers() {
    const base = levelBase(scene, activeLevel);
    groundPlane.constant = -base;
    if (gridLines) gridLines.position.y = base + 0.006;
    if (previewMesh) previewMesh.position.y = base;
  }

  const tmpMatrix = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3(), tmpQuat = new THREE.Quaternion(), tmpScale = new THREE.Vector3();
  /** 會挖空的建築元件與格局的指紋：沒變就不必重建實體方塊。 */
  function solidsSignature() {
    const holes = scene.objects.filter(o => cutsSolids(scene, o)).map(o => [o.id, o.level, o.position, o.rotation, o.size, o.structural]);
    return JSON.stringify([scene.room, scene.floor, scene.cells, scene.levels.map(l => [l.floor, l.cells]), holes]);
  }
  function syncSolids() {
    if (solidsSignature() !== solidsKey) updateCells();
    else applyLevelLooks();
  }

  /** 1F 地板＋所有樓層的牆、柱、梁、樓板（已挖空）重建成 InstancedMesh。 */
  function updateCells() {
    if (!floorMesh) return;
    solidsKey = solidsSignature();
    let fi = 0;
    for (const key of Object.keys(scene.floor)) {
      const c = parseKey(key);
      if (!c) continue;
      const p = cellCenter(scene.room, c.x, c.z);
      floorMesh.setMatrixAt(fi++, tmpMatrix.makeTranslation(p.x, 0.001, p.z));
    }
    floorMesh.count = fi;
    floorMesh.instanceMatrix.needsUpdate = true;
    floorMesh.boundingSphere = null;

    for (const m of solidMeshes) { m.parent?.remove(m); m.dispose(); }
    solidMeshes.length = 0;
    solids = buildSolids(scene);
    const buckets = new Map();
    for (const sd of solids) {
      const k = sd.level + '|' + sd.kind;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(sd);
    }
    for (const list of buckets.values()) {
      const {level, kind} = list[0], mats = matsOf(level);
      const material = kind === 'slab' ? [mats.wall, mats.wall, mats.slabTop, mats.ceiling, mats.wall, mats.wall] : mats[kind];
      const mesh = new THREE.InstancedMesh(unitBox, material, list.length);
      list.forEach((sd, i) => {
        tmpPos.set((sd.minX + sd.maxX) / 2, (sd.minY + sd.maxY) / 2, (sd.minZ + sd.maxZ) / 2);
        // 畫面上每塊稍微放大，避免相鄰方塊接縫與陰影透光（碰撞仍用精確尺寸）；樓板伸進牆裡 1cm
        const grow = kind === 'slab' ? 0.02 : 0.004;
        tmpScale.set(sd.maxX - sd.minX + grow, sd.maxY - sd.minY + 0.002, sd.maxZ - sd.minZ + grow);
        mesh.setMatrixAt(i, tmpMatrix.compose(tmpPos, tmpQuat.identity(), tmpScale));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      mesh.userData = {level, kind, keys: list.map(sd => sd.key)};
      levelGroups[level].add(mesh);
      solidMeshes.push(mesh);
    }
    updateLight();
    applyLevelLooks();
    updateReadout();
    renderLevelBar();
  }

  const setOpacity = (m, o) => {
    const t = o < 1;
    if (m.transparent === t && m.opacity === o) return;
    m.transparent = t;
    m.opacity = o;
    m.depthWrite = !t;
    m.needsUpdate = true;
  };
  /** 依各樓層的顯示設定（顯示／半透明／隱藏）與「牆面半透明」更新樓層外觀與該層物件。 */
  function applyLevelLooks() {
    const count = levelCount(scene);
    levelGroups.forEach((g, L) => {
      const display = displayOf(L);
      g.visible = L < count && display !== 'hide';
      if (L >= count) return;
      const mats = matsOf(L), o = display === 'ghost' ? GHOST_OPACITY : 1, w = Math.min(o, wallsSeeThrough ? 0.35 : 1);
      setOpacity(mats.wall, w);
      setOpacity(mats.column, w);
      setOpacity(mats.beam, w);
      setOpacity(mats.slabTop, o);
      setOpacity(mats.ceiling, o);
    });
    for (const m of solidMeshes) {
      m.castShadow = !wallsSeeThrough && displayOf(m.userData.level) === 'show';
    }
    for (const obj of scene.objects) { const v = views.get(obj.id); if (v) applyObjectLook(v, obj); }
  }

  function paintLevel(mats) {
    const wall = new THREE.Color(scene.surfaces.wall);
    mats.wall.color.copy(wall);
    mats.column.color.copy(wall).multiplyScalar(0.9);
    mats.beam.color.copy(wall).multiplyScalar(0.86);
    mats.slabTop.color.set(scene.surfaces.floor);
    mats.ceiling.color.copy(wall).lerp(new THREE.Color('#ffffff'), 0.35);
    // 天花板朝下只受到半球光的地面色，補一點自發光才不會顯得太暗
    mats.ceiling.emissive.copy(mats.ceiling.color).multiplyScalar(0.45);
  }
  function updateSurfaces() {
    levelMats.forEach(m => m && paintLevel(m));
    floorMat.color.set(scene.surfaces.floor);
  }

  function setWallsSeeThrough(value) {
    wallsSeeThrough = value;
    applyLevelLooks();
    q('#s3-walls').textContent = value ? '牆面：半透明' : '牆面：實心';
    q('#s3-walls').setAttribute('aria-pressed', String(value));
  }

  /** 顯示筆刷預覽：地板為薄片、牆柱為整層高、梁在天花板下方。 */
  function showPreview(keys, t) {
    if (!previewMesh || !t) return;
    previewMat.color.set(t.color);
    const room = scene.room, clear = levelClearHeight(scene, activeLevel), maps = levelMaps(scene, activeLevel);
    const [y0, h] = t.target === 'floor' ? [0, 0.05] : t.kind === 'beam' ? [clear - BEAM, BEAM + 0.02] : [0, room.y + 0.02];
    let i = 0;
    for (const key of keys) {
      const c = parseKey(key);
      if (!c) continue;
      if (t.mode === 'erase' && (t.target === 'floor' ? !maps.floor[key] : !maps.cells[key])) continue;
      const p = cellCenter(room, c.x, c.z);
      tmpMatrix.compose(tmpPos.set(p.x, y0, p.z), tmpQuat.identity(), tmpScale.set(1, h, 1));
      previewMesh.setMatrixAt(i++, tmpMatrix);
    }
    previewMesh.count = i;
    previewMesh.instanceMatrix.needsUpdate = true;
  }
  const clearPreview = () => { if (previewMesh) previewMesh.count = 0; };

  // ------------------------------------------------------------ 家具模型、照片貼圖
  const loader = new GLTFLoader();
  const templates = new Map();      // model name → {promise, value}
  const imageCache = new Map();     // asset id → Promise<HTMLImageElement>

  /** 載入並正規化模型：底部貼地、X/Z 置中、乘上 KENNEY_SCALE 成為公尺。 */
  function loadTemplate(name) {
    if (templates.has(name)) return templates.get(name).promise;
    const entry = {value: null, promise: null};
    entry.promise = new Promise((resolve, reject) => {
      const info = modelByName.get(name);
      if (!info) { reject(new Error('找不到模型 ' + name)); return; }
      loader.load(info.url, gltf => {
        const model = gltf.scene;
        model.scale.setScalar(KENNEY_SCALE);
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
        model.position.set(-center.x, -box.min.y, -center.z);
        const wrapper = new THREE.Group();
        wrapper.add(model);
        const weight = new Map(), original = {};
        model.traverse(n => {
          if (!n.isMesh) return;
          n.castShadow = n.receiveShadow = true;
          for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
            const key = m.name || 'material';
            weight.set(key, (weight.get(key) || 0) + (n.geometry.attributes.position?.count || 0));
            if (!(key in original)) original[key] = '#' + m.color.getHexString().toUpperCase();
          }
        });
        const names = [...weight.keys()];
        const mainMaterial = names.sort((a, b) => weight.get(b) - weight.get(a))[0] || null;
        entry.value = {wrapper, natural: [r2(size.x), r2(size.y), r2(size.z)].map(v => Math.max(0.02, v)), materialNames: Object.keys(original), original, mainMaterial};
        resolve(entry.value);
      }, undefined, () => reject(new Error('家具模型載入失敗：' + (info.label || name))));
    });
    entry.promise.catch(() => templates.delete(name));
    templates.set(name, entry);
    return entry.promise;
  }

  function loadImage(asset) {
    if (!imageCache.has(asset)) {
      imageCache.set(asset, new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('照片讀取失敗'));
        img.src = assets[asset];
      }));
    }
    return imageCache.get(asset);
  }

  /** 依面尺寸產生不變形的貼圖（cover 裁切或 contain 留邊）。 */
  function photoTexture(img, faceW, faceH, fit, background) {
    const long = 1024, ratio = faceW / faceH;
    const w = Math.max(8, Math.round(ratio >= 1 ? long : long * ratio));
    const h = Math.max(8, Math.round(ratio >= 1 ? long / ratio : long));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
    const f = fitRect(img.naturalWidth, img.naturalHeight, w, h, fit);
    ctx.drawImage(img, f.sx, f.sy, f.sw, f.sh, f.dx, f.dy, f.dw, f.dh);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  // ------------------------------------------------------------ 物件視圖（資料 → Three.js）
  const views = new Map();   // id → view

  function disposeView(view) {
    objectGroup.remove(view.holder);
    if (view.kind === 'furniture') {
      for (const list of view.materials.values()) list.forEach(m => m.dispose());
    } else {
      view.holder.traverse(n => {
        if (!n.isMesh) return;
        n.geometry.dispose();
        for (const m of Array.isArray(n.material) ? n.material : [n.material]) { m.map?.dispose(); m.dispose(); }
      });
    }
  }

  function createView(obj) {
    const holder = new THREE.Group();
    holder.userData.id = obj.id;
    const view = {kind: obj.type, holder, natural: [1, 1, 1], materials: new Map(), ready: false, photoKey: ''};
    objectGroup.add(holder);
    views.set(obj.id, view);
    if (obj.type === 'furniture') {
      const fill = tpl => {
        if (disposed || views.get(obj.id) !== view) return;
        const inner = tpl.wrapper.clone(true);
        inner.traverse(n => {
          if (!n.isMesh) return;
          const cloneMat = m => {
            const c = m.clone();
            const key = m.name || 'material';
            if (!view.materials.has(key)) view.materials.set(key, []);
            view.materials.get(key).push(c);
            return c;
          };
          n.material = Array.isArray(n.material) ? n.material.map(cloneMat) : cloneMat(n.material);
        });
        holder.add(inner);
        view.look = null;
        view.natural = tpl.natural;
        view.original = tpl.original;
        view.materialNames = tpl.materialNames;
        view.ready = true;
        const current = findObj(obj.id);
        if (current) syncView(current);
        if (selectedIds.includes(obj.id)) { attachGizmo(); renderInspector(); }
        // 第一人稱中放入的家具載入完成後才有形狀可以碰撞
        if (fps) fps.world = physicsWorld();
      };
      const entry = templates.get(obj.model);
      if (entry?.value) fill(entry.value);
      else loadTemplate(obj.model).then(fill, err => toast(err.message));
    } else if (obj.type === 'column') {
      view.mat = new THREE.MeshStandardMaterial({color: obj.color, roughness: 0.75});
      view.mesh = {material: view.mat};
      view.ready = true;
      buildColumnView(view, obj);
    } else if (obj.type === 'photo') {
      const mats = Array.from({length: 6}, () => new THREE.MeshStandardMaterial({color: obj.color, roughness: 0.6}));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mats);
      mesh.castShadow = mesh.receiveShadow = true;
      holder.add(mesh);
      view.mesh = mesh;
      view.ready = true;
    } else {
      const mat = new THREE.MeshStandardMaterial({color: obj.color, roughness: 0.6});
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.3, 6, 16).translate(0, 0.85, 0), mat);
      body.castShadow = true;
      // 臉上的小方塊＝面向（第一人稱的起始方向）
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.14), new THREE.MeshStandardMaterial({color: '#F34D93', roughness: 0.5}));
      nose.position.set(0, 1.5, -0.2);
      holder.add(body, nose);
      view.natural = [0.4, 1.7, 0.4];
      view.mesh = body;
      view.ready = true;
    }
    return view;
  }

  /** 柱子依造型、粗細與高度重建模型（換造型或改粗細時）。 */
  function buildColumnView(view, obj) {
    const key = [obj.column.shape, obj.column.diameter, obj.size[1]].join('|');
    if (view.colKey === key) return;
    view.colKey = key;
    for (const child of [...view.holder.children]) {
      view.holder.remove(child);
      child.traverse(n => n.isMesh && n.geometry.dispose());
    }
    view.holder.add(buildColumn(obj.column.shape, obj.column.diameter, obj.size[1], view.mat));
    view.natural = [...obj.size];
    view.look = null;
  }

  function applyColors(view, obj) {
    if (view.kind === 'furniture') {
      if (!view.ready) return;
      for (const [name, list] of view.materials) {
        const c = obj.colorMode === 'single' ? obj.color
          : obj.colorMode === 'multi' ? (obj.materials[name] || view.original[name])
            : view.original[name];
        list.forEach(m => m.color.set(c || '#cccccc'));
      }
    } else if (view.kind === 'photo') {
      view.mesh.material.forEach((m, i) => { if (!m.map || !photoFaceIndices(obj.photo.face).includes(i)) m.color.set(obj.color); });
    } else {
      view.mesh.material.color.set(obj.color);
    }
  }


  function updatePhotoTextures(view, obj) {
    const [w, h, d] = obj.size, p = obj.photo;
    const key = [p.asset, p.face, p.fit, w, h, d, obj.color].join('|');
    if (view.photoKey === key) return;
    view.photoKey = key;
    loadImage(p.asset).then(img => {
      if (disposed || views.get(obj.id) !== view || view.photoKey !== key) return;
      const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      const faces = photoFaceIndices(p.face);
      const cache = new Map();
      view.mesh.material.forEach((m, i) => {
        if (m.map) { m.map.dispose(); m.map = null; }
        if (faces.includes(i)) {
          const [fw, fh] = dims[i], ck = `${fw}x${fh}`;
          if (!cache.has(ck)) cache.set(ck, photoTexture(img, fw, fh, p.fit, obj.color));
          m.map = cache.get(ck);
          m.color.set('#ffffff');
        } else {
          m.color.set(obj.color);
        }
        m.needsUpdate = true;
      });
    }, err => toast(err.message));
  }

  /** 物件所在樓層為半透明時一起變淡、隱藏時一起隱藏。 */
  function applyObjectLook(view, obj) {
    const display = displayOf(obj.level || 0);
    view.holder.visible = display !== 'hide';
    const key = display + (view.ready ? '+' : '-');
    if (view.look === key) return;
    view.look = key;
    const faded = display === 'ghost';
    view.holder.traverse(n => {
      if (!n.isMesh) return;
      n.castShadow = !faded;
      for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
        const u = m.userData;
        if (u.baseOpacity === undefined) { u.baseOpacity = m.opacity; u.baseTransparent = m.transparent; u.baseDepthWrite = m.depthWrite; }
        m.opacity = faded ? Math.min(u.baseOpacity, GHOST_OPACITY) : u.baseOpacity;
        m.transparent = faded || u.baseTransparent;
        m.depthWrite = faded ? false : u.baseDepthWrite;
        m.needsUpdate = true;
      }
    });
  }

  /** 依資料更新單一物件的變形、顏色與貼圖（Y 為離該層地板的高度）。 */
  function syncView(obj) {
    const view = views.get(obj.id) || createView(obj);
    if (obj.type === 'column') buildColumnView(view, obj);
    view.holder.position.set(obj.position[0], levelBase(scene, obj.level || 0) + obj.position[1], obj.position[2]);
    view.holder.rotation.set(0, obj.rotation * Math.PI / 180, 0);
    if (view.ready) {
      view.holder.scale.set(obj.size[0] / view.natural[0], obj.size[1] / view.natural[1], obj.size[2] / view.natural[2]);
    }
    applyColors(view, obj);
    applyObjectLook(view, obj);
    if (obj.type === 'photo') updatePhotoTextures(view, obj);
  }

  /** 讓所有物件視圖與資料一致（新增、更新、移除）。 */
  function reconcile() {
    const ids = new Set(scene.objects.map(o => o.id));
    for (const [id, view] of views) if (!ids.has(id)) { disposeView(view); views.delete(id); }
    scene.objects.forEach(syncView);
    if (selectedIds.some(id => !ids.has(id))) { const keep = selectedIds.filter(id => ids.has(id)); select(null); keep.forEach(id => select(id, true)); }
    updateReadout();
  }

  // ------------------------------------------------------------ 存檔與 history
  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeScene(scene, assets)));
      if (saveFailed) toast('3D 場景已恢復自動存檔。');
      saveFailed = false;
      setStatus('已自動存檔 ' + new Date().toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit'}));
    } catch {
      if (!saveFailed) toast('3D 場景存檔失敗：瀏覽器儲存空間不足（照片可能過大）。可繼續編輯，建議匯出 JSON 備份。');
      saveFailed = true;
      setStatus('存檔失敗：空間不足');
    }
  }
  const scheduleSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, SAVE_DELAY); };
  const setStatus = t => { const el = q('#s3-status'); if (el) el.textContent = t; };

  function commit() {
    if (history.commit(snapshotOf(scene))) scheduleSave();
    updateHistoryButtons();
    syncSolids();
    if (fps) fps.world = physicsWorld();
  }

  /** 整個場景被替換後（復原、匯入、重設、改工作區域）重建畫面與面板。 */
  function refreshAll() {
    activeLevel = Math.min(activeLevel, levelCount(scene) - 1);
    if (JSON.stringify(scene.room) !== builtRoomKey) buildRoomView();
    else { updateCells(); updateSurfaces(); }
    placeLevelHelpers();
    reconcile();
    syncSpaceInputs();
    renderPalettePanel();
    renderBuildToggles();
    if (selectedIds.length) renderInspector();
    if (fps) fps.world = physicsWorld();
  }

  function loadSnapshot(snap) {
    const cam = scene.camera;
    scene = {...JSON.parse(snap), camera: cam};
    refreshAll();
    scheduleSave();
    updateHistoryButtons();
  }
  const undo = () => { const s = history.undo(); if (s) loadSnapshot(s); else toast('沒有可以復原的步驟'); };
  const redo = () => { const s = history.redo(); if (s) loadSnapshot(s); else toast('沒有可以重做的步驟'); };
  function updateHistoryButtons() {
    q('#s3-undo').disabled = !history.canUndo;
    q('#s3-redo').disabled = !history.canRedo;
  }

  // ------------------------------------------------------------ 相機與視角
  /** 地板中心（沒有地板時為原點），用來對準鏡頭與第一人稱的起始方向。 */
  function floorCentroid() {
    const keys = Object.keys(scene.floor);
    if (!keys.length) return {x: 0, z: 0};
    let sx = 0, sz = 0;
    for (const k of keys) { const c = parseKey(k), p = cellCenter(scene.room, c.x, c.z); sx += p.x; sz += p.z; }
    return {x: sx / keys.length, z: sz / keys.length};
  }
  function floorSpan() {
    const keys = Object.keys(scene.floor);
    if (!keys.length) return Math.max(scene.room.x, scene.room.z);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const k of keys) { const c = parseKey(k); minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x); minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z); }
    return Math.max(maxX - minX + 1, maxZ - minZ + 1) * CELL;
  }
  function fitCamera() {
    const span = floorSpan(), c = floorCentroid(), y = scene.room.y, base = levelBase(scene, activeLevel);
    const dist = span * 0.95 + y * 0.5 + 1.2;
    orbit.target.set(c.x, base, c.z);
    perspCam.position.set(c.x + dist * 0.5, base + dist * 1.15, c.z + dist * 0.72);
    orbit.update();
  }
  function updateTopCamera() {
    const rect = host.getBoundingClientRect(), aspect = Math.max(0.2, rect.width / Math.max(1, rect.height));
    const halfH = Math.max(scene.room.z * 0.55 + 0.3, (scene.room.x * 0.55 + 0.3) / aspect);
    topCam.left = -halfH * aspect;
    topCam.right = halfH * aspect;
    topCam.top = halfH;
    topCam.bottom = -halfH;
    topCam.updateProjectionMatrix();
  }

  function setView(mode) {
    if (mode === viewMode) return;
    if (viewMode === 'fps') exitFps();
    if (mode === 'fps') {
      if (!enterFps()) { updateViewButtons(); return; }
    } else if (mode === 'top') {
      updateTopCamera();
      topCam.position.set(orbit.target.x, 50, orbit.target.z + 0.001);
      topCam.zoom = 1;
      topCam.updateProjectionMatrix();
      camera = topCam;
      orbit.enableRotate = false;
    } else {
      camera = perspCam;
      orbit.enableRotate = true;
    }
    viewMode = mode;
    orbit.object = camera;
    transform.camera = camera;
    rotator.camera = camera;
    orbit.update();
    updateViewButtons();
    applyToolMode();
  }
  function updateViewButtons() {
    qa('[data-view]').forEach(b => {
      const active = b.dataset.view === viewMode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    q('#s3-fpspad').hidden = viewMode !== 'fps';
    root.querySelector('.space-stage').classList.toggle('is-fps', viewMode === 'fps');
  }

  function resize() {
    const r = host.getBoundingClientRect(), w = Math.max(160, r.width), h = Math.max(120, r.height);
    renderer.setSize(w, h, false);
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
    updateTopCamera();
  }

  // ------------------------------------------------------------ 第一人稱
  // 牆、柱、梁、樓板用方塊精確判斷；家具等物件沿垂直方向射線取樣實際模型，
  // 得到每個取樣點的「實心區段」（例：桌面 0.71–0.75m、門框橫楣 1.9–2.0m），樓梯每一階都踩得到。
  let fps = null;
  const physRay = new THREE.Raycaster();
  const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
  const tmpNormal = new THREE.Vector3(), tmpNM = new THREE.Matrix3(), rayOrigin = new THREE.Vector3();
  const RING = Array.from({length: 12}, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
  const circleHits = (x, z, r, b) => {
    const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
    return dx * dx + dz * dz < r * r;
  };

  /** 物件在 (x, z) 這條垂直線上的實心區段 [[底, 頂], …]，以模型面的法線判斷朝上／朝下。 */
  function columnAt(item, x, z) {
    const {box, view} = item;
    if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) return null;
    const tops = [], bottoms = [], span = box.maxY - box.minY + 0.1;
    const cast = (y, dir) => {
      physRay.set(rayOrigin.set(x, y, z), dir);
      physRay.far = span;
      for (const h of physRay.intersectObject(view.holder, true)) {
        if (!h.face) continue;
        tmpNormal.copy(h.face.normal).applyMatrix3(tmpNM.getNormalMatrix(h.object.matrixWorld));
        if (tmpNormal.y > 0.2) tops.push(h.point.y);
        else if (tmpNormal.y < -0.2) bottoms.push(h.point.y);
      }
    };
    cast(box.maxY + 0.05, DOWN);
    cast(box.minY - 0.05, UP);
    if (!tops.length) return null;
    return tops.map(u => {
      let d = box.minY;
      for (const b of bottoms) if (b < u - 0.005 && b > d) d = b;
      return [d, u];
    });
  }
  const samplePoints = (x, z, r) => [[x, z], ...RING.map(([c, s]) => [x + c * r, z + s * r])];

  /** 第一人稱用的世界：牆柱梁樓板方塊＋物件（人體比例尺不算，隱藏的樓層仍會擋）。 */
  function physicsWorld() {
    const items = [];
    for (const obj of scene.objects) {
      const view = views.get(obj.id);
      if (obj.type === 'figure' || !view?.ready) continue;
      view.holder.updateMatrixWorld(true);
      const it = {box: objectBox(scene, obj), view, stairs: obj.structural === 'stairs' || obj.structural === 'floor'};
      // 樓梯：外觀不變，碰撞當成斜坡，可以直接走上去
      if (obj.structural === 'stairs') it.ramp = rampOf(obj, it);
      items.push(it);
    }
    return {
      room: scene.room,
      solids,
      groundAt(x, z, r, maxY) {
        let best = null;
        for (const it of items) {
          if (it.box.minY > maxY || !circleHits(x, z, r, it.box)) continue;
          if (it.ramp) {
            const s = rampSample(it.ramp, x, z);
            if (s.dist < r && s.h <= maxY + 1e-3 && (!best || s.h > best.y)) best = {y: s.h, stairs: true};
            continue;
          }
          for (const [sx, sz] of samplePoints(x, z, r)) {
            for (const [, u] of columnAt(it, sx, sz) || []) {
              if (u <= maxY + 1e-3 && (!best || u > best.y)) best = {y: u, stairs: it.stairs};
            }
          }
        }
        return best;
      },
      blocked(x, z, r, y0, y1, stairY0) {
        for (const it of items) {
          const lower = it.stairs ? stairY0 : y0;
          if (it.box.minY >= y1 || it.box.maxY <= lower || !circleHits(x, z, r, it.box)) continue;
          if (it.ramp) {
            const s = rampSample(it.ramp, x, z);
            if (s.dist < r && s.h > stairY0 + 1e-3) return true;
            continue;
          }
          for (const [sx, sz] of samplePoints(x, z, r)) {
            for (const [d, u] of columnAt(it, sx, sz) || []) if (d < y1 - 1e-3 && u > lower + 1e-3) return true;
          }
        }
        return false;
      },
    };
  }

  /** 由模型實際形狀判斷樓梯往哪個方向爬（本地 X 或 Z 軸、正向或負向），建立斜坡。 */
  function rampOf(obj, it) {
    const top = (lx, lz) => {
      const t = obj.rotation * Math.PI / 180, [cx, , cz] = obj.position;
      const wx = cx + lx * Math.cos(t) + lz * Math.sin(t), wz = cz - lx * Math.sin(t) + lz * Math.cos(t);
      const col = columnAt(it, wx, wz);
      return col ? Math.max(...col.map(c => c[1])) : it.box.minY;
    };
    const ax = obj.size[0] * 0.35, az = obj.size[2] * 0.35;
    const dx = top(ax, 0) - top(-ax, 0), dz = top(0, az) - top(0, -az);
    let ramp;
    if (Math.max(Math.abs(dx), Math.abs(dz)) < 0.05) ramp = stairsRamp(scene, obj, obj.size[0] >= obj.size[2] ? 'x' : 'z', 1);
    else ramp = Math.abs(dx) >= Math.abs(dz) ? stairsRamp(scene, obj, 'x', Math.sign(dx)) : stairsRamp(scene, obj, 'z', Math.sign(dz));
    // 只有「一直線、實心」的樓梯才當成斜坡；轉角樓梯、鏤空樓梯等形狀改用實際的每一階（階高 55cm 內可直接走上去）
    const t = obj.rotation * Math.PI / 180, [cx, , cz] = obj.position;
    let empty = 0, total = 0, worst = 0;
    // 在樓梯範圍內取 9×9 個點，比對模型實際的頂面與斜坡高度
    for (let i = 1; i <= 9; i++) for (let j = 1; j <= 9; j++) {
      const px = (i / 10 - 0.5) * obj.size[0], pz = (j / 10 - 0.5) * obj.size[2];
      const wx = cx + px * Math.cos(t) + pz * Math.sin(t), wz = cz - px * Math.sin(t) + pz * Math.cos(t);
      const col = columnAt(it, wx, wz);
      total++;
      if (!col) { empty++; continue; }
      worst = Math.max(worst, Math.abs(Math.max(...col.map(c => c[1])) - rampSample(ramp, wx, wz).h));
    }
    return empty / total < 0.15 && worst <= Math.max(0.45, ramp.rise * 0.18) ? ramp : null;
  }

  const figureObj = () => scene.objects.find(o => o.type === 'figure') || null;
  function needFigureDialog() {
    openModal('請先放置人體比例尺', `<p>第一人稱視角的<b>起始位置就是人體比例尺所在的位置</b>（面向也相同），目前場景中還沒有人體比例尺。</p>
      <p>請先在左側「照片方塊／比例尺」按<b>放入人體比例尺</b>，把它移到想開始的位置後，再切換到第一人稱。人體比例尺只能放置一個。</p>
      <div class="row"><button id="s3-need-fig-place" class="primary">現在放入人體比例尺</button><button id="s3-need-fig-close">知道了</button></div>`);
    document.getElementById('s3-need-fig-place').onclick = () => { closeModal(); placeFigure(); };
    document.getElementById('s3-need-fig-close').onclick = () => closeModal();
  }

  function enterFps() {
    const fig = figureObj();
    if (!fig) { needFigureDialog(); return false; }
    if (tool) setTool(null);
    select(null);
    const world = physicsWorld(), level = fig.level || 0;
    // 起點＝人體比例尺；被擋住時往外找最近可站的位置
    const start = findStandSpot(world, fig.position[0], levelBase(scene, level) + fig.position[1], fig.position[2], 24);
    if (!start) { toast('人體比例尺所在的位置太擠，無法站立；請把它移到空曠處再試一次。'); return false; }
    if (document.activeElement && isField(document.activeElement)) document.activeElement.blur();
    fps = {
      x: start.x, y: start.y, z: start.z, vy: 0, grounded: true, crouch: false, eye: PLAYER.eye, stuck: 0,
      yaw: fig.rotation * Math.PI / 180, pitch: 0, keys: new Set(), jump: false, drag: null, world,
      saved: {pos: perspCam.position.clone(), target: orbit.target.clone(), fov: perspCam.fov},
    };
    camera = perspCam;
    perspCam.fov = 70;
    perspCam.near = 0.05;
    perspCam.updateProjectionMatrix();
    perspCam.rotation.order = 'YXZ';
    orbit.enabled = false;
    transform.detach();
    rotator.detach();
    figureVisible(false);
    placeFpsCamera();
    renderer.domElement.focus({preventScroll: true});
    toast('第一人稱：從人體比例尺的位置出發。WASD 移動、空白鍵跳躍、按住 Shift 蹲下、右鍵拖曳轉視角，Esc 離開。');
    return true;
  }
  function figureVisible(v) {
    const fig = figureObj(), view = fig && views.get(fig.id);
    if (view) view.holder.visible = v && displayOf(fig.level || 0) !== 'hide';
  }
  function exitFps() {
    if (!fps) return;
    const s = fps.saved;
    fps = null;
    figureVisible(true);
    setStatus('已離開第一人稱');
    perspCam.fov = s.fov;
    perspCam.updateProjectionMatrix();
    perspCam.rotation.order = 'XYZ';
    perspCam.position.copy(s.pos);
    orbit.target.copy(s.target);
    orbit.enabled = true;
    orbit.update();
  }
  function placeFpsCamera() {
    perspCam.position.set(fps.x, (fps.camY ?? fps.y) + fps.eye, fps.z);
    perspCam.rotation.set(fps.pitch, fps.yaw, 0, 'YXZ');
  }
  /**
   * 自動脫困：身體卡進東西裡，或往哪個方向都走不動超過半秒（例如跳進太小的洞），
   * 就移到附近最近可以站直的位置。
   */
  function unstick(dt, pushing) {
    const embedded = fps.grounded && isEmbedded(fps.world, fps);
    fps.stuck = embedded || pushing ? fps.stuck + dt : 0;
    if (fps.stuck < (embedded ? 0.25 : 0.5)) return;
    fps.stuck = 0;
    if (!embedded && !isTrapped(fps.world, fps)) return;
    const spot = findStandSpot(fps.world, fps.x, fps.y, fps.z, 40, true);
    if (!spot) return;
    Object.assign(fps, {x: spot.x, y: spot.y, z: spot.z, vy: 0, grounded: true, crouch: false});
    setStatus('卡住了，已移到附近可以站立的位置');
  }
  function updateFps(dt) {
    const k = fps.keys;
    let f = 0, s = 0;
    if (k.has('KeyW') || k.has('ArrowUp') || k.has('pad-f')) f += 1;
    if (k.has('KeyS') || k.has('ArrowDown') || k.has('pad-b')) f -= 1;
    if (k.has('KeyD') || k.has('ArrowRight') || k.has('pad-r')) s += 1;
    if (k.has('KeyA') || k.has('ArrowLeft') || k.has('pad-l')) s -= 1;
    const crouch = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('pad-c');
    let jump = fps.jump;
    fps.jump = false;
    // 每次最多走 1/60 秒，避免掉格時穿過薄的東西
    const steps = Math.max(1, Math.ceil(dt * 60)), h = dt / steps;
    let bumped = false;
    for (let i = 0; i < steps; i++) {
      let dx = 0, dz = 0;
      if (f || s) {
        const len = Math.hypot(f, s), speed = (fps.crouch ? FPS_CROUCH_SPEED : FPS_SPEED) * h / len;
        const sin = Math.sin(fps.yaw), cos = Math.cos(fps.yaw);
        // 前方 = (-sin, -cos)，右方 = (cos, -sin)
        dx = (-sin * f + cos * s) * speed;
        dz = (-cos * f - sin * s) * speed;
      }
      const next = stepPlayer(fps.world, fps, {dx, dz, jump, crouch}, h);
      jump = false;
      bumped ||= next.bumped;
      Object.assign(fps, {x: next.x, y: next.y, z: next.z, vy: next.vy, grounded: next.grounded, crouch: next.crouch, onStairs: next.onStairs});
    }
    unstick(dt, (f || s) && bumped);
    // 視線高度平滑變化（站 175cm／蹲 100cm）
    // 走樓梯時鏡頭高度平滑跟上，一階一階的高低差看起來像走斜坡
    if (fps.camY === undefined || !fps.grounded || Math.abs(fps.y - fps.camY) > 0.8) fps.camY = fps.y;
    else fps.camY += (fps.y - fps.camY) * Math.min(1, dt * 12);
    const target = fps.crouch ? PLAYER.crouchEye : PLAYER.eye;
    fps.eye += (target - fps.eye) * Math.min(1, dt * 12);
    if (bumped && !fps.bumpTimer) {
      fps.bumpTimer = 1;
      setStatus('前方被擋住了（牆、家具、太窄或太高的地方，矮於 50cm 的物件可以跳上去）');
      setTimeout(() => { if (fps) fps.bumpTimer = 0; }, 1200);
    }
    const lv = clamp(Math.floor((fps.y + 0.01) / H()), 0, levelCount(scene) - 1);
    if (lv !== fps.level) {
      fps.level = lv;
      setStatus(`第一人稱 · ${lv + 1}F`);
      // 放置物件、拖放落點跟著所在樓層
      if (lv !== activeLevel) setActiveLevel(lv);
    }
    placeFpsCamera();
  }

  // ------------------------------------------------------------ 指標工具
  const activeTool = () => (tool && viewMode !== 'fps' ? TOOLS[tool] : null);
  function applyToolMode() {
    const t = activeTool();
    const NONE = -1, top = viewMode === 'top';
    if (t) {
      orbit.mouseButtons = {LEFT: NONE, MIDDLE: THREE.MOUSE.PAN, RIGHT: top ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE};
      orbit.touches = {ONE: NONE, TWO: THREE.TOUCH.DOLLY_PAN};
    } else {
      orbit.mouseButtons = {LEFT: top ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: top ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE};
      orbit.touches = {ONE: top ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN};
    }
    renderer.domElement.style.cursor = viewMode === 'fps' ? 'default' : t ? 'crosshair' : 'grab';
    if (!t) clearPreview();
    qa('[data-tool]').forEach(b => {
      const active = b.dataset.tool === tool;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    const rot = top ? '右鍵拖曳平移' : '右鍵拖曳旋轉鏡頭';
    let hint;
    if (viewMode === 'fps') hint = '第一人稱：W A S D／方向鍵移動 · 空白鍵跳躍（50cm）· 按住 Shift 蹲下 · 右鍵拖曳轉視角 · 左鍵點物件選取（Shift＋點＝多選）· 左側家具可拖進畫面 · Esc 離開';
    else if (t) hint = `${activeLevel + 1}F ${t.label}：左鍵按住拖曳連續${t.mode === 'erase' ? '刪除' : '加入'} · Shift＋拖曳＝矩形範圍 · ${rot} · 中鍵平移 · 滾輪縮放 · 再按一次工具或 Esc 結束`;
    else hint = `${activeLevel + 1}F · 點一下物件可選取並微調（Shift＋點＝多選，共用一個操作軸）· ${rot}（左鍵拖曳也可）· 中鍵平移 · 滾輪縮放 · 左側工具列可加地板、牆與樓層`;
    q('#s3-hint').textContent = hint;
  }
  function setTool(next) {
    tool = next && TOOLS[next] && next !== tool ? next : null;
    if (tool) {
      if (viewMode === 'fps') setView('persp');
      select(null);
    }
    applyToolMode();
  }

  function setNDC(e) {
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  }
  function groundCellAt(e) {
    setNDC(e);
    const p = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
    return p ? worldToCell(scene.room, p.x, p.z) : null;
  }
  /** 第一人稱時視線先碰到的牆／柱／梁（看得到的樓層），回傳 {point, distance} 或 null。 */
  function wallHit() {
    const meshes = solidMeshes.filter(m => m.userData.kind !== 'slab' && levelGroups[m.userData.level].visible);
    return raycaster.intersectObjects(meshes, false)[0] || null;
  }
  /** 拖放落點：一般視角取地面；第一人稱時不會穿過眼前的牆，落在牆前面。 */
  function dropCellAt(e) {
    setNDC(e);
    const g = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
    if (!fps) return g ? worldToCell(scene.room, g.x, g.z) : null;
    const w = wallHit(), gd = g ? raycaster.ray.origin.distanceTo(g) : Infinity;
    const p = w && w.distance < gd ? w.point.clone().addScaledVector(raycaster.ray.direction, -0.4) : g;
    return p ? worldToCell(scene.room, p.x, p.z) : null;
  }
  function blockCellAt(e) {
    setNDC(e);
    const meshes = solidMeshes.filter(m => m.userData.level === activeLevel && m.userData.kind !== 'slab');
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (hit && hit.instanceId !== undefined) return parseKey(hit.object.userData.keys[hit.instanceId]);
    return null;
  }
  function objectAt(e) {
    setNDC(e);
    const hits = raycaster.intersectObjects(objectGroup.children, true);
    for (const h of hits) {
      let n = h.object;
      while (n && !n.userData.id) n = n.parent;
      if (n && n.visible) return n.userData.id;   // 隱藏樓層的物件點不到
    }
    return null;
  }
  const pickCell = (e, t) => (t.target === 'block' && t.mode === 'erase' ? (blockCellAt(e) || groundCellAt(e)) : groundCellAt(e));

  let stroke = null, down = null;
  const capture = e => { try { renderer.domElement.setPointerCapture(e.pointerId); } catch { /* 非實體指標 */ } };
  const pointers = new Set();

  function strokeKeys() {
    if (!stroke) return [];
    return stroke.rect ? (stroke.last ? rectCells(stroke.start, stroke.last) : []) : [...stroke.keys];
  }
  function extendStroke(e) {
    const cell = pickCell(e, stroke.tool);
    if (!cell) return;
    if (!stroke.start) stroke.start = cell;
    if (!stroke.rect) lineCells(stroke.last || cell, cell).forEach(k => stroke.keys.add(k));
    stroke.last = cell;
    showPreview(strokeKeys(), stroke.tool);
  }
  function finishStroke() {
    const keys = strokeKeys(), t = stroke.tool;
    stroke = null;
    clearPreview();
    if (!keys.length) return;
    if (t.kind === 'column') { addColumns(keys); return; }
    // 刪除工具也會刪掉落在這些格子上的柱子
    if (t.target === 'block' && t.mode === 'erase') {
      const hit = new Set(keys), before = scene.objects.length;
      scene.objects = scene.objects.filter(o => !(o.type === 'column' && (o.level || 0) === activeLevel && hit.has(cellKeyAt(o))));
      if (scene.objects.length !== before) { reconcile(); if (!applyBrushKeys(keys, t)) commit(); return; }
    }
    applyBrushKeys(keys, t);
  }
  const cellKeyAt = o => { const c = worldToCell(scene.room, o.position[0], o.position[2]); return c ? cellKey(c.x, c.z) : ''; };
  /** 每一格放一根柱子（已有柱子的格子略過），放好後選取最後一根，方便直接換造型。 */
  function addColumns(keys) {
    const taken = new Set(scene.objects.filter(o => o.type === 'column' && (o.level || 0) === activeLevel).map(cellKeyAt));
    let last = null;
    for (const k of keys) {
      if (taken.has(k) || scene.objects.length >= 400) continue;
      // 放在牆的格子上時，對齊牆的中心線（牆比格子薄）
      const c = parseKey(k), maps = levelMaps(scene, activeLevel);
      const p = maps.cells[k] === 'wall' ? wallPost(scene.room, maps.cells, maps.floor, c) : cellCenter(scene.room, c.x, c.z);
      const prev = scene.objects.findLast?.(o => o.type === 'column');
      const col = makeColumn({id: newId('c'), level: activeLevel, x: p.x, z: p.z, height: levelClearHeight(scene, activeLevel),
        shape: prev?.column.shape || 'square', diameter: prev?.column.diameter || 0.4, color: prev?.color || scene.surfaces.wall});
      fitObject(col);
      scene.objects.push(col);
      syncView(col);
      last = col;
    }
    if (!last) return;
    commit();
    updateReadout();
    toast('已放入柱子：點一下柱子可以換造型（含古希臘柱式）與調整粗細。');
  }
  /** 套用牆／梁筆刷或刪除筆刷到格局；有變更時回傳 true（並已 commit）。 */
  function applyBrushKeys(keys, t) {
    const maps = levelMaps(scene, activeLevel), before = JSON.stringify([maps.floor, maps.cells]);
    const next = t.target === 'floor'
      ? applyFloorBrush(maps.floor, maps.cells, keys, t.mode)
      : {floor: maps.floor, cells: applyBrush(maps.cells, keys, t.mode, t.kind)};
    if (JSON.stringify([next.floor, next.cells]) === before) return false;
    setLevelMaps(scene, activeLevel, next);
    updateCells();
    refitLevel(activeLevel);
    commit();
    return true;
  }

  on(renderer.domElement, 'pointerdown', e => {
    pointers.add(e.pointerId);
    if (fps) {
      // 第一人稱：右鍵（或觸控）拖曳轉視角；左鍵點一下選取物件（和一般視角一樣）
      if (e.button === 2 || e.pointerType !== 'mouse') {
        fps.drag = {x: e.clientX, y: e.clientY, id: e.pointerId};
        capture(e);
      }
      if (e.button === 0) down = {x: e.clientX, y: e.clientY};
      renderer.domElement.focus({preventScroll: true});
      return;
    }
    if (pointers.size > 1 && stroke) { stroke = null; clearPreview(); return; }
    if (e.button !== 0) return;
    const t = activeTool();
    if (t) {
      stroke = {tool: t, rect: e.shiftKey, keys: new Set(), start: null, last: null};
      capture(e);
      extendStroke(e);
      e.preventDefault();
      return;
    }
    down = {x: e.clientX, y: e.clientY};
  });
  on(renderer.domElement, 'pointermove', e => {
    if (fps) {
      if (fps.drag && fps.drag.id === e.pointerId) {
        fps.yaw -= (e.clientX - fps.drag.x) * FPS_TURN;
        fps.pitch = clamp(fps.pitch - (e.clientY - fps.drag.y) * FPS_TURN, -1.35, 1.35);
        fps.drag.x = e.clientX;
        fps.drag.y = e.clientY;
      }
      return;
    }
    if (stroke) { extendStroke(e); return; }
    const t = activeTool();
    if (t && e.pointerType === 'mouse') {
      const cell = pickCell(e, t);
      showPreview(cell ? [cellKey(cell.x, cell.z)] : [], t);
    }
  });
  const endPointer = e => {
    pointers.delete(e.pointerId);
    if (fps) {
      if (fps.drag?.id === e.pointerId) fps.drag = null;
      if (e.type === 'pointerup' && down && e.button === 0) {
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (moved <= 5 && !gizmoBusy()) select(objectAt(e), e.shiftKey);
      }
      down = null;
      return;
    }
    if (stroke) {
      if (e.type === 'pointerup') finishStroke();
      else { stroke = null; clearPreview(); }
      return;
    }
    if (e.type !== 'pointerup' || !down || e.button !== 0) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 5 || gizmoBusy()) return;
    select(objectAt(e), e.shiftKey);
  };
  on(renderer.domElement, 'pointerup', endPointer);
  on(renderer.domElement, 'pointercancel', endPointer);
  on(renderer.domElement, 'pointerleave', () => { if (!stroke) clearPreview(); });
  on(renderer.domElement, 'contextmenu', e => e.preventDefault());

  // 拖曳控制把手時停用鏡頭控制
  let transformStart = null;
  const onDragging = (ctl, e) => {
    orbit.enabled = !e.value && !fps;
    if (e.value) {
      transformStart = ctl.object ? ctl.object.scale.clone() : null;
      if (ctl.object === pivot) startGroup();
    } else if (ctl.object === pivot) {
      applyGroupTransform(true);
      commit();
      renderInspector();
    } else finishTransform();
  };
  for (const ctl of [transform, rotator]) {
    ctl.addEventListener('dragging-changed', e => onDragging(ctl, e));
    ctl.addEventListener('objectChange', () => onObjectChange(ctl));
  }
  const onObjectChange = ctl => {
    if (ctl.object === pivot) { applyGroupTransform(false); return; }
    const obj = selectedObj(), view = obj && views.get(obj.id);
    if (!view) return;
    const h = view.holder;
    if (gizmoMode === 'scale' && lockRatio && transformStart) {
      const ratios = [h.scale.x / transformStart.x, h.scale.y / transformStart.y, h.scale.z / transformStart.z];
      const k = ratios.reduce((best, r) => (Math.abs(r - 1) > Math.abs(best - 1) ? r : best), 1);
      h.scale.set(transformStart.x * k, transformStart.y * k, transformStart.z * k);
    }
    // 拖曳中：碰到牆或其他物件時推回原本那一側，不會穿牆或來回閃爍
    const prev = [...obj.position];
    readHolderInto(obj, view);
    fitObject(obj, true, null, prev);
    syncView(obj);
    if (cutsSolids(scene, obj)) updateCells();   // 拖曳門窗時，牆上的洞即時跟著移動
    updateInspectorValues();
  };
  /** 共用操作軸放在各物件操作軸原點（物件底面中心）外框的中央。 */
  function placePivot() {
    const pts = selectedObjs().map(o => views.get(o.id)?.holder.position).filter(Boolean);
    if (!pts.length) return;
    const box = new THREE.Box3().setFromPoints(pts);
    box.getCenter(pivot.position);
    pivot.rotation.set(0, 0, 0);
    pivot.scale.set(1, 1, 1);
    pivot.updateMatrixWorld();
  }
  function startGroup() {
    placePivot();
    groupStart = {
      pivot: pivot.position.clone(),
      items: selectedObjs().map(o => {
        const p = views.get(o.id).holder.position;
        return {id: o.id, w: p.clone(), rot: o.rotation, size: [...o.size], dia: o.column?.diameter};
      }),
    };
  }
  /** 依共用操作軸的移動／旋轉／縮放，換算每個選取物件的新位置、角度與大小。 */
  function applyGroupTransform(final) {
    const s = groupStart;
    if (!s) return;
    const d = pivot.position.clone().sub(s.pivot);
    const yaw = new THREE.Euler().setFromQuaternion(pivot.quaternion, 'YXZ').y;
    const sc = pivot.scale, k = gizmoMode === 'scale' ? [sc.x, sc.y, sc.z].reduce((b, r) => (Math.abs(r - 1) > Math.abs(b - 1) ? r : b), 1) : 1;
    const c = Math.cos(yaw), sn = Math.sin(yaw), ids = new Set(selectedIds);
    let carve = false;
    for (const it of s.items) {
      const obj = findObj(it.id);
      if (!obj) continue;
      const ox = it.w.x - s.pivot.x, oz = it.w.z - s.pivot.z, prev = [...obj.position];
      // three.js 繞 Y 旋轉：x' = x·cos + z·sin，z' = −x·sin + z·cos
      const rx = (ox * c + oz * sn) * k, rz = (-ox * sn + oz * c) * k;
      obj.position = [r2(s.pivot.x + d.x + rx), r2(Math.max(0, it.w.y + d.y - levelBase(scene, obj.level || 0))), r2(s.pivot.z + d.z + rz)];
      obj.rotation = ((Math.round(it.rot + THREE.MathUtils.radToDeg(yaw)) % 360) + 360) % 360;
      if (k !== 1) {
        if (obj.type === 'column') obj.column = {...obj.column, diameter: r2(clamp(it.dia * k, ...COLUMN_DIAMETER))};
        else if (obj.type !== 'figure') obj.size = it.size.map(v => clamp(r2(v * k), 0.05, 30));
      }
      // 一起移動的物件彼此不互推
      fitObject(obj, true, ids, prev);
      syncView(obj);
      carve ||= cutsSolids(scene, obj);
    }
    if (carve) updateCells();
    if (final) { groupStart = null; placePivot(); }
  }

  function readHolderInto(obj, view) {
    const h = view.holder;
    obj.position = [r2(h.position.x), r2(h.position.y - levelBase(scene, obj.level || 0)), r2(h.position.z)];
    const yaw = new THREE.Euler().setFromQuaternion(h.quaternion, 'YXZ').y;
    obj.rotation = Math.round(((THREE.MathUtils.radToDeg(yaw) % 360) + 360) % 360) % 360;
    if (view.ready) obj.size = [0, 1, 2].map(i => clamp(r2(h.scale.getComponent(i) * view.natural[i]), 0.05, 30));
  }
  function finishTransform() {
    const obj = selectedObj(), view = obj && views.get(obj.id);
    transformStart = null;
    if (!view) return;
    readHolderInto(obj, view);
    fitObject(obj);
    syncView(obj);
    updateInspectorValues();
    commit();
  }

  function attachGizmo() {
    let target;
    if (selectedIds.length > 1) {
      placePivot();
      target = pivot;
    } else {
      const view = selectedId && views.get(selectedId);
      if (!view) { transform.detach(); rotator.detach(); return; }
      target = view.holder;
    }
    transform.attach(target);
    // 移動、縮放模式時外圈多一個旋轉弧線；旋轉模式本身就是旋轉把手
    if (gizmoMode === 'rotate') rotator.detach();
    else rotator.attach(target);
    transform.setMode(gizmoMode);
    transform.showX = gizmoMode !== 'rotate';
    transform.showZ = gizmoMode !== 'rotate';
    transform.showY = true;
  }

  /** 選取物件；add 為 true（按住 Shift）時加入或移出目前的選取。 */
  function select(id, add = false) {
    const valid = id && findObj(id) ? id : null;
    if (add) {
      if (!valid) return;
      selectedIds = selectedIds.includes(valid) ? selectedIds.filter(x => x !== valid) : [...selectedIds, valid];
    } else selectedIds = valid ? [valid] : [];
    selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
    const any = selectedIds.length > 0;
    attachGizmo();
    q('#s3-sel-section').classList.toggle('has-selection', any);
    // 選取物件時右側只顯示物件資訊，工作區域、格局等暫時隱藏
    q('#s3-right').classList.toggle('is-object-mode', any);
    q('#s3-right-title').textContent = selectedIds.length > 1 ? `選取 ${selectedIds.length} 個物件` : any ? '選取物件' : '屬性';
    if (any) { q('#s3-sel-section').open = true; q('#s3-right .space-body').scrollTop = 0; }
    renderInspector();
  }
  const selectedObjs = () => selectedIds.map(findObj).filter(Boolean);

  // ------------------------------------------------------------ 材質部位預覽圖
  let previewRenderer = null;
  const previewCache = new Map();   // model|material → dataURL
  /** 以獨立的小 renderer 產生「該材質在模型上的位置」：該材質塗成桃紅色，其餘部分半透明淡灰。 */
  async function materialPreview(model, matName) {
    const key = model + '|' + matName;
    if (previewCache.has(key)) return previewCache.get(key);
    const tpl = await loadTemplate(model);
    if (disposed) return '';
    if (!previewRenderer) {
      previewRenderer = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
      previewRenderer.setPixelRatio(1);
      previewRenderer.setSize(PREVIEW_SIZE, PREVIEW_SIZE, false);
      previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    const stage = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(3, 5, 4);
    stage.add(new THREE.HemisphereLight('#ffffff', '#8a7d89', 1.8), sun);
    const hi = new THREE.MeshStandardMaterial({color: '#F34D93', emissive: '#F34D93', emissiveIntensity: 0.25, roughness: 0.55});
    const lo = new THREE.MeshStandardMaterial({color: '#D9D2D8', transparent: true, opacity: 0.32, depthWrite: false, roughness: 1});
    const inner = tpl.wrapper.clone(true);
    inner.traverse(n => {
      if (!n.isMesh) return;
      const pick = m => ((m.name || 'material') === matName ? hi : lo);
      n.material = Array.isArray(n.material) ? n.material.map(pick) : pick(n.material);
      n.renderOrder = 0;
    });
    stage.add(inner);
    const box = new THREE.Box3().setFromObject(inner);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
    const radius = Math.max(size.length() / 2, 0.05);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(15)) * 1.05;
    cam.position.copy(center).add(new THREE.Vector3(1, 0.75, 1.25).normalize().multiplyScalar(dist));
    cam.lookAt(center);
    previewRenderer.setClearColor(0x000000, 0);
    previewRenderer.render(stage, cam);
    const url = previewRenderer.domElement.toDataURL('image/png');
    hi.dispose();
    lo.dispose();
    previewCache.set(key, url);
    return url;
  }
  async function fillMaterialPreviews(obj) {
    for (const img of qa('[data-mat-preview]')) {
      if (disposed || selectedId !== obj.id) return;
      try {
        const url = await materialPreview(obj.model, img.dataset.matPreview);
        if (img.isConnected && url) { img.src = url; img.classList.add('is-ready'); }
      } catch { /* 預覽失敗時只顯示文字 */ }
    }
  }

  // ------------------------------------------------------------ 數值欄位的增減按鈕
  /** 把數字欄位包上較大的 ▲▼ 按鈕：按一下增減一格，按住會連續增減，放開才觸發 change（寫入復原紀錄）。 */
  function enhanceNumbers(scope) {
    if (!scope) return;
    scope.querySelectorAll('input[type=number]').forEach(input => {
      if (input.parentElement.classList.contains('s3-num')) return;
      const wrap = document.createElement('span');
      wrap.className = 's3-num';
      input.replaceWith(wrap);
      const steps = document.createElement('span');
      steps.className = 's3-steps';
      steps.innerHTML = '<button type="button" tabindex="-1" data-dir="1" aria-label="增加"></button><button type="button" tabindex="-1" data-dir="-1" aria-label="減少"></button>';
      wrap.append(input, steps);
      steps.querySelectorAll('button').forEach(btn => {
        let timer = 0, changed = false;
        const step = () => {
          if (input.value === '' || !Number.isFinite(Number(input.value))) input.value = input.min || 0;
          try { btn.dataset.dir === '1' ? input.stepUp() : input.stepDown(); } catch { return; }
          changed = true;
          input.dispatchEvent(new Event('input', {bubbles: true}));
        };
        const stop = () => {
          clearTimeout(timer);
          timer = 0;
          if (changed) { changed = false; input.dispatchEvent(new Event('change', {bubbles: true})); }
        };
        btn.addEventListener('pointerdown', e => {
          if (e.button !== 0) return;
          e.preventDefault();
          step();
          const repeat = delay => { timer = setTimeout(() => { step(); repeat(70); }, delay); };
          repeat(420);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => btn.addEventListener(t, stop));
        btn.addEventListener('click', e => { if (e.detail === 0) { step(); stop(); } });
      });
    });
  }

  // ------------------------------------------------------------ 物件操作
  /**
   * 讓物件符合規則：建築元件依設定自動吸附（門窗貼進牆裡、樓梯與地板片對齊格線），
   * 其餘物件推離牆、柱、梁，高度不超過該層天花板。
   */
  function fitObject(obj, snap = true, ignore = null, prev = null) {
    if (obj.structural && snap && scene.build.snap) Object.assign(obj, snapStructural(scene, obj, prev));
    // 柱子一律從地板頂到天花板，外框依造型與粗細計算
    if (obj.type === 'column') obj.size = columnSize(obj.column, levelClearHeight(scene, obj.level || 0));
    // 比天花板還高（例如加蓋樓層後）就等比例縮小到放得下
    const maxH = maxHeight(obj);
    if (obj.size[1] > maxH + 1e-6) {
      const k = maxH / obj.size[1];
      obj.size = obj.size.map((v, i) => (i === 1 ? maxH : Math.max(0.05, r2(v * k))));
    }
    const sc = ignore ? {...scene, objects: scene.objects.filter(o => o === obj || !ignore.has(o.id))} : scene;
    obj.position = resolveObject(sc, obj, solids, prev);
  }
  /** 格局改變後，把該層被新牆蓋到的物件推出來。 */
  function refitLevel(level) {
    for (const obj of scene.objects) {
      if ((obj.level || 0) !== level || cutsSolids(scene, obj)) continue;
      fitObject(obj, false);
      syncView(obj);
    }
  }
  /** 物件高度上限：挖空的建築元件可到整層高（樓梯接上樓），其他到天花板下。 */
  const maxHeight = obj => (cutsSolids(scene, obj) ? H() : levelClearHeight(scene, obj.level || 0));

  function screenCenterCell() {
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    // 第一人稱：放在面前約 1.5m 的地上（前面有牆時放在牆前）
    let p;
    if (fps) {
      const dir = new THREE.Vector3(-Math.sin(fps.yaw), 0, -Math.cos(fps.yaw));
      raycaster.set(new THREE.Vector3(fps.x, fps.y + 1, fps.z), dir);
      const w = wallHit(), dist = Math.max(0.6, Math.min(1.5, w ? w.distance - 0.4 : 1.5));
      p = new THREE.Vector3(fps.x + dir.x * dist, 0, fps.z + dir.z * dist);
    } else p = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
    const start = p ? worldToCell(scene.room, p.x, p.z) : null;
    const maps = levelMaps(scene, activeLevel), same = scene.objects.filter(o => (o.level || 0) === activeLevel);
    return findFreeCell(scene.room, maps.cells, start, occupiedCells(scene.room, same), maps.floor);
  }

  function addObject(obj, cell) {
    // 拖放到指定格時尊重落點（只避開牆）；點一下則找有地板、沒有其他物件的空地
    const c = cell ? findFreeCell(scene.room, levelMaps(scene, activeLevel).cells, cell) : screenCenterCell();
    const p = cellCenter(scene.room, c.x, c.z);
    obj.level = activeLevel;
    obj.position = [p.x, 0, p.z];
    if (!obj.baseSize) obj.baseSize = [...obj.size];
    fitObject(obj);
    scene.objects.push(obj);
    syncView(obj);
    commit();
    select(obj.id);
    return obj;
  }

  async function placeFurniture(name, cell) {
    const info = modelByName.get(name);
    if (!info) return;
    let tpl;
    try { tpl = await loadTemplate(name); } catch (err) { toast(err.message); return; }
    if (disposed) return;
    const rc = currentRoleColors();
    const kind = info.category === 'structure' ? structuralKind(name, info.label) : structuralKind(name, info.label) === 'stairs' ? 'stairs' : null;
    const obj = addObject({
      id: newId('f'), type: 'furniture', model: name, label: info.label, position: [0, 0, 0], rotation: 0,
      size: [...tpl.natural], colorMode: 'original', color: rc?.primary || '#F6C9DC', materials: {},
      mainMaterial: tpl.mainMaterial || undefined, role: 'primary', locked: false,
      ...(kind ? {structural: kind, cut: true} : {}),
    }, cell);
    const [w, h, d] = obj.size;
    let extra = '';
    if (kind === 'wall') extra = scene.build.snap ? '，已吸附到最近的牆' + (scene.build.cut ? '並挖空牆面' : '') : '';
    else if (kind === 'stairs' && obj.level < levelCount(scene) - 1) extra = `，高度已配合樓層調成 ${h.toFixed(2)} m，可走上 ${obj.level + 2}F`;
    toast(`已放入 ${info.label}（長 ${w.toFixed(2)} × 寬 ${d.toFixed(2)} × 高 ${h.toFixed(2)} m）${extra}`);
  }

  function placeFigure() {
    const existing = figureObj();
    if (existing) {
      if ((existing.level || 0) !== activeLevel) setActiveLevel(existing.level || 0);
      select(existing.id);
      toast('人體比例尺只能放置一個（它是第一人稱的起始位置），已選取現有的比例尺，可直接移動它。');
      return;
    }
    addObject({id: newId('h'), type: 'figure', label: '人體比例尺（第一人稱起點）', position: [0, 0, 0], rotation: 0, size: [0.4, 1.7, 0.4], colorMode: 'single', color: '#9C8E9A', materials: {}, role: 'secondary', locked: true});
    toast('已放入人體比例尺：第一人稱會從它的位置與面向（臉上小方塊的方向）出發。');
  }

  function deleteSelected() {
    const list = selectedObjs();
    if (!list.length) return;
    const ids = new Set(list.map(o => o.id));
    scene.objects = scene.objects.filter(o => !ids.has(o.id));
    select(null);
    reconcile();
    syncSolids();
    commit();
    toast(list.length > 1 ? `已刪除 ${list.length} 個物件` : '已刪除 ' + list[0].label);
  }

  function duplicateSelected() {
    const obj = selectedObj();
    if (!obj) return;
    if (obj.type === 'figure') { toast('人體比例尺只能放置一個。'); return; }
    const copy = {...cloneScene(obj), id: newId(obj.type[0])};
    copy.position = [copy.position[0] + CELL, copy.position[1], copy.position[2] + CELL];
    fitObject(copy);
    scene.objects.push(copy);
    syncView(copy);
    commit();
    select(copy.id);
  }

  // ------------------------------------------------------------ 樓層
  function setActiveLevel(level) {
    const L = clamp(level, 0, levelCount(scene) - 1);
    const dy = levelBase(scene, L) - levelBase(scene, activeLevel);
    activeLevel = L;
    placeLevelHelpers();
    // 鏡頭跟著上下移動到該層
    if (dy && !fps) {
      orbit.target.y += dy;
      perspCam.position.y += dy;
      orbit.update();
    }
    renderLevelBar();
    applyToolMode();
    updateReadout();
  }
  function onAddLevel() {
    let result;
    try { result = addLevel(scene); } catch (err) { toast(err.message); return; }
    if (fps) setView('persp');
    scene = {...result.scene, camera: scene.camera};
    refreshAll();
    refitLevel(result.level - 1);   // 下面那層多了天花板，太高的物件要縮小
    for (const o of scene.objects) if (o.structural === 'stairs' && (o.level || 0) === result.level - 1) { fitObject(o); syncView(o); }
    syncSolids();
    setActiveLevel(result.level);
    commit();
    toast(`已加蓋 ${result.level + 1}F：沿用 ${result.level}F 的地板範圍並在外側圍上牆，${result.level}F 也有了天花板。放入「建築元件」的樓梯即可走上樓。`);
  }
  function onRemoveLevel() {
    const count = levelCount(scene);
    if (count < 2) return;
    const n = scene.objects.filter(o => (o.level || 0) === count - 1).length;
    confirmDialog(`移除 ${count}F？`, `會移除 ${count}F 的地板、牆、柱、梁${n ? `與 ${n} 件物件` : ''}，${count - 1}F 的天花板也會一起拿掉（可按「復原」找回）。`, '移除', () => {
      if (fps) setView('persp');
      const {scene: next} = removeTopLevel(scene);
      scene = {...next, camera: scene.camera};
      if (selectedId && !findObj(selectedId)) select(null);
      refreshAll();
      commit();
    });
  }
  function setLevelDisplay(level, display) {
    const l = scene.levels[level - 1];
    if (!l || !DISPLAY_LABELS[display] || l.display === display) return;
    l.display = display;
    applyLevelLooks();
    if (fps) figureVisible(false);
    if (selectedId && (selectedObj()?.level || 0) === level && display === 'hide') select(null);
    renderLevelBar();
    commit();
  }
  function renderLevelBar() {
    const bar = q('#s3-levels');
    if (!bar || !scene) return;
    const count = levelCount(scene);
    bar.hidden = count < 2;
    q('[data-addlevel]')?.toggleAttribute('disabled', count >= MAX_LEVELS);
    let html = '<p class="s3-lv-title">樓層</p>';
    for (let L = count - 1; L >= 0; L--) {
      const on = L === activeLevel;
      html += `<div class="s3-lv-row${on ? ' is-active' : ''}">
        <button class="s3-lv-btn${on ? ' active' : ''}" data-level="${L}" aria-pressed="${on}" title="切換到 ${L + 1}F 編輯">${L + 1}F</button>
        ${L ? `<span class="s3-lv-modes" role="group" aria-label="${L + 1}F 的顯示方式">${Object.entries(DISPLAY_LABELS).map(([k, label]) => {
          const act = displayOf(L) === k;
          return `<button data-display="${L}:${k}" class="${act ? 'active' : ''}" aria-pressed="${act}" aria-label="${L + 1}F ${label}"><span class="s3-lv-full">${label}</span><span class="s3-lv-short" aria-hidden="true">${label[0]}</span></button>`;
        }).join('')}</span>` : '<span class="s3-lv-base">地面層（固定顯示）</span>'}
      </div>`;
    }
    html += `<button class="s3-lv-remove" data-remove-level title="移除最上層">移除 ${count}F</button>`;
    bar.innerHTML = html;
  }

  /** 建築元件的全域開關（右側面板與選取元件時的面板共用）。 */
  function renderBuildToggles() {
    qa('[data-build]').forEach(inp => { inp.checked = scene.build[inp.dataset.build] !== false; });
  }
  function setBuildOption(key, value) {
    if (scene.build[key] === value) return;
    scene.build = {...scene.build, [key]: value};
    syncSolids();
    for (const o of scene.objects) { fitObject(o); syncView(o); }
    syncSolids();
    renderBuildToggles();
    if (selectedIds.length) renderInspector();
    commit();
    toast(key === 'snap'
      ? (value ? '已開啟自動吸附：門、窗、牆片會對齊最近的牆，不會突出牆面。' : '已關閉自動吸附：建築元件可自由擺放。')
      : (value ? '已開啟挖空：門、窗、樓梯會依大小挖空牆體、梁柱與天花板。' : '已關閉挖空：牆體與天花板保持完整。'));
  }

  // ------------------------------------------------------------ 照片方塊
  function readAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error('無法讀取圖片'));
      fr.readAsDataURL(file);
    });
  }
  function imageFrom(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('不是可讀取的圖片'));
      img.src = src;
    });
  }
  /** 超過 2MB（或尺寸過大）時用 canvas 縮圖壓縮成 JPEG。 */
  async function preparePhoto(file) {
    let src = await readAsDataURL(file);
    const img = await imageFrom(src);
    const bytes = s => Math.ceil((s.length - s.indexOf(',') - 1) * 3 / 4);
    if (bytes(src) > MAX_PHOTO_BYTES || Math.max(img.naturalWidth, img.naturalHeight) > 2400) {
      let max = 1600, quality = 0.85;
      for (let i = 0; i < 8; i++) {
        const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.naturalWidth * s));
        cv.height = Math.max(1, Math.round(img.naturalHeight * s));
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        src = cv.toDataURL('image/jpeg', quality);
        if (bytes(src) <= MAX_PHOTO_BYTES) break;
        max *= 0.8;
        quality = Math.max(0.6, quality - 0.08);
      }
    }
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(src)) throw new Error('只支援 PNG、JPEG、WebP 圖片');
    return {src, aspect: img.naturalWidth / img.naturalHeight, width: img.naturalWidth, height: img.naturalHeight};
  }

  async function startPhotoFlow(file) {
    let photo;
    try { photo = await preparePhoto(file); } catch (err) { toast(err.message); return; }
    if (disposed) return;
    const s = defaultPhotoSize(photo.aspect);
    openModal('放入照片方塊', `<div class="s3-photo-dialog">
      <img src="${photo.src}" alt="照片預覽" class="s3-photo-preview">
      <p class="note">原圖 ${photo.width} × ${photo.height}px。寬高已依照片比例帶入，可再調整；照片不會被拉伸。</p>
      <div class="space-fields">
        <label>寬（m）<input id="s3-ph-w" type="number" min="0.05" max="20" step="0.05" value="${s.w}"></label>
        <label>高（m）<input id="s3-ph-h" type="number" min="0.05" max="6" step="0.05" value="${s.h}"></label>
        <label>厚（m）<input id="s3-ph-d" type="number" min="0.01" max="5" step="0.01" value="${s.d}"></label>
      </div>
      <label class="s3-check"><input id="s3-ph-lock" type="checkbox" checked> 寬高維持照片比例</label>
      <label>貼圖方式<select id="s3-ph-fit"><option value="cover">裁切填滿（cover）</option><option value="contain">完整顯示留邊（contain）</option></select></label>
      <div class="row"><button id="s3-ph-ok" class="primary">放入空間</button><button id="s3-ph-cancel">取消</button></div>
    </div>`);
    const $ = id => document.getElementById(id);
    enhanceNumbers(document.querySelector('.s3-photo-dialog'));
    const w = $('s3-ph-w'), h = $('s3-ph-h');
    w.oninput = () => { if ($('s3-ph-lock').checked) h.value = r2(Number(w.value) / photo.aspect) || h.value; };
    h.oninput = () => { if ($('s3-ph-lock').checked) w.value = r2(Number(h.value) * photo.aspect) || w.value; };
    $('s3-ph-cancel').onclick = () => closeModal();
    $('s3-ph-ok').onclick = () => {
      const size = [clamp(Number(w.value) || s.w, 0.05, 20), clamp(Number(h.value) || s.h, 0.05, scene.room.y), clamp(Number($('s3-ph-d').value) || s.d, 0.01, 5)];
      const asset = newId('img');
      assets[asset] = photo.src;
      const rc = currentRoleColors();
      addObject({
        id: newId('p'), type: 'photo', label: (file.name || '照片').replace(/\.[^.]+$/, '').slice(0, 60) || '照片', position: [0, 0, 0], rotation: 0, size,
        colorMode: 'single', color: rc?.accent || '#F8F6F0', materials: {}, role: 'accent', locked: false,
        photo: {asset, face: 'front', fit: $('s3-ph-fit').value, aspect: photo.aspect},
      });
      closeModal();
      toast('已放入照片方塊，可在右側面板調整尺寸與貼圖面。');
    };
  }

  // ------------------------------------------------------------ 家具清單與拖放
  function renderFurnitureList() {
    const list = q('#s3-furniture');
    list.innerHTML = Object.entries(furnitureCategories).map(([cat, label]) => {
      const items = furnitureModels.filter(m => m.category === cat);
      if (!items.length) return '';
      return `<section class="s3-cat" data-cat="${cat}"><h4>${label} <small>${items.length}</small></h4><div class="s3-items">${items.map(m => `
        <button class="s3-item" data-model="${esc(m.name)}" data-search="${esc((m.label + ' ' + m.en + ' ' + m.name).toLowerCase())}" title="${esc(m.label)}（${esc(m.en)}）">
          ${m.thumb ? `<img src="${m.thumb}" alt="" loading="lazy" draggable="false">` : '<span class="s3-noimg">▧</span>'}
          <span>${esc(m.label)}</span>
        </button>`).join('')}</div></section>`;
    }).join('');
  }
  function filterFurniture() {
    const term = q('#s3-search').value.trim().toLowerCase();
    qa('.s3-cat').forEach(sec => {
      let visible = 0;
      sec.querySelectorAll('.s3-item').forEach(b => {
        const ok = !term || b.dataset.search.includes(term);
        b.hidden = !ok;
        if (ok) visible++;
      });
      sec.hidden = !visible;
    });
    q('#s3-empty').hidden = qa('.s3-cat:not([hidden])').length > 0;
  }

  let drag = null;
  function overCanvas(e) {
    const r = renderer.domElement.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  on(q('#s3-furniture'), 'pointerdown', e => {
    const b = e.target.closest('.s3-item');
    if (!b || e.button !== 0) return;
    drag = {model: b.dataset.model, x: e.clientX, y: e.clientY, moved: false, cell: null, button: b};
    loadTemplate(drag.model).catch(() => {});
    if (e.pointerType === 'mouse') e.preventDefault();
  });
  on(window, 'pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
      drag.moved = true;
      drag.button.classList.add('is-dragging');
      document.body.classList.add('s3-dragging');
    }
    if (!drag.moved) return;
    drag.cell = overCanvas(e) ? dropCellAt(e) : null;
    host.classList.toggle('space-drop-ready', !!drag.cell);
    if (drag.cell) {
      const p = cellCenter(scene.room, drag.cell.x, drag.cell.z), tpl = templates.get(drag.model)?.value;
      const n = tpl ? tpl.natural : [CELL, CELL, CELL];
      ghost.scale.set(...n);
      ghost.position.set(p.x, levelBase(scene, activeLevel), p.z);
      ghost.visible = true;
    } else ghost.visible = false;
  });
  const endDrag = e => {
    if (!drag) return;
    const d = drag;
    drag = null;
    ghost.visible = false;
    host.classList.remove('space-drop-ready');
    d.button.classList.remove('is-dragging');
    document.body.classList.remove('s3-dragging');
    if (e.type !== 'pointerup') return;
    if (!d.moved) placeFurniture(d.model);
    else if (d.cell && overCanvas(e)) placeFurniture(d.model, d.cell);
  };
  on(window, 'pointerup', endDrag);
  on(window, 'pointercancel', endDrag);
  // 鍵盤（Enter／空白鍵）啟動時 click.detail 為 0
  on(q('#s3-furniture'), 'click', e => {
    const b = e.target.closest('.s3-item');
    if (b && e.detail === 0) placeFurniture(b.dataset.model);
  });

  // ------------------------------------------------------------ 屬性面板（右側：選取物件）
  function typeLabel(obj) {
    if (obj.type === 'column') return '柱子 · ' + COLUMN_SHAPES[obj.column.shape].label;
    if (obj.type === 'photo') return '照片方塊';
    if (obj.type === 'figure') return '人體比例尺';
    const info = modelByName.get(obj.model);
    return '家具 · ' + (furnitureCategories[info?.category] || '') + (info ? ` · ${info.en}` : '');
  }

  function renderInspector() {
    const box = q('#s3-inspector-body'), obj = selectedObj();
    if (selectedIds.length > 1) { renderMultiInspector(box); return; }
    q('#s3-sel-title').textContent = obj ? '選取物件：' + obj.label : '選取物件';
    if (!obj) {
      box.innerHTML = '<p class="note">在 3D 畫面點一下家具或照片方塊，就能在這裡微調位置、尺寸與顏色。</p>';
      return;
    }
    if (obj.type === 'column') { renderColumnInspector(box, obj); return; }
    const view = views.get(obj.id);
    const matList = obj.type === 'furniture'
      ? (view?.ready
        ? `<p class="note">桃紅色是該材質在模型上的位置，點色塊即可換色。</p>` + view.materialNames.map(n => {
          const hex = obj.materials[n] || view.original[n];
          return `<div class="s3-mat-card">
            <img data-mat-preview="${esc(n)}" width="${PREVIEW_SIZE / 2}" height="${PREVIEW_SIZE / 2}" alt="${esc(MATERIAL_LABELS[n] || n)}在模型上的位置（桃紅色部分）">
            <div class="s3-mat-info"><b>${esc(MATERIAL_LABELS[n] || n)}</b><small>${esc(n)}</small>
              <label class="s3-mat-color" title="更換${esc(MATERIAL_LABELS[n] || n)}的顏色"><input type="color" data-mat="${esc(n)}" value="${hex}" aria-label="${esc(MATERIAL_LABELS[n] || n)}的顏色"><span data-mat-hex="${esc(n)}">${hex}</span></label>
            </div>
          </div>`;
        }).join('')
        : '<p class="note">模型載入中…</p>')
      : '';
    box.innerHTML = `
      <label>名稱<input id="s3-i-label" type="text" maxlength="60" value="${esc(obj.label)}"></label>
      <p class="note">${esc(typeLabel(obj))}</p>
      ${levelCount(scene) > 1 ? `<label>所在樓層<select id="s3-i-level">${Array.from({length: levelCount(scene)}, (_, L) => `<option value="${L}" ${(obj.level || 0) === L ? 'selected' : ''}>${L + 1}F</option>`).join('')}</select></label>` : ''}
      ${obj.structural ? `<div class="s3-struct">
        <p class="eyebrow">建築元件 · ${STRUCT_LABELS[obj.structural]}</p>
        <label class="s3-check"><input type="checkbox" data-build="snap"> 自動吸附對齊（所有建築元件）</label>
        <label class="s3-check"><input type="checkbox" data-build="cut"> 依大小挖空牆體、梁柱與天花板（所有建築元件）</label>
        <label class="s3-check"><input id="s3-i-cut" type="checkbox" ${obj.cut ? 'checked' : ''} ${scene.build.cut ? '' : 'disabled'}> 這個元件要挖空</label>
        <p class="note">${obj.structural === 'wall' ? '門、窗與牆片會對齊最近的牆並限制在牆的範圍內，不會突出牆面。' : obj.structural === 'stairs' ? '樓梯會對齊格線；上面有樓層時高度自動接到上層地板，並挖空天花板，第一人稱可以走上去。' : '地板片會對齊格線。'}</p>
      </div>` : ''}
      <p class="eyebrow">控制把手</p>
      <div class="space-mode-row" role="group" aria-label="控制把手模式">
        ${[['translate', '移動'], ['rotate', '旋轉'], ['scale', '縮放']].map(([m, l]) => `<button data-gizmo="${m}" class="${gizmoMode === m ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <p class="eyebrow">位置（m）</p>
      <div class="space-fields">
        <label>X<input id="s3-i-x" type="number" step="0.05"></label>
        <label>Y（離該層地板）<input id="s3-i-y" type="number" step="0.05" min="0"></label>
        <label>Z<input id="s3-i-z" type="number" step="0.05"></label>
      </div>
      <div class="s3-rot"><label>旋轉（度）<input id="s3-i-rot" type="number" step="15"></label><button id="s3-i-rot90" title="繞 Y 軸旋轉 90°">↻ 90°</button></div>
      <p class="eyebrow">尺寸（m）</p>
      <div class="space-fields">
        <label>長（X）<input id="s3-i-w" type="number" min="0.05" max="30" step="0.05"></label>
        <label>寬（Z）<input id="s3-i-d" type="number" min="0.05" max="30" step="0.05"></label>
        <label>高（Y）<input id="s3-i-h" type="number" min="0.05" max="${maxHeight(obj)}" step="0.05"></label>
      </div>
      <label class="s3-check"><input id="s3-i-lock" type="checkbox" ${lockRatio ? 'checked' : ''}> 等比例</label>
      <div class="s3-scale">
        <label for="s3-i-k">倍率（相對原始尺寸 ${baseOf(obj).map(v => v.toFixed(2)).join(' × ')} m）</label>
        <div class="s3-scale-row">
          <input id="s3-i-kr" type="range" min="${SCALE_RANGE[0]}" max="${SCALE_RANGE[1]}" step="0.05" aria-label="倍率滑桿">
          <input id="s3-i-k" type="number" min="${SCALE_RANGE[0]}" max="${SCALE_RANGE[1]}" step="0.1">
        </div>
        <div class="s3-scale-presets">${[0.5, 1, 1.5, 2].map(k => `<button type="button" data-k="${k}">${k}×</button>`).join('')}</div>
      </div>
      ${obj.type === 'photo' ? `
        <p class="eyebrow">照片</p>
        <label>貼在哪一面<select id="s3-i-face">${Object.entries(FACE_LABELS).map(([k, l]) => `<option value="${k}" ${obj.photo.face === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>貼圖方式<select id="s3-i-fit"><option value="cover" ${obj.photo.fit === 'cover' ? 'selected' : ''}>裁切填滿（cover）</option><option value="contain" ${obj.photo.fit === 'contain' ? 'selected' : ''}>完整顯示留邊（contain）</option></select></label>` : ''}
      <p class="eyebrow">顏色</p>
      ${obj.type === 'furniture' ? `<label>上色方式<select id="s3-i-mode">
          <option value="original" ${obj.colorMode === 'original' ? 'selected' : ''}>模型原色</option>
          <option value="single" ${obj.colorMode === 'single' ? 'selected' : ''}>單一顏色</option>
          <option value="multi" ${obj.colorMode === 'multi' ? 'selected' : ''}>多材質（分別上色）</option>
        </select></label>` : ''}
      <label id="s3-i-color-wrap" ${obj.type === 'furniture' && obj.colorMode !== 'single' ? 'hidden' : ''}>${obj.type === 'photo' ? '邊框／側面顏色' : '顏色'}<input id="s3-i-color" type="color" value="${obj.color}"></label>
      <div id="s3-i-mats" class="s3-mats" ${obj.type === 'furniture' && obj.colorMode === 'multi' ? '' : 'hidden'}>${matList}</div>
      <label>配色角色<select id="s3-i-role">${OBJECT_ROLES.map(r => `<option value="${r}" ${obj.role === r ? 'selected' : ''}>${OBJECT_ROLE_LABELS[r]}</option>`).join('')}</select></label>
      <label class="s3-check"><input id="s3-i-locked" type="checkbox" ${obj.locked ? 'checked' : ''}> 鎖定配色（套用色票時不改這件）</label>
      <div class="row s3-actions"><button id="s3-i-dup">複製</button><button id="s3-i-del" class="danger">刪除</button><button id="s3-i-done">取消選取</button></div>
      <p class="note">Delete 鍵也可刪除（游標在輸入框時不會觸發）。</p>`;
    updateInspectorValues();
    bindInspector(obj);
    renderBuildToggles();
    enhanceNumbers(box);
    if (obj.type === 'furniture' && obj.colorMode === 'multi' && view?.ready) fillMaterialPreviews(obj);
  }

  /** 多選：共用一個操作軸，可一起移動、旋轉（繞中心）、等比例縮放或刪除。 */
  function renderMultiInspector(box) {
    const list = selectedObjs();
    q('#s3-sel-title').textContent = `選取 ${list.length} 個物件`;
    box.innerHTML = `
      <p class="note">操作軸位在所有選取物件中央，拖曳它就能一起移動、旋轉或縮放。按住 Shift 再點物件可加入或移出選取。</p>
      <ul class="s3-multi-list">${list.map(o => `<li><span>${esc(o.label)}</span><button type="button" data-unselect="${esc(o.id)}" aria-label="把 ${esc(o.label)} 移出選取">移出</button></li>`).join('')}</ul>
      <p class="eyebrow">控制把手</p>
      <div class="space-mode-row" role="group" aria-label="控制把手模式">
        ${[['translate', '移動'], ['rotate', '旋轉'], ['scale', '縮放']].map(([m, l]) => `<button data-gizmo="${m}" class="${gizmoMode === m ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <p class="note">旋轉以中央為軸、整組一起轉；縮放為等比例，同時拉開或收攏物件間距。</p>
      <div class="row s3-actions"><button id="s3-i-del" class="danger">全部刪除</button><button id="s3-i-done">取消選取</button></div>`;
    qa('[data-gizmo]').forEach(b => (b.onclick = () => {
      gizmoMode = b.dataset.gizmo;
      qa('[data-gizmo]').forEach(x => x.classList.toggle('active', x === b));
      attachGizmo();
    }));
    qa('[data-unselect]').forEach(b => (b.onclick = () => select(b.dataset.unselect, true)));
    q('#s3-i-del').onclick = deleteSelected;
    q('#s3-i-done').onclick = () => select(null);
  }

  /** 柱子：換造型、調粗細；高度固定從地板到天花板，所以只有移動與旋轉把手。 */
  function renderColumnInspector(box, obj) {
    if (gizmoMode === 'scale') { gizmoMode = 'translate'; attachGizmo(); }
    const [dMin, dMax] = COLUMN_DIAMETER;
    box.innerHTML = `
      <label>名稱<input id="s3-i-label" type="text" maxlength="60" value="${esc(obj.label)}"></label>
      <p class="note">${esc(typeLabel(obj))} · 高 ${obj.size[1].toFixed(2)} m（從地板到天花板）</p>
      ${levelCount(scene) > 1 ? `<label>所在樓層<select id="s3-i-level">${Array.from({length: levelCount(scene)}, (_, L) => `<option value="${L}" ${(obj.level || 0) === L ? 'selected' : ''}>${L + 1}F</option>`).join('')}</select></label>` : ''}
      <p class="eyebrow">造型</p>
      <div class="s3-col-shapes" role="group" aria-label="柱子造型">
        ${Object.entries(COLUMN_SHAPES).map(([k, s]) => `<button type="button" data-col-shape="${k}" class="${obj.column.shape === k ? 'active' : ''}" aria-pressed="${obj.column.shape === k}" title="${esc(s.label)}">${COLUMN_ICONS[k]}<span>${esc(s.label.replace(/（.*）/, ''))}</span>${/古希臘/.test(s.label) ? '<small>古希臘</small>' : k === 'tuscan' ? '<small>古羅馬</small>' : ''}</button>`).join('')}
      </div>
      <p class="note">${esc(COLUMN_NOTES[obj.column.shape])}</p>
      <p class="eyebrow">粗細（柱身直徑，m）</p>
      <div class="s3-scale-row">
        <input id="s3-i-diar" type="range" min="${dMin}" max="${dMax}" step="0.01" value="${obj.column.diameter}" aria-label="柱身直徑滑桿">
        <input id="s3-i-dia" type="number" min="${dMin}" max="${dMax}" step="0.05" value="${obj.column.diameter.toFixed(2)}" aria-label="柱身直徑">
      </div>
      <div class="s3-scale-presets">${[0.25, 0.4, 0.6, 0.8].map(d => `<button type="button" data-dia="${d}">${d * 100} cm</button>`).join('')}</div>
      <p class="eyebrow">控制把手</p>
      <div class="space-mode-row" role="group" aria-label="控制把手模式">
        ${[['translate', '移動'], ['rotate', '旋轉']].map(([m, l]) => `<button data-gizmo="${m}" class="${gizmoMode === m ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <p class="eyebrow">位置（m）</p>
      <div class="space-fields">
        <label>X<input id="s3-i-x" type="number" step="0.05"></label>
        <label>Z<input id="s3-i-z" type="number" step="0.05"></label>
      </div>
      <div class="s3-rot"><label>旋轉（度）<input id="s3-i-rot" type="number" step="15"></label><button id="s3-i-rot90" title="繞 Y 軸旋轉 90°">↻ 90°</button></div>
      <label>顏色<input id="s3-i-color" type="color" value="${obj.color}"></label>
      <div class="row s3-actions"><button id="s3-i-dup">複製</button><button id="s3-i-del" class="danger">刪除</button><button id="s3-i-done">取消選取</button></div>
      <p class="note">柱子可以嵌進牆裡；其他物件會被推離柱子。</p>`;
    const refresh = () => { fitObject(obj); syncView(obj); updateInspectorValues(); };
    q('#s3-i-label').onchange = e => { obj.label = e.target.value.trim().slice(0, 60) || obj.label; q('#s3-sel-title').textContent = '選取物件：' + obj.label; commit(); };
    qa('[data-col-shape]').forEach(b => (b.onclick = () => {
      obj.column = {...obj.column, shape: b.dataset.colShape};
      refresh();
      commit();
      renderInspector();
    }));
    const setDia = (v, done) => {
      if (!(v > 0)) return updateInspectorValues();
      obj.column = {...obj.column, diameter: r2(clamp(v, dMin, dMax))};
      refresh();
      const n = q('#s3-i-dia'), r = q('#s3-i-diar');
      if (n && document.activeElement !== n) n.value = obj.column.diameter.toFixed(2);
      if (r && document.activeElement !== r) r.value = obj.column.diameter;
      if (done) commit();
    };
    q('#s3-i-diar').oninput = e => setDia(Number(e.target.value), false);
    q('#s3-i-diar').onchange = e => setDia(Number(e.target.value), true);
    q('#s3-i-dia').onchange = e => setDia(Number(e.target.value), true);
    qa('[data-dia]').forEach(b => (b.onclick = () => setDia(Number(b.dataset.dia), true)));
    qa('[data-gizmo]').forEach(b => (b.onclick = () => {
      gizmoMode = b.dataset.gizmo;
      qa('[data-gizmo]').forEach(x => x.classList.toggle('active', x === b));
      attachGizmo();
    }));
    [['#s3-i-x', 0], ['#s3-i-z', 2]].forEach(([id, i]) => (q(id).onchange = e => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return updateInspectorValues();
      obj.position[i] = v;
      refresh();
      commit();
    }));
    q('#s3-i-rot').onchange = e => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return updateInspectorValues();
      obj.rotation = ((Math.round(v) % 360) + 360) % 360;
      refresh();
      commit();
    };
    q('#s3-i-rot90').onclick = () => { obj.rotation = (obj.rotation + 90) % 360; refresh(); commit(); };
    q('#s3-i-color').oninput = e => { obj.color = e.target.value.toUpperCase(); syncView(obj); };
    q('#s3-i-color').onchange = () => commit();
    q('#s3-i-dup').onclick = duplicateSelected;
    q('#s3-i-del').onclick = deleteSelected;
    q('#s3-i-done').onclick = () => select(null);
    if (q('#s3-i-level')) q('#s3-i-level').onchange = e => {
      obj.level = clamp(Number(e.target.value) || 0, 0, levelCount(scene) - 1);
      refresh();
      commit();
      setActiveLevel(obj.level);
    };
    updateInspectorValues();
    enhanceNumbers(box);
  }

  function updateInspectorValues() {
    const obj = selectedObj();
    if (!obj || !q('#s3-i-x')) return;
    const set = (id, v) => { const el = q(id); if (el && document.activeElement !== el) el.value = v; };
    set('#s3-i-x', obj.position[0].toFixed(2));
    set('#s3-i-y', obj.position[1].toFixed(2));
    set('#s3-i-z', obj.position[2].toFixed(2));
    set('#s3-i-rot', Math.round(obj.rotation));
    set('#s3-i-w', obj.size[0].toFixed(2));
    set('#s3-i-h', obj.size[1].toFixed(2));
    set('#s3-i-d', obj.size[2].toFixed(2));
    const k = currentScale(obj);
    set('#s3-i-k', k.toFixed(2));
    set('#s3-i-kr', k);
  }

  /** 原始尺寸：放入時記錄的 baseSize；舊資料沒有時，家具用模型原始大小。 */
  function baseOf(obj) {
    if (obj.baseSize) return obj.baseSize;
    const view = views.get(obj.id);
    if (obj.type === 'furniture' && view?.ready) return view.natural;
    if (obj.type === 'figure') return [0.4, 1.7, 0.4];
    return obj.size;
  }
  const currentScale = obj => {
    const b = baseOf(obj);
    return clamp((obj.size[0] / b[0] + obj.size[1] / b[1] + obj.size[2] / b[2]) / 3, SCALE_RANGE[0], SCALE_RANGE[1]);
  };
  /** 依倍率設定尺寸（等比例）；高度超過天花板時自動降到可容納的最大倍率。 */
  function applyScale(obj, k) {
    const b = baseOf(obj);
    obj.baseSize = [...b];
    let kk = clamp(k, SCALE_RANGE[0], SCALE_RANGE[1]);
    const maxK = Math.min(maxHeight(obj) / b[1], 30 / Math.max(b[0], b[2]));
    const limited = kk > maxK;
    kk = Math.min(kk, maxK);
    obj.size = b.map(v => Math.max(0.05, r2(v * kk)));
    return limited;
  }

  function bindInspector(obj) {
    const refresh = () => { fitObject(obj); syncView(obj); updateInspectorValues(); };
    q('#s3-i-label').onchange = e => {
      obj.label = e.target.value.trim().slice(0, 60) || obj.label;
      q('#s3-sel-title').textContent = '選取物件：' + obj.label;
      // 名稱改成含「樓梯」：當成樓梯（第一人稱可以直接走上去）
      if (obj.type === 'furniture' && !obj.structural && /樓梯/.test(obj.label)) {
        Object.assign(obj, {structural: 'stairs', cut: true});
        refresh();
        renderInspector();
      }
      commit();
    };
    qa('[data-gizmo]').forEach(b => (b.onclick = () => {
      gizmoMode = b.dataset.gizmo;
      qa('[data-gizmo]').forEach(x => x.classList.toggle('active', x === b));
      attachGizmo();
    }));
    [['#s3-i-x', 0], ['#s3-i-y', 1], ['#s3-i-z', 2]].forEach(([id, i]) => (q(id).onchange = e => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return updateInspectorValues();
      obj.position[i] = v;
      refresh();
      commit();
    }));
    q('#s3-i-rot').onchange = e => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return updateInspectorValues();
      obj.rotation = ((Math.round(v) % 360) + 360) % 360;
      refresh();
      commit();
    };
    q('#s3-i-rot90').onclick = () => { obj.rotation = (obj.rotation + 90) % 360; refresh(); commit(); };
    q('#s3-i-lock').onchange = e => { lockRatio = e.target.checked; };
    [['#s3-i-w', 0], ['#s3-i-h', 1], ['#s3-i-d', 2]].forEach(([id, i]) => (q(id).onchange = e => {
      const v = Number(e.target.value), max = i === 1 ? maxHeight(obj) : 30;
      if (!(v > 0)) return updateInspectorValues();
      const target = clamp(v, 0.05, max);
      if (lockRatio) {
        const k = target / obj.size[i];
        obj.size = obj.size.map((s, j) => clamp(r2(s * k), 0.05, j === 1 ? maxHeight(obj) : 30));
      } else {
        obj.size[i] = r2(target);
      }
      refresh();
      commit();
    }));
    const scaleTo = (k, done) => {
      const limited = applyScale(obj, k);
      refresh();
      if (done) {
        commit();
        if (limited) toast(`已調到可容納的最大倍率 ${currentScale(obj).toFixed(2)}×（高度不能超過天花板 ${maxHeight(obj)} m）`);
      }
    };
    q('#s3-i-kr').oninput = e => scaleTo(Number(e.target.value), false);
    q('#s3-i-kr').onchange = e => scaleTo(Number(e.target.value), true);
    q('#s3-i-k').onchange = e => {
      const v = Number(e.target.value);
      if (!(v > 0)) return updateInspectorValues();
      scaleTo(v, true);
    };
    qa('[data-k]').forEach(b => (b.onclick = () => scaleTo(Number(b.dataset.k), true)));
    if (obj.type === 'photo') {
      q('#s3-i-face').onchange = e => { obj.photo.face = e.target.value; syncView(obj); commit(); };
      q('#s3-i-fit').onchange = e => { obj.photo.fit = e.target.value; syncView(obj); commit(); };
    }
    if (q('#s3-i-mode')) {
      q('#s3-i-mode').onchange = e => {
        obj.colorMode = e.target.value;
        const view = views.get(obj.id);
        if (obj.colorMode === 'multi' && view?.ready) {
          for (const n of view.materialNames) if (!obj.materials[n]) obj.materials[n] = view.original[n];
        }
        syncView(obj);
        commit();
        renderInspector();
      };
    }
    const color = q('#s3-i-color');
    color.oninput = e => { obj.color = e.target.value.toUpperCase(); syncView(obj); };
    color.onchange = () => commit();
    qa('[data-mat]').forEach(inp => {
      inp.oninput = e => {
        obj.materials[inp.dataset.mat] = e.target.value.toUpperCase();
        const hex = inp.parentElement.querySelector('[data-mat-hex]');
        if (hex) hex.textContent = obj.materials[inp.dataset.mat];
        syncView(obj);
      };
      inp.onchange = () => commit();
    });
    q('#s3-i-role').onchange = e => { obj.role = e.target.value; commit(); };
    q('#s3-i-locked').onchange = e => { obj.locked = e.target.checked; commit(); };
    q('#s3-i-dup').onclick = duplicateSelected;
    q('#s3-i-del').onclick = deleteSelected;
    q('#s3-i-done').onclick = () => select(null);
    if (q('#s3-i-level')) q('#s3-i-level').onchange = e => {
      obj.level = clamp(Number(e.target.value) || 0, 0, levelCount(scene) - 1);
      refresh();
      commit();
      setActiveLevel(obj.level);
    };
    if (q('#s3-i-cut')) q('#s3-i-cut').onchange = e => { obj.cut = e.target.checked; refresh(); commit(); };
  }

  // ------------------------------------------------------------ 右側：工作區域與空間
  function syncSpaceInputs() {
    q('#s3-ws-x').value = scene.room.x;
    q('#s3-ws-z').value = scene.room.z;
    q('#s3-ws-y').value = scene.room.y;
    q('#s3-wall-color').value = scene.surfaces.wall;
    q('#s3-floor-color').value = scene.surfaces.floor;
    updateReadout();
  }
  function updateReadout() {
    const el = q('#s3-readout');
    if (!el || !scene) return;
    const counts = {wall: 0, column: 0, beam: 0}, maps = levelMaps(scene, activeLevel);
    Object.values(maps.cells).forEach(k => counts[k]++);
    counts.column += scene.objects.filter(o => o.type === 'column' && (o.level || 0) === activeLevel).length;
    const floorCells = Object.keys(maps.floor).length, count = levelCount(scene);
    el.textContent = `工作區域 ${scene.room.x} × ${scene.room.z} m · 每層高 ${scene.room.y} m · 共 ${count} 層${count > 1 ? `（編輯中 ${activeLevel + 1}F）` : ''} · 地板 ${floorCells} 格（約 ${(floorCells * CELL * CELL).toFixed(2)} m²）· 牆 ${counts.wall}、柱 ${counts.column}、梁 ${counts.beam} · 物件 ${scene.objects.length} 件`;
  }
  function confirmDialog(title, message, okText, onOk) {
    openModal(title, `<p>${message}</p><div class="row"><button id="s3-confirm-ok" class="primary">${okText}</button><button id="s3-confirm-cancel">取消</button></div>`);
    document.getElementById('s3-confirm-ok').onclick = () => { closeModal(); onOk(); };
    document.getElementById('s3-confirm-cancel').onclick = () => closeModal();
  }
  function buildRoom(r) {
    const next = layoutRoom(r);
    if (fps) setView('persp');
    select(null);
    scene.room = next.room;
    scene.floor = next.floor;
    scene.cells = next.cells;
    scene.levels = [];
    scene.objects = [];
    activeLevel = 0;
    refreshAll();
    fitCamera();
    if (viewMode === 'top') { viewMode = 'persp'; setView('top'); }
    commit();
    toast(`已建立 ${r.x} × ${r.z} m 的空間，四周自動加上牆；外圍保留延伸區域，可用「加地板」擴充。`);
  }
  function onBuildClick() {
    const raw = {x: Number(q('#s3-room-x').value), z: Number(q('#s3-room-z').value), y: Number(q('#s3-ws-y').value)};
    if (![raw.x, raw.z, raw.y].every(Number.isFinite)) { toast('請輸入有效的長、寬與天花板高度'); return; }
    const room = normalizeRoom(raw);
    if (room.x !== raw.x || room.z !== raw.z || room.y !== raw.y) {
      toast(`已調整為 ${room.x} × ${room.z} m、高 ${room.y} m（長寬 ${ROOM_LIMITS.x[0]}–${ROOM_LIMITS.x[1]} m、0.5 m 倍數；高 ${ROOM_LIMITS.y[0]}–${ROOM_LIMITS.y[1]} m）`);
    }
    q('#s3-room-x').value = room.x;
    q('#s3-room-z').value = room.z;
    if (scene.objects.length || Object.keys(scene.floor).length || Object.keys(scene.cells).length) {
      confirmDialog('重新建立空間？', '目前場景已有地板、格局、樓層或物件，重新建立會全部清除（之後仍可按「復原」找回）。', '清除並重建', () => buildRoom(room));
    } else buildRoom(room);
  }
  function onWorkspaceApply() {
    const raw = {x: Number(q('#s3-ws-x').value), z: Number(q('#s3-ws-z').value), y: Number(q('#s3-ws-y').value)};
    if (![raw.x, raw.z, raw.y].every(Number.isFinite)) { toast('請輸入有效的工作區域尺寸'); return; }
    const {scene: next, dropped} = resizeWorkspace(scene, raw);
    const apply = () => {
      if (fps) setView('persp');
      scene = {...next, camera: scene.camera};
      refreshAll();
      commit();
      toast(`工作區域改為 ${next.room.x} × ${next.room.z} m、天花板 ${next.room.y} m${dropped ? `，已移除 ${dropped} 格超出範圍的地板／牆` : ''}。`);
    };
    if (dropped) confirmDialog('縮小工作區域？', `新的範圍會移除 ${dropped} 格超出範圍的地板或牆（物件會被移回範圍內，可按「復原」找回）。`, '確定縮小', apply);
    else apply();
    const ws = normalizeWorkspace(raw);
    if (ws.x !== raw.x || ws.z !== raw.z) toast(`工作區域取整數公尺：${ws.x} × ${ws.z} m（${WORKSPACE_LIMITS.x[0]}–${WORKSPACE_LIMITS.x[1]} m）`);
  }
  function onAutoWalls() {
    const maps = levelMaps(scene, activeLevel);
    if (!Object.keys(maps.floor).length) { toast(`${activeLevel + 1}F 沒有地板，請先用「加地板」畫出空間。`); return; }
    const before = Object.keys(maps.cells).length;
    const cells = autoWalls(scene.room, maps.floor, maps.cells);
    const added = Object.keys(cells).length - before;
    if (!added) { toast('地板外側已經都有牆了。'); return; }
    setLevelMaps(scene, activeLevel, {floor: maps.floor, cells});
    updateCells();
    refitLevel(activeLevel);
    commit();
    toast(`已在地板外側加上 ${added} 格牆。需要門口時，用「刪牆」拖過即可。`);
  }

  // ------------------------------------------------------------ 左側：色票
  function paletteSources() {
    return getPaletteSources().filter(s => Array.isArray(s.colors) && s.colors.filter(isHex).length);
  }
  function activeSource() {
    const list = paletteSources();
    return list.find(s => s.id === scene.palette.source) || list[0] || null;
  }
  function currentRoleColors() {
    const s = activeSource();
    return s ? roleColors(s.colors, scene.palette.roles) : null;
  }
  function renderPalettePanel() {
    const sel = q('#s3-pal-source'), list = paletteSources(), src = activeSource();
    if (!src) { q('#s3-roles').innerHTML = '<p class="note">沒有可用的色票。</p>'; return; }
    const groups = [['目前', list.filter(s => s.id === 'current')], ['收藏的配色', list.filter(s => s.id.startsWith('fav:'))], ['精選配色', list.filter(s => s.id.startsWith('cat:'))]];
    sel.innerHTML = groups.filter(([, g]) => g.length).map(([label, g]) => `<optgroup label="${label}">${g.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
    sel.value = src.id;
    const colors = src.colors.filter(isHex);
    scene.palette.roles = normalizeRoles(scene.palette.roles, colors.length);
    q('#s3-pal-swatches').innerHTML = colors.map((c, i) => `<i style="background:${c}" title="色 ${i + 1} ${c}"><span>${i + 1}</span></i>`).join('');
    q('#s3-roles').innerHTML = ROLE_KEYS.map(k => `<label class="s3-role"><span>${ROLE_LABELS[k]}</span>
      <i class="s3-chip" style="background:${colors[scene.palette.roles[k]]}"></i>
      <select data-role="${k}">${colors.map((c, i) => `<option value="${i}" ${scene.palette.roles[k] === i ? 'selected' : ''}>色 ${i + 1}　${c}</option>`).join('')}</select></label>`).join('');
    qa('[data-role]').forEach(s => (s.onchange = () => {
      scene.palette.roles = {...scene.palette.roles, [s.dataset.role]: Number(s.value)};
      renderPalettePanel();
      commit();
    }));
    renderContrast();
  }
  function renderContrast() {
    const rc = currentRoleColors();
    if (!rc) return;
    const line = (a, b, label, an, bn) => {
      const v = contrast(a, b), tip = v < 1.3 ? '幾乎沒有明度差，界線會模糊' : v < 2 ? '明度差偏小，屬於柔和低對比' : v < 4.5 ? '有清楚的明度層次' : '明度對比強烈、俐落';
      return `<li><i style="background:${a}"></i><i style="background:${b}"></i><span>${label}：${v.toFixed(2)}：1 · ${tip}</span><small>${an} ${a} / ${bn} ${b}</small></li>`;
    };
    q('#s3-contrast').innerHTML = line(rc.wall, rc.floor, '牆 × 地板', '牆', '地板') + line(rc.wall, rc.primary, '牆 × 主要家具', '牆', '家具');
  }
  function applyPalette() {
    const src = activeSource();
    if (!src) return;
    const locked = scene.objects.filter(o => o.locked).length;
    scene = {...applyPaletteToScene(scene, src.colors, scene.palette.roles), camera: scene.camera};
    updateSurfaces();
    reconcile();
    syncSpaceInputs();
    renderPalettePanel();
    if (selectedIds.length) renderInspector();
    commit();
    toast(`已套用「${src.name}」${locked ? `，${locked} 件鎖定配色的物件未變更` : ''}。可按復原取消。`);
  }

  // ------------------------------------------------------------ 匯出／匯入／重設
  function download(name, href) {
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    a.click();
  }
  function exportPNG() {
    const hidden = [gizmo, rotGizmo, selectionBox, ...extraBoxes, gridLines, ghost].filter(Boolean).map(o => [o, o.visible]);
    hidden.forEach(([o]) => (o.visible = false));
    clearPreview();
    renderer.render(world, camera);
    const url = renderer.domElement.toDataURL('image/png');
    hidden.forEach(([o, v]) => (o.visible = v));
    download('colorverse-3d-' + new Date().toISOString().slice(0, 10) + '.png', url);
    toast('已匯出 PNG 截圖。');
  }
  function exportJSON() {
    const blob = new Blob([JSON.stringify(serializeScene(scene, assets), null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    download('colorverse-3d-scene-' + new Date().toISOString().slice(0, 10) + '.json', url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importJSON(file) {
    if (file.size > 40 * 1024 * 1024) { toast('檔案過大，無法匯入。'); return; }
    try {
      const result = validateScene(JSON.parse(await file.text()));
      if (fps) setView('persp');
      scene = result.scene;
      assets = {...assets, ...result.assets};
      imageCache.clear();
      select(null);
      buildRoomView();
      refreshAll();
      if (scene.camera) restoreCamera(); else fitCamera();
      commit();
      saveNow();
      toast('已匯入 3D 場景。');
    } catch (err) {
      const reason = err instanceof SyntaxError ? '不是有效的 JSON 檔' : String(err.message).replace(/[。.]$/, '');
      toast('匯入失敗：' + reason + '；現有場景未變更。');
    }
  }
  function resetScene() {
    confirmDialog('重設場景？', '會清除目前所有地板、格局、物件與配色設定，回到 6 × 5 × 3 m 的預設空間（可按「復原」找回）。', '重設', () => {
      if (fps) setView('persp');
      scene = {...defaultScene({x: 6, z: 5, y: 3}), camera: null};
      select(null);
      refreshAll();
      fitCamera();
      commit();
    });
  }

  function restoreCamera() {
    const c = scene.camera;
    if (!c) return fitCamera();
    perspCam.position.set(...c.position);
    orbit.target.set(...c.target);
    orbit.update();
    if (c.view === 'top') setView('top');
  }

  // ------------------------------------------------------------ 鍵盤與按鈕
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  // 輸入法啟用時 code 偶爾是空字串，用 keyCode 補上
  const KEYCODE_TO_CODE = {87: 'KeyW', 65: 'KeyA', 83: 'KeyS', 68: 'KeyD', 38: 'ArrowUp', 40: 'ArrowDown', 37: 'ArrowLeft', 39: 'ArrowRight', 16: 'ShiftLeft', 32: 'Space'};
  const codeOf = e => e.code || KEYCODE_TO_CODE[e.keyCode] || '';
  on(window, 'keydown', e => {
    if (!root.isConnected || document.querySelector('dialog[open]')) return;
    const code = codeOf(e);
    // 第一人稱時移動鍵優先：焦點停在右側面板的勾選框或選單上也照樣能走（先把焦點移開，避免改到設定）
    if (fps && (code === 'Space' || MOVE_KEYS.has(code))) {
      if (isField(document.activeElement)) document.activeElement.blur();
      e.preventDefault();
      if (code === 'Space') { if (!e.repeat) fps.jump = true; }
      else fps.keys.add(code);
      return;
    }
    if (isField(document.activeElement)) return;
    // 第一人稱：Esc 先取消選取，再按一次離開
    if (fps && e.key === 'Escape') { if (selectedIds.length) select(null); else setView('persp'); return; }
    const k = e.key.toLowerCase();
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length) { e.preventDefault(); deleteSelected(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    else if (e.key === 'Escape') { if (tool) setTool(null); else if (selectedIds.length) select(null); }
  });
  // 放開按鍵：在捕獲階段處理，不會被其他元件攔下；Shift 放開時左右兩顆都清掉
  on(window, 'keyup', e => {
    if (!fps) return;
    const code = codeOf(e);
    fps.keys.delete(code);
    if (code.startsWith('Shift')) { fps.keys.delete('ShiftLeft'); fps.keys.delete('ShiftRight'); }
    // 輸入法偶爾讓 keyup 的 code 對不上：以 key 再清一次
    const byKey = {w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD'}[(e.key || '').toLowerCase()];
    if (byKey) fps.keys.delete(byKey);
  }, {capture: true});
  // 視窗失去焦點或切到別的分頁時，按鍵收不到放開事件 → 全部視為放開
  const releaseKeys = () => { if (fps) fps.keys.clear(); };
  on(window, 'blur', releaseKeys);
  on(document, 'visibilitychange', releaseKeys);
  // 第一人稱右鍵拖曳轉視角時，滑鼠移出畫布放開也不要跳出右鍵選單（選單會吃掉按鍵放開事件）
  on(window, 'contextmenu', e => { if (fps) e.preventDefault(); });
  qa('[data-move]').forEach(b => {
    const key = 'pad-' + b.dataset.move;
    on(b, 'pointerdown', e => {
      e.preventDefault();
      if (!fps) return;
      if (key === 'pad-j') fps.jump = true;
      else fps.keys.add(key);
      try { b.setPointerCapture(e.pointerId); } catch { /* 非實體指標 */ }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => on(b, t, () => fps?.keys.delete(key)));
    on(b, 'contextmenu', e => e.preventDefault());
  });

  qa('[data-tool]').forEach(b => on(b, 'click', () => setTool(b.dataset.tool)));
  qa('[data-view]').forEach(b => on(b, 'click', () => setView(b.dataset.view)));
  qa('[data-collapse]').forEach(b => on(b, 'click', () => {
    const panel = document.getElementById(b.dataset.collapse);
    const collapsed = panel.classList.toggle('is-collapsed');
    b.textContent = collapsed ? '展開' : '收合';
    b.setAttribute('aria-expanded', String(!collapsed));
  }));
  on(q('#s3-build'), 'click', onBuildClick);
  on(q('#s3-ws-apply'), 'click', onWorkspaceApply);
  qa('[data-autowall]').forEach(b => on(b, 'click', onAutoWalls));
  qa('[data-addlevel]').forEach(b => on(b, 'click', onAddLevel));
  on(q('#s3-levels'), 'click', e => {
    const lv = e.target.closest('[data-level]'), disp = e.target.closest('[data-display]');
    if (lv) setActiveLevel(Number(lv.dataset.level));
    else if (disp) { const [L, mode] = disp.dataset.display.split(':'); setLevelDisplay(Number(L), mode); }
    else if (e.target.closest('[data-remove-level]')) onRemoveLevel();
  });
  // 建築元件開關：右側面板與選取元件面板都可能有，用事件委派
  on(root, 'change', e => {
    const inp = e.target.closest?.('[data-build]');
    if (inp) setBuildOption(inp.dataset.build, inp.checked);
  });
  on(q('#s3-undo'), 'click', undo);
  on(q('#s3-redo'), 'click', redo);
  on(q('#s3-png'), 'click', exportPNG);
  on(q('#s3-walls'), 'click', () => setWallsSeeThrough(!wallsSeeThrough));
  on(q('#s3-export'), 'click', exportJSON);
  on(q('#s3-import'), 'change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importJSON(f); });
  on(q('#s3-reset'), 'click', resetScene);
  on(q('#s3-fit'), 'click', () => {
    if (viewMode === 'fps') { setView('persp'); fitCamera(); return; }
    if (viewMode === 'top') { viewMode = 'persp'; fitCamera(); setView('top'); } else fitCamera();
  });
  on(q('#s3-search'), 'input', filterFurniture);
  on(q('#s3-photo'), 'change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) startPhotoFlow(f); });
  on(q('#s3-figure'), 'click', placeFigure);
  on(q('#s3-pal-source'), 'change', e => { scene.palette.source = e.target.value; renderPalettePanel(); commit(); });
  on(q('#s3-apply-palette'), 'click', applyPalette);
  [['#s3-wall-color', 'wall'], ['#s3-floor-color', 'floor']].forEach(([id, k]) => {
    on(q(id), 'input', e => { scene.surfaces[k] = e.target.value.toUpperCase(); updateSurfaces(); });
    on(q(id), 'change', () => commit());
  });
  orbit.addEventListener('end', () => {
    if (fps) return;
    scene.camera = {position: perspCam.position.toArray().map(r2), target: orbit.target.toArray().map(r2), view: viewMode};
    scheduleSave();
  });

  // ------------------------------------------------------------ 啟動
  renderFurnitureList();
  enhanceNumbers(q('#s3-right'));
  filterFurniture();
  buildRoomView();
  reconcile();
  syncSpaceInputs();
  resize();
  restoreCamera();
  renderPalettePanel();
  renderInspector();
  renderLevelBar();
  renderBuildToggles();
  applyToolMode();
  updateViewButtons();
  updateHistoryButtons();
  setStatus(restored ? '已還原上次場景' : '新空間');

  const ro = new ResizeObserver(resize);
  ro.observe(host);

  let frame = 0, last = performance.now();
  const loop = now => {
    if (disposed) return;
    if (!root.isConnected) { cleanup(); return; }
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, ((now ?? performance.now()) - last) / 1000));
    last = now ?? performance.now();
    if (fps) updateFps(dt);
    else orbit.update();
    updateSelectionBoxes();
    renderer.render(world, camera);
  };
  loop(performance.now());

  function cleanup() {
    if (disposed) return;
    if (saveTimer) saveNow();
    disposed = true;
    fps = null;
    cancelAnimationFrame(frame);
    abort.abort();
    ro.disconnect();
    transform.detach();
    transform.dispose();
    rotator.detach();
    rotator.dispose();
    orbit.dispose();
    for (const view of views.values()) disposeView(view);
    views.clear();
    disposeRoomView();
    for (const {value} of templates.values()) {
      value?.wrapper.traverse(n => {
        if (!n.isMesh) return;
        n.geometry.dispose();
        for (const m of Array.isArray(n.material) ? n.material : [n.material]) { m.map?.dispose(); m.dispose(); }
      });
    }
    templates.clear();
    imageCache.clear();
    for (const m of solidMeshes) m.dispose();
    if (floorMesh) { floorMesh.geometry.dispose(); floorMesh.dispose(); }
    unitBox.dispose();
    levelMats.forEach(set => set && Object.values(set).forEach(m => m.dispose()));
    [floorMat, groundMat, previewMat, ghostMat].forEach(m => m.dispose());
    ghost.geometry.dispose();
    selectionBox.geometry.dispose();
    selectionBox.material.dispose();
    extraBoxes.forEach(b => { b.geometry.dispose(); b.material.dispose(); });
    renderer.dispose();
    renderer.forceContextLoss();
    if (previewRenderer) { previewRenderer.dispose(); previewRenderer.forceContextLoss(); previewRenderer = null; }
    previewCache.clear();
    renderer.domElement.remove();
  }
  return cleanup;
}
