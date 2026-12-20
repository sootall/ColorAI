// 3D 室內規劃的純函式與資料模型（不依賴 Three.js／DOM），供 space3d-v2.js 與 node:test 使用。

export const CELL = 0.5;
export const SCENE_VERSION = 3;
export const STORAGE_KEY = 'colorverse-space3d-v1';
/** Kenney Furniture Kit 的模型約為真實尺寸的 1/2（門高約 1.0、冰箱約 0.9），載入時乘上此倍率換算成公尺。 */
export const KENNEY_SCALE = 2;
/** 「建立空間」的房間尺寸限制（長寬 0.5m 倍數）。 */
export const ROOM_LIMITS = {x: [1, 30], z: [1, 30], y: [2, 6]};
/** 工作區域（格線範圍）限制：整數公尺，讓擴充或縮小時格子不會錯位。 */
export const WORKSPACE_LIMITS = {x: [2, 40], z: [2, 40]};
/** 建立空間時，四周預留可延伸地板的距離（每邊 m）。 */
export const WORKSPACE_MARGIN = 3;
/**
 * 第一人稱：碰撞半徑 0.22m（寬度 < 0.44m 的縫隙過不去）、視線高 1.75m、蹲下視線 1.0m、頭頂留 0.1m、
 * 跳躍 0.5m、一般可直接跨上的高度 6cm（地毯）、樓梯每階最多 32cm、重力 9.8。
 */
export const PLAYER = {radius: 0.28, eye: 1.75, crouchEye: 1.0, headroom: 0.1, jump: 0.5, step: 0.06, stairStep: 0.55, gravity: 9.8};
/** 最多樓層、樓板厚度、梁高。 */
export const MAX_LEVELS = 5;
export const SLAB = 0.15;
export const BEAM = 0.4;
/** 牆厚：與天花板（樓板）一樣厚。 */
export const WALL = SLAB;
export const LEVEL_DISPLAYS = ['show', 'ghost', 'hide'];
export const STRUCTURAL_KINDS = ['wall', 'floor', 'stairs'];
export const CELL_KINDS = ['wall', 'column', 'beam'];
export const CELL_LABELS = {wall: '牆', column: '柱子', beam: '梁'};
export const ROLE_KEYS = ['wall', 'floor', 'primary', 'secondary', 'accent'];
export const ROLE_LABELS = {wall: '牆面', floor: '地板', primary: '主要家具', secondary: '次要家具', accent: '點綴（照片方塊邊框）'};
export const OBJECT_ROLES = ['primary', 'secondary', 'accent'];
export const OBJECT_TYPES = ['furniture', 'photo', 'figure', 'column'];
/**
 * 柱子造型：spread＝整體最寬處相對柱身直徑的倍數（柱頭、柱礎比柱身寬），用來算外框。
 * 古希臘三柱式：多立克（無柱礎、圓盤柱頭）、愛奧尼克（渦卷柱頭）、科林斯（茛苕葉柱頭）；托斯卡尼為羅馬簡化柱式。
 */
export const COLUMN_SHAPES = {
  square: {label: '方柱', spread: 1},
  round: {label: '圓柱', spread: 1},
  octagon: {label: '八角柱', spread: 1},
  tuscan: {label: '托斯卡尼式', spread: 1.3},
  doric: {label: '多立克式（古希臘）', spread: 1.2},
  ionic: {label: '愛奧尼克式（古希臘）', spread: 1.45},
  corinthian: {label: '科林斯式（古希臘）', spread: 1.45},
};
export const COLUMN_DIAMETER = [0.15, 1.5];
/** 柱子的外框尺寸 [寬, 高, 深]：依造型與柱身直徑，高度為該層淨高（從地板到天花板）。 */
export function columnSize(column, height) {
  const d = fixed(clamp(num(column?.diameter, 0.4), COLUMN_DIAMETER[0], COLUMN_DIAMETER[1]) * (COLUMN_SHAPES[column?.shape]?.spread || 1));
  return [d, fixed(height), d];
}
export const PHOTO_FACES = ['front', 'back', 'both', 'all'];
export const PHOTO_FITS = ['cover', 'contain'];
export const DEFAULT_SURFACES = {wall: '#F4EFEA', floor: '#D8C7B1'};
export const MAX_OBJECTS = 400;

const HEX = /^#[\da-f]{6}$/i;
export const isHex = v => typeof v === 'string' && HEX.test(v);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : fallback);
const round = (v, step) => Math.round(v / step) * step;
const fixed = v => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- 工作區域、房間與格子
// scene.room 是「工作區域」：x/z 為格線範圍（整數 m，中心在原點），y 為天花板高度。
// 實際可用的空間由 scene.floor（地板格）決定，可以是任意形狀。

/** 「建立空間」輸入的房間尺寸：長寬取 0.5m 倍數並限制範圍；高度取 0.1m。 */
export function normalizeRoom(room = {}) {
  return {
    x: clamp(round(num(room.x, 6), CELL), ...ROOM_LIMITS.x),
    z: clamp(round(num(room.z, 5), CELL), ...ROOM_LIMITS.z),
    y: clamp(fixed(round(num(room.y, 3), 0.1)), ...ROOM_LIMITS.y),
  };
}

/** 工作區域：長寬取整數公尺（無條件進位）並限制範圍。 */
export function normalizeWorkspace(ws = {}) {
  return {
    x: clamp(Math.ceil(num(ws.x, 12) - 1e-9), ...WORKSPACE_LIMITS.x),
    z: clamp(Math.ceil(num(ws.z, 11) - 1e-9), ...WORKSPACE_LIMITS.z),
    y: clamp(fixed(round(num(ws.y, 3), 0.1)), ...ROOM_LIMITS.y),
  };
}

export function gridSize(room) {
  return {nx: Math.round(room.x / CELL), nz: Math.round(room.z / CELL)};
}

export const cellKey = (x, z) => `${x}:${z}`;
export function parseKey(key) {
  const m = /^(\d+):(\d+)$/.exec(String(key));
  return m ? {x: Number(m[1]), z: Number(m[2])} : null;
}

export function inGrid(room, c) {
  const {nx, nz} = gridSize(room);
  return !!c && Number.isInteger(c.x) && Number.isInteger(c.z) && c.x >= 0 && c.z >= 0 && c.x < nx && c.z < nz;
}

/** 格子中心的世界座標（房間中心在原點）。 */
export function cellCenter(room, x, z) {
  return {x: -room.x / 2 + (x + 0.5) * CELL, z: -room.z / 2 + (z + 0.5) * CELL};
}

/** 世界座標 → 格子；房間外回傳 null。 */
export function worldToCell(room, px, pz) {
  const x = Math.floor((px + room.x / 2) / CELL), z = Math.floor((pz + room.z / 2) / CELL);
  const c = {x, z};
  return inGrid(room, c) ? c : null;
}

/** 工作區域內、置中的 room（長 x、寬 z）矩形格子。 */
export function roomRectCells(ws, room) {
  const {nx, nz} = gridSize(ws), rx = Math.min(nx, Math.round(room.x / CELL)), rz = Math.min(nz, Math.round(room.z / CELL));
  const x0 = Math.floor((nx - rx) / 2), z0 = Math.floor((nz - rz) / 2);
  return rectCells({x: x0, z: z0}, {x: x0 + rx - 1, z: z0 + rz - 1});
}

/** 依房間尺寸建立：工作區域（每邊預留 WORKSPACE_MARGIN）、地板與四周牆。 */
export function layoutRoom(roomInput) {
  const r = normalizeRoom(roomInput);
  const room = normalizeWorkspace({x: r.x + WORKSPACE_MARGIN * 2, z: r.z + WORKSPACE_MARGIN * 2, y: r.y});
  const floor = Object.fromEntries(roomRectCells(room, r).map(k => [k, 1]));
  return {room, floor, cells: autoWalls(room, floor, {})};
}

/** 地板邊緣的格子（任一相鄰格不是地板）。 */
export function floorEdgeCells(floor) {
  const out = [];
  for (const k of Object.keys(floor)) {
    const c = parseKey(k);
    if (!c) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !floor[cellKey(c.x + dx, c.z + dz)])) out.push(k);
  }
  return out;
}

