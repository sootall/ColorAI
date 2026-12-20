// 路徑幾何純函式（不依賴 Fabric／DOM）：錨點模型、圖形轉路徑、貝茲曲線分割、點到曲線距離。
//
// 錨點模型：subpaths = [{closed, nodes:[{x, y, in:{x,y}|null, out:{x,y}|null}]}]
//   in  = 進入這個錨點的控制把手（前一段曲線的第二個控制點）
//   out = 離開這個錨點的控制把手（下一段曲線的第一個控制點）
// Fabric 的 path 陣列只使用絕對指令 M、L、C、Q、Z（fabric.util.makePathSimpler 的輸出）。

const KAPPA = 0.5522847498307936;
const same = (a, b, eps = 1e-6) => Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps;
const clonePt = p => (p ? {x: p.x, y: p.y} : null);
const lerp = (a, b, t) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});

/** Fabric path 陣列 → 錨點模型。Q 會轉成等價的 C。 */
export function pathToNodes(path) {
  const subs = [];
  let cur = null, last = null;
  for (const cmd of path || []) {
    const [op] = cmd;
    if (op === 'M') {
      cur = {closed: false, nodes: [{x: cmd[1], y: cmd[2], in: null, out: null}]};
      subs.push(cur);
      last = cur.nodes[0];
    } else if (!cur) {
      continue;
    } else if (op === 'L') {
      last = {x: cmd[1], y: cmd[2], in: null, out: null};
      cur.nodes.push(last);
    } else if (op === 'C') {
      last.out = {x: cmd[1], y: cmd[2]};
      last = {x: cmd[5], y: cmd[6], in: {x: cmd[3], y: cmd[4]}, out: null};
      cur.nodes.push(last);
    } else if (op === 'Q') {
      const q = {x: cmd[1], y: cmd[2]}, end = {x: cmd[3], y: cmd[4]};
      last.out = lerp(last, q, 2 / 3);
      last = {x: end.x, y: end.y, in: lerp(end, q, 2 / 3), out: null};
      cur.nodes.push(last);
    } else if (op === 'Z' || op === 'z') {
      cur.closed = true;
      const first = cur.nodes[0];
      if (cur.nodes.length > 1 && same(last, first, 1e-3)) {
        first.in = last.in;
        cur.nodes.pop();
      }
      last = first;
    }
  }
  // 把手與錨點重合時視為沒有把手
  for (const s of subs) for (const n of s.nodes) {
    if (n.in && same(n.in, n)) n.in = null;
    if (n.out && same(n.out, n)) n.out = null;
  }
  return subs.filter(s => s.nodes.length);
}

function segment(a, b) {
  if (a.out || b.in) {
    const c1 = a.out || a, c2 = b.in || b;
    return ['C', c1.x, c1.y, c2.x, c2.y, b.x, b.y];
  }
  return ['L', b.x, b.y];
}

/** 錨點模型 → Fabric path 陣列。 */
export function nodesToPath(subs) {
  const out = [];
  for (const s of subs) {
    if (!s.nodes.length) continue;
    const n = s.nodes;
    out.push(['M', n[0].x, n[0].y]);
    for (let i = 1; i < n.length; i++) out.push(segment(n[i - 1], n[i]));
    if (s.closed && n.length > 1) {
      if (n.at(-1).out || n[0].in) out.push(segment(n.at(-1), n[0]));
      out.push(['Z']);
    }
  }
  return out;
}

export const cloneNodes = subs => subs.map(s => ({closed: s.closed, nodes: s.nodes.map(n => ({x: n.x, y: n.y, in: clonePt(n.in), out: clonePt(n.out)}))}));

/** 每一段（含封閉段）的 4 個控制點。 */
export function segments(sub) {
  const n = sub.nodes, segs = [];
  const count = sub.closed ? n.length : n.length - 1;
  for (let i = 0; i < count; i++) {
    const a = n[i], b = n[(i + 1) % n.length];
    segs.push({index: i, p0: a, p1: a.out || a, p2: b.in || b, p3: b});
  }
  return segs;
}

