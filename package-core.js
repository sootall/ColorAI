// 包裝展開圖（刀模）幾何：純函式，不依賴 DOM／Fabric／Three，可用 node:test 測試。
// 單位 mm，座標 y 向下（與畫布相同），印刷面朝上。
//
// buildDieline(template, params) →
//   {template, faces:[{id,name,polygon,kind,layer,up,piece}], folds:[{from,to,line,type,angle,dihedral}],
//    cuts:[[[x,y],...]], glueTabs:[faceId], pieces:[{id,root,place}], bounds:{w,h}, fold3d}
//   - angle：從攤平開始要轉的角度（度）；dihedral：摺好後兩面的內側夾角。
//   - layer：0＝外層，數字越大越靠內（3D 預覽用來避免面片重疊閃爍）。
//   - up：在這個面上放置物件時，讓物件「正著看」要旋轉的角度（度）。

const DEG = 180 / Math.PI;
const EPS = 1e-6;

// ---------------------------------------------------------------------------
// 向量工具
// ---------------------------------------------------------------------------

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = a => Math.hypot(a[0], a[1]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const round = v => Math.round(v * 1e6) / 1e6;

export function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}
export function polygonBounds(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
}
export function polygonArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += cross(poly[i], poly[(i + 1) % poly.length]);
  return Math.abs(s) / 2;
}
export function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 從邊 p1→p2 往外（離開 inner 點的方向）長出梯形：depth 深、兩端內縮 i1／i2。 */
function flapOn(p1, p2, depth, i1, i2, inner) {
  const t = norm(sub(p2, p1));
  let n = [-t[1], t[0]];
  if (dot(n, sub(lerp(p1, p2, 0.5), inner)) < 0) n = mul(n, -1);
  return [p1, p2, add(add(p2, mul(n, depth)), mul(t, -i2)), add(add(p1, mul(n, depth)), mul(t, i1))];
}
/** 從邊 p1→p2 往外長出三角形（頂點在中垂線上距離 h）。 */
function triangleOn(p1, p2, h, inner) {
  const t = norm(sub(p2, p1));
  let n = [-t[1], t[0]];
  if (dot(n, sub(lerp(p1, p2, 0.5), inner)) < 0) n = mul(n, -1);
  return [p1, p2, add(lerp(p1, p2, 0.5), mul(n, h))];
}
/** 正 n 邊形：以邊 p1→p2 為一邊、往 inner 的反方向長出。 */
function regularOn(p1, p2, sides, inner) {
  const t = norm(sub(p2, p1)), a = len(sub(p2, p1));
  let n = [-t[1], t[0]];
  if (dot(n, sub(lerp(p1, p2, 0.5), inner)) < 0) n = mul(n, -1);
  const pts = [p1, p2];
  let dir = t, cur = p2;
  const turn = 2 * Math.PI / sides;
  // 轉向朝 n 的那一側
  const sign = cross(t, n) > 0 ? 1 : -1;
  for (let i = 2; i < sides; i++) {
    const c = Math.cos(turn * sign), s = Math.sin(turn * sign);
    dir = [dir[0] * c - dir[1] * s, dir[0] * s + dir[1] * c];
    cur = add(cur, mul(dir, a));
    pts.push(cur);
  }
  return pts;
}
/** 「正著看」的旋轉角：從底邊中點指向 top 點的方向，相對畫面上方。 */
const upAngle = (base1, base2, top) => {
  const v = sub(top, lerp(base1, base2, 0.5));
  return round(Math.atan2(v[0], -v[1]) * DEG);
};
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

function builder() {
  const faces = [], folds = [];
  return {
    faces, folds,
    face(id, name, polygon, opts = {}) {
      faces.push({id, name, polygon, kind: opts.kind || 'panel', layer: opts.layer || 0, up: opts.up || 0, piece: opts.piece || 'main'});
      return id;
    },
    /** order：摺疊動畫的階段（0 先摺；例如防塵翼 1、蓋子 2）。 */
    fold(from, to, a, b, angle, order = 0) {
      folds.push({from, to, line: [a, b], type: 'mountain', angle: round(angle), dihedral: round(180 - angle), order});
    },
    get(id) { return faces.find(f => f.id === id); },
  };
}

