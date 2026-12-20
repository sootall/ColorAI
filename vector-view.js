// 2D 編輯器的檢視：貼上板與工作區域繪製、出血／摺線疊加、尺規、縮放與平移。

import {toPx, fromPx, rulerStep, formatLength, UNIT_NAMES} from './vector-core.js?v=7931bd99c2';

const PASTEBOARD = '#d9d6d1';
const MIN_ZOOM = 0.02, MAX_ZOOM = 64;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export function createView(ed) {
  const {canvas, fabric} = ed;
  const host = ed.q('#v-canvas-host');
  const rx = ed.q('#v-ruler-x'), ry = ed.q('#v-ruler-y');
  const view = {showRulers: true, showBleed: true, showFolds: true, showGrid: ed.doc.type === 'web', outline: false, cursor: null};

  // ---- 貼上板與工作區域：畫在物件下方 ----
  canvas._renderBackground = function (ctx) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (ed.exporting) {
      if (!ed.exporting.transparent) {
        ctx.fillStyle = ed.exporting.background || '#ffffff';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
      ctx.restore();
      return;
    }
    ctx.fillStyle = PASTEBOARD;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    const v = this.viewportTransform;
    ctx.save();
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    for (const ab of ed.page.artboards) {
      ctx.shadowColor = 'rgba(36,36,36,.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ab.x, ab.y, ab.w, ab.h);
    }
    ctx.restore();
  };

  // ---- 疊加：出血線、摺線、工作區域外框與名稱、網頁欄格 ----
  const onAfterRender = ({ctx}) => {
    if (ed.exporting || !ctx) return;
    const v = canvas.viewportTransform, z = v[0];
    const doc = ed.doc;
    ctx.save();
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    ctx.lineWidth = 1 / z;
    ed.page.artboards.forEach((ab, i) => {
      const active = i === doc.artboard;
      ctx.setLineDash([]);
      ctx.strokeStyle = active ? '#242424' : 'rgba(36,36,36,.45)';
      ctx.lineWidth = (active ? 1.5 : 1) / z;
      ctx.strokeRect(ab.x, ab.y, ab.w, ab.h);
      ctx.lineWidth = 1 / z;
      if (view.showGrid && doc.type === 'web') {
        const cols = ab.w >= 1000 ? 12 : ab.w >= 700 ? 8 : 4;
        const margin = ab.w >= 1000 ? 80 : 20, gutter = ab.w >= 700 ? 24 : 16;
        const colW = (ab.w - margin * 2 - gutter * (cols - 1)) / cols;
        ctx.fillStyle = 'rgba(243,77,147,.06)';
        for (let c = 0; c < cols; c++) ctx.fillRect(ab.x + margin + c * (colW + gutter), ab.y, colW, ab.h);
      }
      if (view.showBleed && doc.bleed > 0 && doc.type !== 'package') {
        const b = toPx(doc.bleed, 'mm');
        ctx.strokeStyle = '#F34D93';
        ctx.setLineDash([6 / z, 4 / z]);
        ctx.strokeRect(ab.x - b, ab.y - b, ab.w + 2 * b, ab.h + 2 * b);
      }
      if (view.showFolds && doc.folds?.length) {
        ctx.strokeStyle = '#126CA0';
        ctx.setLineDash([8 / z, 4 / z]);
        for (const f of doc.folds) {
          ctx.beginPath();
          if (f.axis === 'x') { ctx.moveTo(ab.x + f.at, ab.y); ctx.lineTo(ab.x + f.at, ab.y + ab.h); }
          else { ctx.moveTo(ab.x, ab.y + f.at); ctx.lineTo(ab.x + ab.w, ab.y + f.at); }
          ctx.stroke();
        }
      }
      if (view.showSafe && doc.type === 'print') {
        const m = toPx(3, 'mm');
        ctx.strokeStyle = 'rgba(18,108,160,.7)';
        ctx.setLineDash([2 / z, 3 / z]);
        ctx.strokeRect(ab.x + m, ab.y + m, ab.w - 2 * m, ab.h - 2 * m);
      }
      ctx.setLineDash([]);
      ctx.fillStyle = active ? '#242424' : 'rgba(36,36,36,.6)';
      ctx.font = `${(active ? 600 : 400)} ${12 / z}px "Noto Sans TC", sans-serif`;
      if (doc.type === 'web') {
        // 網頁區塊上下相連：名稱寫在左側外面
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(`${ab.sticky ? '📌 ' : ''}${ab.name}`, ab.x - 8 / z, ab.y + 4 / z);
        ctx.textAlign = 'left';
      } else {
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${i + 1}  ${ab.name}`, ab.x, ab.y - (doc.bleed > 0 && view.showBleed && doc.type !== 'package' ? toPx(doc.bleed, 'mm') : 0) - 4 / z);
      }
    });
    // 有連結的物件：右上角小標記
    if (doc.type === 'web' || doc.type === 'ppt') {
      ctx.font = `${11 / z}px sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (const o of canvas.getObjects()) {
        if (!o.link || o.visible === false) continue;
        const b = o.getBoundingRect(true, true);
        const r = 8 / z, cx = b.left + b.width, cy = b.top;
        ctx.fillStyle = '#126CA0';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(o.link.type === 'url' ? '↗' : '⇢', cx, cy);
      }
      ctx.textAlign = 'left';
    }
    ctx.restore();
    drawRulers();
  };
  canvas.on('after:render', onAfterRender);

  // ---- 尺規 ----
  function sizeRuler(c) {
    const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [ctx, r.width, r.height];
  }
  function drawRuler(c, horizontal) {
    if (!c || !view.showRulers) return;
    const [ctx, w, h] = sizeRuler(c);
    const v = canvas.viewportTransform, z = v[0], unit = ed.doc.unit, ab = ed.artboard;
    ctx.fillStyle = '#F8F6F0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(36,36,36,.55)';
    ctx.fillStyle = '#242424';
    ctx.font = '10px "Space Grotesk", "Noto Sans TC", sans-serif';
    ctx.lineWidth = 1;
    const step = rulerStep(z, unit);
    const stepPx = toPx(step, unit);
    const origin = horizontal ? ab.x * z + v[4] : ab.y * z + v[5];
    const len = horizontal ? w : h;
    const sub = stepPx * z / 10 >= 5 ? 10 : stepPx * z / 5 >= 5 ? 5 : 2;
    const first = Math.floor(-origin / (stepPx * z)) - 1;
    const last = Math.ceil((len - origin) / (stepPx * z)) + 1;
    ctx.beginPath();
    for (let i = first; i <= last; i++) {
      for (let s = 0; s < sub; s++) {
        const p = origin + (i + s / sub) * stepPx * z;
        if (p < -1 || p > len + 1) continue;
        const t = s === 0 ? (horizontal ? h : w) : (s === sub / 2 ? (horizontal ? h : w) * 0.45 : (horizontal ? h : w) * 0.25);
        const q = Math.round(p) + 0.5;
        if (horizontal) { ctx.moveTo(q, h); ctx.lineTo(q, h - t); }
        else { ctx.moveTo(w, q); ctx.lineTo(w - t, q); }
      }
      const p = origin + i * stepPx * z;
      if (p >= -40 && p <= len + 40) {
        const label = String(Math.round(i * step * 1000) / 1000);
        if (horizontal) ctx.fillText(label, p + 3, 10);
        else {
          ctx.save();
          ctx.translate(10, p + 3);
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = 'right';
          ctx.fillText(label, 0, 0);
          ctx.restore();
        }
      }
    }
    ctx.stroke();
    // 游標位置
    if (view.cursor) {
      const p = horizontal ? view.cursor.x * z + v[4] : view.cursor.y * z + v[5];
      ctx.strokeStyle = '#F34D93';
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(p, 0); ctx.lineTo(p, h); } else { ctx.moveTo(0, p); ctx.lineTo(w, p); }
      ctx.stroke();
    }
    ctx.strokeStyle = '#242424';
    ctx.beginPath();
    if (horizontal) { ctx.moveTo(0, h - 0.5); ctx.lineTo(w, h - 0.5); } else { ctx.moveTo(w - 0.5, 0); ctx.lineTo(w - 0.5, h); }
    ctx.stroke();
  }
  function drawRulers() {
    drawRuler(rx, true);
    drawRuler(ry, false);
    const corner = ed.q('#v-ruler-unit');
    if (corner) corner.textContent = UNIT_NAMES[ed.doc.unit];
  }

  // ---- 縮放與平移 ----
  // 剛「符合視窗」後若畫布尺寸改變（版面還在排版、收合面板），自動重新符合
  let autoFit = null, fitAt = 0;
  function zoomTo(z, point) {
    autoFit = null;
    const p = point || {x: canvas.getWidth() / 2, y: canvas.getHeight() / 2};
    canvas.zoomToPoint(new fabric.Point(p.x, p.y), clamp(z, MIN_ZOOM, MAX_ZOOM));
    afterViewChange();
  }
  const zoomBy = (f, point) => zoomTo(canvas.getZoom() * f, point);
  function frame(rect, margin = 48, maxZoom = 4) {
    autoFit = null;
    const W = canvas.getWidth(), H = canvas.getHeight();
    if (!(W > 0 && H > 0)) return;
    const z = clamp(Math.min((W - margin * 2) / rect.w, (H - margin * 2) / rect.h), MIN_ZOOM, maxZoom);
    canvas.setViewportTransform([z, 0, 0, z, W / 2 - (rect.x + rect.w / 2) * z, H / 2 - (rect.y + rect.h / 2) * z]);
    afterViewChange();
  }
  function bleedRect(ab) {
    const b = ed.doc.bleed > 0 ? toPx(ed.doc.bleed, 'mm') : 0;
    return {x: ab.x - b, y: ab.y - b - 18, w: ab.w + 2 * b, h: ab.h + 2 * b + 18};
  }
  const fit = () => { frame(bleedRect(ed.artboard)); autoFit = fit; fitAt = performance.now(); };
  function fitAll() {
    const abs = ed.page.artboards;
    const x = Math.min(...abs.map(a => a.x)), y = Math.min(...abs.map(a => a.y));
    const r = Math.max(...abs.map(a => a.x + a.w)), b = Math.max(...abs.map(a => a.y + a.h));
    frame(bleedRect({x, y, w: r - x, h: b - y}));
    autoFit = fitAll;
    fitAt = performance.now();
  }
  function actualSize() {
    autoFit = null;
    const ab = ed.artboard, W = canvas.getWidth(), H = canvas.getHeight();
    canvas.setViewportTransform([1, 0, 0, 1, W / 2 - (ab.x + ab.w / 2), H / 2 - (ab.y + ab.h / 2)]);
    afterViewChange();
  }
  function panBy(dx, dy) {
    autoFit = null;
    canvas.relativePan(new fabric.Point(dx, dy));
    afterViewChange();
  }
  function afterViewChange() {
    canvas.getObjects().forEach(o => o.setCoords());
    canvas.requestRenderAll();
    ed.refresh('status');
  }

  function resize() {
    const r = host.getBoundingClientRect();
    const w = Math.max(50, Math.floor(r.width)), h = Math.max(50, Math.floor(r.height));
    if (w === canvas.getWidth() && h === canvas.getHeight()) { drawRulers(); return; }
    const v = canvas.viewportTransform.slice();
    const dx = (w - canvas.getWidth()) / 2, dy = (h - canvas.getHeight()) / 2;
    canvas.setDimensions({width: w, height: h});
    canvas.setViewportTransform([v[0], v[1], v[2], v[3], v[4] + dx, v[5] + dy]);
    canvas.calcOffset();
    if (autoFit && performance.now() - fitAt < 1500) autoFit();
    canvas.requestRenderAll();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(host);

  /** 文件座標落在哪一個工作區域（含出血範圍）；沒有則回傳 -1。 */
  function artboardAt(pt) {
    const b = ed.doc.bleed > 0 ? toPx(ed.doc.bleed, 'mm') : 0;
    return ed.page.artboards.findIndex(a => pt.x >= a.x - b && pt.x <= a.x + a.w + b && pt.y >= a.y - b && pt.y <= a.y + a.h + b);
  }

  /** 游標座標（相對目前工作區域左上角）文字。 */
  function cursorLabel() {
    if (!view.cursor) return '—';
    const ab = ed.artboard, u = ed.doc.unit;
    return `X ${formatLength(view.cursor.x - ab.x, u)}  Y ${formatLength(view.cursor.y - ab.y, u)} ${UNIT_NAMES[u]}`;
  }

  function setCursor(pt) {
    view.cursor = pt;
    drawRulers();
  }

  return Object.assign(view, {
    zoomTo, zoomBy, fit, fitAll, actualSize, panBy, frame, resize, drawRulers, artboardAt, cursorLabel, setCursor,
    get zoom() { return canvas.getZoom(); },
    /** 螢幕上 1px 對應的文件 px，用於判斷拖曳距離。 */
    get screenPx() { return 1 / canvas.getZoom(); },
    toDocLength: px => fromPx(px, ed.doc.unit),
    destroy() {
      ro.disconnect();
      canvas.off('after:render', onAfterRender);
    },
  });
}