export function bezierPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** de Casteljau 分割：回傳 [左半 4 點, 右半 4 點]。 */
export function splitBezier(p0, p1, p2, p3, t) {
  const a = lerp(p0, p1, t), b = lerp(p1, p2, t), c = lerp(p2, p3, t);
  const d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
  return [[p0, a, d, f], [f, e, c, p3]];
}

/** 找最接近 pt 的路徑位置：{sub, seg, t, point, dist}；map 可把錨點座標轉到量測空間（例如螢幕座標）。 */
export function nearestOnPath(subs, pt, map = p => p, steps = 32) {
  let best = null;
  subs.forEach((sub, si) => {
    for (const s of segments(sub)) {
      const [q0, q1, q2, q3] = [s.p0, s.p1, s.p2, s.p3].map(map);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const p = bezierPoint(q0, q1, q2, q3, t);
        const d = Math.hypot(p.x - pt.x, p.y - pt.y);
        if (!best || d < best.dist) best = {sub: si, seg: s.index, t, dist: d};
      }
    }
  });
  if (!best) return null;
  // 在最佳 t 附近再細分一次
  const s = segments(subs[best.sub])[best.seg];
  const [q0, q1, q2, q3] = [s.p0, s.p1, s.p2, s.p3].map(map);
  for (let win = 1 / steps; win > 1e-7; win /= 10) {
    const center = best.t;
    for (let k = -10; k <= 10; k++) {
      const t = Math.min(1, Math.max(0, center + (k / 10) * win));
      const p = bezierPoint(q0, q1, q2, q3, t);
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < best.dist) best = {...best, t, dist: d};
    }
  }
  best.point = bezierPoint(s.p0, s.p1, s.p2, s.p3, best.t);
  return best;
}

/** 在指定段的 t 位置插入錨點（曲線形狀不變）。回傳新錨點索引。 */
export function insertNode(subs, si, segIndex, t) {
  const sub = subs[si], n = sub.nodes;
  const a = n[segIndex], b = n[(segIndex + 1) % n.length];
  const curved = a.out || b.in;
  const [L, R] = splitBezier(a, a.out || a, b.in || b, b, t);
  const node = {x: L[3].x, y: L[3].y, in: curved ? L[2] : null, out: curved ? R[1] : null};
  if (curved) {
    a.out = L[1];
    b.in = R[2];
  }
  n.splice(segIndex + 1, 0, node);
  return segIndex + 1;
}

/** 刪除錨點；子路徑少於 2 個錨點時整條刪除。 */
export function deleteNode(subs, si, ni) {
  const sub = subs[si];
  sub.nodes.splice(ni, 1);
  if (sub.nodes.length < 2) subs.splice(si, 1);
  return subs;
}

/** 錨點轉換：有把手→尖角（移除把手）；尖角→平滑（沿前後錨點方向建立對稱把手）。 */
export function toggleSmooth(subs, si, ni) {
  const sub = subs[si], n = sub.nodes, node = n[ni];
  if (node.in || node.out) {
    node.in = null;
    node.out = null;
    return 'corner';
  }
  const prev = n[ni - 1] || (sub.closed ? n.at(-1) : null);
  const next = n[ni + 1] || (sub.closed ? n[0] : null);
  const a = prev || node, b = next || node;
  let dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const lenIn = prev ? Math.hypot(node.x - prev.x, node.y - prev.y) / 3 : 0;
  const lenOut = next ? Math.hypot(next.x - node.x, next.y - node.y) / 3 : 0;
  node.in = prev ? {x: node.x - dx * lenIn, y: node.y - dy * lenIn} : null;
  node.out = next ? {x: node.x + dx * lenOut, y: node.y + dy * lenOut} : null;
  return 'smooth';
}