// ---------------------------------------------------------------------------
// 模板
// ---------------------------------------------------------------------------

/** 插舌式長方體（正方體也用這個）：左側｜正面｜右側｜背面｜黏貼，頂蓋接背面、底蓋接正面。 */
function tuckBox(b, {l, w, h, glue, tuck}) {
  const dust = Math.min(l * 0.42, w * 0.75);
  const T = w + tuck;
  const xs = [0, w, w + l, 2 * w + l, 2 * w + 2 * l];
  b.face('left', '左側', rect(xs[0], T, w, h));
  b.face('front', '正面', rect(xs[1], T, l, h));
  b.face('right', '右側', rect(xs[2], T, w, h));
  b.face('back', '背面', rect(xs[3], T, l, h));
  const gi = Math.min(glue * 0.8, h * 0.15);
  b.face('glue', '黏貼', flapOn([xs[4], T], [xs[4], T + h], glue, gi, gi, [xs[3], T + h / 2]), {kind: 'glue', layer: 1});
  b.fold('front', 'left', [xs[1], T], [xs[1], T + h], 90);
  b.fold('front', 'right', [xs[2], T], [xs[2], T + h], 90);
  b.fold('right', 'back', [xs[3], T], [xs[3], T + h], 90);
  b.fold('back', 'glue', [xs[4], T], [xs[4], T + h], 90);
  // 頂蓋＋插舌（接背面上緣）
  b.face('top', '頂蓋', rect(xs[3], T - w, l, w), {up: 180});
  b.fold('back', 'top', [xs[3], T], [xs[4], T], 90, 2);
  const ti = Math.min(tuck * 0.35, l * 0.15);
  b.face('top-tuck', '插舌', flapOn([xs[3], T - w], [xs[4], T - w], tuck, ti, ti, [xs[3] + l / 2, T]), {kind: 'tuck', layer: 1, up: 180});
  b.fold('top', 'top-tuck', [xs[3], T - w], [xs[4], T - w], 90, 2);
  // 底蓋＋插舌（接正面下緣）
  const B = T + h;
  b.face('bottom', '底部', rect(xs[1], B, l, w));
  b.fold('front', 'bottom', [xs[1], B], [xs[2], B], 90, 2);
  b.face('bottom-tuck', '插舌', flapOn([xs[1], B + w], [xs[2], B + w], tuck, ti, ti, [xs[1] + l / 2, B]), {kind: 'tuck', layer: 1});
  b.fold('bottom', 'bottom-tuck', [xs[1], B + w], [xs[2], B + w], 90, 2);
  // 防塵翼（兩側上下）
  const di = Math.min(dust * 0.35, w * 0.25);
  for (const [side, x] of [['left', xs[0]], ['right', xs[2]]]) {
    b.face(`${side}-dust-top`, '防塵翼', flapOn([x, T], [x + w, T], dust, di, di, [x + w / 2, T + h / 2]), {kind: 'dust', layer: 1});
    b.fold(side, `${side}-dust-top`, [x, T], [x + w, T], 90, 1);
    b.face(`${side}-dust-bottom`, '防塵翼', flapOn([x, B], [x + w, B], dust, di, di, [x + w / 2, T + h / 2]), {kind: 'dust', layer: 1});
    b.fold(side, `${side}-dust-bottom`, [x, B], [x + w, B], 90, 1);
  }
  return {pieces: [{id: 'main', root: 'front'}]};
}