const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AROUND = [...NEIGHBORS, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const isEdge = (floor, c) => NEIGHBORS.some(([dx, dz]) => !floor[cellKey(c.x + dx, c.z + dz)]);
const touchesFloor = (floor, c) => AROUND.some(([dx, dz]) => floor[cellKey(c.x + dx, c.z + dz)]);

/** 圍住地板所需的牆位：緊貼地板外側、本身不是地板的格子（含斜角，讓轉角封閉）。 */
export function floorOutlineCells(room, floor) {
  const out = new Set();
  for (const k of Object.keys(floor)) {
    const c = parseKey(k);
    if (!c) continue;
    for (const [dx, dz] of AROUND) {
      const n = {x: c.x + dx, z: c.z + dz}, nk = cellKey(n.x, n.z);
      if (!floor[nk] && inGrid(room, n)) out.add(nk);
    }
  }
  return [...out];
}

/** 一鍵加牆：在地板「外側」圍一圈牆，地板本身完全保留可用（已有牆／柱／梁的格子不變），回傳新的 cells。 */
export function autoWalls(room, floor, cells) {
  const next = {...cells};
  for (const k of floorOutlineCells(room, floor)) if (!next[k]) next[k] = 'wall';
  return next;
}

/**
 * 地板筆刷：加入或刪除地板，並讓外牆跟著調整：
 * - 加入：新鋪地板的格子上若有牆（原本的外牆）會被打通，延伸的區域直接和原空間相連；
 *   舊版存檔中位在地板邊緣、因延伸而變成內部的牆也會打通。柱、梁與地板內的隔間牆保留。
 * - 刪除：移除該格的牆／柱／梁，以及因此不再貼著任何地板的外牆。
 */
export function applyFloorBrush(floor, cells, keys, mode) {
  const nextFloor = {...floor}, nextCells = {...cells};
  if (mode === 'erase') {
    const nearby = new Set();
    for (const k of keys) {
      delete nextFloor[k];
      delete nextCells[k];
      const c = parseKey(k);
      if (c) for (const [dx, dz] of AROUND) nearby.add(cellKey(c.x + dx, c.z + dz));
    }
    for (const k of nearby) {
      const c = parseKey(k);
      if (c && nextCells[k] === 'wall' && !nextFloor[k] && touchesFloor(floor, c) && !touchesFloor(nextFloor, c)) delete nextCells[k];
    }
    return {floor: nextFloor, cells: nextCells};
  }
  const candidates = new Set();
  for (const k of keys) {
    if (!floor[k] && cells[k] === 'wall') delete nextCells[k];
    nextFloor[k] = 1;
    const c = parseKey(k);
    if (!c) continue;
    for (const [dx, dz] of NEIGHBORS) {
      const n = cellKey(c.x + dx, c.z + dz);
      if (cells[n] === 'wall' && floor[n]) candidates.add(n);
    }
  }
  for (const k of candidates) {
    const c = parseKey(k);
    if (isEdge(floor, c) && !isEdge(nextFloor, c)) delete nextCells[k];
  }
  return {floor: nextFloor, cells: nextCells};
}

/**
 * 調整工作區域大小，保留所有格子與物件的世界位置（超出新範圍的格子會被移除）。
 * @returns {{scene: object, dropped: number}}
 */
export function resizeWorkspace(scene, wsInput) {
  const room = normalizeWorkspace(wsInput), old = scene.room;
  const sx = Math.round((room.x - old.x) / 2 / CELL), sz = Math.round((room.z - old.z) / 2 / CELL);
  let dropped = 0;
  const move = map => {
    const out = {};
    for (const [k, v] of Object.entries(map)) {
      const c = parseKey(k), n = c && {x: c.x + sx, z: c.z + sz};
      if (n && inGrid(room, n)) out[cellKey(n.x, n.z)] = v;
      else dropped++;
    }
    return out;
  };
  const next = {...cloneScene(scene), room, floor: move(scene.floor), cells: move(scene.cells)};
  next.levels = (scene.levels || []).map(l => ({...l, floor: move(l.floor), cells: move(l.cells)}));
  next.objects = next.objects.map(o => ({...o, position: clampObjectPosition(room, o)}));
  return {scene: next, dropped};
}

/** 沿工作區域四周一圈的格子鍵值。 */
export function perimeterCells(room) {
  const {nx, nz} = gridSize(room), keys = [];
  for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
    if (x === 0 || z === 0 || x === nx - 1 || z === nz - 1) keys.push(cellKey(x, z));
  }
  return keys;
}

/** 兩格之間的矩形範圍（含端點）。 */
export function rectCells(a, b) {
  const keys = [];
  for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
    for (let z = Math.min(a.z, b.z); z <= Math.max(a.z, b.z); z++) keys.push(cellKey(x, z));
  }
  return keys;
}

/** 兩格之間的 4 連通連線（每步只走一個軸），讓快速拖曳不漏格、斜向拖曳時牆面仍相連。 */
export function lineCells(a, b) {
  const keys = [cellKey(a.x, a.z)];
  const nx = Math.abs(b.x - a.x), nz = Math.abs(b.z - a.z), sx = Math.sign(b.x - a.x), sz = Math.sign(b.z - a.z);
  let x = a.x, z = a.z, ix = 0, iz = 0;
  while (ix < nx || iz < nz) {
    // 比較下一步在兩軸上的進度，先走落後的那一軸
    if ((0.5 + ix) * nz < (0.5 + iz) * nx || iz >= nz) { x += sx; ix++; }
    else { z += sz; iz++; }
    keys.push(cellKey(x, z));
  }
  return keys;
}

/** 把筆刷經過的格子套用到格局，回傳新的 cells（不修改輸入）。 */
export function applyBrush(cells, keys, mode, kind = 'wall') {
  const next = {...cells};
  for (const k of keys) {
    if (mode === 'erase') delete next[k];
    else next[k] = CELL_KINDS.includes(kind) ? kind : 'wall';
  }
  return next;
}

/**
 * 從 start 開始找最近的可放置格子（BFS）：有地板（floor 有內容時）、不是牆／柱、沒有其他物件（occupied）。
 * 找不到時逐步放寬條件（先不管物件，再不管地板）。
 */
export function findFreeCell(room, cells, start, occupied, floor) {
  const hasFloor = floor && Object.keys(floor).length > 0;
  const attempts = [[occupied, hasFloor], [null, hasFloor], [null, false]];
  for (const [occ, needFloor] of attempts) {
    const c = searchCell(room, start, k => {
      const kind = cells[k];
      return (!kind || kind === 'beam') && !(occ && occ.has(k)) && (!needFloor || !!floor[k]);
    });
    if (c) return c;
  }
  const {nx, nz} = gridSize(room);
  return inGrid(room, start) ? start : {x: Math.floor(nx / 2), z: Math.floor(nz / 2)};
}

function searchCell(room, start, ok) {
  const {nx, nz} = gridSize(room);
  const begin = inGrid(room, start) ? start : {x: Math.floor(nx / 2), z: Math.floor(nz / 2)};
  const seen = new Set([cellKey(begin.x, begin.z)]), queue = [begin];
  while (queue.length) {
    const c = queue.shift();
    if (ok(cellKey(c.x, c.z))) return c;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = {x: c.x + dx, z: c.z + dz}, k = cellKey(n.x, n.z);
      if (inGrid(room, n) && !seen.has(k)) { seen.add(k); queue.push(n); }
    }
  }
  return null;
}

/** 讓物件的世界外框留在房間範圍內，回傳需平移的量。物件比房間大時置中。 */
export function clampFootprint(room, box) {
  const fix = (min, max, half) => {
    if (max - min >= half * 2) return -(min + max) / 2;
    if (min < -half) return -half - min;
    if (max > half) return half - max;
    return 0;
  };
  return {dx: fix(box.minX, box.maxX, room.x / 2), dz: fix(box.minZ, box.maxZ, room.z / 2)};
}

/** Y（離地高度）限制：0 ～ 房高－物件高。 */
export function clampElevation(room, y, height) {
  return clamp(num(y, 0), 0, Math.max(0, room.y - height));
}

/** 物件（以底面中心為原點、繞 Y 軸旋轉）的世界外框。 */
export function objectFootprint(obj) {
  const t = (obj.rotation || 0) * Math.PI / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
  const [w, , d] = obj.size, [x, , z] = obj.position;
  const hx = (c * w + s * d) / 2, hz = (s * w + c * d) / 2;
  return {minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz};
}

/** 物件外框覆蓋到的格子（以格子中心判斷）。 */
export function occupiedCells(room, objects) {
  const out = new Set(), {nx, nz} = gridSize(room);
  for (const o of objects) {
    const f = objectFootprint(o);
    for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
      const c = cellCenter(room, x, z);
      if (c.x >= f.minX && c.x <= f.maxX && c.z >= f.minZ && c.z <= f.maxZ) out.add(cellKey(x, z));
    }
  }
  return out;
}

