// 路徑編輯相關工具：直接選取、鋼筆、增加／刪除錨點、錨點轉換、剪刀、橡皮擦、滴管、工作區域工具。
// 錨點與把手是自己畫在畫布疊加層上並自行判斷點擊，不使用 Fabric 的控制點。

import {pathToNodes, nodesToPath, cloneNodes, nearestOnPath, insertNode, deleteNode, toggleSmooth, cutAt, erasePath,
  rectToPath, ellipseToPath, polyToPath, smoothHandles} from './vector-geom.js?v=7931bd99c2';
import {layoutArtboards} from './vector-core.js?v=7931bd99c2';

export const PATH_TOOLS = new Set(['direct', 'pen', 'addAnchor', 'deleteAnchor', 'convert']);
const HIT = 7; // 螢幕 px
const STYLE_KEYS = ['fill', 'stroke', 'strokeWidth', 'strokeDashArray', 'strokeLineCap', 'strokeLineJoin', 'opacity', 'paletteRole', 'strokeUniform', 'globalCompositeOperation', 'shadow'];

export function createPathEdit(ed) {
  const {canvas, fabric} = ed;
  const util = fabric.util;
  const state = {
    obj: null,        // 正在編輯錨點的 Path
    subs: null,       // 其錨點模型（區域座標）
    sel: new Set(),   // 已選錨點 key：`${si}:${ni}`
    drag: null,
    pen: null,        // 鋼筆繪製中的 {nodes, closed, down, hover}
    eraser: null,     // 橡皮擦軌跡（場景座標）
    ab: null,         // 工作區域工具拖曳狀態
    hover: null,
  };
  ed.pathEdit = state;

  // ---- 座標換算 ----
  const vpt = () => canvas.viewportTransform;
  const toScene = (o, p) => util.transformPoint(new fabric.Point(p.x - o.pathOffset.x, p.y - o.pathOffset.y), o.calcTransformMatrix());
  const toLocal = (o, p) => {
    const q = util.transformPoint(new fabric.Point(p.x, p.y), util.invertTransform(o.calcTransformMatrix()));
    return {x: q.x + o.pathOffset.x, y: q.y + o.pathOffset.y};
  };
  const toScreen = p => util.transformPoint(new fabric.Point(p.x, p.y), vpt());
  const screenOfLocal = (o, p) => toScreen(toScene(o, p));
  const pointer = e => canvas.getPointer(e);
  const screenPointer = e => canvas.getPointer(e, true);

  // ---- 形狀 → 可編輯路徑 ----
  function shapePath(o) {
    if (o.type === 'path') return o.path;
    if (o.type === 'rect') return rectToPath(o.width, o.height, o.rx || 0, o.ry || o.rx || 0);
    if (o.type === 'ellipse') return ellipseToPath(o.rx, o.ry);
    if (o.type === 'circle') return ellipseToPath(o.radius, o.radius);
    if (o.type === 'polygon' || o.type === 'polyline') {
      const pts = o.points.map(p => ({x: p.x - o.pathOffset.x, y: p.y - o.pathOffset.y}));
      return polyToPath(pts, o.type === 'polygon');
    }
    if (o.type === 'triangle') return polyToPath([{x: 0, y: -o.height / 2}, {x: o.width / 2, y: o.height / 2}, {x: -o.width / 2, y: o.height / 2}]);
    if (o.type === 'line') {
      const p = o.calcLinePoints();
      return [['M', p.x1, p.y1], ['L', p.x2, p.y2]];
    }
    return null;
  }
  const editable = o => o && !o.guide && !o.lockedByUser && o.visible !== false && ['path', 'rect', 'ellipse', 'circle', 'polygon', 'polyline', 'triangle', 'line'].includes(o.type);

  /** 把基本圖形換成外觀相同的 Path（保留變形、外觀與圖層位置）。 */
  function toPathObject(o) {
    if (o.type === 'path') return o;
    const data = shapePath(o);
    if (!data) return null;
    const p = new fabric.Path(data, {});
    copyStyle(o, p);
    if (o.type === 'line') p.set({fill: null});
    p.set({scaleX: o.scaleX, scaleY: o.scaleY, angle: o.angle, skewX: o.skewX, skewY: o.skewY, flipX: o.flipX, flipY: o.flipY,
      name: o.name, animation: o.animation, customType: 'path'});
    p.setPositionByOrigin(o.getCenterPoint(), 'center', 'center');
    replaceObject(o, [p]);
    return p;
  }
  function copyStyle(from, to) {
    const patch = {};
    for (const k of STYLE_KEYS) if (from[k] !== undefined) patch[k] = from[k];
    to.set(patch);
  }
  function replaceObject(o, list) {
    const idx = canvas.getObjects().indexOf(o);
    canvas.remove(o);
    list.forEach((n, i) => canvas.insertAt(n, Math.max(0, idx) + i, false));
  }

  /** 錨點模型寫回 Path，並平移物件讓未移動的點留在原位。 */
  function commit(o, subs) {
    const ref = {x: 0, y: 0};
    const before = toScene(o, ref);
    o._setPath(nodesToPath(subs), {}); // 重新計算 width／height／pathOffset（left／top 隨後校正）
    const after = toScene(o, ref);
    o.set({left: o.left + before.x - after.x, top: o.top + before.y - after.y, dirty: true});
    o.setCoords();
  }

  /** 以場景座標建立新路徑（剪刀／橡皮擦切出的新段落）。 */
  function sceneSubsToObject(subs, styleFrom) {
    const p = new fabric.Path(nodesToPath(subs), {});
    copyStyle(styleFrom, p);
    p.set({customType: 'path', strokeUniform: true});
    if (styleFrom.strokeUniform === false && (styleFrom.scaleX || 1) !== 1) p.set({strokeWidth: (styleFrom.strokeWidth || 1) * Math.abs(styleFrom.scaleX || 1)});
    return p;
  }
  /** 物件的錨點模型轉成場景座標。 */
  function sceneSubs(o) {
    const subs = pathToNodes(shapePath(o) || []);
    const map = p => (p ? (({x, y}) => ({x, y}))(o.type === 'path' ? toScene(o, p) : toSceneShape(o, p)) : null);
    return subs.map(s => ({closed: s.closed, nodes: s.nodes.map(n => ({...map(n), in: map(n.in), out: map(n.out)}))}));
  }
  const toSceneShape = (o, p) => util.transformPoint(new fabric.Point(p.x, p.y), o.calcTransformMatrix());

  // ---- 編輯狀態 ----
  function startEdit(o) {
    if (!editable(o)) return false;
    const p = toPathObject(o);
    state.obj = p;
    state.subs = pathToNodes(p.path);
    state.sel.clear();
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    ed.refresh('layers', 'props', 'control');
    return true;
  }
  function stopEdit() {
    state.obj = null;
    state.subs = null;
    state.sel.clear();
    state.drag = null;
    canvas.requestRenderAll();
  }
  ed.stopPathEdit = stopEdit;

  /** 最上層、游標下的物件（依外框判斷）。 */
  function objectAt(p, filter = () => true) {
    const objs = canvas.getObjects();
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i];
      if (o.guide || o.visible === false || o.lockedByUser || !filter(o)) continue;
      if (o.containsPoint(new fabric.Point(p.x, p.y), null, true, true)) return o;
    }
    return null;
  }
  /** 在螢幕座標附近找錨點或把手。 */
  function hitNode(sp) {
    if (!state.obj) return null;
    const o = state.obj;
    let best = null;
    state.subs.forEach((s, si) => s.nodes.forEach((n, ni) => {
      const consider = (pt, kind) => {
        if (!pt) return;
        const q = screenOfLocal(o, pt), d = Math.hypot(q.x - sp.x, q.y - sp.y);
        if (d <= HIT && (!best || d < best.d || (kind !== 'anchor' && best.kind === 'anchor' && d <= best.d + 1))) best = {si, ni, kind, d};
      };
      const key = `${si}:${ni}`;
      if (state.sel.has(key) || ed.tool === 'convert') { consider(n.in, 'in'); consider(n.out, 'out'); }
      consider(n, 'anchor');
    }));
    return best;
  }
  function hitSegment(sp) {
    if (!state.obj) return null;
    const hit = nearestOnPath(state.subs, sp, p => screenOfLocal(state.obj, p));
    return hit && hit.dist <= HIT ? hit : null;
  }
  const done = () => {
    commit(state.obj, state.subs);
    canvas.requestRenderAll();
    ed.remember();
    ed.refresh('layers', 'control');
  };

  // ---- 疊加繪製 ----
  const onAfterRender = ({ctx}) => {
    if (ed.exporting || !ctx) return;
    ctx.save();
    ctx.setTransform(canvas.getRetinaScaling(), 0, 0, canvas.getRetinaScaling(), 0, 0);
    if (state.obj && canvas.getObjects().includes(state.obj)) drawNodes(ctx, state.obj, state.subs);
    if (state.pen) drawPen(ctx);
    if (state.eraser?.length) {
      ctx.strokeStyle = 'rgba(243,77,147,.45)';
      ctx.lineWidth = state.eraserRadius * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.eraser.forEach((p, i) => { const q = toScreen(p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
      ctx.stroke();
    }
    if (ed.tool === 'artboard') drawArtboardHandles(ctx);
    ctx.restore();
  };
  function drawNodes(ctx, o, subs) {
    ctx.strokeStyle = '#126CA0';
    ctx.lineWidth = 1;
    // 路徑輪廓
    ctx.beginPath();
    for (const s of subs) {
      s.nodes.forEach((n, i) => {
        const q = screenOfLocal(o, n);
        if (i === 0) { ctx.moveTo(q.x, q.y); return; }
        const a = s.nodes[i - 1], c1 = screenOfLocal(o, a.out || a), c2 = screenOfLocal(o, n.in || n);
        ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, q.x, q.y);
      });
      if (s.closed && s.nodes.length > 1) {
        const a = s.nodes.at(-1), n = s.nodes[0];
        const c1 = screenOfLocal(o, a.out || a), c2 = screenOfLocal(o, n.in || n), q = screenOfLocal(o, n);
        ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, q.x, q.y);
      }
    }
    ctx.stroke();
    subs.forEach((s, si) => s.nodes.forEach((n, ni) => {
      const q = screenOfLocal(o, n), selected = state.sel.has(`${si}:${ni}`);
      if (selected || ed.tool === 'convert') {
        for (const h of [n.in, n.out]) {
          if (!h) continue;
          const r = screenOfLocal(o, h);
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(r.x, r.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(r.x, r.y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.fillStyle = selected ? '#126CA0' : '#ffffff';
      ctx.fillRect(q.x - 3.5, q.y - 3.5, 7, 7);
      ctx.strokeRect(q.x - 3.5, q.y - 3.5, 7, 7);
    }));
    if (state.hover) {
      const q = state.hover;
      ctx.fillStyle = '#F34D93';
      ctx.beginPath();
      ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawPen(ctx) {
    const pen = state.pen, n = pen.nodes;
    if (!n.length) return;
    ctx.strokeStyle = '#126CA0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    n.forEach((p, i) => {
      const q = toScreen(p);
      if (!i) { ctx.moveTo(q.x, q.y); return; }
      const a = n[i - 1], c1 = toScreen(a.out || a), c2 = toScreen(p.in || p);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, q.x, q.y);
    });
    if (pen.hover && !pen.down) {
      const a = n.at(-1), c1 = toScreen(a.out || a), q = toScreen(pen.hover);
      ctx.bezierCurveTo(c1.x, c1.y, q.x, q.y, q.x, q.y);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    n.forEach((p, i) => {
      const q = toScreen(p);
      for (const h of i === n.length - 1 ? [p.in, p.out] : []) {
        if (!h) continue;
        const r = toScreen(h);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(r.x, r.y); ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x, r.y, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
      }
      const closing = i === 0 && n.length > 1 && pen.hover && Math.hypot(toScreen(pen.hover).x - q.x, toScreen(pen.hover).y - q.y) <= HIT + 2;
      ctx.fillStyle = i === n.length - 1 ? '#126CA0' : closing ? '#F34D93' : '#fff';
      ctx.fillRect(q.x - 3.5, q.y - 3.5, 7, 7);
      ctx.strokeRect(q.x - 3.5, q.y - 3.5, 7, 7);
    });
  }

  // ---- 鋼筆 ----
  function finishPen() {
    const pen = state.pen;
    state.pen = null;
    if (!pen || pen.nodes.length < 2) { canvas.requestRenderAll(); return; }
    const subs = [{closed: pen.closed, nodes: pen.nodes}];
    const stroke = ed.style.stroke && ed.style.stroke !== 'transparent' ? ed.style.stroke : '#242424';
    const p = new fabric.Path(nodesToPath(subs), {
      fill: pen.closed ? ed.style.fill : null, stroke, strokeWidth: Math.max(1, ed.style.strokeWidth || 1),
      strokeUniform: true, strokeLineJoin: 'round', strokeLineCap: 'round', paletteRole: 'none', customType: 'path',
    });
    canvas.add(p);
    ed.remember();
    ed.refresh('layers');
    canvas.requestRenderAll();
  }
  ed.finishPen = finishPen;

  // ---- 工作區域工具 ----
  function abHandles(ab) {
    const pts = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];
    return pts.map(([u, v]) => ({u, v, p: toScreen({x: ab.x + ab.w * u, y: ab.y + ab.h * v})}));
  }
  function drawArtboardHandles(ctx) {
    const ab = ed.artboard;
    const a = toScreen({x: ab.x, y: ab.y}), b = toScreen({x: ab.x + ab.w, y: ab.y + ab.h});
    ctx.strokeStyle = '#F34D93';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.setLineDash([]);
    for (const h of abHandles(ab)) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(h.p.x - 4, h.p.y - 4, 8, 8);
      ctx.strokeRect(h.p.x - 4, h.p.y - 4, 8, 8);
    }
    if (state.ab?.draw) {
      const r = state.ab.draw, c = toScreen({x: r.x, y: r.y}), d = toScreen({x: r.x + r.w, y: r.y + r.h});
      ctx.strokeRect(c.x, c.y, d.x - c.x, d.y - c.y);
    }
  }

  // ---- 滴管 ----
  function pick(o) {
    const targets = (ed.pickTargets || []).filter(t => canvas.getObjects().includes(t));
    const patch = {};
    for (const k of ['fill', 'stroke', 'strokeWidth', 'strokeDashArray', 'opacity']) if (o[k] !== undefined) patch[k] = o[k];
    const textPatch = {};
    if (['i-text', 'textbox', 'text'].includes(o.type)) for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'charSpacing', 'textAlign']) textPatch[k] = o[k];
    if (!targets.length) {
      Object.assign(ed.style, {fill: typeof patch.fill === 'string' ? patch.fill : ed.style.fill, stroke: patch.stroke ?? ed.style.stroke, strokeWidth: patch.strokeWidth ?? ed.style.strokeWidth});
      ed.toast('已吸取外觀，之後新畫的物件會使用這組填色與筆畫。');
      ed.refresh('control');
      return;
    }
    for (const t of targets) {
      const p = {...patch};
      if (t.type === 'line') delete p.fill;
      if (['i-text', 'textbox', 'text'].includes(t.type)) Object.assign(p, textPatch);
      t.set(p);
      t.dirty = true;
    }
    canvas.requestRenderAll();
    ed.remember();
    ed.refresh('control', 'props', 'layers');
  }

  // ---- 滑鼠事件（由 vector-tools.js 轉交） ----
  function down(opt) {
    const e = opt.e, p = pointer(e), sp = screenPointer(e), tool = ed.tool;
    if (tool === 'eyedropper') {
      const o = objectAt(p, x => !(ed.pickTargets || []).includes(x));
      if (o) pick(o);
      return true;
    }
    if (tool === 'artboard') return abDown(p, sp, e);
    if (tool === 'eraser') {
      state.eraserRadius = Math.max(2, ed.toolOptions.eraser || 10);
      state.eraser = [p];
      return true;
    }
    if (tool === 'scissors') {
      const o = objectAt(p, editable);
      if (!o) return true;
      const subs = sceneSubs(o);
      const hit = nearestOnPath(subs, sp, q => toScreen(q));
      if (!hit || hit.dist > HIT) { ed.toast('請點在路徑線段上。'); return true; }
      const cut = cutAt(subs, hit.sub, hit.seg, hit.t);
      const pieces = cut.length > subs.length ? cut.map(s => [s]) : [cut];
      const objs = pieces.map(ps => sceneSubsToObject(ps, o));
      replaceObject(o, objs);
      stopEdit();
      canvas.requestRenderAll();
      ed.remember();
      ed.refresh('layers');
      ed.toast(pieces.length > 1 ? '路徑已剪成兩段。' : '封閉路徑已在此處剪開。');
      return true;
    }
    if (tool === 'pen') {
      if (!state.pen) state.pen = {nodes: [], closed: false, down: false, hover: null};
      const pen = state.pen;
      const first = pen.nodes[0];
      if (first && pen.nodes.length > 1) {
        const q = toScreen(first);
        if (Math.hypot(q.x - sp.x, q.y - sp.y) <= HIT + 2) {
          pen.closed = true;
          pen.closing = true;
          pen.down = true;
          return true;
        }
      }
      pen.nodes.push({x: p.x, y: p.y, in: null, out: null});
      pen.down = true;
      canvas.requestRenderAll();
      return true;
    }
    // 直接選取與錨點工具
    const node = hitNode(sp);
    if (node) {
      const key = `${node.si}:${node.ni}`;
      if (tool === 'deleteAnchor' && node.kind === 'anchor') {
        deleteNode(state.subs, node.si, node.ni);
        state.sel.clear();
        if (!state.subs.length) { const o = state.obj; stopEdit(); canvas.remove(o); ed.remember(); ed.refresh('layers'); return true; }
        done();
        return true;
      }
      if (tool === 'convert' && node.kind === 'anchor') {
        state.drag = {kind: 'convert', si: node.si, ni: node.ni, start: sp, moved: false};
        return true;
      }
      if (node.kind === 'anchor') {
        if (e.shiftKey) { if (state.sel.has(key)) state.sel.delete(key); else state.sel.add(key); }
        else if (!state.sel.has(key)) { state.sel.clear(); state.sel.add(key); }
      }
      state.drag = {kind: node.kind, si: node.si, ni: node.ni, last: toLocal(state.obj, p), moved: false};
      canvas.requestRenderAll();
      return true;
    }
    if (state.obj && (tool === 'addAnchor' || tool === 'direct')) {
      const seg = hitSegment(sp);
      if (seg && tool === 'addAnchor') {
        const ni = insertNode(state.subs, seg.sub, seg.seg, seg.t);
        state.sel.clear();
        state.sel.add(`${seg.sub}:${ni}`);
        done();
        return true;
      }
    }
    const o = objectAt(p, editable);
    if (o && o !== state.obj) {
      startEdit(o);
      if (tool === 'addAnchor') {
        const seg = hitSegment(sp);
        if (seg) { const ni = insertNode(state.subs, seg.sub, seg.seg, seg.t); state.sel.add(`${seg.sub}:${ni}`); done(); }
      } else if (tool === 'direct') {
        state.drag = {kind: 'object', last: p, moved: false};
      }
      return true;
    }
    if (o && o === state.obj && tool === 'direct') {
      state.drag = {kind: 'object', last: p, moved: false};
      return true;
    }
    if (!o) {
      if (!e.shiftKey) state.sel.clear();
      if (state.obj && !e.shiftKey) stopEdit();
      canvas.requestRenderAll();
    }
    return true;
  }

  function move(opt) {
    const e = opt.e, p = pointer(e), sp = screenPointer(e), tool = ed.tool;
    if (tool === 'pen' && state.pen) {
      const pen = state.pen;
      pen.hover = p;
      if (pen.down) {
        const target = pen.closing ? pen.nodes[0] : pen.nodes.at(-1);
        if (Math.hypot(p.x - target.x, p.y - target.y) * canvas.getZoom() > 2) {
          const h = smoothHandles(target, p);
          if (pen.closing) { target.in = h.in; target.out = h.out; } else { target.out = h.out; target.in = pen.nodes.length > 1 ? h.in : null; }
        }
      }
      canvas.requestRenderAll();
      return true;
    }
    if (tool === 'eraser' && state.eraser) {
      state.eraser.push(p);
      canvas.requestRenderAll();
      return true;
    }
    if (tool === 'artboard' && state.ab) { abMove(p, e); return true; }
    const d = state.drag;
    if (!d) {
      if (state.obj && (tool === 'addAnchor' || tool === 'direct')) {
        const seg = tool === 'addAnchor' ? hitSegment(sp) : null;
        const hover = seg ? screenOfLocal(state.obj, seg.point) : null;
        if (hover || state.hover) { state.hover = hover; canvas.requestRenderAll(); }
      }
      return false;
    }
    const o = state.obj;
    if (d.kind === 'object') {
      if (!o) return true;
      o.set({left: o.left + p.x - d.last.x, top: o.top + p.y - d.last.y});
      o.setCoords();
      d.last = p;
      d.moved = true;
      canvas.requestRenderAll();
      return true;
    }
    if (d.kind === 'convert') {
      if (Math.hypot(sp.x - d.start.x, sp.y - d.start.y) < 3) return true;
      const n = state.subs[d.si].nodes[d.ni], lp = toLocal(o, p);
      const h = smoothHandles(n, lp);
      n.out = h.out;
      n.in = h.in;
      d.moved = true;
      canvas.requestRenderAll();
      return true;
    }
    const lp = toLocal(o, p);
    const dx = lp.x - d.last.x, dy = lp.y - d.last.y;
    d.last = lp;
    d.moved = true;
    if (d.kind === 'anchor') {
      for (const key of state.sel) {
        const [si, ni] = key.split(':').map(Number);
        const n = state.subs[si]?.nodes[ni];
        if (!n) continue;
        n.x += dx; n.y += dy;
        if (n.in) { n.in.x += dx; n.in.y += dy; }
        if (n.out) { n.out.x += dx; n.out.y += dy; }
      }
    } else {
      const n = state.subs[d.si].nodes[d.ni];
      const h = n[d.kind], other = n[d.kind === 'in' ? 'out' : 'in'];
      // 平滑錨點：另一側把手跟著旋轉（保持長度）；按 Alt 可單獨調整
      const wasSmooth = other && Math.abs((h.x - n.x) * (other.y - n.y) - (h.y - n.y) * (other.x - n.x)) < 1e-3 * Math.max(1, Math.hypot(h.x - n.x, h.y - n.y) * Math.hypot(other.x - n.x, other.y - n.y));
      h.x += dx; h.y += dy;
      if (other && wasSmooth && !e.altKey) {
        const len = Math.hypot(other.x - n.x, other.y - n.y), hl = Math.hypot(h.x - n.x, h.y - n.y) || 1;
        other.x = n.x - ((h.x - n.x) / hl) * len;
        other.y = n.y - ((h.y - n.y) / hl) * len;
      }
    }
    // 拖曳中先暫時寫回（看得到形狀變化）
    commit(o, state.subs);
    canvas.requestRenderAll();
    return true;
  }

  function up(opt) {
    const e = opt.e, tool = ed.tool;
    if (tool === 'pen' && state.pen) {
      const pen = state.pen;
      pen.down = false;
      if (pen.closing) finishPen();
      canvas.requestRenderAll();
      return true;
    }
    if (tool === 'eraser' && state.eraser) {
      const trail = state.eraser, r = state.eraserRadius / canvas.getZoom();
      state.eraser = null;
      eraseAlong(trail, r);
      return true;
    }
    if (tool === 'artboard' && state.ab) { abUp(e); return true; }
    const d = state.drag;
    state.drag = null;
    if (!d) return false;
    if (d.kind === 'convert' && !d.moved) toggleSmooth(state.subs, d.si, d.ni);
    if (d.kind === 'object') {
      if (d.moved) { ed.remember(); ed.refresh('control'); }
      return true;
    }
    if (d.moved || d.kind === 'convert') done();
    return true;
  }

  function eraseAlong(trail, r) {
    const minX = Math.min(...trail.map(p => p.x)) - r, maxX = Math.max(...trail.map(p => p.x)) + r;
    const minY = Math.min(...trail.map(p => p.y)) - r, maxY = Math.max(...trail.map(p => p.y)) + r;
    const hit = q => trail.some((p, i) => {
      if (Math.hypot(q.x - p.x, q.y - p.y) <= r) return true;
      const a = trail[i - 1];
      if (!a) return false;
      const dx = p.x - a.x, dy = p.y - a.y, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / len)) : 0;
      return Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y) <= r;
    });
    let changed = 0;
    for (const o of [...canvas.getObjects()]) {
      if (!editable(o)) continue;
      const b = o.getBoundingRect(true, true);
      if (b.left > maxX || b.left + b.width < minX || b.top > maxY || b.top + b.height < minY) continue;
      const subs = sceneSubs(o);
      const next = erasePath(subs, hit);
      if (next.length === subs.length && next.every((s, i) => s === subs[i])) continue;
      if (o === state.obj) stopEdit();
      replaceObject(o, next.length ? [sceneSubsToObject(next, o)] : []);
      changed++;
    }
    canvas.requestRenderAll();
    if (changed) { ed.remember(); ed.refresh('layers'); }
  }

  function abDown(p, sp, e) {
    const ab = ed.artboard;
    const h = abHandles(ab).find(x => Math.hypot(x.p.x - sp.x, x.p.y - sp.y) <= HIT + 1);
    if (h) { state.ab = {mode: 'resize', u: h.u, v: h.v, start: {...ab}, p0: p}; return true; }
    const i = ed.page.artboards.findIndex(a => p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h);
    if (i >= 0) {
      if (i !== ed.doc.artboard) ed.setArtboard(i, {frame: false});
      const a = ed.artboard;
      const carry = e.altKey ? [] : canvas.getObjects().filter(o => {
        if (o.guide) return false;
        const c = o.getCenterPoint();
        return c.x >= a.x && c.x <= a.x + a.w && c.y >= a.y && c.y <= a.y + a.h;
      });
      state.ab = {mode: 'move', start: {...a}, p0: p, carry: carry.map(o => ({o, left: o.left, top: o.top}))};
      return true;
    }
    state.ab = {mode: 'draw', p0: p, draw: {x: p.x, y: p.y, w: 0, h: 0}};
    return true;
  }
  function abMove(p, e) {
    const s = state.ab, ab = ed.artboard, dx = p.x - s.p0.x, dy = p.y - s.p0.y;
    if (s.mode === 'move') {
      ab.x = s.start.x + dx;
      ab.y = s.start.y + dy;
      for (const c of s.carry) { c.o.set({left: c.left + dx, top: c.top + dy}); c.o.setCoords(); }
    } else if (s.mode === 'resize') {
      let {x, y, w, h} = s.start;
      if (s.u === 0) { x += dx; w -= dx; } else if (s.u === 1) w += dx;
      if (s.v === 0) { y += dy; h -= dy; } else if (s.v === 1) h += dy;
      if (e.shiftKey && s.u !== 0.5 && s.v !== 0.5) { const k = Math.max(w / s.start.w, h / s.start.h); w = s.start.w * k; h = s.start.h * k; if (s.u === 0) x = s.start.x + s.start.w - w; if (s.v === 0) y = s.start.y + s.start.h - h; }
      if (w < 1) { x += w - 1; w = 1; }
      if (h < 1) { y += h - 1; h = 1; }
      Object.assign(ab, {x, y, w, h});
    } else {
      s.draw = {x: Math.min(p.x, s.p0.x), y: Math.min(p.y, s.p0.y), w: Math.abs(dx), h: Math.abs(dy)};
    }
    canvas.requestRenderAll();
    ed.refresh('status', 'title');
  }
  function abUp() {
    const s = state.ab;
    state.ab = null;
    if (s.mode === 'draw') {
      if (s.draw.w * canvas.getZoom() < 10 || s.draw.h * canvas.getZoom() < 10) { canvas.requestRenderAll(); return; }
      if (ed.doc.type === 'ppt') { ed.toast('投影片文件每頁只有一個工作區域；請用「投影片」面板新增頁面。'); canvas.requestRenderAll(); return; }
      if (ed.doc.type === 'web') { ed.toast('網頁的區塊會上下相連；請用「工作區域」面板的「新增區塊」。'); canvas.requestRenderAll(); return; }
      const [nb] = layoutArtboards(1, s.draw.w, s.draw.h, [`工作區域 ${ed.page.artboards.length + 1}`]);
      Object.assign(nb, {x: s.draw.x, y: s.draw.y});
      ed.page.artboards.push(nb);
      ed.setArtboard(ed.page.artboards.length - 1, {frame: false});
    } else if (ed.doc.type === 'web') {
      // 網頁：寬度統一、區塊依上下順序重新相連
      const w = ed.artboard.w;
      ed.page.artboards.forEach(a => { a.w = w; });
      ed.web.restack({byPosition: true});
    }
    ed.remember();
    ed.refresh('all');
    canvas.requestRenderAll();
  }

  // ---- 鍵盤 ----
  function key(e) {
    if (ed.tool === 'pen' && state.pen && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); finishPen(); return true; }
    if (state.obj && state.sel.size && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      const keys = [...state.sel].map(k => k.split(':').map(Number)).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
      for (const [si, ni] of keys) if (state.subs[si]) deleteNode(state.subs, si, ni);
      state.sel.clear();
      if (!state.subs.length) { const o = state.obj; stopEdit(); canvas.remove(o); ed.remember(); ed.refresh('layers'); return true; }
      done();
      return true;
    }
    if (state.obj && state.sel.size && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const d = (e.shiftKey ? 10 : 1);
      const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
      const o = state.obj, a = toLocal(o, {x: 0, y: 0}), b = toLocal(o, {x: dx, y: dy});
      for (const k of state.sel) {
        const [si, ni] = k.split(':').map(Number), n = state.subs[si]?.nodes[ni];
        if (!n) continue;
        for (const q of [n, n.in, n.out]) if (q) { q.x += b.x - a.x; q.y += b.y - a.y; }
      }
      done();
      return true;
    }
    if (ed.tool === 'artboard' && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      ed.deleteArtboard();
      return true;
    }
    if (state.obj && e.key === 'Escape') { stopEdit(); return true; }
    return false;
  }

  /** 切換工具時：結束鋼筆、離開錨點編輯。 */
  function onTool(id) {
    if (state.pen && id !== 'pen') finishPen();
    if (state.obj && (!PATH_TOOLS.has(id) || id === 'pen')) stopEdit();
    if (id === 'eyedropper') ed.pickTargets = ed.selection();
    if (!['direct', 'addAnchor'].includes(id)) state.hover = null;
  }

  canvas.on('after:render', onAfterRender);
  canvas.on('object:removed', e => { if (e.target === state.obj) stopEdit(); });

  return {
    down, move, up, key, onTool, startEdit, stopEdit, toPathObject, finishPen, editable, replaceObject, copyStyle,
    /** 物件外形（場景座標）的 path 陣列；文字、圖片、群組回傳 null。 */
    scenePath: o => (editable(o) ? nodesToPath(sceneSubs(o)) : null),
    get editing() { return state.obj; },
    destroy() { canvas.off('after:render', onAfterRender); },
  };
}