/** 天地盒：盒身與盒蓋兩片，各為十字形加四個角的黏貼片。 */
function trayLid(b, {l, w, h, lid, glue, thickness}) {
  const piece = (prefix, name, L, W, H, ox) => {
    const tab = Math.min(glue, H * 0.95, W * 0.4);
    const base = `${prefix}-base`;
    b.face(base, name === '盒身' ? '盒底' : '盒蓋頂面', rect(ox + H, H, L, W), {piece: prefix});
    const walls = [
      [`${prefix}-n`, `${name}・後側`, rect(ox + H, 0, L, H), [ox + H, H], [ox + H + L, H], 180],
      [`${prefix}-s`, `${name}・前側`, rect(ox + H, H + W, L, H), [ox + H, H + W], [ox + H + L, H + W], 0],
      [`${prefix}-w`, `${name}・左側`, rect(ox, H, H, W), [ox + H, H], [ox + H, H + W], 90],
      [`${prefix}-e`, `${name}・右側`, rect(ox + H + L, H, H, W), [ox + H + L, H], [ox + H + L, H + W], -90],
    ];
    for (const [id, label, poly, a, c, up] of walls) {
      b.face(id, label, poly, {piece: prefix, up});
      b.fold(base, id, a, c, 90);
    }
    // 黏貼片接在前後側的左右兩端，摺進去貼在左右側內面
    const ti = Math.min(tab * 0.6, H * 0.2);
    for (const [wall, y0] of [[`${prefix}-n`, 0], [`${prefix}-s`, H + W]]) {
      const inner = [ox + H + L / 2, y0 + H / 2];
      b.face(`${wall}-gw`, '黏貼', flapOn([ox + H, y0], [ox + H, y0 + H], tab, ti, ti, inner), {kind: 'glue', layer: 1, piece: prefix});
      b.fold(wall, `${wall}-gw`, [ox + H, y0], [ox + H, y0 + H], 90);
      b.face(`${wall}-ge`, '黏貼', flapOn([ox + H + L, y0], [ox + H + L, y0 + H], tab, ti, ti, inner), {kind: 'glue', layer: 1, piece: prefix});
      b.fold(wall, `${wall}-ge`, [ox + H + L, y0], [ox + H + L, y0 + H], 90);
    }
    return L + 2 * H;
  };
  const trayW = piece('tray', '盒身', l, w, h, 0);
  // 盒蓋內徑比盒身外徑大：兩側各加紙厚×2，再留 0.5mm 間隙
  const c = 4 * thickness + 1;
  piece('lid', '盒蓋', l + c, w + c, lid, trayW + 15);
  return {pieces: [
    {id: 'tray', root: 'tray-base'},
    {id: 'lid', root: 'lid-base', place: {flip: true, lift: h, center: true}},
  ]};
}

/** 正四面體：邊長 2a 的大三角形分成 4 個小三角形，3 條接縫各一個黏貼邊。 */
function tetra(b, {a, glue}) {
  const H2 = a * Math.sqrt(3);
  const P0 = [0, H2], P1 = [2 * a, H2], P2 = [a, 0];
  const M01 = [a, H2], M12 = [1.5 * a, H2 / 2], M02 = [0.5 * a, H2 / 2];
  const rot = Math.acos(-1 / 3) * DEG; // 180° − 二面角 70.53° = 109.47°
  b.face('base', '底面', [M02, M12, M01]);
  b.face('f1', '側面 1', [P0, M01, M02], {up: upAngle(M01, M02, P0)});
  b.face('f2', '側面 2', [M01, P1, M12], {up: upAngle(M01, M12, P1)});
  b.face('f3', '側面 3', [M02, M12, P2], {up: upAngle(M02, M12, P2)});
  b.fold('base', 'f1', M01, M02, rot);
  b.fold('base', 'f2', M01, M12, rot);
  b.fold('base', 'f3', M02, M12, rot);
  const gi = glue / Math.tan(Math.PI / 3) + 0.5;
  const tab = (id, face, p, q, inner) => {
    b.face(id, '黏貼', flapOn(p, q, glue, gi, gi, inner), {kind: 'glue', layer: 1});
    b.fold(face, id, p, q, rot);
  };
  tab('g1', 'f1', P0, M01, M02);
  tab('g2', 'f2', M12, P1, M01);
  tab('g3', 'f3', P2, M02, M12);
  return {pieces: [{id: 'main', root: 'base'}]};
}