/**
 * 剪刀：在 (si, seg, t) 處切斷。封閉路徑變成在切點開口的開放路徑；
 * 開放路徑分成兩條。回傳新的 subpaths 陣列（被切的那條可能變成兩條）。
 */
export function cutAt(subs, si, segIndex, t) {
  const out = cloneNodes(subs);
  let ni = segIndex + 1;
  if (t > 1e-4 && t < 1 - 1e-4) ni = insertNode(out, si, segIndex, t);
  else if (t >= 1 - 1e-4) ni = (segIndex + 1) % out[si].nodes.length;
  else ni = segIndex;
  const sub = out[si], n = sub.nodes;
  if (sub.closed) {
    const rotated = [...n.slice(ni), ...n.slice(0, ni)];
    const startCopy = {...rotated[0], in: clonePt(rotated[0].in), out: null};
    rotated[0] = {...rotated[0], in: null};
    rotated.push(startCopy);
    out.splice(si, 1, {closed: false, nodes: rotated});
    return out;
  }
  if (ni <= 0 || ni >= n.length - 1) return out; // 切在端點：不變
  const left = n.slice(0, ni + 1).map((p, i, arr) => (i === arr.length - 1 ? {...p, out: null} : p));
  const right = [{...n[ni], in: null, out: clonePt(n[ni].out)}, ...n.slice(ni + 1)];
  out.splice(si, 1, {closed: false, nodes: left}, {closed: false, nodes: right});
  return out;
}

/**
 * 路徑橡皮擦：把落在 hit(point) 為真的路段刪除，路徑在該處斷開。
 * 以每段取樣判斷；回傳新的 subpaths（可能更多段、也可能變空）。
 */
export function erasePath(subs, hit, steps = 16) {
  const result = [];
  for (const sub of subs) {
    const segs = segments(sub);
    const erased = segs.map(s => {
      for (let k = 0; k <= steps; k++) if (hit(bezierPoint(s.p0, s.p1, s.p2, s.p3, k / steps))) return true;
      return false;
    });
    if (!erased.some(Boolean)) { result.push(sub); continue; }
    if (erased.every(Boolean)) continue;
    const n = sub.nodes;
    // 從第一個「保留段」之後的刪除段開始走一圈，收集連續保留的段
    const count = segs.length;
    let start = sub.closed ? erased.findIndex((e, i) => e && !erased[(i - 1 + count) % count]) : 0;
    if (start < 0) start = 0;
    let run = null;
    for (let k = 0; k < count; k++) {
      const i = (start + k) % count;
      if (erased[i]) {
        if (run && run.length > 1) result.push({closed: false, nodes: run});
        run = null;
        continue;
      }
      const a = n[i], b = n[(i + 1) % n.length];
      if (!run) run = [{x: a.x, y: a.y, in: null, out: clonePt(a.out)}];
      else run.at(-1).out = clonePt(a.out);
      run.push({x: b.x, y: b.y, in: clonePt(b.in), out: null});
    }
    if (run && run.length > 1) result.push({closed: false, nodes: run});
  }
  return result;
}

// ---------------------------------------------------------------------------
// 基本圖形 → 路徑（區域座標，以圖形中心為原點）
// ---------------------------------------------------------------------------