/** 回傳夾限在房間內的新位置 [x, y, z]。 */
export function clampObjectPosition(room, obj) {
  const {dx, dz} = clampFootprint(room, objectFootprint(obj));
  return [fixed(obj.position[0] + dx), fixed(clampElevation(room, obj.position[1], obj.size[1])), fixed(obj.position[2] + dz)];
}

// ---------------------------------------------------------------- 樓層
// scene.floor / scene.cells 是 1F；scene.levels[i] 是 (i+2)F：{floor, cells, display}。
// 每層高度都是 room.y；上層的地板同時是下層的天花板（厚 SLAB，位在 [L·H − SLAB, L·H]）。

export const levelCount = scene => 1 + (scene.levels?.length || 0);
export const levelBase = (scene, level) => level * scene.room.y;
export function levelMaps(scene, level) {
  if (!level) return {floor: scene.floor, cells: scene.cells};
  const l = scene.levels?.[level - 1];
  return l ? {floor: l.floor, cells: l.cells} : {floor: {}, cells: {}};
}
/** 直接寫回該層的地板與格局（會修改 scene）。 */
export function setLevelMaps(scene, level, {floor, cells}) {
  if (!level) { scene.floor = floor; scene.cells = cells; return; }
  scene.levels[level - 1] = {...scene.levels[level - 1], floor, cells};
}
/** 該層可用的淨高：上面還有樓層時要扣掉樓板厚度。 */
export const levelClearHeight = (scene, level) => scene.room.y - (level < levelCount(scene) - 1 ? SLAB : 0);

/** 加蓋一層：沿用目前最上層的地板範圍，並在新樓層地板外側圍上牆。 */
export function addLevel(scene) {
  const count = levelCount(scene);
  if (count >= MAX_LEVELS) throw Error(`最多 ${MAX_LEVELS} 層。`);
  const top = levelMaps(scene, count - 1);
  if (!Object.keys(top.floor).length) throw Error(`${count}F 沒有地板，無法往上加蓋。`);
  const next = cloneScene(scene);
  const floor = {...top.floor};
  next.levels = [...(next.levels || []), {floor, cells: autoWalls(next.room, floor, {}), display: 'show'}];
  return {scene: next, level: count};
}
/** 移除最上層（含該層的物件）。 */
export function removeTopLevel(scene) {
  const count = levelCount(scene);
  if (count <= 1) return {scene, removed: 0};
  const next = cloneScene(scene);
  next.levels = next.levels.slice(0, -1);
  const before = next.objects.length;
  next.objects = next.objects.filter(o => (o.level || 0) < count - 1);
  return {scene: next, removed: before - next.objects.length};
}

// ---------------------------------------------------------------- 實體方塊（牆、柱、梁、樓板）與挖空

const EPS = 1e-3;
const overlaps3 = (a, b) => a.minX < b.maxX - EPS && a.maxX > b.minX + EPS && a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS && a.minY < b.maxY - EPS && a.maxY > b.minY + EPS;

/** a 減去 b：回傳不重疊的方塊（最多 6 塊），讓挖空剛好等於物件大小。 */
export function subtractBox(a, b) {
  if (!overlaps3(a, b)) return [a];
  const out = [], x0 = Math.max(a.minX, b.minX), x1 = Math.min(a.maxX, b.maxX), z0 = Math.max(a.minZ, b.minZ), z1 = Math.min(a.maxZ, b.maxZ);
  const piece = p => { const s = {...a, ...p}; if (s.maxX - s.minX > EPS && s.maxZ - s.minZ > EPS && s.maxY - s.minY > EPS) out.push(s); };
  piece({maxX: x0});
  piece({minX: x1});
  piece({minX: x0, maxX: x1, maxZ: z0});
  piece({minX: x0, maxX: x1, minZ: z1});
  piece({minX: x0, maxX: x1, minZ: z0, maxZ: z1, maxY: Math.max(a.minY, b.minY)});
  piece({minX: x0, maxX: x1, minZ: z0, maxZ: z1, minY: Math.min(a.maxY, b.maxY)});
  return out;
}

/** 物件的世界外框（含樓層高度）。 */
export function objectBox(scene, obj) {
  const f = objectFootprint(obj), minY = levelBase(scene, obj.level || 0) + obj.position[1];
  return {...f, minY, maxY: minY + obj.size[1]};
}

/** 挖空範圍：門、窗、牆片的厚度方向至少比牆厚一點（貫穿時再延伸到整道牆），其他元件就是自身外框。 */
export function openingBox(scene, obj) {
  if (obj.structural !== 'wall') return objectBox(scene, obj);
  return objectBox(scene, {...obj, size: [obj.size[0], obj.size[1], Math.max(obj.size[2], WALL + 0.02)]});
}

/** 這個建築元件是否會挖空牆體（元件本身與全域「挖空」都開啟）。 */
export const cutsSolids = (scene, o) => !!(o.structural && o.cut && scene.build?.cut !== false);
/** 會挖空牆／柱／梁／樓板的物件。 */
export const openingObjects = scene => scene.objects.filter(o => cutsSolids(scene, o));

/**
 * 所有樓層的牆、柱、梁與樓板方塊（世界座標），已扣掉建築元件的挖空範圍。
 * 畫面與碰撞共用同一份資料，挖空的地方看得到也走得過。
 */
export function buildSolids(scene) {
  const H = scene.room.y, count = levelCount(scene), raw = [];
  for (let L = 0; L < count; L++) {
    const {floor, cells} = levelMaps(scene, L), above = L + 1 < count ? levelMaps(scene, L + 1).floor : null;
    const base = L * H, top = base + H;
    for (const [key, kind] of Object.entries(cells)) {
      const c = parseKey(key);
      if (!c) continue;
      const ceil = above && above[key] ? top - SLAB : top;
      const [minY, maxY] = kind === 'beam' ? [ceil - BEAM, ceil] : [base, ceil];
      if (kind === 'wall') { raw.push(...wallPieces(scene.room, cells, floor, c).map(b => ({kind, level: L, key, ...b, minY, maxY}))); continue; }
      const p = cellCenter(scene.room, c.x, c.z), half = kind === 'column' ? CELL * 0.43 : CELL / 2;
      raw.push({kind, level: L, key, minX: p.x - half, maxX: p.x + half, minZ: p.z - half, maxZ: p.z + half, minY, maxY});
    }
    if (L > 0) {
      for (const key of Object.keys(floor)) {
        const c = parseKey(key);
        if (!c) continue;
        const p = cellCenter(scene.room, c.x, c.z);
        raw.push({kind: 'slab', level: L, key, minX: p.x - CELL / 2, maxX: p.x + CELL / 2, minZ: p.z - CELL / 2, maxZ: p.z + CELL / 2, minY: base - SLAB, maxY: base});
      }
    }
  }
  const holes = openingObjects(scene).map(o => ({box: openingBox(scene, o), depth: o.structural === 'wall' ? depthAxis(o) : null}));
  if (!holes.length) return raw;
  let solids = raw;
  for (const h of holes) solids = solids.flatMap(s => (overlaps3(s, h.box) ? subtractBox(s, throughBox(s, h)) : [s]));
  return solids;
}

/**
 * 牆的中心線位置（格子內）：牆厚 WALL，貼在地板那一側，牆的內面剛好對齊地板邊緣。
 * - 格子本身不是地板（外牆）：往相鄰的地板偏移；只有斜角有地板（轉角）時往斜角偏移。
 * - 格子本身是地板（舊存檔或隔間牆）：往外側（沒有地板的一側）偏移；四周都是地板時置中。
 */
export function wallPost(room, cells, floor, c) {
  const p = cellCenter(room, c.x, c.z), f = (dx, dz) => !!floor[cellKey(c.x + dx, c.z + dz)];
  const shift = CELL / 2 - WALL / 2;
  let ox = 0, oz = 0;
  if (!floor[cellKey(c.x, c.z)]) {
    ox = (f(1, 0) ? 1 : 0) - (f(-1, 0) ? 1 : 0);
    oz = (f(0, 1) ? 1 : 0) - (f(0, -1) ? 1 : 0);
    if (!ox && !oz && !f(1, 0) && !f(-1, 0) && !f(0, 1) && !f(0, -1)) {
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (f(dx, dz)) { ox = dx; oz = dz; break; }
    }
  } else {
    ox = (f(1, 0) ? 0 : 1) - (f(-1, 0) ? 0 : 1);
    oz = (f(0, 1) ? 0 : 1) - (f(0, -1) ? 0 : 1);
  }
  return {x: p.x + ox * shift, z: p.z + oz * shift};
}