/** 四角錐：正方形底＋四個等腰三角形，每個三角形一側有黏貼邊。 */
function pyramid(b, {a, h, glue}) {
  const s = Math.hypot(h, a / 2);
  const o = s + glue;
  const C = [[o, o], [o + a, o], [o + a, o + a], [o, o + a]];
  const center = [o + a / 2, o + a / 2];
  const baseRot = 180 - Math.atan2(h, a / 2) * DEG;
  // 側面之間：外法線夾角
  const n1 = [0, -h, a / 2], n2 = [h, 0, a / 2];
  const cosN = (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]) / (Math.hypot(...n1) * Math.hypot(...n2));
  const sideRot = Math.acos(cosN) * DEG;
  b.face('base', '底面', C);
  const names = ['後側', '右側', '前側', '左側'];
  for (let i = 0; i < 4; i++) {
    const p = C[i], q = C[(i + 1) % 4];
    const tri = triangleOn(p, q, s, center);
    const id = `side${i + 1}`;
    b.face(id, names[i], tri, {up: upAngle(p, q, tri[2])});
    b.fold('base', id, p, q, baseRot);
    // 黏貼邊接在三角形的 q→頂點邊上
    const gi = glue * 0.7;
    b.face(`${id}-glue`, '黏貼', flapOn(q, tri[2], glue, gi, gi * 1.6, p), {kind: 'glue', layer: 1});
    b.fold(id, `${id}-glue`, q, tri[2], sideRot);
  }
  return {pieces: [{id: 'main', root: 'base'}]};
}

/** 柱體（三角柱／六角柱）：側面一排＋黏貼邊，上下蓋接在第 2 個側面，蓋子對邊有插舌。 */
function prism(b, {sides, a, height, glue, tuck}) {
  const apothem = a / (2 * Math.tan(Math.PI / sides));
  const capDepth = sides === 3 ? a * Math.sqrt(3) / 2 : 2 * apothem;
  const T = capDepth + tuck;
  const rot = 360 / sides; // 180 − 內角
  for (let i = 0; i < sides; i++) {
    b.face(`s${i + 1}`, `側面 ${i + 1}`, rect(i * a, T, a, height));
    if (i > 0) b.fold(`s${i}`, `s${i + 1}`, [i * a, T], [i * a, T + height], rot);
  }
  const gx = sides * a, gi = Math.min(glue * 0.8, height * 0.15);
  b.face('glue', '黏貼', flapOn([gx, T], [gx, T + height], glue, gi, gi, [gx - a / 2, T + height / 2]), {kind: 'glue', layer: 1});
  b.fold(`s${sides}`, 'glue', [gx, T], [gx, T + height], rot);
  const hinge = 's2';
  const x0 = a, x1 = 2 * a;
  for (const [cap, y, label] of [['top', T, '頂蓋'], ['bottom', T + height, '底蓋']]) {
    const p = [x0, y], q = [x1, y];
    const inner = [x0 + a / 2, T + height / 2];
    const poly = sides === 3 ? triangleOn(p, q, capDepth, inner) : regularOn(p, q, sides, inner);
    b.face(cap, label, poly, {up: cap === 'top' ? 180 : 0});
    b.fold(hinge, cap, p, q, 90, 1);
    // 插舌：三角形放在第二條邊；多邊形放在對邊
    const k = sides === 3 ? 2 : Math.floor(sides / 2);
    const e1 = poly[k], e2 = poly[(k + 1) % poly.length];
    const c = centroid(poly);
    const ti = Math.min(tuck * 0.35, a * 0.2);
    b.face(`${cap}-tuck`, '插舌', flapOn(e1, e2, tuck, ti, ti, c), {kind: 'tuck', layer: 1});
    b.fold(cap, `${cap}-tuck`, e1, e2, 90, 1);
  }
  return {pieces: [{id: 'main', root: 's1'}]};
}