export function rectToPath(w, h, rx = 0, ry = rx) {
  const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
  rx = Math.min(Math.abs(rx), w / 2);
  ry = Math.min(Math.abs(ry), h / 2);
  if (!(rx > 0 && ry > 0)) return [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']];
  const kx = rx * KAPPA, ky = ry * KAPPA;
  return [
    ['M', x0 + rx, y0], ['L', x1 - rx, y0], ['C', x1 - rx + kx, y0, x1, y0 + ry - ky, x1, y0 + ry],
    ['L', x1, y1 - ry], ['C', x1, y1 - ry + ky, x1 - rx + kx, y1, x1 - rx, y1],
    ['L', x0 + rx, y1], ['C', x0 + rx - kx, y1, x0, y1 - ry + ky, x0, y1 - ry],
    ['L', x0, y0 + ry], ['C', x0, y0 + ry - ky, x0 + rx - kx, y0, x0 + rx, y0], ['Z'],
  ];
}

export function ellipseToPath(rx, ry) {
  const kx = rx * KAPPA, ky = ry * KAPPA;
  return [
    ['M', 0, -ry],
    ['C', kx, -ry, rx, -ky, rx, 0],
    ['C', rx, ky, kx, ry, 0, ry],
    ['C', -kx, ry, -rx, ky, -rx, 0],
    ['C', -rx, -ky, -kx, -ry, 0, -ry],
    ['Z'],
  ];
}

export function polyToPath(points, closed = true) {
  if (!points.length) return [];
  const path = [['M', points[0].x, points[0].y], ...points.slice(1).map(p => ['L', p.x, p.y])];
  if (closed) path.push(['Z']);
  return path;
}

/** 路徑外框（只取錨點與控制點的範圍，足夠用來置中）。 */
export function pathBounds(path) {
  const xs = [], ys = [];
  for (const c of path) for (let i = 1; i + 1 < c.length; i += 2) { xs.push(c[i]); ys.push(c[i + 1]); }
  if (!xs.length) return {x: 0, y: 0, w: 0, h: 0};
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
}

/** 鋼筆：由拖曳點建立對稱把手（滑鼠拖到 drag，把手 out = drag，in = 對稱點）。 */
export function smoothHandles(anchor, drag) {
  return {out: {x: drag.x, y: drag.y}, in: {x: 2 * anchor.x - drag.x, y: 2 * anchor.y - drag.y}};
}

/** Ramer–Douglas–Peucker 簡化折線。 */
export function simplifyPoints(points, tolerance = 1) {
  if (points.length < 3) return points.slice();
  const sq = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const A = points[a], B = points[b];
    const dx = B.x - A.x, dy = B.y - A.y, len = dx * dx + dy * dy;
    let max = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const P = points[i];
      let t = len ? ((P.x - A.x) * dx + (P.y - A.y) * dy) / len : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = A.x + t * dx - P.x, ey = A.y + t * dy - P.y, d = ex * ex + ey * ey;
      if (d > max) { max = d; idx = i; }
    }
    if (max > sq) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** 平滑折線成貝茲曲線（Catmull-Rom → Bezier），回傳錨點模型的單一子路徑。 */
export function smoothPolyline(points, closed = false, tension = 1) {
  const n = points.length;
  const get = i => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const nodes = points.map((p, i) => {
    const prev = get(i - 1), next = get(i + 1);
    const tx = ((next.x - prev.x) / 6) * tension, ty = ((next.y - prev.y) / 6) * tension;
    const first = !closed && i === 0, last = !closed && i === n - 1;
    return {x: p.x, y: p.y, in: first ? null : {x: p.x - tx, y: p.y - ty}, out: last ? null : {x: p.x + tx, y: p.y + ty}};
  });
  return {closed, nodes};
}

// ---------------------------------------------------------------------------
// 對齊、均分、吸附（外框 = {left, top, width, height}）
// ---------------------------------------------------------------------------

const edges = b => ({l: b.left, c: b.left + b.width / 2, r: b.left + b.width, t: b.top, m: b.top + b.height / 2, b: b.top + b.height});

/** 合併外框。 */
export function unionBox(boxes) {
  const l = Math.min(...boxes.map(b => b.left)), t = Math.min(...boxes.map(b => b.top));
  const r = Math.max(...boxes.map(b => b.left + b.width)), btm = Math.max(...boxes.map(b => b.top + b.height));
  return {left: l, top: t, width: r - l, height: btm - t};
}

/**
 * 對齊：how = left|hcenter|right|top|vcenter|bottom；target 為對齊基準外框
 * （選取範圍、關鍵物件或工作區域）。回傳每個外框的 {dx, dy}。
 */
export function alignDeltas(boxes, how, target) {
  const T = edges(target);
  return boxes.map(b => {
    const E = edges(b);
    switch (how) {
      case 'left': return {dx: T.l - E.l, dy: 0};
      case 'hcenter': return {dx: T.c - E.c, dy: 0};
      case 'right': return {dx: T.r - E.r, dy: 0};
      case 'top': return {dx: 0, dy: T.t - E.t};
      case 'vcenter': return {dx: 0, dy: T.m - E.m};
      case 'bottom': return {dx: 0, dy: T.b - E.b};
      default: return {dx: 0, dy: 0};
    }
  });
}

/**
 * 均分：axis = x|y。spacing 為數字時以固定間距排列（第一個不動）；
 * 否則保持頭尾不動、平均分配間距。回傳與輸入同順序的 {dx, dy}。
 */
export function distributeDeltas(boxes, axis, spacing = null) {
  const pos = axis === 'x' ? 'left' : 'top', size = axis === 'x' ? 'width' : 'height';
  const order = boxes.map((b, i) => i).sort((a, b) => boxes[a][pos] - boxes[b][pos]);
  const out = boxes.map(() => ({dx: 0, dy: 0}));
  if (boxes.length < 2) return out;
  let gap = spacing;
  if (!Number.isFinite(gap)) {
    if (boxes.length < 3) return out;
    const first = boxes[order[0]], last = boxes[order.at(-1)];
    const total = last[pos] + last[size] - first[pos];
    const sizes = order.reduce((s, i) => s + boxes[i][size], 0);
    gap = (total - sizes) / (boxes.length - 1);
  }
  let cursor = boxes[order[0]][pos];
  for (const i of order) {
    const d = cursor - boxes[i][pos];
    out[i] = axis === 'x' ? {dx: d, dy: 0} : {dx: 0, dy: d};
    cursor += boxes[i][size] + gap;
  }
  return out;
}

/**
 * 智慧參考線吸附：把移動中的外框對齊到候選線（x 為垂直線、y 為水平線）。
 * 回傳 {dx, dy, lines:[{axis, at}]}；tol 為容許距離（文件 px）。
 */
export function snapBox(box, candidates, tol) {
  const E = edges(box);
  let best = {x: null, y: null};
  for (const at of candidates.x || []) {
    for (const v of [E.l, E.c, E.r]) {
      const d = at - v;
      if (Math.abs(d) <= tol && (best.x === null || Math.abs(d) < Math.abs(best.x.d))) best.x = {d, at};
    }
  }
  for (const at of candidates.y || []) {
    for (const v of [E.t, E.m, E.b]) {
      const d = at - v;
      if (Math.abs(d) <= tol && (best.y === null || Math.abs(d) < Math.abs(best.y.d))) best.y = {d, at};
    }
  }
  const lines = [];
  if (best.x) lines.push({axis: 'x', at: best.x.at});
  if (best.y) lines.push({axis: 'y', at: best.y.at});
  return {dx: best.x ? best.x.d : 0, dy: best.y ? best.y.d : 0, lines};
}

/** 格點吸附：把外框左上角對齊到 step 的倍數（origin 為格點原點）。 */
export function snapToGrid(box, step, origin = {x: 0, y: 0}) {
  const sx = Math.round((box.left - origin.x) / step) * step + origin.x;
  const sy = Math.round((box.top - origin.y) / step) * step + origin.y;
  return {dx: sx - box.left, dy: sy - box.top};
}

/** 參考點（九宮格 tl..br）在外框上的座標。 */
export function refPoint(box, ref = 'cc') {
  const fx = {l: 0, c: 0.5, r: 1}[ref[1]] ?? 0.5, fy = {t: 0, c: 0.5, b: 1}[ref[0]] ?? 0.5;
  return {x: box.left + box.width * fx, y: box.top + box.height * fy};
}