/** 一格牆拆成薄牆方塊：中心的方柱＋往相鄰牆（或柱）延伸到格子邊緣的牆段，兩邊位置不同時補上轉接段。 */
function wallPieces(room, cells, floor, c) {
  const t = WALL / 2, post = wallPost(room, cells, floor, c), center = cellCenter(room, c.x, c.z);
  const out = [{minX: post.x - t, maxX: post.x + t, minZ: post.z - t, maxZ: post.z + t}];
  const joins = k => k === 'wall' || k === 'column';
  for (const [dx, dz] of NEIGHBORS) {
    const n = {x: c.x + dx, z: c.z + dz};
    if (!joins(cells[cellKey(n.x, n.z)])) continue;
    if (dx) {
      const edge = center.x + dx * CELL / 2;
      out.push({minX: Math.min(post.x, edge), maxX: Math.max(post.x, edge), minZ: post.z - t, maxZ: post.z + t});
      if (dx > 0 && cells[cellKey(n.x, n.z)] === 'wall') {
        const other = wallPost(room, cells, floor, n).z;
        if (Math.abs(other - post.z) > EPS) out.push({minX: edge - t, maxX: edge + t, minZ: Math.min(post.z, other) - t, maxZ: Math.max(post.z, other) + t});
      }
    } else {
      const edge = center.z + dz * CELL / 2;
      out.push({minX: post.x - t, maxX: post.x + t, minZ: Math.min(post.z, edge), maxZ: Math.max(post.z, edge)});
      if (dz > 0 && cells[cellKey(n.x, n.z)] === 'wall') {
        const other = wallPost(room, cells, floor, n).x;
        if (Math.abs(other - post.x) > EPS) out.push({minX: Math.min(post.x, other) - t, maxX: Math.max(post.x, other) + t, minZ: edge - t, maxZ: edge + t});
      }
    }
  }
  return out.filter(b => b.maxX - b.minX > EPS && b.maxZ - b.minZ > EPS);
}

/** 門窗牆片的厚度方向（世界座標軸）：旋轉 0°/180° 時沿 Z，90°/270° 時沿 X。 */
const depthAxis = obj => {
  const t = (obj.rotation || 0) * Math.PI / 180;
  return Math.abs(Math.cos(t)) >= Math.abs(Math.sin(t)) ? 'Z' : 'X';
};

/**
 * 挖空一定貫穿到另一側：門窗牆片沿厚度方向穿過整道牆／柱／梁；
 * 樓梯等其他元件碰到樓板或梁時，垂直穿過整個厚度。不會只挖一半留下凹槽。
 */
function throughBox(solid, hole) {
  const b = {...hole.box};
  if (solid.kind === 'slab' || (solid.kind === 'beam' && !hole.depth)) {
    b.minY = Math.min(b.minY, solid.minY);
    b.maxY = Math.max(b.maxY, solid.maxY);
  } else if (hole.depth) {
    const a = hole.depth;
    b['min' + a] = Math.min(b['min' + a], solid['min' + a]);
    b['max' + a] = Math.max(b['max' + a], solid['max' + a]);
  }
  return b;
}

// ---------------------------------------------------------------- 建築元件：吸附與不穿牆

/** 依模型名稱判斷建築元件種類：stairs 樓梯、floor 地板片、wall 門／窗／牆片（貼在牆上）。 */
export function structuralKind(model, label = '') {
  // 名稱裡有「樓梯」的（樓梯、轉角樓梯、鏤空樓梯…）都當樓梯處理
  if (/^stairs/i.test(model || '') || /樓梯/.test(label || '')) return 'stairs';
  if (/^floor/i.test(model || '')) return 'floor';
  if (/^(wall|doorway|paneling)/i.test(model || '')) return 'wall';
  return null;
}

const nearestAngle = (deg, options) => options.reduce((best, a) => {
  const d = v => Math.abs(((v - deg) % 360 + 540) % 360 - 180);
  return d(a) < d(best) ? a : best;
}, options[0]);

/** 讓外框邊緣對齊 0.5m 格線。 */
function snapToGrid(room, obj, rotation) {
  const f = objectFootprint({...obj, rotation}), ex = f.maxX - f.minX, ez = f.maxZ - f.minZ;
  // 尺寸不是 0.5m 的倍數時，最小邊或最大邊擇一對齊格線（取移動量小的那個），兩側都能貼齊牆面
  const axis = (p, e, o) => {
    const byMin = Math.round((p - e / 2 - o) / CELL) * CELL + o + e / 2;
    const byMax = Math.round((p + e / 2 - o) / CELL) * CELL + o - e / 2;
    return Math.abs(byMax - p) < Math.abs(byMin - p) ? byMax : byMin;
  };
  return [fixed(axis(obj.position[0], ex, -room.x / 2)), fixed(axis(obj.position[2], ez, -room.z / 2))];
}

/**
 * 建築元件自動吸附（不修改輸入，回傳 {position, rotation, size}）：
 * - 門、窗、牆片：找最近的牆，轉成與牆同方向並限制在這段牆的範圍內，不會突出牆外。
 *   開啟挖空時放在牆的正中間（牆會挖出剛好的洞）；關閉挖空時貼齊牆面外側。
 * - 樓梯、地板片：旋轉對齊 90°、外框對齊格線；樓梯上方有樓層時，高度自動調成樓層高度，走得上去。
 */
export function snapStructural(scene, obj, prev = null) {
  const kind = obj.structural, level = obj.level || 0, room = scene.room, cut = cutsSolids(scene, obj);
  let size = [...obj.size], rotation = obj.rotation, [x, , z] = obj.position;
  const clear = levelClearHeight(scene, level);
  if (kind === 'stairs' || kind === 'floor') {
    rotation = nearestAngle(rotation, [0, 90, 180, 270]);
    // 上面有樓層時，樓梯頂端剛好接到上層地板（每階約 H/11，走得上去）
    // 不挖空時天花板是完整的，樓梯只能到天花板下
    if (kind === 'stairs' && level < levelCount(scene) - 1) size = [size[0], fixed(cut ? room.y : clear), size[2]];
    [x, z] = snapToGrid(room, {...obj, size}, rotation);
    // 對齊格線後若碰到牆或柱，推到牆面內側（牆面剛好在格線上，不會挖出缺口）
    const walls = buildSolids({...scene, objects: []}).filter(s => s.level === level && (s.kind === 'wall' || s.kind === 'column'));
    // 有拖曳前的位置時推回原本那一側（不會被推到牆外）
    const ref = {...obj, size, rotation, level};
    const prevBox = prev && objectBox(scene, {...ref, position: [prev[0], 0, prev[2]]});
    const pos = pushOut(scene, ref, [x, 0, z], walls, prevBox);
    return {position: [pos[0], 0, pos[2]], rotation, size};
  }
  if (kind !== 'wall') return {position: [...obj.position], rotation, size};
  const {cells, floor} = levelMaps(scene, level);
  let best = null, bestD = 1.05;
  for (const [key, k] of Object.entries(cells)) {
    if (k !== 'wall') continue;
    const c = parseKey(key), p = wallPost(room, cells, floor, c), d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) { bestD = d; best = c; }
  }
  if (size[1] > clear) size[1] = fixed(clear);
  if (!best) return {position: [x, 0, z], rotation: nearestAngle(rotation, [0, 90, 180, 270]), size};
  const isWall = (cx, cz) => cells[cellKey(cx, cz)] === 'wall';
  const alongX = isWall(best.x - 1, best.z) || isWall(best.x + 1, best.z);
  const alongZ = isWall(best.x, best.z - 1) || isWall(best.x, best.z + 1);
  const runX = alongX && alongZ ? nearestAngle(rotation, [0, 90, 180, 270]) % 180 === 0 : alongX || !alongZ && nearestAngle(rotation, [0, 90]) === 0;
  // 關閉挖空時貼在物件所在的那一側（以牆格中心判斷，在格子內側就貼內面）
  const p = wallPost(room, cells, floor, best), mid = cellCenter(room, best.x, best.z);
  const w = size[0];
  if (cut && size[2] > CELL) size[2] = CELL;
  const d = size[2];
  if (runX) {
    rotation = nearestAngle(rotation, [0, 180]);
    let a = best.x, b = best.x;
    while (isWall(a - 1, best.z)) a--;
    while (isWall(b + 1, best.z)) b++;
    // 牆段兩端：端點格只有中心方柱（轉角另有往旁邊的牆段），以方柱外緣為界
    const min = wallPost(room, cells, floor, {x: a, z: best.z}).x - WALL / 2, max = wallPost(room, cells, floor, {x: b, z: best.z}).x + WALL / 2;
    x = max - min <= w ? (min + max) / 2 : clamp(x, min + w / 2, max - w / 2);
    z = cut ? p.z : p.z + (Math.sign(z - mid.z) || 1) * (WALL / 2 + d / 2);
  } else {
    rotation = nearestAngle(rotation, [90, 270]);
    let a = best.z, b = best.z;
    while (isWall(best.x, a - 1)) a--;
    while (isWall(best.x, b + 1)) b++;
    const min = wallPost(room, cells, floor, {x: best.x, z: a}).z - WALL / 2, max = wallPost(room, cells, floor, {x: best.x, z: b}).z + WALL / 2;
    z = max - min <= w ? (min + max) / 2 : clamp(z, min + w / 2, max - w / 2);
    x = cut ? p.x : p.x + (Math.sign(x - mid.x) || 1) * (WALL / 2 + d / 2);
  }
  return {position: [fixed(x), 0, fixed(z)], rotation, size};
}