/** 枕頭盒：前後兩片＋黏貼邊，上下端是弧形摺線的弧形蓋片（曲面摺疊，3D 預覽不支援）。 */
function pillow(b, {l, w, t, glue}) {
  const sag = Math.max(4, t * 0.6), N = 16;
  const arc = (x0, x1, y, bulge) => Array.from({length: N + 1}, (_, i) => {
    const u = i / N;
    return [x0 + (x1 - x0) * u, y + bulge * 4 * u * (1 - u)];
  });
  const Y0 = sag * 2, Y1 = Y0 + l;
  const panels = [['back', '背面', 0], ['front', '正面', w]];
  for (const [id, name, x] of panels) {
    const top = arc(x, x + w, Y0, sag), bottom = arc(x + w, x, Y1, -sag);
    b.face(id, name, [...top, ...bottom]);
    b.face(`${id}-top`, '弧形蓋', [...arc(x, x + w, Y0, -sag)].concat(arc(x + w, x, Y0, sag).slice(1, -1)), {kind: 'dust', layer: 1});
    b.face(`${id}-bottom`, '弧形蓋', [...arc(x + w, x, Y1, sag)].concat(arc(x, x + w, Y1, -sag).slice(1, -1)), {kind: 'dust', layer: 1});
    for (const [flap, pts] of [[`${id}-top`, top], [`${id}-bottom`, bottom]]) {
      for (let i = 0; i < pts.length - 1; i++) b.folds.push({from: id, to: flap, line: [pts[i], pts[i + 1]], type: 'mountain', angle: 0, dihedral: 180, order: 0, curve: true});
    }
  }
  const gi = Math.min(glue * 0.8, l * 0.1);
  b.face('glue', '黏貼', flapOn([2 * w, Y0], [2 * w, Y1], glue, gi, gi, [w * 1.5, (Y0 + Y1) / 2]), {kind: 'glue', layer: 1});
  b.fold('front', 'glue', [2 * w, Y0], [2 * w, Y1], 180);
  b.fold('front', 'back', [w, Y0], [w, Y1], 180);
  return {pieces: [{id: 'main', root: 'front'}], fold3d: false};
}

export const PACKAGE_TEMPLATES = {
  cube: p => b => tuckBox(b, {l: p.a, w: p.a, h: p.a, glue: p.glue, tuck: p.tuck}),
  cuboid: p => b => tuckBox(b, p),
  traylid: p => b => trayLid(b, p),
  tetra: p => b => tetra(b, p),
  pyramid: p => b => pyramid(b, p),
  triprism: p => b => prism(b, {sides: 3, a: p.a, height: p.l, glue: p.glue, tuck: p.tuck}),
  hexprism: p => b => prism(b, {sides: 6, a: p.a, height: p.h, glue: p.glue, tuck: p.tuck}),
  pillow: p => b => pillow(b, p),
};

const DEFAULTS = {thickness: 0.3, glue: 10, tuck: 15, bleed: 3};

// ---------------------------------------------------------------------------
// 主函式
// ---------------------------------------------------------------------------

export function buildDieline(template, params = {}) {
  const make = PACKAGE_TEMPLATES[template];
  if (!make) throw new Error(`未知的包裝模板：${template}`);
  const p = {...DEFAULTS, ...params};
  for (const [k, v] of Object.entries(p)) if (!Number.isFinite(v) || v < 0) throw new Error(`參數 ${k} 必須是不小於 0 的數字`);
  const b = builder();
  const extra = make(p)(b) || {};
  // 平移到 (0,0)
  const all = b.faces.flatMap(f => f.polygon);
  const minX = Math.min(...all.map(q => q[0])), minY = Math.min(...all.map(q => q[1]));
  const shift = q => [round(q[0] - minX), round(q[1] - minY)];
  b.faces.forEach(f => { f.polygon = f.polygon.map(shift); });
  b.folds.forEach(f => { f.line = f.line.map(shift); });
  const maxX = Math.max(...b.faces.flatMap(f => f.polygon.map(q => q[0])));
  const maxY = Math.max(...b.faces.flatMap(f => f.polygon.map(q => q[1])));
  return {
    template,
    params: p,
    faces: b.faces,
    folds: b.folds,
    cuts: computeCuts(b.faces, b.folds),
    glueTabs: b.faces.filter(f => f.kind === 'glue').map(f => f.id),
    pieces: extra.pieces || [{id: 'main', root: b.faces[0].id}],
    fold3d: extra.fold3d !== false,
    bounds: {w: round(maxX), h: round(maxY)},
  };
}

