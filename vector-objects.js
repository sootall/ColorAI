// 物件操作：複製貼上、再製、群組與隔離編輯、鎖定隱藏、變形、對齊均分、剪裁遮色片、
// 路徑管理員（Paper.js）、智慧參考線、格點與尺規參考線。

import {alignDeltas, distributeDeltas, unionBox, snapBox, snapToGrid, refPoint} from './vector-geom.js?v=7931bd99c2';
import {toPx} from './vector-core.js?v=7931bd99c2';
import {ensurePaper} from './vector-libs.js?v=7931bd99c2';

const PASTE_OFFSET = 10;

export function createObjects(ed, PROPS) {
  const {canvas, fabric} = ed;
  const st = {clipboard: null, pasteCount: 0, isolation: null, lines: [], altCopy: null, guideDrag: null};
  ed.objectsState = st;

  const box = o => o.getBoundingRect(true, true);
  const selected = () => ed.selection();
  function reselect(list) {
    canvas.discardActiveObject();
    const objs = list.filter(o => canvas.getObjects().includes(o) && o.selectable !== false && o.visible !== false);
    if (objs.length === 1) canvas.setActiveObject(objs[0]);
    else if (objs.length > 1) canvas.setActiveObject(new fabric.ActiveSelection(objs, {canvas}));
    canvas.requestRenderAll();
    ed.refresh('layers', 'props', 'control', 'suggest', 'anim');
  }
  const changed = () => { canvas.requestRenderAll(); ed.remember(); ed.refresh('layers', 'props', 'control'); };
  /** 以絕對座標序列化目前選取（ActiveSelection 內物件的座標是相對群組的）。 */
  function serializeSelection() {
    const objs = selected();
    if (!objs.length) return null;
    canvas.discardActiveObject();
    const data = objs.sort((a, b) => canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b)).map(o => o.toObject(PROPS));
    reselect(objs);
    return data;
  }
  const enliven = data => new Promise(resolve => fabric.util.enlivenObjects(data, list => resolve(list)));

  // ---- 剪貼簿 ----
  function copy() {
    const data = serializeSelection();
    if (!data) return false;
    st.clipboard = data;
    st.pasteCount = 0;
    try { navigator.clipboard?.writeText?.(JSON.stringify({colorverse: 'vector-objects', objects: data})).catch(() => {}); } catch { /* 系統剪貼簿不可用時只用內部剪貼簿 */ }
    return true;
  }
  function cut() {
    if (!copy()) return;
    ed.deleteSelection();
  }
  /** mode：offset（錯開貼上）、front（原地貼在最前）、back（原地貼在最後）。 */
  async function paste(mode = 'offset') {
    if (!st.clipboard) { ed.toast('剪貼簿是空的。'); return; }
    const list = await enliven(st.clipboard);
    st.pasteCount++;
    const d = mode === 'offset' ? PASTE_OFFSET * st.pasteCount : 0;
    list.forEach((o, i) => {
      o.set({left: o.left + d, top: o.top + d});
      if (mode === 'back') canvas.insertAt(o, i, false);
      else canvas.add(o);
      o.setCoords();
    });
    reselect(list);
    ed.remember();
  }
  async function duplicate() {
    const data = serializeSelection();
    if (!data) return;
    const list = await enliven(data);
    list.forEach(o => { o.set({left: o.left + PASTE_OFFSET, top: o.top + PASTE_OFFSET}); canvas.add(o); o.setCoords(); });
    reselect(list);
    ed.remember();
  }

  // Alt＋拖曳＝再製：放開時在原位置留下一份
  canvas.on('mouse:down', opt => {
    st.altCopy = null;
    if (ed.tool !== 'select' || !opt.e.altKey || !opt.target || opt.target.isEditing) return;
    const objs = selected();
    if (!objs.length || !objs.includes(opt.target) && opt.target !== canvas.getActiveObject()) return;
    st.altCopy = serializeSelection();
  });
  canvas.on('object:modified', async opt => {
    if (!st.altCopy || opt.action !== 'drag') { st.altCopy = null; return; }
    const data = st.altCopy;
    st.altCopy = null;
    const list = await enliven(data);
    const moved = selected();
    const base = Math.min(...moved.map(o => canvas.getObjects().indexOf(o)));
    list.forEach((o, i) => canvas.insertAt(o, Math.max(0, base) + i, false));
    canvas.requestRenderAll();
    ed.remember();
    ed.refresh('layers');
  });

  // ---- 群組與隔離編輯 ----
  function group() {
    const a = canvas.getActiveObject();
    if (!a || a.type !== 'activeSelection') { ed.toast('請先選取兩個以上的物件。'); return; }
    const g = a.toGroup();
    g.set({customType: 'group', paletteRole: 'none'});
    reselect([g]);
    changed();
  }
  function ungroup() {
    const a = canvas.getActiveObject();
    const groups = selected().filter(o => o.type === 'group');
    if (!groups.length) { ed.toast('選取的物件中沒有群組。'); return; }
    let all = [];
    canvas.discardActiveObject();
    for (const g of groups) {
      if (g.clipPath) { releaseClip(g); continue; }
      const sel = g.toActiveSelection();
      all = all.concat(sel.getObjects());
      canvas.discardActiveObject();
    }
    void a;
    reselect(all);
    changed();
  }
  /** 雙擊群組進入隔離編輯：群組暫時解散，其他物件變淡且不能選。 */
  function enterIsolation(g) {
    if (st.isolation || g.type !== 'group' || g.clipPath) return;
    const index = canvas.getObjects().indexOf(g);
    const props = {name: g.name, customType: g.customType, paletteRole: g.paletteRole, animation: g.animation, opacity: g.opacity};
    const others = canvas.getObjects().filter(o => o !== g && !o.guide).map(o => ({o, opacity: o.opacity, selectable: o.selectable, evented: o.evented}));
    const sel = g.toActiveSelection();
    const members = sel.getObjects();
    canvas.discardActiveObject();
    others.forEach(r => r.o.set({opacity: (r.opacity ?? 1) * 0.3, selectable: false, evented: false}));
    st.isolation = {index, props, others, members};
    ed.toast('隔離編輯群組中：按 Esc 或在空白處雙擊結束。');
    canvas.requestRenderAll();
    ed.refresh('layers', 'status');
  }
  function exitIsolation() {
    const iso = st.isolation;
    if (!iso) return false;
    st.isolation = null;
    iso.others.forEach(r => { if (canvas.getObjects().includes(r.o)) r.o.set({opacity: r.opacity, selectable: r.selectable, evented: r.evented}); });
    const otherSet = new Set(iso.others.map(r => r.o));
    const members = canvas.getObjects().filter(o => !o.guide && !otherSet.has(o));
    canvas.discardActiveObject();
    if (members.length > 1) {
      members.forEach(o => canvas.remove(o));
      const g = new fabric.Group(members, {...iso.props});
      canvas.insertAt(g, Math.min(iso.index, canvas.getObjects().length), false);
    }
    canvas.requestRenderAll();
    ed.remember();
    ed.refresh('layers', 'props', 'control');
    return true;
  }
  /** 存檔快照時暫時還原其他物件的外觀（避免把變淡、不可選的狀態存進去）。 */
  function plainLook(fn) {
    const iso = st.isolation;
    if (!iso) return fn();
    const now = iso.others.map(r => ({o: r.o, opacity: r.o.opacity, selectable: r.o.selectable, evented: r.o.evented}));
    iso.others.forEach(r => r.o.set({opacity: r.opacity, selectable: r.selectable, evented: r.evented}));
    try { return fn(); } finally { now.forEach(r => r.o.set({opacity: r.opacity, selectable: r.selectable, evented: r.evented})); }
  }
  canvas.on('mouse:dblclick', opt => {
    if (ed.tool !== 'select') return;
    const t = opt.target;
    if (t && t.type === 'group' && !st.isolation) enterIsolation(t);
    else if (!t && st.isolation) exitIsolation();
  });

  // ---- 鎖定、隱藏 ----
  function lock() {
    const objs = selected();
    if (!objs.length) return;
    canvas.discardActiveObject();
    objs.forEach(o => ed.setLocked(o, true));
    changed();
  }
  function unlockAll() {
    const objs = ed.objects().filter(o => o.lockedByUser);
    objs.forEach(o => ed.setLocked(o, false));
    reselect(objs);
    changed();
  }
  function hide() {
    const objs = selected();
    if (!objs.length) return;
    canvas.discardActiveObject();
    objs.forEach(o => { o.visible = false; });
    changed();
  }
  function showAll() {
    const objs = ed.objects().filter(o => o.visible === false);
    objs.forEach(o => { o.visible = true; });
    reselect(objs);
    changed();
  }

  // ---- 變形 ----
  /** 以參考點為中心套用變形（縮放、旋轉、傾斜、鏡射）。 */
  function transform(patch, ref = ed.refPoint || 'cc') {
    const t = canvas.getActiveObject();
    if (!t) return;
    const before = refPoint(box(t), ref);
    if (patch.angle !== undefined) {
      // 旋轉：繞參考點
      const c = t.getCenterPoint();
      const delta = fabric.util.degreesToRadians(patch.angle - (t.angle || 0));
      const nc = fabric.util.rotatePoint(c, new fabric.Point(before.x, before.y), delta);
      t.rotate(patch.angle);
      t.setPositionByOrigin(nc, 'center', 'center');
    } else {
      t.set(patch);
      t.setCoords();
      const after = refPoint(box(t), ref);
      t.set({left: t.left + before.x - after.x, top: t.top + before.y - after.y});
    }
    t.setCoords();
    changed();
  }
  const flip = axis => {
    const t = canvas.getActiveObject();
    if (!t) return;
    transform(axis === 'x' ? {flipX: !t.flipX} : {flipY: !t.flipY});
  };

  // ---- 對齊、均分 ----
  function alignTarget(objs) {
    const to = ed.alignTo || 'selection';
    if (to === 'artboard' || objs.length === 1) {
      const a = ed.artboard;
      return {left: a.x, top: a.y, width: a.w, height: a.h};
    }
    if (to === 'key' && ed.keyObject && objs.includes(ed.keyObject)) return box(ed.keyObject);
    return unionBox(objs.map(box));
  }
  function moveEach(objs, deltas) {
    canvas.discardActiveObject();
    objs.forEach((o, i) => { o.set({left: o.left + deltas[i].dx, top: o.top + deltas[i].dy}); o.setCoords(); });
    reselect(objs);
    ed.remember();
  }
  function align(how) {
    const objs = selected();
    if (!objs.length) return;
    canvas.discardActiveObject();
    const boxes = objs.map(box);
    moveEach(objs, alignDeltas(boxes, how, alignTarget(objs)));
  }
  function distribute(axis, spacing = null) {
    const objs = selected();
    if (objs.length < 2) { ed.toast('均分需要選取兩個以上的物件。'); return; }
    canvas.discardActiveObject();
    moveEach(objs, distributeDeltas(objs.map(box), axis, spacing));
  }
  canvas.on('selection:created', e => { ed.keyObject = e.selected?.at(-1) || null; });
  canvas.on('selection:updated', e => { ed.keyObject = e.selected?.at(-1) || ed.keyObject; });

  // ---- 剪裁遮色片 ----
  function makeClip() {
    const objs = selected().sort((a, b) => canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b));
    if (objs.length < 2) { ed.toast('請選取遮色片形狀（最上層）與要被剪裁的物件。'); return; }
    const top = objs.at(-1), content = objs.slice(0, -1);
    if (['i-text', 'textbox', 'text', 'image'].includes(top.type)) { ed.toast('最上層的遮色片必須是圖形或路徑。'); return; }
    const index = canvas.getObjects().indexOf(content[0]);
    canvas.discardActiveObject();
    content.forEach(o => canvas.remove(o));
    canvas.remove(top);
    const g = new fabric.Group(content, {customType: 'clipgroup', paletteRole: 'none'});
    const gc = g.getCenterPoint(), tc = top.getCenterPoint();
    top.set({originX: 'center', originY: 'center', left: tc.x - gc.x, top: tc.y - gc.y, absolutePositioned: false, inverted: false});
    g.clipPath = top;
    g.dirty = true;
    canvas.insertAt(g, Math.max(0, index), false);
    reselect([g]);
    changed();
  }
  function releaseClip(g) {
    const clip = g.clipPath;
    const index = canvas.getObjects().indexOf(g);
    g.clipPath = null;
    const sel = g.toActiveSelection();
    const members = sel.getObjects();
    canvas.discardActiveObject();
    // 遮色片路徑回到畫布上，無填色無筆畫（同 Illustrator）
    const m = g.calcTransformMatrix();
    const c = fabric.util.transformPoint(new fabric.Point(clip.left, clip.top), m);
    clip.set({fill: null, stroke: '#126CA0', strokeWidth: 1, strokeUniform: true, absolutePositioned: false,
      angle: (clip.angle || 0) + (g.angle || 0), scaleX: (clip.scaleX || 1) * (g.scaleX || 1), scaleY: (clip.scaleY || 1) * (g.scaleY || 1)});
    clip.setPositionByOrigin(c, 'center', 'center');
    canvas.insertAt(clip, Math.min(index + members.length, canvas.getObjects().length), false);
    clip.setCoords();
    return [...members, clip];
  }
  function releaseClipSelection() {
    const gs = selected().filter(o => o.clipPath);
    if (!gs.length) { ed.toast('選取的物件沒有剪裁遮色片。'); return; }
    canvas.discardActiveObject();
    let all = [];
    for (const g of gs) all = all.concat(releaseClip(g));
    reselect(all);
    changed();
  }

  // ---- 路徑管理員（Paper.js 只做幾何計算） ----
  let paperScope = null;
  async function pathfinder(op) {
    const objs = selected().sort((a, b) => canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b));
    const shapes = objs.filter(o => ed.pathTools.editable(o));
    if (shapes.length < 2) { ed.toast('路徑管理員需要選取兩個以上的圖形或路徑（文字與圖片請先建立外框）。'); return; }
    let paper;
    try { paper = await ensurePaper(); } catch { paper = null; }
    if (!paper) { ed.toast('Paper.js 載入失敗，請確認網路連線。'); return; }
    if (!paperScope) { paperScope = new paper.PaperScope(); paperScope.setup(new paperScope.Size(1, 1)); }
    paperScope.activate();
    const toD = path => path.map(c => c.join(' ')).join(' ');
    const items = shapes.map(o => {
      const item = new paperScope.CompoundPath(toD(ed.pathTools.scenePath(o)));
      item.fillRule = o.fillRule === 'evenodd' ? 'evenodd' : 'nonzero';
      return item;
    });
    const style = shapes[op === 'minusFront' ? 0 : shapes.length - 1];
    let results = [];
    try {
      if (op === 'unite') results = [items.slice(1).reduce((a, b) => a.unite(b), items[0])];
      else if (op === 'minusFront') results = [items.slice(1).reduce((a, b) => a.subtract(b), items[0])];
      else if (op === 'intersect') results = [items.slice(1).reduce((a, b) => a.intersect(b), items[0])];
      else if (op === 'exclude') results = [items.slice(1).reduce((a, b) => a.exclude(b), items[0])];
      else if (op === 'divide') {
        let pieces = [{item: items[0], from: shapes[0]}];
        items.slice(1).forEach((it, k) => {
          const next = [];
          let rest = it.clone();
          for (const p of pieces) {
            const inside = p.item.intersect(it), outside = p.item.subtract(it);
            if (!inside.isEmpty()) next.push({item: inside, from: shapes[k + 1]});
            if (!outside.isEmpty()) next.push({item: outside, from: p.from});
            rest = rest.subtract(p.item);
          }
          if (!rest.isEmpty()) next.push({item: rest, from: shapes[k + 1]});
          pieces = next;
        });
        results = pieces;
      }
    } catch (err) {
      ed.toast('路徑運算失敗：' + err.message);
      return;
    }
    const index = canvas.getObjects().indexOf(shapes[0]);
    const created = [];
    for (const r of results) {
      const item = r.item || r;
      const from = r.from || style;
      if (!item || item.isEmpty?.()) continue;
      const d = item.pathData;
      if (!d) continue;
      const p = new fabric.Path(d, {});
      ed.pathTools.copyStyle(from, p);
      p.set({customType: 'path', fillRule: 'evenodd', strokeUniform: true});
      created.push(p);
    }
    paperScope.project.clear();
    canvas.discardActiveObject();
    shapes.forEach(o => canvas.remove(o));
    created.forEach((p, i) => canvas.insertAt(p, Math.max(0, index) + i, false));
    reselect(created);
    changed();
    if (!created.length) ed.toast('運算結果是空的（形狀沒有重疊？）。');
  }

  // ---- 智慧參考線、格點、尺規參考線 ----
  ed.view.smartGuides = true;
  ed.view.snapGrid = false;
  ed.view.showGridLines = false;
  ed.view.showGuides = true;
  ed.view.lockGuides = false;
  const gridStep = () => (['mm', 'cm', 'in'].includes(ed.doc.unit) ? toPx(ed.doc.unit === 'in' ? 0.25 : 5, ed.doc.unit === 'in' ? 'in' : 'mm') : 10);

  canvas.on('object:moving', opt => {
    const t = opt.target;
    st.lines = [];
    if (!t || (!ed.view.smartGuides && !ed.view.snapGrid)) return;
    const b = box(t);
    let dx = 0, dy = 0;
    if (ed.view.snapGrid) {
      const ab = ed.artboard;
      const s = snapToGrid(b, gridStep(), {x: ab.x, y: ab.y});
      dx = s.dx; dy = s.dy;
    }
    if (ed.view.smartGuides) {
      const moving = new Set(t.type === 'activeSelection' ? t.getObjects() : [t]);
      const cand = {x: [], y: []};
      for (const a of ed.page.artboards) { cand.x.push(a.x, a.x + a.w / 2, a.x + a.w); cand.y.push(a.y, a.y + a.h / 2, a.y + a.h); }
      for (const g of ed.page.guides || []) cand[g.axis].push(g.at);
      for (const o of canvas.getObjects()) {
        if (o.guide || moving.has(o) || o.visible === false) continue;
        const r = box(o);
        cand.x.push(r.left, r.left + r.width / 2, r.left + r.width);
        cand.y.push(r.top, r.top + r.height / 2, r.top + r.height);
      }
      const s = snapBox({...b, left: b.left + dx, top: b.top + dy}, cand, 6 / canvas.getZoom());
      dx += s.dx; dy += s.dy;
      st.lines = s.lines;
    }
    if (dx || dy) { t.set({left: t.left + dx, top: t.top + dy}); t.setCoords(); }
  });
  const clearLines = () => { if (st.lines.length) { st.lines = []; canvas.requestRenderAll(); } };
  canvas.on('mouse:up', clearLines);

  const drawOverlay = ({ctx}) => {
    if (ed.exporting || !ctx) return;
    const v = canvas.viewportTransform, z = v[0], W = canvas.getWidth(), H = canvas.getHeight();
    ctx.save();
    ctx.setTransform(canvas.getRetinaScaling(), 0, 0, canvas.getRetinaScaling(), 0, 0);
    // 格點
    if (ed.view.showGridLines) {
      const step = gridStep() * z, ab = ed.artboard;
      if (step >= 6) {
        const ox = ab.x * z + v[4], oy = ab.y * z + v[5];
        ctx.strokeStyle = 'rgba(36,36,36,.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = ox % step; x < W; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
        for (let y = oy % step; y < H; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
        ctx.stroke();
      }
    }
    // 尺規參考線
    if (ed.view.showGuides) {
      ctx.strokeStyle = ed.view.lockGuides ? 'rgba(18,108,160,.55)' : '#12A0C8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const g of ed.page.guides || []) {
        if (g.axis === 'x') { const x = Math.round(g.at * z + v[4]) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        else { const y = Math.round(g.at * z + v[5]) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      }
      ctx.stroke();
    }
    // 智慧參考線
    if (st.lines.length) {
      ctx.strokeStyle = '#F34D93';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const l of st.lines) {
        if (l.axis === 'x') { const x = Math.round(l.at * z + v[4]) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        else { const y = Math.round(l.at * z + v[5]) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      }
      ctx.stroke();
      // 與最近物件的間距
      const t = canvas.getActiveObject();
      if (t) drawGaps(ctx, box(t), v, z);
    }
    if (st.guideDrag?.preview) {
      const g = st.guideDrag.preview;
      ctx.strokeStyle = '#12A0C8';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      if (g.axis === 'x') { const x = g.at * z + v[4]; ctx.moveTo(x, 0); ctx.lineTo(x, H); } else { const y = g.at * z + v[5]; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
    }
    ctx.restore();
  };
  function drawGaps(ctx, b, v, z) {
    const t = canvas.getActiveObject(), moving = new Set(t.type === 'activeSelection' ? t.getObjects() : [t]);
    let left = null, right = null;
    for (const o of canvas.getObjects()) {
      if (o.guide || moving.has(o) || o.visible === false) continue;
      const r = box(o);
      if (r.top > b.top + b.height || r.top + r.height < b.top) continue;
      if (r.left + r.width <= b.left && (!left || r.left + r.width > left.left + left.width)) left = r;
      if (r.left >= b.left + b.width && (!right || r.left < right.left)) right = r;
    }
    ctx.fillStyle = '#F34D93';
    ctx.font = '11px "Space Grotesk", sans-serif';
    const y = (b.top + b.height / 2) * z + v[5];
    const label = (x1, x2) => {
      const gap = x2 - x1;
      if (gap <= 0) return;
      const a = x1 * z + v[4], c = x2 * z + v[4];
      ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(c, y); ctx.stroke();
      ctx.fillText(`${Math.round(ed.view.toDocLength(gap) * 10) / 10}`, (a + c) / 2 - 8, y - 4);
    };
    if (left) label(left.left + left.width, b.left);
    if (right) label(b.left + b.width, right.left);
  }
  canvas.on('after:render', drawOverlay);

  // ---- 外框檢視（Ctrl+Y）：只畫路徑輪廓 ----
  let outlined = null;
  const OUTLINE_KEYS = ['fill', 'stroke', 'strokeWidth', 'strokeUniform', 'strokeDashArray', 'shadow', 'opacity', 'globalCompositeOperation', 'objectCaching'];
  const beforeOutline = () => {
    if (!ed.view.outline || ed.exporting) return;
    const w = 1 / canvas.getZoom();
    outlined = [];
    const walk = list => list.forEach(o => {
      if (o.guide) return;
      const saved = {};
      OUTLINE_KEYS.forEach(k => { saved[k] = o[k]; });
      outlined.push([o, saved]);
      if (o.type === 'group') { o.objectCaching = false; o.dirty = true; walk(o.getObjects()); return; }
      Object.assign(o, {fill: o.type === 'image' ? o.fill : null, stroke: '#242424', strokeWidth: w, strokeUniform: true, strokeDashArray: null, shadow: null,
        opacity: o.type === 'image' ? 0.25 : 1, globalCompositeOperation: 'source-over', objectCaching: false});
    });
    walk(canvas.getObjects());
  };
  const afterOutline = () => {
    if (!outlined) return;
    outlined.forEach(([o, saved]) => { Object.assign(o, saved); if (o.type === 'group') o.dirty = true; });
    outlined = null;
  };
  canvas.on('before:render', beforeOutline);
  canvas.on('after:render', afterOutline);

  // 從尺規拖出參考線；拖回尺規刪除
  const rulers = [[ed.q('#v-ruler-x'), 'y'], [ed.q('#v-ruler-y'), 'x']];
  const toScene = e => {
    const r = canvas.upperCanvasEl.getBoundingClientRect(), v = canvas.viewportTransform;
    return {x: (e.clientX - r.left - v[4]) / v[0], y: (e.clientY - r.top - v[5]) / v[3]};
  };
  const onRulerDown = (axis, e) => {
    if (ed.view.lockGuides) { ed.toast('參考線已鎖定（檢視 → 鎖定參考線）。'); return; }
    e.preventDefault();
    st.guideDrag = {axis, preview: null, existing: null};
    window.addEventListener('pointermove', onGuideMove);
    window.addEventListener('pointerup', onGuideUp, {once: true});
  };
  function onGuideMove(e) {
    const g = st.guideDrag;
    if (!g) return;
    const p = toScene(e);
    g.preview = {axis: g.axis, at: g.axis === 'x' ? p.x : p.y};
    canvas.requestRenderAll();
  }
  function onGuideUp(e) {
    window.removeEventListener('pointermove', onGuideMove);
    const g = st.guideDrag;
    st.guideDrag = null;
    if (!g) return;
    const host = ed.q('#v-canvas-host').getBoundingClientRect();
    const inside = e.clientX > host.left && e.clientX < host.right && e.clientY > host.top && e.clientY < host.bottom;
    if (g.preview && inside) {
      ed.page.guides = [...(ed.page.guides || []), g.preview];
      ed.remember();
    } else if (g.existing && !inside) {
      ed.remember();
    }
    if (g.existing && inside && g.preview) {
      ed.page.guides = ed.page.guides.filter(x => x !== g.existing);
      ed.remember();
    }
    canvas.requestRenderAll();
  }
  /** 選取工具在空白處按到參考線：拖曳移動（拖回尺規外刪除）。 */
  function grabGuide(opt) {
    if (ed.tool !== 'select' || opt.target || ed.view.lockGuides || !ed.view.showGuides) return false;
    const sp = canvas.getPointer(opt.e, true), v = canvas.viewportTransform;
    const g = (ed.page.guides || []).find(x => Math.abs((x.axis === 'x' ? x.at * v[0] + v[4] : x.at * v[3] + v[5]) - (x.axis === 'x' ? sp.x : sp.y)) <= 4);
    if (!g) return false;
    ed.page.guides = ed.page.guides.filter(x => x !== g);
    st.guideDrag = {axis: g.axis, preview: g, existing: null};
    canvas.selection = false;
    window.addEventListener('pointermove', onGuideMove);
    window.addEventListener('pointerup', e => { canvas.selection = ed.tool === 'select'; onGuideUp(e); }, {once: true});
    return true;
  }
  canvas.on('mouse:down:before', opt => { if (grabGuide(opt)) opt.e.stopImmediatePropagation?.(); });
  const rulerHandlers = rulers.map(([el, axis]) => {
    const fn = e => onRulerDown(axis, e);
    el?.addEventListener('pointerdown', fn);
    return () => el?.removeEventListener('pointerdown', fn);
  });
  const clearGuides = () => { ed.page.guides = []; ed.remember(); canvas.requestRenderAll(); };

  return {
    copy, cut, paste, duplicate, group, ungroup, enterIsolation, exitIsolation, lock, unlockAll, hide, showAll,
    plainLook, transform, flip, align, distribute, makeClip, releaseClip: releaseClipSelection, pathfinder, clearGuides,
    get isolating() { return !!st.isolation; },
    destroy() {
      canvas.off('after:render', drawOverlay);
      canvas.off('before:render', beforeOutline);
      canvas.off('after:render', afterOutline);
      rulerHandlers.forEach(fn => fn());
      window.removeEventListener('pointermove', onGuideMove);
    },
  };
}