/**
 * 物件不能穿過牆、柱、梁與天花板：把外框從重疊的方塊中往最短的方向推出去，並限制高度在該層淨高內。
 * 開啟挖空的建築元件不推（它們會挖空牆體）。回傳新的 position。
 */
export function resolveObject(scene, obj, solids = buildSolids(scene), prev = null) {
  const level = obj.level || 0, clear = levelClearHeight(scene, level);
  const y = obj.type === 'column' ? 0 : clampElevation({y: clear}, obj.position[1], obj.size[1]);
  let pos = [obj.position[0], y, obj.position[2]];
  // 物件之間也不能重疊（地板片除外：其他東西本來就放在它上面）
  const otherObjs = obj.structural === 'floor' ? [] : (scene.objects || [])
    .filter(o => o.id !== obj.id && (o.level || 0) === level && o.structural !== 'floor');
  // 堆疊：底面積不大於下方物件的頂面積、而且重心落在它上面，就放到它頂上
  pos = stackOn(scene, obj, pos, otherObjs, clear);
  const others = otherObjs.map(o => objectBox(scene, o));
  // 開啟挖空的建築元件本身就會挖空牆，柱子可以嵌在牆裡，都不推離牆；天花板由高度限制處理，水平方向推離同層的牆、柱、梁
  const walls = cutsSolids(scene, obj) || obj.type === 'column' ? [] : solids.filter(s => s.level === level && s.kind !== 'slab');
  const near = [...walls, ...others];
  if (!near.length) return clampObjectPosition(scene.room, {...obj, position: pos});
  // prev（拖曳前的位置）：推出時一律推回原本那一側，也不會一次跳過薄牆
  const prevPos = prev && [prev[0], pos[1], prev[2]];
  const prevBox = prevPos && objectBox(scene, {...obj, position: prevPos});
  pos = pushOut(scene, obj, pos, near, prevBox);
  if (hitsAny(scene, obj, pos, near, prevBox)) {
    // 推不出去：拖曳中就停在上一個合法位置（不會在幾個位置間來回閃），否則找最近的空位
    pos = prevPos && !hitsAny(scene, obj, prevPos, near) ? prevPos.map(fixed) : findFreeSpot(scene, obj, pos, near) || pos;
  }
  return pos;
}

/** 底面積（外框的水平面積）。 */
const footArea = o => { const f = objectFootprint(o); return (f.maxX - f.minX) * (f.maxZ - f.minZ); };
/** 可以當作「下方物件」的：一般家具與照片方塊（人體比例尺、柱子、門窗樓梯不行）。 */
const canSupport = o => (o.type === 'furniture' || o.type === 'photo') && !o.structural;

/**
 * 把物件疊到下方物件頂上（可以一路往上疊好幾層），放不下（超過天花板）就維持原高度，交給後面推開。
 * 只在與下方物件重疊、且物件底部比它的頂面低時才抬高；本來就懸在上面的不動。
 */
function stackOn(scene, obj, start, others, clear) {
  if (obj.type === 'column' || obj.type === 'figure' || obj.structural) return start;
  const pos = [...start], area = footArea(obj);
  for (let i = 0; i < 8; i++) {
    const box = objectBox(scene, {...obj, position: pos}), cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2;
    let lift = null;
    for (const o of others) {
      if (!canSupport(o)) continue;
      const b = objectBox(scene, o);
      if (!overlaps3(box, b)) continue;
      const inside = cx > b.minX && cx < b.maxX && cz > b.minZ && cz < b.maxZ;
      const top = o.position[1] + o.size[1];
      if (inside && area <= footArea(o) + EPS && top + obj.size[1] <= clear + EPS && (lift === null || top > lift)) lift = top;
    }
    if (lift === null || lift <= pos[1] + EPS) break;
    pos[1] = fixed(lift);
  }
  return pos;
}

const hitsAny = (scene, obj, pos, near, prevBox = null) => {
  const box = objectBox(scene, {...obj, position: pos});
  return near.some(s => overlaps3(box, s) || crossed(prevBox, box, s));
};
/** 從 prevBox 移到 box 的途中是否整個穿過了 s（拖太快時一格就跳過薄牆）。 */
function crossed(prevBox, box, s) {
  if (!prevBox || overlaps3(prevBox, s)) return false;
  const swept = {
    minX: Math.min(prevBox.minX, box.minX), maxX: Math.max(prevBox.maxX, box.maxX),
    minZ: Math.min(prevBox.minZ, box.minZ), maxZ: Math.max(prevBox.maxZ, box.maxZ),
    minY: Math.min(prevBox.minY, box.minY), maxY: Math.max(prevBox.maxY, box.maxY),
  };
  return overlaps3(swept, s);
}

/** 推不出去時（例如被夾在兩件家具之間），由近到遠找一個不重疊的位置。 */
function findFreeSpot(scene, obj, start, near) {
  const maxRing = Math.ceil(Math.max(scene.room.x, scene.room.z) / 0.25);
  for (let ring = 1; ring <= maxRing; ring++) {
    const n = ring * 8;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      let pos = [start[0] + Math.cos(a) * ring * 0.25, start[1], start[2] + Math.sin(a) * ring * 0.25];
      pos = clampObjectPosition(scene.room, {...obj, position: pos});
      pos[1] = start[1];
      if (!hitsAny(scene, obj, pos, near)) return pos.map(fixed);
    }
  }
  return null;
}

/** 把物件外框往最短的方向推出 near 方塊（最多 12 次），並留在工作區域內。 */
function pushOut(scene, obj, start, near, prevBox = null) {
  let pos = [...start];
  for (let i = 0; i < 12; i++) {
    const box = objectBox(scene, {...obj, position: pos});
    let worst = null, worstArea = -1;
    for (const s of near) {
      if (!overlaps3(box, s) && !crossed(prevBox, box, s)) continue;
      const area = Math.max(0, Math.min(box.maxX, s.maxX) - Math.max(box.minX, s.minX)) * Math.max(0, Math.min(box.maxZ, s.maxZ) - Math.max(box.minZ, s.minZ));
      if (area > worstArea) { worstArea = area; worst = s; }
    }
    if (!worst) break;
    const pushes = [
      [box.maxX - worst.minX, 0, -1, !prevBox || prevBox.maxX <= worst.minX + EPS],
      [worst.maxX - box.minX, 0, 1, !prevBox || prevBox.minX >= worst.maxX - EPS],
      [box.maxZ - worst.minZ, 2, -1, !prevBox || prevBox.maxZ <= worst.minZ + EPS],
      [worst.maxZ - box.minZ, 2, 1, !prevBox || prevBox.minZ >= worst.maxZ - EPS],
    ];
    // 有拖曳前的位置時，只往物件原本所在的那一側推（不會被推到牆的另一邊）
    const allowed = pushes.filter(p => p[3]);
    const [amount, axis, dir] = (allowed.length ? allowed : pushes).reduce((a, b) => (b[0] < a[0] ? b : a));
    pos[axis] += dir * (amount + EPS);
    const y = pos[1];
    pos = clampObjectPosition(scene.room, {...obj, position: pos});
    pos[1] = y;
  }
  return pos.map(fixed);
}