/** 裁切線＝所有面的邊，扣掉摺線所在的線段（共線重疊部分）。 */
export function computeCuts(faces, folds) {
  const segs = [];
  for (const f of faces) {
    const poly = f.polygon;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const d = sub(q, p), L = len(d);
      if (L < EPS) continue;
      const u = mul(d, 1 / L);
      let keep = [[0, L]];
      for (const fold of folds) {
        const [a, c] = fold.line;
        if (Math.abs(cross(u, sub(a, p))) > 1e-4 || Math.abs(cross(u, sub(c, p))) > 1e-4) continue;
        let t0 = dot(sub(a, p), u), t1 = dot(sub(c, p), u);
        if (t0 > t1) [t0, t1] = [t1, t0];
        keep = keep.flatMap(([s, e]) => {
          if (t1 <= s + 1e-4 || t0 >= e - 1e-4) return [[s, e]];
          const out = [];
          if (t0 > s + 1e-4) out.push([s, t0]);
          if (t1 < e - 1e-4) out.push([t1, e]);
          return out;
        });
      }
      for (const [s, e] of keep) segs.push([add(p, mul(u, s)), add(p, mul(u, e))].map(q => [round(q[0]), round(q[1])]));
    }
  }
  // 去掉重複（兩個面共用但不是摺線的邊只畫一次）
  const seen = new Set();
  return segs.filter(([a, c]) => {
    const k = [a, c].map(q => q.join(',')).sort().join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------------------------------------------------------------------------
// 物件跟著面搬移、面的查詢、縮圖
// ---------------------------------------------------------------------------

/** 點落在哪個面（包含黏貼邊等，優先回傳主要面板）。 */
export function faceAt(d, pt) {
  const hits = d.faces.filter(f => pointInPolygon(pt, f.polygon));
  return hits.find(f => f.kind === 'panel') || hits[0] || null;
}

/**
 * 參數改變後，舊刀模上一點（mm）在新刀模的位置與縮放：
 * 以點所在的面為準，依面外框的相對位置搬移，縮放取兩軸比例的較小值（等比例）。
 * 點不在任何面上（或新刀模沒有同 id 的面）時回傳 null。
 */
export function mapToNewDieline(oldD, newD, pt) {
  const f = faceAt(oldD, pt);
  if (!f) return null;
  const g = newD.faces.find(x => x.id === f.id);
  if (!g) return null;
  const A = polygonBounds(f.polygon), B = polygonBounds(g.polygon);
  const u = A.w > EPS ? (pt[0] - A.x) / A.w : 0.5, v = A.h > EPS ? (pt[1] - A.y) / A.h : 0.5;
  const sx = A.w > EPS ? B.w / A.w : 1, sy = A.h > EPS ? B.h / A.h : 1;
  return {face: f.id, point: [B.x + u * B.w, B.y + v * B.h], scale: Math.min(sx, sy)};
}

/** 刀模縮圖（SVG 字串）。 */
export function dielineSVG(d, {width = 120, height = 90, pad = 4} = {}) {
  const s = Math.min((width - pad * 2) / d.bounds.w, (height - pad * 2) / d.bounds.h);
  const ox = (width - d.bounds.w * s) / 2, oy = (height - d.bounds.h * s) / 2;
  const P = q => `${round(ox + q[0] * s)},${round(oy + q[1] * s)}`;
  const faces = d.faces.map(f => `<polygon points="${f.polygon.map(P).join(' ')}" fill="${f.kind === 'glue' ? '#e6e1e4' : f.kind === 'panel' ? '#fff' : '#f7f2f5'}"/>`).join('');
  const cuts = d.cuts.map(([a, c]) => `M${P(a)}L${P(c)}`).join('');
  const folds = d.folds.map(f => `M${P(f.line[0])}L${P(f.line[1])}`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true">${faces}<path d="${folds}" fill="none" stroke="#F34D93" stroke-width=".8" stroke-dasharray="2 1.5"/><path d="${cuts}" fill="none" stroke="#242424" stroke-width="1"/></svg>`;
}

// ---------------------------------------------------------------------------
// 3D 摺疊：每個面的 4×4 矩陣（column-major，可直接給 Three.js Matrix4.fromArray）
// 攤平時紙張在 z=0 平面、印刷面朝 +z；3D 座標 = (x, −y, 0)（mm）。
// 每個面繞摺線轉向 −z（印刷面留在外側），父子關係由摺線構成的樹決定。
// ---------------------------------------------------------------------------

const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function mat4Mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let v = 0;
    for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = v;
  }
  return o;
}
const T4 = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
/** 繞單位向量 u 旋轉 a 弧度。 */
function R4(u, a) {
  const [x, y, z] = u, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [
    t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
    0, 0, 0, 1,
  ];
}
export function applyMat4(m, p) {
  const [x, y, z] = p;
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
export const to3D = p => [p[0], -p[1], 0];

/**
 * 摺疊順序：together＝依 order 分階段同時摺；step＝一次摺一個面。
 * 回傳 {slots: Map(fold → [開始, 結束])，place: [開始, 結束] | null}（時間 0～1）。
 */
export function foldSchedule(d, mode = 'together') {
  const folds = d.folds.filter(f => !f.curve);
  const depth = {};
  const parent = {};
  folds.forEach(f => { parent[f.to] = f.from; });
  const depthOf = id => (depth[id] ??= parent[id] ? depthOf(parent[id]) + 1 : 0);
  const hasPlace = d.pieces.some(p => p.place);
  const slots = new Map();
  if (mode === 'step') {
    const list = [...folds].sort((a, b) => (a.order || 0) - (b.order || 0) || depthOf(a.to) - depthOf(b.to));
    const n = list.length + (hasPlace ? 1 : 0);
    list.forEach((f, i) => slots.set(f, [i / n, (i + 1) / n]));
    return {slots, place: hasPlace ? [(n - 1) / n, 1] : null, steps: n};
  }
  const phases = Math.max(0, ...folds.map(f => f.order || 0)) + 1 + (hasPlace ? 1 : 0);
  folds.forEach(f => { const k = f.order || 0; slots.set(f, [k / phases, (k + 1) / phases]); });
  return {slots, place: hasPlace ? [(phases - 1) / phases, 1] : null, steps: phases};
}
const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const progressIn = (t, [a, b]) => ease((t - a) / Math.max(1e-9, b - a));

/**
 * 時間 t（0＝攤平、1＝摺好）時每個面的矩陣。
 * layerGap：依 face.layer 往內側（局部 −z）偏移的距離，避免重疊面閃爍。
 */
export function foldTransforms(d, t, {mode = 'together', layerGap = 0.35} = {}) {
  const {slots, place} = foldSchedule(d, mode);
  const parentFold = {};
  for (const f of slots.keys()) parentFold[f.to] = f;
  const faceById = Object.fromEntries(d.faces.map(f => [f.id, f]));
  const world = {};
  const pieceMatrix = id => {
    const piece = d.pieces.find(p => p.root === id);
    if (!piece?.place || !place) return I4();
    const s = progressIn(t, place);
    if (s <= 0) return I4();
    // 盒蓋：繞自身中心翻面，移到第一片（盒身）根面的正上方（−z 側開口處）
    const c = to3D(centroid(faceById[id].polygon));
    const host = d.pieces[0];
    const hc = to3D(centroid(faceById[host.root].polygon));
    const lift = (piece.place.lift || 0) + layerGap * 2;
    const target = [hc[0], hc[1], -lift];
    const pos = [c[0] + (target[0] - c[0]) * s, c[1] + (target[1] - c[1]) * s, (target[2] - c[2]) * s];
    return mat4Mul(T4(...pos), mat4Mul(R4([0, 1, 0], Math.PI * s), T4(-c[0], -c[1], -c[2])));
  };
  const W = id => {
    if (world[id]) return world[id];
    const f = parentFold[id];
    if (!f) return (world[id] = pieceMatrix(id));
    const M = W(f.from);
    const a = to3D(f.line[0]), b = to3D(f.line[1]);
    const u = (() => { const v = [b[0] - a[0], b[1] - a[1], 0], l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l, 0]; })();
    const c = to3D(centroid(faceById[id].polygon));
    const v = [c[0] - a[0], c[1] - a[1]];
    const sign = u[0] * v[1] - u[1] * v[0] > 0 ? -1 : 1;
    const phi = sign * (f.angle * Math.PI / 180) * progressIn(t, slots.get(f));
    return (world[id] = mat4Mul(M, mat4Mul(T4(...a), mat4Mul(R4(u, phi), T4(-a[0], -a[1], -a[2])))));
  };
  const out = {};
  for (const f of d.faces) {
    const m = W(f.id);
    out[f.id] = f.layer ? mat4Mul(m, T4(0, 0, -f.layer * layerGap)) : m;
  }
  return out;
}
