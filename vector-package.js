// 包裝展開圖：在畫布上畫刀模（裁切線、摺線、黏貼邊、出血、面名稱），
// 修改尺寸時重新產生刀模並讓物件跟著所在的面搬移，以及「包裝」面板。
// 刀模幾何全部來自 package-core.js 的 buildDieline。

import {buildDieline, faceAt, mapToNewDieline, polygonBounds, centroid} from './package-core.js?v=7931bd99c2';
import {toPx, fromPx, PACKAGE_PARAMS, PACKAGE_COMMON, PACKAGE_MARGIN, findTemplate, packageDefaults} from './vector-core.js?v=7931bd99c2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const mm = v => toPx(v, 'mm');

export function createPackage(ed) {
  const {canvas} = ed;
  let cache = {key: '', d: null};
  ed.view.showDieline = true;
  ed.view.showFaceLabels = true;

  const isPackage = () => ed.doc?.type === 'package' && !!ed.doc.package;
  /** 目前文件的刀模（依參數快取）。 */
  function dieline() {
    if (!isPackage()) return null;
    const {template, params} = ed.doc.package;
    const key = template + JSON.stringify(params);
    if (cache.key !== key) {
      try { cache = {key, d: buildDieline(template, params)}; } catch { cache = {key, d: null}; }
    }
    return cache.d;
  }
  /** 刀模 (0,0) 在畫布上的位置（px）：工作區域左上角＋留白＋出血。 */
  function origin() {
    const ab = ed.page.artboards[0];
    const pad = mm(PACKAGE_MARGIN + (ed.doc.package.params.bleed ?? ed.doc.bleed ?? 3));
    return {x: ab.x + pad, y: ab.y + pad};
  }
  const toCanvas = (o, p) => [o.x + mm(p[0]), o.y + mm(p[1])];
  const toDieline = (o, x, y) => [fromPx(x - o.x, 'mm'), fromPx(y - o.y, 'mm')];

  // ---- 繪製刀模 ----
  function tracePolygon(ctx, o, poly) {
    ctx.beginPath();
    poly.forEach((p, i) => { const [x, y] = toCanvas(o, p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath();
  }
  function draw({ctx}) {
    const d = dieline();
    if (!d || !ctx) return;
    const exporting = ed.exporting;
    if (exporting && !exporting.dieline) return;
    if (!exporting && !ed.view.showDieline) return;
    const v = canvas.viewportTransform, z = v[0], o = origin();
    ctx.save();
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // 出血範圍：沿裁切線畫一條寬 2×出血 的淡色帶（外側一半就是出血區）
    const bleed = mm(ed.doc.package.params.bleed ?? 0);
    if (!exporting && bleed > 0 && ed.view.showBleed !== false) {
      ctx.strokeStyle = 'rgba(243,77,147,.13)';
      ctx.lineWidth = bleed * 2;
      ctx.beginPath();
      d.cuts.forEach(([a, b]) => { ctx.moveTo(...toCanvas(o, a)); ctx.lineTo(...toCanvas(o, b)); });
      ctx.stroke();
    }
    // 黏貼邊：淡灰網底
    for (const f of d.faces) {
      if (f.kind !== 'glue') continue;
      tracePolygon(ctx, o, f.polygon);
      ctx.fillStyle = 'rgba(36,36,36,.10)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(36,36,36,.22)';
      ctx.lineWidth = 1 / z;
      const b = polygonBounds(f.polygon), [x0, y0] = toCanvas(o, [b.x, b.y]), w = mm(b.w), h = mm(b.h), step = 6 / z;
      ctx.beginPath();
      for (let t = -h; t < w; t += step) { ctx.moveTo(x0 + t, y0 + h); ctx.lineTo(x0 + t + h, y0); }
      ctx.stroke();
      ctx.restore();
    }
    // 摺線
    const lw = exporting ? Math.max(0.5, mm(0.25)) : 1.2 / z;
    ctx.lineWidth = lw;
    for (const f of d.folds) {
      ctx.strokeStyle = exporting ? '#00A0E9' : '#126CA0';
      ctx.setLineDash(f.curve ? [] : f.type === 'valley' ? [6 * lw, 3 * lw, 1 * lw, 3 * lw] : [6 * lw, 4 * lw]);
      ctx.beginPath();
      ctx.moveTo(...toCanvas(o, f.line[0]));
      ctx.lineTo(...toCanvas(o, f.line[1]));
      ctx.stroke();
    }
    // 裁切線
    ctx.setLineDash([]);
    ctx.strokeStyle = exporting ? '#E4007F' : '#242424';
    ctx.lineWidth = exporting ? lw : 1.5 / z;
    ctx.beginPath();
    d.cuts.forEach(([a, b]) => { ctx.moveTo(...toCanvas(o, a)); ctx.lineTo(...toCanvas(o, b)); });
    ctx.stroke();
    // 面名稱
    if (!exporting && ed.view.showFaceLabels) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const f of d.faces) {
        const b = polygonBounds(f.polygon), c = f.kind === 'panel' ? centroid(f.polygon) : [b.x + b.w / 2, b.y + b.h / 2];
        const size = Math.max(9 / z, Math.min(mm(Math.min(b.w, b.h)) * 0.16, 15 / z));
        ctx.font = `600 ${size}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = f.kind === 'panel' ? 'rgba(36,36,36,.28)' : 'rgba(36,36,36,.45)';
        const [x, y] = toCanvas(o, c);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((f.up || 0) * Math.PI / 180);
        ctx.fillText(f.name, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  canvas.on('after:render', draw);

  // ---- 參數改變：重新產生刀模並搬移物件 ----
  function regenerate(params) {
    if (!isPackage()) return;
    const oldD = dieline(), oldO = origin();
    const next = {...ed.doc.package.params, ...params};
    let newD;
    try { newD = buildDieline(ed.doc.package.template, next); } catch (err) { ed.toast(err.message); return; }
    ed.ops?.exitIsolation();
    canvas.discardActiveObject();
    ed.doc.package.params = next;
    ed.doc.bleed = next.bleed;
    const ab = ed.page.artboards[0];
    const pad = 2 * (next.bleed + PACKAGE_MARGIN);
    ab.w = mm(newD.bounds.w + pad);
    ab.h = mm(newD.bounds.h + pad);
    const newO = origin();
    let lost = 0;
    for (const obj of ed.objects()) {
      const c = obj.getCenterPoint();
      const m = oldD ? mapToNewDieline(oldD, newD, toDieline(oldO, c.x, c.y)) : null;
      if (!m) { lost++; continue; }
      const [x, y] = toCanvas(newO, m.point);
      if (Math.abs(m.scale - 1) > 1e-6) obj.set({scaleX: obj.scaleX * m.scale, scaleY: obj.scaleY * m.scale});
      obj.setPositionByOrigin(new ed.fabric.Point(x, y), 'center', 'center');
      obj.setCoords();
    }
    cache = {key: '', d: null};
    canvas.requestRenderAll();
    ed.remember();
    ed.view.fit();
    ed.refresh('all');
    ed.toast(lost ? `刀模已更新；${lost} 個物件不在任何面上，保持原位。` : '刀模已更新，物件已跟著所在的面調整。');
  }

  /** 把選取物件貼齊到所在的面：等比例縮放到面內、轉成該面的正向。 */
  function snapToFace() {
    const d = dieline();
    const objs = ed.selection();
    if (!d || !objs.length) { ed.toast('先選取要貼齊的物件。'); return; }
    const o = origin();
    canvas.discardActiveObject();
    let n = 0;
    for (const obj of objs) {
      const c = obj.getCenterPoint();
      const f = faceAt(d, toDieline(o, c.x, c.y));
      if (!f) continue;
      const b = polygonBounds(f.polygon);
      const rotated = Math.abs(((f.up % 180) + 180) % 180 - 90) < 45;
      const fw = mm(rotated ? b.h : b.w), fh = mm(rotated ? b.w : b.h);
      obj.set({angle: f.up || 0});
      const w = obj.width * Math.abs(obj.scaleX), h = obj.height * Math.abs(obj.scaleY);
      const k = Math.min(fw / w, fh / h) * 0.9;
      obj.set({scaleX: obj.scaleX * k, scaleY: obj.scaleY * k, pkgFace: f.id});
      const fc = f.kind === 'panel' ? centroid(f.polygon) : [b.x + b.w / 2, b.y + b.h / 2];
      obj.setPositionByOrigin(new ed.fabric.Point(...toCanvas(o, fc)), 'center', 'center');
      obj.setCoords();
      n++;
    }
    canvas.requestRenderAll();
    ed.remember();
    ed.refresh('props', 'control');
    ed.toast(n ? `已貼齊 ${n} 個物件到所在的面。` : '選取的物件不在任何面上。');
  }

  /** 刀模的向量 SVG 群組（畫布座標），給 SVG／PDF 匯出用：裁切線洋紅實線、摺線青色虛線。 */
  function svgGroup() {
    const d = dieline();
    if (!d) return '';
    const o = origin(), r = n => Math.round(n * 100) / 100;
    const seg = ([a, b]) => { const [x1, y1] = toCanvas(o, a), [x2, y2] = toCanvas(o, b); return `M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}`; };
    const w = r(mm(0.25));
    return `<g id="dieline" fill="none" stroke-linecap="round">
<path d="${d.folds.map(f => seg(f.line)).join('')}" stroke="#00A0E9" stroke-width="${w}" stroke-dasharray="${r(mm(3))} ${r(mm(1.5))}"/>
<path d="${d.cuts.map(seg).join('')}" stroke="#E4007F" stroke-width="${w}"/>
</g>`;
  }

  /** 裁切線與摺線（畫布座標），印前檢查用。 */
  function segmentsPx() {
    const d = dieline();
    if (!d) return {cuts: [], folds: []};
    const o = origin();
    return {cuts: d.cuts.map(seg => seg.map(p => toCanvas(o, p))), folds: d.folds.map(f => f.line.map(p => toCanvas(o, p)))};
  }

  /** 一鍵鋪底色：在最底層加一個蓋滿刀模＋出血的背景色塊（配色角色＝背景色，換色票會跟著換）。 */
  function fillBackground(role = 'background') {
    const d = dieline();
    if (!d) return;
    const o = origin();
    const bleed = mm(ed.doc.package.params.bleed ?? 3);
    const existing = ed.objects().find(x => x.name === '包裝底色');
    if (existing) canvas.remove(existing);
    const rect = new ed.fabric.Rect({
      left: o.x - bleed, top: o.y - bleed, width: mm(d.bounds.w) + bleed * 2, height: mm(d.bounds.h) + bleed * 2,
      fill: ed.roleColor(role) || '#F8F6F0', strokeWidth: 0, paletteRole: role, name: '包裝底色', customType: 'rect',
    });
    canvas.insertAt(rect, 0, false);
    canvas.requestRenderAll();
    ed.remember();
    ed.refresh('layers');
    ed.toast('已鋪上底色（含出血）；換色票時會跟著「背景色」角色變色。');
  }

  return {
    dieline, origin, regenerate, snapToFace, isPackage, svgGroup, segmentsPx, fillBackground,
    /** 面的多邊形轉成畫布座標（3D 預覽切貼圖用）。 */
    facePolygonPx: f => f.polygon.map(p => toCanvas(origin(), p)),
    destroy() { canvas.off('after:render', draw); },
  };
}

// ---------------------------------------------------------------------------
// 包裝面板
// ---------------------------------------------------------------------------

export function renderPackagePanel(ed) {
  const el = ed.q('#v-package');
  const panel = ed.q('[data-panel="package"]');
  if (!el || !panel) return;
  panel.hidden = !ed.pkg?.isPackage();
  if (panel.hidden) return;
  const {template, params} = ed.doc.package;
  const tpl = findTemplate('package', template);
  const d = ed.pkg.dieline();
  const field = ([k, label]) => `<label class="v-num"><span>${esc(label)}</span><input data-pk="${k}" type="number" min="${k === 'thickness' || k === 'bleed' ? 0 : 1}" step="${k === 'thickness' ? 0.05 : 0.5}" value="${params[k] ?? packageDefaults(template)[k]}"><em>mm</em></label>`;
  el.innerHTML = `
    <p class="v-kv"><span>模板</span><b>${esc(tpl?.name || template)}</b></p>
    ${d ? `<p class="note">展開尺寸 ${Math.round(d.bounds.w * 10) / 10} × ${Math.round(d.bounds.h * 10) / 10} mm（不含出血）</p>` : ''}
    <div class="v-grid2">${(PACKAGE_PARAMS[template] || []).map(field).join('')}</div>
    <div class="v-grid2">${PACKAGE_COMMON.map(field).join('')}</div>
    <button type="button" id="vk-apply" class="primary v-wide">更新刀模</button>
    <p class="note">更新後，物件會依中心點所在的面等比例搬移、縮放。</p>
    <div class="v-row"><button type="button" id="vk-snap" ${ed.selection().length ? '' : 'disabled'}>貼齊到所在的面</button><button type="button" id="vk-fold" class="primary" ${d?.fold3d ? '' : 'disabled'}>🧊 3D 摺疊預覽</button></div>
    <p class="eyebrow">一鍵鋪底色</p>
    <div class="v-grid2"><label>底色角色<select id="vk-bgrole"><option value="background">背景色</option><option value="primary">主色</option><option value="secondary">輔色</option><option value="accent">點綴色</option></select></label>
      <button type="button" id="vk-bg">🪣 鋪滿刀模＋出血</button></div>
    ${d && !d.fold3d ? '<p class="note">枕頭盒是曲面摺疊，目前只提供展開圖，3D 預覽尚不支援。</p>' : ''}
    <label class="v-check"><input id="vk-show" type="checkbox" ${ed.view.showDieline ? 'checked' : ''}> 顯示刀模</label>
    <label class="v-check"><input id="vk-labels" type="checkbox" ${ed.view.showFaceLabels ? 'checked' : ''}> 顯示面名稱</label>
    <p class="v-legend"><i class="cut"></i>裁切線 <i class="fold"></i>摺線 <i class="glue"></i>黏貼邊 <i class="bleed"></i>出血</p>`;
  el.querySelector('#vk-apply').addEventListener('click', () => {
    const next = {};
    el.querySelectorAll('[data-pk]').forEach(inp => { next[inp.dataset.pk] = Number(inp.value); });
    for (const [k, v] of Object.entries(next)) {
      if (!Number.isFinite(v) || v < 0 || (!['thickness', 'bleed'].includes(k) && v <= 0)) { ed.toast('尺寸必須是大於 0 的數字。'); return; }
    }
    ed.pkg.regenerate(next);
  });
  el.querySelector('#vk-snap').addEventListener('click', () => ed.pkg.snapToFace());
  el.querySelector('#vk-bg')?.addEventListener('click', () => ed.pkg.fillBackground(el.querySelector('#vk-bgrole')?.value || 'background'));
  el.querySelector('#vk-fold').addEventListener('click', () => ed.openFold3D?.());
  el.querySelector('#vk-show').addEventListener('change', e => { ed.view.showDieline = e.target.checked; ed.canvas.requestRenderAll(); ed.refresh('layers'); });
  el.querySelector('#vk-labels').addEventListener('change', e => { ed.view.showFaceLabels = e.target.checked; ed.canvas.requestRenderAll(); });
}