// ---------------------------------------------------------------- 第一人稱物理（跳躍、蹲下、樓梯、多樓層）
// world = {room, solids, groundAt?(x, z, r, maxY) → {y, stairs} | null, blocked?(x, z, r, y0, y1, stairY0) → bool}
// solids 為牆柱梁樓板（AABB）；groundAt / blocked 由畫面端以模型實際形狀實作（樓梯每一階、桌面等）。

export const bodyHeight = crouch => (crouch ? PLAYER.crouchEye : PLAYER.eye) + PLAYER.headroom;

const circleHitsBox = (x, z, r, b) => {
  const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return dx * dx + dz * dz < r * r - 1e-9;
};

/** (x, z) 下方、高度不超過 maxY 的最高支撐面：地面 0、樓板或牆柱頂、物件表面。 */
export function supportAt(world, x, z, r, maxY) {
  let best = {y: 0, stairs: false};
  for (const s of world.solids) {
    if (s.maxY <= maxY + EPS && s.maxY > best.y && circleHitsBox(x, z, r, s)) best = {y: s.maxY, stairs: false};
  }
  const g = world.groundAt?.(x, z, r, maxY);
  if (g && g.y > best.y) best = g;
  return best;
}

/** 半徑 r、高度 [y0, y1] 的身體是否會碰到東西（樓梯只檢查 stairY0 以上，讓腳可以踩上階梯）。 */
export function spanBlocked(world, x, z, r, y0, y1, stairY0 = y0) {
  const hx = world.room.x / 2, hz = world.room.z / 2;
  if (x - r < -hx || x + r > hx || z - r < -hz || z + r > hz) return true;
  for (const s of world.solids) {
    if (s.minY < y1 - EPS && s.maxY > y0 + EPS && circleHitsBox(x, z, r, s)) return true;
  }
  return !!world.blocked?.(x, z, r, y0, y1, stairY0);
}

/**
 * 前進一個影格。p = {x, y（腳底高度）, z, vy, grounded, crouch}；
 * input = {dx, dz（這一格要移動的距離）, jump, crouch}。回傳新的 p（含 bumped：水平方向被擋住）。
 */
export function stepPlayer(world, p, input, dt) {
  const r = PLAYER.radius, g = PLAYER.gravity;
  let {x, y, z, vy, grounded, crouch, onStairs = false} = p, bumped = false;
  // 蹲下／站起：站起來時頭上要有空間
  if (input.crouch) crouch = true;
  else if (crouch && !spanBlocked(world, x, z, r, y + bodyHeight(true) - EPS, y + bodyHeight(false))) crouch = false;
  const h = bodyHeight(crouch);
  // 已經卡在東西裡（例如舊存檔）時，允許往外走出來，不會整個動彈不得
  const inside = () => spanBlocked(world, x, z, r, y + PLAYER.step, y + h, y + PLAYER.stairStep);
  const tryMove = (nx, nz) => {
    // 身體圓柱碰到的面都算腳下（踩在邊緣也站得住，樓梯頂接樓板不會卡住）
    const sup = supportAt(world, nx, nz, r, y + (grounded ? PLAYER.stairStep : 0.02));
    const rise = sup.y - y;
    // 在樓梯（斜坡）上或要踏上樓梯時，可以跨上一階的高度；平地只能跨過很矮的高低差
    if (rise > (sup.stairs || onStairs ? PLAYER.stairStep : PLAYER.step) + EPS && grounded) return false;
    const feet = grounded ? Math.max(y, sup.y) : y;
    if (spanBlocked(world, nx, nz, r, feet + PLAYER.step, feet + h, feet + PLAYER.stairStep) && !inside()) return false;
    x = nx; z = nz;
    if (grounded) { y = feet; onStairs = sup.stairs && sup.y >= feet - EPS; }
    return true;
  };
  if (input.dx && !tryMove(x + input.dx, z)) bumped = true;
  if (input.dz && !tryMove(x, z + input.dz)) bumped = true;
  if (input.jump && grounded) { vy = Math.sqrt(2 * g * PLAYER.jump); grounded = false; onStairs = false; }
  vy -= g * dt;
  let ny = y + vy * dt;
  if (vy > 0) {
    if (spanBlocked(world, x, z, r, y + h - EPS, ny + h)) { ny = y; vy = 0; }
  } else {
    const sup = supportAt(world, x, z, r, y + 0.02);
    // 原本站著、腳下的面只低一階以內（下樓梯）→ 直接貼著走下去
    if (ny <= sup.y || (grounded && sup.y >= y - PLAYER.stairStep - EPS)) { ny = sup.y; vy = 0; grounded = true; onStairs = sup.stairs; }
    else { grounded = false; onStairs = false; }
  }
  return {x, y: Math.max(0, ny), z, vy, grounded, crouch, onStairs, bumped};
}

/** 身體是否卡在東西裡面（站姿或蹲姿的身體範圍與牆、物件重疊）。 */
export function isEmbedded(world, p) {
  return spanBlocked(world, p.x, p.z, PLAYER.radius, p.y + PLAYER.step, p.y + bodyHeight(p.crouch), p.y + PLAYER.stairStep);
}

/** 往 8 個方向都走不動（例如跳進太小的洞裡）。 */
export function isTrapped(world, p) {
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const n = stepPlayer(world, {...p, vy: 0}, {dx: Math.cos(a) * 0.05, dz: Math.sin(a) * 0.05, crouch: p.crouch}, 1e-4);
    if (Math.hypot(n.x - p.x, n.z - p.z) > 0.01) return false;
  }
  return true;
}

/**
 * 由近到遠找一個站得直的位置（同一層、不會掉到下一層），回傳 {x, y, z} 或 null。
 * free 為 true 時，還要是走得出去的位置。
 * 用於進入第一人稱的起點，以及卡住時自動脫困。
 */
export function findStandSpot(world, x, y, z, maxRing = 30, free = false) {
  const r = PLAYER.radius;
  for (let ring = 0; ring <= maxRing; ring++) {
    const n = ring ? ring * 8 : 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, px = x + Math.cos(a) * ring * 0.1, pz = z + Math.sin(a) * ring * 0.1;
      const sup = supportAt(world, px, pz, r, y + PLAYER.stairStep);
      if (sup.y < y - 1.5) continue;
      if (spanBlocked(world, px, pz, r, sup.y + PLAYER.step, sup.y + bodyHeight(false), sup.y + PLAYER.stairStep)) continue;
      // free：還要能往外走（脫困時不要又落在同一個小洞裡）
      if (free && isTrapped(world, {x: px, y: sup.y, z: pz, vy: 0, grounded: true, crouch: false})) continue;
      return {x: px, y: sup.y, z: pz};
    }
  }
  return null;
}

// ---------------------------------------------------------------- 樓梯斜坡
// 樓梯外觀仍是一階一階的模型，但第一人稱的碰撞把它當成一條斜坡：可以順順地直接走上去。

/**
 * 樓梯物件的斜坡（世界座標）。axis 是模型往上爬的本地軸 'x' 或 'z'，sign 為 +1／−1（高的一端在該軸正向或負向）。
 * 回傳 {x0, z0（低端中心）, ux, uz（往上爬的方向）, len, half（半寬）, minY, rise}。
 */
export function stairsRamp(scene, obj, axis = 'x', sign = 1) {
  const t = (obj.rotation || 0) * Math.PI / 180;
  // three.js 繞 Y 旋轉：本地 X → (cos, −sin)，本地 Z → (sin, cos)
  const [ax, az] = axis === 'x' ? [Math.cos(t), -Math.sin(t)] : [Math.sin(t), Math.cos(t)];
  const ux = ax * sign, uz = az * sign;
  const len = axis === 'x' ? obj.size[0] : obj.size[2], half = (axis === 'x' ? obj.size[2] : obj.size[0]) / 2;
  const [cx, , cz] = obj.position;
  return {x0: cx - ux * len / 2, z0: cz - uz * len / 2, ux, uz, len, half, minY: levelBase(scene, obj.level || 0) + obj.position[1], rise: obj.size[1]};
}

/** (x, z) 離斜坡最近的點：回傳 {h（該點斜坡高度）, dist（水平距離，0 表示在樓梯上方）}。 */
export function rampSample(ramp, x, z) {
  const rx = x - ramp.x0, rz = z - ramp.z0;
  const a = rx * ramp.ux + rz * ramp.uz, c = -rx * ramp.uz + rz * ramp.ux;
  const ca = clamp(a, 0, ramp.len), cc = clamp(c, -ramp.half, ramp.half);
  return {h: ramp.minY + ramp.rise * ca / ramp.len, dist: Math.hypot(a - ca, c - cc)};
}

/** 以方塊表示物件的 world 函式（測試與備援用）：boxes = [{minX..maxY, stairs?}]，或 {ramp}（樓梯斜坡）。 */
export function boxWorld(room, solids, boxes) {
  return {
    room, solids,
    groundAt(x, z, r, maxY) {
      let best = null;
      for (const b of boxes) {
        if (b.ramp) {
          const s = rampSample(b.ramp, x, z);
          if (s.dist < r && s.h <= maxY + EPS && (!best || s.h > best.y)) best = {y: s.h, stairs: true};
        } else if (b.maxY <= maxY + EPS && circleHitsBox(x, z, r, b) && (!best || b.maxY > best.y)) best = {y: b.maxY, stairs: !!b.stairs};
      }
      return best;
    },
    blocked(x, z, r, y0, y1, stairY0) {
      return boxes.some(b => {
        if (b.ramp) { const s = rampSample(b.ramp, x, z); return s.dist < r && b.ramp.minY < y1 - EPS && s.h > stairY0 + EPS; }
        return circleHitsBox(x, z, r, b) && b.minY < y1 - EPS && b.maxY > (b.stairs ? stairY0 : y0) + EPS;
      });
    },
  };
}

// ---------------------------------------------------------------- 照片方塊

/** 照片在 face（寬 boxW、高 boxH）上的繪製方式：cover 裁切填滿、contain 完整顯示留邊。 */
export function fitRect(imgW, imgH, boxW, boxH, mode = 'cover') {
  const ir = imgW / imgH, br = boxW / boxH;
  if (mode === 'contain') {
    const s = Math.min(boxW / imgW, boxH / imgH), dw = imgW * s, dh = imgH * s;
    return {sx: 0, sy: 0, sw: imgW, sh: imgH, dx: (boxW - dw) / 2, dy: (boxH - dh) / 2, dw, dh};
  }
  if (ir > br) {
    const sw = imgH * br;
    return {sx: (imgW - sw) / 2, sy: 0, sw, sh: imgH, dx: 0, dy: 0, dw: boxW, dh: boxH};
  }
  const sh = imgW / br;
  return {sx: 0, sy: (imgH - sh) / 2, sw: imgW, sh, dx: 0, dy: 0, dw: boxW, dh: boxH};
}

/** BoxGeometry 材質順序：+X, -X, +Y, -Y, +Z(正面), -Z(背面)。 */
export function photoFaceIndices(face) {
  return {front: [4], back: [5], both: [4, 5], all: [0, 1, 2, 3, 4, 5]}[face] || [4];
}

/** 依圖片比例帶入預設寬高（寬 1m）。 */
export function defaultPhotoSize(aspect, width = 1) {
  const a = aspect > 0 ? aspect : 1;
  return {w: fixed(width), h: fixed(clamp(width / a, 0.05, 6)), d: 0.05};
}

// ---------------------------------------------------------------- 色票角色

export function defaultRoles(length = 5) {
  const n = Math.max(1, length);
  return Object.fromEntries(ROLE_KEYS.map((k, i) => [k, i % n]));
}

export function normalizeRoles(roles, length) {
  const base = defaultRoles(length);
  if (!roles || typeof roles !== 'object') return base;
  return Object.fromEntries(ROLE_KEYS.map(k => {
    const v = roles[k];
    return [k, Number.isInteger(v) && v >= 0 && v < length ? v : base[k]];
  }));
}

/** 角色 → 實際色碼。 */
export function roleColors(colors, roles) {
  const list = (colors || []).filter(isHex);
  if (!list.length) return null;
  const r = normalizeRoles(roles, list.length);
  return Object.fromEntries(ROLE_KEYS.map(k => [k, list[r[k]].toUpperCase()]));
}

/**
 * 依角色上色，回傳新場景（不修改輸入）。
 * - 跳過 locked 物件。
 * - 單色模式直接換色；原色／多材質模式只換「主材質」，保留其他材質（避免整件被蓋成一色）。
 * - 照片方塊以 accent 為預設角色，顏色作用在邊框。
 */
export function applyPaletteToScene(scene, colors, roles) {
  const rc = roleColors(colors, roles);
  if (!rc) return scene;
  const next = cloneScene(scene);
  next.surfaces = {wall: rc.wall, floor: rc.floor};
  next.objects = next.objects.map(o => {
    if (o.locked) return o;
    const c = rc[o.role] || rc.primary;
    if (o.type === 'furniture' && o.colorMode !== 'single' && o.mainMaterial) {
      return {...o, colorMode: 'multi', materials: {...o.materials, [o.mainMaterial]: c}, color: c};
    }
    return {...o, colorMode: 'single', color: c};
  });
  return next;
}

// ---------------------------------------------------------------- 場景資料

export function defaultScene(roomInput) {
  const {room, floor, cells} = layoutRoom(roomInput);
  return {
    version: SCENE_VERSION,
    room,
    floor,
    cells,
    levels: [],
    build: {snap: true, cut: true},
    objects: [],
    surfaces: {...DEFAULT_SURFACES},
    palette: {source: 'current', roles: defaultRoles(5)},
    camera: null,
  };
}

/** 新的柱子物件（預設方柱，從地板到天花板）。 */
export function makeColumn({id, level = 0, x = 0, z = 0, height = 3, shape = 'square', diameter = 0.4, color = DEFAULT_SURFACES.wall}) {
  const column = {shape, diameter: fixed(clamp(diameter, COLUMN_DIAMETER[0], COLUMN_DIAMETER[1]))};
  return {
    id, type: 'column', label: '柱子', position: [fixed(x), 0, fixed(z)], rotation: 0, size: columnSize(column, height),
    colorMode: 'single', color, materials: {}, role: 'secondary', locked: true, level, column,
  };
}

export const cloneScene = scene => JSON.parse(JSON.stringify(scene));

let idCounter = 0;
export function newId(prefix = 'o') {
  idCounter = (idCounter + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

const text = (v, max = 200) => typeof v === 'string' && v.length <= max;
const vec3 = (v, fallback) => (Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(Number(n))) ? v.map(Number) : fallback);

function normalizeObject(o, room, assets, levels = 1) {
  if (!o || typeof o !== 'object' || !OBJECT_TYPES.includes(o.type)) throw Error('物件類型無效。');
  if (!text(o.id, 80) || !o.id) throw Error('物件編號無效。');
  if (o.type === 'furniture' && !(text(o.model, 120) && /^[\w-]+\.glb$/i.test(o.model))) throw Error('家具模型名稱無效。');
  const size = vec3(o.size, null);
  if (!size || size.some(n => n <= 0 || n > 60)) throw Error('物件尺寸無效。');
  const pos = vec3(o.position, [0, 0, 0]);
  const half = Math.max(room.x, room.z);
  const out = {
    id: o.id,
    type: o.type,
    label: text(o.label, 80) ? o.label : o.type,
    position: [clamp(pos[0], -half, half), clamp(pos[1], 0, room.y), clamp(pos[2], -half, half)],
    rotation: ((num(o.rotation, 0) % 360) + 360) % 360,
    size,
    colorMode: ['original', 'single', 'multi'].includes(o.colorMode) ? o.colorMode : 'original',
    color: isHex(o.color) ? o.color.toUpperCase() : '#F6C9DC',
    materials: {},
    role: OBJECT_ROLES.includes(o.role) ? o.role : (o.type === 'photo' ? 'accent' : 'primary'),
    locked: o.locked === true,
    level: Number.isInteger(o.level) && o.level >= 0 && o.level < levels ? o.level : 0,
  };
  if (o.type === 'column') {
    out.column = {
      shape: COLUMN_SHAPES[o.column?.shape] ? o.column.shape : 'square',
      diameter: fixed(clamp(num(o.column?.diameter, 0.4), COLUMN_DIAMETER[0], COLUMN_DIAMETER[1])),
    };
  }
  if (o.type === 'furniture' && STRUCTURAL_KINDS.includes(o.structural)) {
    out.structural = o.structural;
    out.cut = o.cut !== false;
  } else if (o.type === 'furniture' && structuralKind(o.model, o.label) === 'stairs') {
    // 舊存檔中名稱有「樓梯」但沒標成建築元件的，補上
    out.structural = 'stairs';
    out.cut = true;
  }
  const base = vec3(o.baseSize, null);
  if (base && base.every(n => n > 0 && n <= 60)) out.baseSize = base;
  if (o.materials && typeof o.materials === 'object') {
    for (const [k, v] of Object.entries(o.materials)) if (text(k, 60) && isHex(v)) out.materials[k] = v.toUpperCase();
  }
  if (o.type === 'furniture') {
    out.model = o.model;
    if (text(o.mainMaterial, 60)) out.mainMaterial = o.mainMaterial;
  }
  if (o.type === 'photo') {
    const p = o.photo || {};
    if (!text(p.asset, 80) || !p.asset) throw Error('照片方塊缺少圖片。');
    if (assets && !assets[p.asset]) throw Error('照片方塊的圖片資料遺失。');
    out.photo = {
      asset: p.asset,
      face: PHOTO_FACES.includes(p.face) ? p.face : 'front',
      fit: PHOTO_FITS.includes(p.fit) ? p.fit : 'cover',
      aspect: num(p.aspect, 1) > 0 ? num(p.aspect, 1) : 1,
    };
  }
  return out;
}

/**
 * 驗證並正規化場景資料（含 assets 時一併檢查）。無效時丟出 Error，呼叫端應保留現有場景。
 * @returns {{scene: object, assets: object}}
 */
export function validateScene(input) {
  if (!input || typeof input !== 'object' || ![1, 2, SCENE_VERSION].includes(input.version)) throw Error('不是有效的 3D 場景檔（版本不符）。');
  if (!input.room || typeof input.room !== 'object') throw Error('缺少房間尺寸。');
  if (!input.cells || typeof input.cells !== 'object' || Array.isArray(input.cells)) throw Error('格局資料格式錯誤。');
  const raw = input.version === 1 ? migrateV1(input) : input;
  const room = normalizeWorkspace(raw.room);
  const cells = {};
  for (const [k, v] of Object.entries(raw.cells)) {
    const c = parseKey(k);
    if (!c || !CELL_KINDS.includes(v)) throw Error('格局資料格式錯誤。');
    if (inGrid(room, c)) cells[k] = v;
  }
  if (!raw.floor || typeof raw.floor !== 'object' || Array.isArray(raw.floor)) throw Error('地板資料格式錯誤。');
  const floor = {};
  for (const k of Object.keys(raw.floor)) {
    const c = parseKey(k);
    if (!c) throw Error('地板資料格式錯誤。');
    if (inGrid(room, c)) floor[k] = 1;
  }
  const readMaps = l => {
    if (!l || typeof l !== 'object' || !l.floor || !l.cells || typeof l.floor !== 'object' || typeof l.cells !== 'object' || Array.isArray(l.floor) || Array.isArray(l.cells)) throw Error('樓層資料格式錯誤。');
    const f = {}, c = {};
    for (const k of Object.keys(l.floor)) { const p = parseKey(k); if (!p) throw Error('樓層資料格式錯誤。'); if (inGrid(room, p)) f[k] = 1; }
    for (const [k, v] of Object.entries(l.cells)) { const p = parseKey(k); if (!p || !CELL_KINDS.includes(v)) throw Error('樓層資料格式錯誤。'); if (inGrid(room, p)) c[k] = v; }
    return {floor: f, cells: c, display: LEVEL_DISPLAYS.includes(l.display) ? l.display : 'show'};
  };
  if (raw.levels !== undefined && (!Array.isArray(raw.levels) || raw.levels.length > MAX_LEVELS - 1)) throw Error('樓層資料格式錯誤。');
  const levels = (raw.levels || []).map(readMaps);
  const build = {snap: raw.build?.snap !== false, cut: raw.build?.cut !== false};
  const assets = {};
  if (raw.assets !== undefined) {
    if (!raw.assets || typeof raw.assets !== 'object') throw Error('圖片資料格式錯誤。');
    for (const [k, v] of Object.entries(raw.assets)) {
      if (!text(k, 80) || typeof v !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(v)) throw Error('圖片資料格式錯誤。');
      assets[k] = v;
    }
  }
  if (!Array.isArray(raw.objects) || raw.objects.length > MAX_OBJECTS) throw Error('物件清單格式錯誤。');
  // 人體比例尺只能有一個（第一人稱的起點），多的捨棄
  let figures = 0;
  const objects = raw.objects
    .map(o => normalizeObject(o, room, raw.assets !== undefined ? assets : null, levels.length + 1))
    .filter(o => o.type !== 'figure' || figures++ === 0);
  // 舊版的柱子是格局中的一格，改成可以選取、換造型的柱子物件
  const maps = [{cells}, ...levels];
  maps.forEach((m, L) => {
    for (const [k, v] of Object.entries(m.cells)) {
      if (v !== 'column') continue;
      delete m.cells[k];
      const c = parseKey(k), p = cellCenter(room, c.x, c.z);
      if (objects.length >= MAX_OBJECTS) continue;
      objects.push(makeColumn({id: `col${L}-${k.replace(':', '-')}`, level: L, x: p.x, z: p.z, height: room.y - (L < levels.length ? SLAB : 0), diameter: CELL * 0.86}));
    }
  });
  if (new Set(objects.map(o => o.id)).size !== objects.length) throw Error('物件編號重複。');
  const surfaces = {
    wall: isHex(raw.surfaces?.wall) ? raw.surfaces.wall.toUpperCase() : DEFAULT_SURFACES.wall,
    floor: isHex(raw.surfaces?.floor) ? raw.surfaces.floor.toUpperCase() : DEFAULT_SURFACES.floor,
  };
  const palette = {
    source: text(raw.palette?.source, 200) ? raw.palette.source : 'current',
    roles: normalizeRoles(raw.palette?.roles, 5),
  };
  let camera = null;
  const cp = vec3(raw.camera?.position, null), ct = vec3(raw.camera?.target, null);
  if (cp && ct) camera = {position: cp, target: ct, view: raw.camera.view === 'top' ? 'top' : 'persp'};
  return {scene: {version: SCENE_VERSION, room, floor, cells, levels, build, objects, surfaces, palette, camera}, assets};
}

/**
 * v1（矩形房間、整個範圍都是地板）→ v2。工作區域取整數公尺；奇數格時多出的半格放在 +X／+Z 側，
 * 原本的格子索引不變，因此世界座標整體平移 -(新寬-舊寬)/2，物件與相機一起平移。
 */
function migrateV1(v1) {
  const old = normalizeRoom(v1.room), room = normalizeWorkspace(old);
  const {nx, nz} = gridSize(old);
  const floor = {};
  for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) floor[cellKey(x, z)] = 1;
  const sx = -(room.x - old.x) / 2, sz = -(room.z - old.z) / 2;
  const shift = p => (Array.isArray(p) && p.length === 3 ? [Number(p[0]) + sx, p[1], Number(p[2]) + sz] : p);
  const objects = Array.isArray(v1.objects) ? v1.objects.map(o => (o && typeof o === 'object' ? {...o, position: shift(o.position)} : o)) : v1.objects;
  const camera = v1.camera && typeof v1.camera === 'object' ? {...v1.camera, position: shift(v1.camera.position), target: shift(v1.camera.target)} : null;
  return {...v1, version: SCENE_VERSION, room, floor, objects, camera};
}

/** 只保留場景實際引用到的圖片。 */
export function usedAssets(scene, assets) {
  const out = {};
  for (const o of scene.objects) if (o.type === 'photo' && assets[o.photo.asset]) out[o.photo.asset] = assets[o.photo.asset];
  return out;
}

/** 存檔／匯出用：場景＋引用到的圖片。 */
export function serializeScene(scene, assets = {}) {
  return {...cloneScene(scene), assets: usedAssets(scene, assets)};
}

/** 復原／重做用的快照：不含相機與圖片（圖片另存在 assets，避免每步複製大量 dataURL）。 */
export function snapshotOf(scene) {
  const {camera, ...rest} = scene;
  return JSON.stringify(rest);
}

// ---------------------------------------------------------------- 復原／重做

export function createHistory(limit = 50) {
  let past = [], present = null, future = [];
  return {
    reset(snap) { past = []; future = []; present = snap; },
    /** 記錄新狀態；與目前相同時回傳 false。 */
    commit(snap) {
      if (snap === present) return false;
      if (present !== null) past.push(present);
      if (past.length > limit) past.shift();
      present = snap;
      future = [];
      return true;
    },
    undo() {
      if (!past.length) return null;
      future.push(present);
      present = past.pop();
      return present;
    },
    redo() {
      if (!future.length) return null;
      past.push(present);
      present = future.pop();
      return present;
    },
    get present() { return present; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get size() { return past.length; },
  };
}
