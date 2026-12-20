// 2D 編輯器的面板：控制列、內容、圖層、工作區域／投影片、色票、配色建議、動畫。

import {toPx, formatLength, UNIT_NAMES, typeName, layoutArtboards, makePage, uid, hexToCmyk, cmykToHex, formatCmyk, usesCmyk, normalizeLink, inkCoverage, parsePaletteText} from './vector-core.js?v=7931bd99c2';
import {toolById} from './vector-tools.js?v=7931bd99c2';
import {contrast} from './color.js?v=7931bd99c2';
import {refPoint} from './vector-geom.js?v=7931bd99c2';
import {textPanelHTML, bindTextPanel} from './vector-text.js?v=7931bd99c2';
import {collectColors, autoMap, recolor, styleBackup, restoreBackup, harmonies, closestPalettes, readability, suggestTextColors, assignRoles, betterOn} from './vector-color.js?v=7931bd99c2';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const hexOf = v => (typeof v === 'string' && /^#[\da-f]{6}$/i.test(v) ? v.toUpperCase() : typeof v === 'string' && /^#[\da-f]{3}$/i.test(v) ? ('#' + v.slice(1).split('').map(c => c + c).join('')).toUpperCase() : null);
const ROLES = {none: '無', primary: '主色', secondary: '輔色', accent: '點綴色', background: '背景色', text: '文字色'};
const TYPE_NAMES = {rect: '矩形', roundrect: '圓角矩形', ellipse: '橢圓', circle: '圓形', polygon: '多邊形', star: '星形', line: '直線', triangle: '三角形', pencil: '鉛筆路徑', path: '路徑', image: '圖片', svg: 'SVG 群組', group: '群組', pointtext: '點文字', areatext: '區域文字', 'i-text': '文字', textbox: '區域文字', text: '文字'};

export const objectName = o => o.name || (o.text ? `「${o.text.slice(0, 14)}${o.text.length > 14 ? '…' : ''}」` : TYPE_NAMES[o.customType] || TYPE_NAMES[o.type] || '物件');
export const isTextObj = o => ['i-text', 'text', 'textbox'].includes(o?.type);

/** 物件／選取範圍的外框（文件 px，不受檢視縮放影響）。 */
export const boxOf = o => o.getBoundingRect(true, true);

function numField(id, label, value, {step = 'any', min = '', suffix = ''} = {}) {
  return `<label class="v-num"><span>${label}</span><input id="${id}" type="number" step="${step}" ${min !== '' ? `min="${min}"` : ''} value="${value}">${suffix ? `<em>${suffix}</em>` : ''}</label>`;
}
function colorField(id, label, value, none = true) {
  const hex = hexOf(value);
  return `<label class="v-color"><span>${label}</span><input id="${id}" type="color" value="${hex || '#ffffff'}">${none ? `<button type="button" class="v-none ${hex ? '' : 'active'}" data-none="${id}" title="無${label}" aria-label="無${label}">⊘</button>` : ''}</label>`;
}
/** 印刷品／包裝：顏色以 CMYK 百分比顯示與輸入。 */
function cmykField(id, label, value) {
  const hex = hexOf(value);
  const v = hex ? hexToCmyk(hex) : null;
  const ink = hex ? inkCoverage(hex) : 0;
  return `<fieldset class="v-cmyk" data-cmyk="${id}"><legend>${label}${hex ? '' : '（無）'}${ink > 300 ? ` <em class="v-warn" title="總墨量超過 300% 容易背印">墨量 ${ink}%</em>` : ''}</legend>
    <span class="v-cmyk-sw" style="background:${hex || 'transparent'}"></span>
    ${['C', 'M', 'Y', 'K'].map((k, i) => `<label><span>${k}</span><input type="number" min="0" max="100" step="1" data-ch="${i}" value="${v ? v[i] : ''}" ${hex ? '' : 'placeholder="–"'}></label>`).join('')}
  </fieldset>`;
}
function bindCmyk(root, id, apply) {
  const box = root.querySelector(`[data-cmyk="${id}"]`);
  if (!box) return;
  box.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
    const vals = [...box.querySelectorAll('input')].map(x => Number(x.value) || 0);
    apply(cmykToHex(...vals));
  }));
}
/** 可收合的內容分區；開合狀態記在 ed.psecOpen。 */
function psec(ed, id, title, body, open = true) {
  if (!body) return '';
  const isOpen = ed.psecOpen?.[id] ?? open;
  return `<details class="v-psec" data-psec="${id}" ${isOpen ? 'open' : ''}><summary>${title}</summary>${body}</details>`;
}

/** 群組展開成內部物件（外觀套用到群組時，同 Illustrator 套到每個子物件）。 */
export const leaves = objs => objs.flatMap(o => (o.type === 'group' ? leaves(o.getObjects()) : [o]));

/** 套用外觀到選取物件；沒有選取時改成「下一個新物件」的預設外觀。 */
export function applyStyle(ed, patch, {record = true} = {}) {
  const objs = ed.selection();
  if (!objs.length) {
    Object.assign(ed.style, patch);
    ed.refresh('control', 'props');
    return;
  }
  const groups = objs.filter(o => o.type === 'group');
  for (const o of leaves(objs)) {
    const p = {...patch};
    if (o.type === 'line' && 'fill' in p) delete p.fill;
    if (isTextObj(o) && 'stroke' in p && p.stroke && !o.stroke) p.strokeWidth = p.strokeWidth ?? 0;
    o.set(p);
  }
  groups.forEach(g => { g.dirty = true; });
  ed.canvas.requestRenderAll();
  if (record) ed.remember();
}

/** 以外框數值（文件單位）移動或縮放選取範圍；X／Y 與縮放都以參考點（ed.refPoint）為準。 */
export function applyBox(ed, key, value) {
  const target = ed.canvas.getActiveObject();
  if (!target || !Number.isFinite(value)) return;
  const ab = ed.artboard, ref = ed.refPoint || 'tl', b = boxOf(target), px = toPx(value, ed.doc.unit);
  const r0 = refPoint(b, ref);
  if (key === 'x') target.set({left: target.left + (ab.x + px - r0.x)});
  if (key === 'y') target.set({top: target.top + (ab.y + px - r0.y)});
  if ((key === 'w' || key === 'h') && px > 0) {
    const cur = key === 'w' ? b.width : b.height;
    const f = px / cur;
    if (ed.lockRatio) target.set({scaleX: target.scaleX * f, scaleY: target.scaleY * f});
    else target.set(key === 'w' ? {scaleX: target.scaleX * f} : {scaleY: target.scaleY * f});
    target.setCoords();
    const r1 = refPoint(boxOf(target), ref);
    target.set({left: target.left + (r0.x - r1.x), top: target.top + (r0.y - r1.y)});
  }
  if (key === 'angle') { ed.ops.transform({angle: value}, ref); return; }
  if (key === 'skewX' || key === 'skewY') { ed.ops.transform({[key]: Math.max(-80, Math.min(80, value))}, ref); return; }
  target.setCoords();
  ed.canvas.requestRenderAll();
  ed.remember();
}

/** 目前填色的漸層資訊（沒有漸層時回傳 null）。 */
function gradientOf(o) {
  const f = o?.fill;
  if (!f || typeof f !== 'object' || !f.colorStops) return null;
  const stops = [...f.colorStops].sort((a, b) => a.offset - b.offset);
  let angle = 0;
  if (f.type === 'linear' && f.coords) angle = Math.round(Math.atan2((f.coords.y2 - f.coords.y1), (f.coords.x2 - f.coords.x1)) * 180 / Math.PI);
  return {type: f.type, a: hexOf(stops[0]?.color) || '#F6C9DC', b: hexOf(stops.at(-1)?.color) || '#F34D93', angle};
}
/** 建立漸層（以物件外框百分比定位，縮放物件時跟著走）。 */
export function makeGradient(ed, type, a, b, angle = 0) {
  const r = angle * Math.PI / 180, dx = Math.cos(r) / 2, dy = Math.sin(r) / 2;
  return new ed.fabric.Gradient(type === 'radial'
    ? {type: 'radial', gradientUnits: 'percentage', coords: {x1: 0.5, y1: 0.5, r1: 0, x2: 0.5, y2: 0.5, r2: 0.5}, colorStops: [{offset: 0, color: a}, {offset: 1, color: b}]}
    : {type: 'linear', gradientUnits: 'percentage', coords: {x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy}, colorStops: [{offset: 0, color: a}, {offset: 1, color: b}]});
}
const DASHES = {solid: '實線', dash: '虛線', dot: '點線', dashdot: '虛點線'};
const dashOf = o => {
  const d = o.strokeDashArray;
  if (!d || !d.length) return 'solid';
  if (d.length >= 4) return 'dashdot';
  return d[0] < 0.01 ? 'dot' : 'dash';
};
const dashArray = (kind, w) => {
  const u = Math.max(1, w || 1);
  return {solid: null, dash: [u * 4, u * 3], dot: [0, u * 2.5], dashdot: [u * 4, u * 2, 0, u * 2]}[kind] ?? null;
};
const BLENDS = {'source-over': '正常', multiply: '色彩增值', screen: '濾色', overlay: '覆蓋', darken: '變暗', lighten: '變亮', 'color-dodge': '加亮顏色', 'color-burn': '加深顏色', 'hard-light': '實光', 'soft-light': '柔光', difference: '差異化', exclusion: '排除', hue: '色相', saturation: '飽和度', color: '顏色', luminosity: '明度'};
const REFS = ['tl', 'tc', 'tr', 'cl', 'cc', 'cr', 'bl', 'bc', 'br'];

// ---------------------------------------------------------------------------
// 控制列（頂部第二列）
// ---------------------------------------------------------------------------

export function renderControl(ed) {
  const el = ed.q('#v-control');
  if (!el) return;
  const objs = ed.selection();
  const tool = toolById(ed.tool);
  const u = ed.doc.unit;
  let html = '';
  if (['roundrect', 'polygon', 'star', 'pencil', 'brush', 'eraser', 'pen', 'direct', 'addAnchor', 'deleteAnchor', 'convert', 'scissors', 'eyedropper', 'artboard'].includes(ed.tool)) {
    const o = ed.toolOptions;
    html += `<span class="v-ctl-title v-ctl-tool">${esc(tool.name)}</span>`;
    if (ed.tool === 'roundrect') html += numField('vt-radius', '圓角', o.radius, {min: 0, step: 1, suffix: 'px'});
    if (ed.tool === 'polygon') html += numField('vt-sides', '邊數', o.sides, {min: 3, step: 1});
    if (ed.tool === 'star') html += numField('vt-points', '角數', o.points, {min: 3, step: 1}) + numField('vt-inner', '內徑比', o.inner, {min: 0.05, step: 0.05});
    if (ed.tool === 'pencil') html += `<label class="v-num"><span>平滑度</span><input id="vt-smooth" type="range" min="0" max="12" step="1" value="${o.smooth}"></label>`;
    if (ed.tool === 'brush') html += numField('vt-brush', '筆刷大小', o.brush, {min: 1, step: 1, suffix: 'px'});
    if (ed.tool === 'eraser') html += numField('vt-eraser', '橡皮擦大小', o.eraser, {min: 2, step: 1, suffix: 'px'});
    if (!['roundrect', 'polygon', 'star'].includes(ed.tool)) html += `<span class="v-ctl-hint">${esc(tool.hint)}</span>`;
    if (!objs.length && ['direct', 'addAnchor', 'deleteAnchor', 'convert', 'scissors', 'eyedropper', 'artboard', 'eraser'].includes(ed.tool)) { el.innerHTML = html; bindToolOptions(ed, el); return; }
  }
  const target = objs.length ? ed.canvas.getActiveObject() : null;
  const first = objs[0];
  const fill = first ? first.fill : ed.style.fill;
  const stroke = first ? first.stroke : ed.style.stroke;
  const sw = first ? first.strokeWidth ?? 0 : ed.style.strokeWidth;
  html += `<span class="v-ctl-title">${objs.length > 1 ? `已選 ${objs.length} 個物件` : first ? esc(objectName(first)) : tool && ed.tool !== 'select' ? '新物件外觀' : '未選取'}</span>`;
  html += colorField('vc-fill', '填色', typeof fill === 'string' ? fill : null);
  if (usesCmyk(ed.doc.type) && typeof fill === 'string' && hexOf(fill)) html += `<span class="v-cmyk-read" title="填色的 CMYK 換算值">${formatCmyk(hexOf(fill))}</span>`;
  html += colorField('vc-stroke', '筆畫', stroke);
  html += numField('vc-sw', '粗細', Math.round(sw * 100) / 100, {min: 0, step: 0.5, suffix: 'px'});
  if (target) {
    const b = boxOf(target), ab = ed.artboard;
    html += `<span class="v-ctl-sep"></span>`;
    html += numField('vc-x', 'X', formatLength(b.left - ab.x, u)) + numField('vc-y', 'Y', formatLength(b.top - ab.y, u));
    html += numField('vc-w', '寬', formatLength(b.width, u), {min: 0}) + `<button type="button" id="vc-lock" class="v-lock ${ed.lockRatio ? 'active' : ''}" aria-pressed="${!!ed.lockRatio}" title="等比例縮放">${ed.lockRatio ? '🔗' : '⛓'}</button>` + numField('vc-h', '高', formatLength(b.height, u), {min: 0});
    html += `<em class="v-unit">${UNIT_NAMES[u]}</em>`;
    html += numField('vc-op', '不透明度', Math.round((first.opacity ?? 1) * 100), {min: 0, step: 5, suffix: '%'});
  }
  el.innerHTML = html;

  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  bindToolOptions(ed, el);
  on('vc-fill', 'input', e => applyStyle(ed, {fill: e.target.value}, {record: false}));
  on('vc-fill', 'change', e => applyStyle(ed, {fill: e.target.value}));
  on('vc-stroke', 'input', e => applyStyle(ed, {stroke: e.target.value}, {record: false}));
  on('vc-stroke', 'change', e => {
    const patch = {stroke: e.target.value};
    if (!(Number(el.querySelector('#vc-sw').value) > 0)) patch.strokeWidth = 1;
    applyStyle(ed, patch);
    ed.refresh('control');
  });
  on('vc-sw', 'change', e => applyStyle(ed, {strokeWidth: Math.max(0, Number(e.target.value) || 0)}));
  el.querySelectorAll('[data-none]').forEach(b => b.addEventListener('click', () => {
    applyStyle(ed, b.dataset.none === 'vc-fill' ? {fill: null} : {stroke: null});
    ed.refresh('control', 'props');
  }));
  for (const k of ['x', 'y', 'w', 'h']) on('vc-' + k, 'change', e => { applyBox(ed, k, Number(e.target.value)); ed.refresh('control', 'props'); });
  on('vc-lock', 'click', () => { ed.lockRatio = !ed.lockRatio; ed.refresh('control', 'props'); });
  on('vc-op', 'change', e => applyStyle(ed, {opacity: Math.max(0, Math.min(100, Number(e.target.value))) / 100}));
}

function bindToolOptions(ed, el) {
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  const o = ed.toolOptions;
  on('vt-radius', 'change', e => { o.radius = Math.max(0, Number(e.target.value) || 0); });
  on('vt-sides', 'change', e => { o.sides = Math.max(3, Math.min(40, Math.round(Number(e.target.value)) || 6)); });
  on('vt-points', 'change', e => { o.points = Math.max(3, Math.min(40, Math.round(Number(e.target.value)) || 5)); });
  on('vt-inner', 'change', e => { o.inner = Math.max(0.05, Math.min(0.95, Number(e.target.value) || 0.5)); });
  on('vt-smooth', 'change', e => { o.smooth = Number(e.target.value) || 0; ed.setTool(ed.tool); });
  on('vt-brush', 'change', e => { o.brush = Math.max(1, Number(e.target.value) || 8); ed.setTool(ed.tool); });
  on('vt-eraser', 'change', e => { o.eraser = Math.max(2, Number(e.target.value) || 10); });
}

// ---------------------------------------------------------------------------
// 內容（Properties）
// ---------------------------------------------------------------------------

/** 「文件」面板：文件名稱、尺寸、單位、出血等（原本在未選取時的內容面板）。 */
export function renderDoc(ed) {
  const el = ed.q('#v-doc');
  if (!el) return;
  const u = ed.doc.unit, doc = ed.doc, ab = ed.artboard, type = doc.type;
  const abLabel = type === 'web' ? '區塊' : type === 'ppt' ? '投影片' : '工作區域';
  el.innerHTML = `
    <p class="v-kv"><span>文件類型</span><b>${esc(typeName(type))}</b></p>
    <label>文件名稱<input id="vp-name" type="text" maxlength="80" value="${esc(doc.name)}"></label>
    ${type === 'package' ? '<p class="note">紙盒尺寸在「包裝」面板設定，展開圖會自動調整大小。</p>' : `
    <p class="eyebrow">${abLabel}：${esc(ab.name)}</p>
    <div class="v-grid2">
      ${numField('vp-abw', `寬（${UNIT_NAMES[u]}）`, formatLength(ab.w, u), {min: 0})}
      ${numField('vp-abh', `高（${UNIT_NAMES[u]}）`, formatLength(ab.h, u), {min: 0})}
    </div>
    ${type === 'web' ? '<p class="note">改寬度會套用到這一頁所有區塊（網站以同一個寬度設計）。</p>' : ''}
    ${type === 'ppt' ? '<p class="note">改尺寸會套用到所有投影片。</p>' : ''}`}
    <div class="v-grid2">
      <label>單位<select id="vp-unit">${Object.keys(UNIT_NAMES).map(k => `<option value="${k}" ${k === u ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      ${type === 'print' ? numField('vp-bleed', '出血（mm）', doc.bleed, {min: 0, step: 0.5}) : '<span></span>'}
    </div>
    ${type === 'print' || type === 'package' ? `<label class="v-check"><input id="vp-safe" type="checkbox" ${ed.view.showSafe ? 'checked' : ''}> 顯示安全範圍（裁切線內 3mm，文字請放在範圍內）</label>
      <p class="note">印刷品與包裝的顏色以 CMYK 顯示；匯出的印刷 PDF 會轉成 CMYK 色彩。</p>` : ''}
    <div class="v-row"><button id="vp-new" type="button">📄 開新檔…</button><button id="vp-fit" type="button">⤢ 符合視窗</button></div>
    <p class="note">從左側工具列選工具後在畫布拖曳繪製；按住空白鍵拖曳可平移，Ctrl＋滾輪縮放。</p>`;
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  on('vp-name', 'change', e => { doc.name = e.target.value.trim() || '未命名文件'; ed.saveSoon(); ed.refresh('title'); });
  const resize = (k, v) => {
    const px = toPx(v, u);
    if (!(px > 1)) return;
    if (type === 'web' && k === 'w') ed.page.artboards.forEach(a => { a.w = px; });
    else if (type === 'ppt') {
      ed.flushPage();
      doc.pages.forEach(p => p.artboards.forEach(a => { a[k] = px; }));
    } else ab[k] = px;
    if (type === 'web') ed.web.restack();
    // 其他類型：同一頁的工作區域向右排開，避免重疊
    else ed.page.artboards.reduce((x, a) => { a.x = x; return x + a.w + Math.max(40, Math.round(Math.min(a.w, a.h) * 0.12)); }, ed.page.artboards[0].x);
    ed.remember();
    ed.canvas.requestRenderAll();
    ed.view.fit();
    ed.refresh('doc', 'title', 'pages');
  };
  on('vp-abw', 'change', e => resize('w', Number(e.target.value)));
  on('vp-abh', 'change', e => resize('h', Number(e.target.value)));
  on('vp-unit', 'change', e => { doc.unit = e.target.value; ed.saveSoon(); ed.refresh('all'); });
  on('vp-bleed', 'change', e => { doc.bleed = Math.max(0, Number(e.target.value) || 0); ed.saveSoon(); ed.canvas.requestRenderAll(); ed.refresh('title'); });
  on('vp-safe', 'change', e => { ed.view.showSafe = e.target.checked; ed.canvas.requestRenderAll(); });
  on('vp-new', 'click', () => ed.newDocument());
  on('vp-fit', 'click', () => ed.view.fit());
}

export function renderProps(ed) {
  const el = ed.q('#v-props');
  if (!el) return;
  const objs = ed.selection();
  const u = ed.doc.unit, doc = ed.doc, ab = ed.artboard;
  if (!objs.length) {
    el.innerHTML = '<p class="note">選取物件後，這裡會顯示它的顏色、文字與位置設定。</p>';
    return;
  }
  const target = ed.canvas.getActiveObject(), b = boxOf(target);
  const parts = leaves(objs), first = parts[0] || objs[0];
  const texts = objs.filter(isTextObj);
  const dirtyGroups = () => objs.forEach(o => { if (o.type === 'group') o.dirty = true; });
  const role = objs[0].paletteRole || 'none', ref = ed.refPoint || 'tl', rp = refPoint(b, ref);
  const grad = gradientOf(first), fillKind = grad ? grad.type : 'solid';
  const shadow = first.shadow;
  const multi = objs.length > 1;
  const type = ed.doc.type, cmyk = usesCmyk(type);
  const single = !multi ? objs[0] : null;
  const isButton = single?.customType === 'button';
  // 外觀：配色角色放最上面（套用色票時依角色換色），再來是填色／筆畫
  const fillHTML = grad ? `<div class="v-grid2">
      <label class="v-color"><span>起點色</span><input id="vp-ga" type="color" value="${grad.a}"></label>
      <label class="v-color"><span>終點色</span><input id="vp-gb" type="color" value="${grad.b}"></label>
      ${grad.type === 'linear' ? numField('vp-gangle', '角度', grad.angle, {step: 15, suffix: '°'}) : ''}
      <button type="button" id="vp-gswap" title="對調起訖色">⇄ 對調</button>
    </div>
    <div class="v-gradbar" style="background:${grad.type === 'radial' ? `radial-gradient(circle, ${grad.a}, ${grad.b})` : `linear-gradient(${grad.angle + 90}deg, ${grad.a}, ${grad.b})`}"></div>`
    : `<div class="v-grid2">${colorField('vp-fill', '填色', typeof first.fill === 'string' ? first.fill : null)}${colorField('vp-stroke', '筆畫', first.stroke)}</div>
      ${cmyk ? cmykField('vp-fill', '填色 CMYK', typeof first.fill === 'string' ? first.fill : null) + cmykField('vp-stroke', '筆畫 CMYK', first.stroke) : ''}`;
  const appearance = `
    <label>配色角色<select id="vp-role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === role ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="v-role-chips" aria-label="快速指定配色角色">${Object.entries(ROLES).filter(([k]) => k !== 'none').map(([k, v]) => `<button type="button" data-qrole="${k}" class="${k === role ? 'active' : ''}" title="${v}"><i style="background:${ed.roleColor(k) || '#fff'}"></i>${v}</button>`).join('')}</div>
    <p class="note">有角色的物件，在「色票」換一組顏色時會自動跟著換色。</p>
    ${isButton ? '' : `<label>填色類型<select id="vp-fillkind">
      <option value="solid" ${fillKind === 'solid' ? 'selected' : ''}>單色</option>
      <option value="linear" ${fillKind === 'linear' ? 'selected' : ''}>線性漸層</option>
      <option value="radial" ${fillKind === 'radial' ? 'selected' : ''}>放射漸層</option>
    </select></label>
    ${fillHTML}`}
    <div class="v-grid2">
      ${grad ? colorField('vp-stroke', '筆畫', first.stroke) : ''}
      ${numField('vp-sw', '筆畫寬', first.strokeWidth ?? 0, {min: 0, step: 0.5, suffix: 'px'})}
      ${numField('vp-op', '不透明度', Math.round((first.opacity ?? 1) * 100), {min: 0, step: 5, suffix: '%'})}
      ${first.customType === 'roundrect' && !multi && first === objs[0] ? numField('vp-radius', '圓角', Math.round(first.rx || 0), {min: 0, step: 1, suffix: 'px'}) : ''}
    </div>`;
  const strokeMore = `<div class="v-grid2">
      <label>線條樣式<select id="vp-dash">${Object.entries(DASHES).map(([k, v]) => `<option value="${k}" ${k === dashOf(first) ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${type === 'web' ? '' : `<label>端點<select id="vp-cap">${[['butt', '平頭'], ['round', '圓頭'], ['square', '方頭']].map(([k, v]) => `<option value="${k}" ${k === (first.strokeLineCap || 'butt') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>轉角<select id="vp-join">${[['miter', '尖角'], ['round', '圓角'], ['bevel', '斜角']].map(([k, v]) => `<option value="${k}" ${k === (first.strokeLineJoin || 'miter') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`}
    </div>
    ${type === 'web' ? '' : `<label>混合模式<select id="vp-blend">${Object.entries(BLENDS).map(([k, v]) => `<option value="${k}" ${k === (first.globalCompositeOperation || 'source-over') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`}
    <label class="v-check"><input id="vp-shadow" type="checkbox" ${shadow ? 'checked' : ''}> 陰影</label>
    ${shadow ? `<div class="v-grid2">
      <label class="v-color"><span>陰影色</span><input id="vp-shc" type="color" value="${hexOf(shadow.color) || '#242424'}"></label>
      ${numField('vp-shb', '模糊', shadow.blur ?? 12, {min: 0, step: 1, suffix: 'px'})}
      ${numField('vp-shx', 'X 位移', shadow.offsetX ?? 4, {step: 1, suffix: 'px'})}
      ${numField('vp-shy', 'Y 位移', shadow.offsetY ?? 4, {step: 1, suffix: 'px'})}
    </div>${cmyk ? '<p class="note">陰影與混合模式在 PDF 會轉成 300dpi 圖片輸出。</p>' : ''}` : ''}`;
  const transform = `
    <div class="v-transform">
      <div class="v-refgrid" role="radiogroup" aria-label="參考點">${REFS.map(r => `<button type="button" role="radio" data-ref="${r}" aria-checked="${r === ref}" class="${r === ref ? 'active' : ''}" title="參考點"></button>`).join('')}</div>
      <div class="v-grid2">
        ${numField('vp-x', 'X', formatLength(rp.x - ab.x, u))}${numField('vp-y', 'Y', formatLength(rp.y - ab.y, u))}
        ${numField('vp-w', '寬', formatLength(b.width, u), {min: 0})}${numField('vp-h', '高', formatLength(b.height, u), {min: 0})}
      </div>
    </div>
    <div class="v-grid2">
      ${numField('vp-angle', '旋轉', Math.round((target.angle || 0) * 10) / 10, {step: 1, suffix: '°'})}
      <label class="v-check"><input id="vp-ratio" type="checkbox" ${ed.lockRatio ? 'checked' : ''}> 等比例</label>
      ${type === 'print' || type === 'package' ? `${numField('vp-skewX', '水平傾斜', Math.round((target.skewX || 0) * 10) / 10, {step: 1, suffix: '°'})}
      ${numField('vp-skewY', '垂直傾斜', Math.round((target.skewY || 0) * 10) / 10, {step: 1, suffix: '°'})}` : ''}
    </div>
    <div class="v-row"><button type="button" id="vp-flipx" title="水平鏡射">⇋ 水平鏡射</button><button type="button" id="vp-flipy" title="垂直鏡射">⇵ 垂直鏡射</button></div>`;
  const align = `
    <div class="v-iconrow" aria-label="對齊物件">
      <button type="button" data-align="left" title="水平靠左">⫷</button><button type="button" data-align="hcenter" title="水平居中">⫼</button><button type="button" data-align="right" title="水平靠右">⫸</button>
      <button type="button" data-align="top" title="垂直靠上">⊤</button><button type="button" data-align="vcenter" title="垂直居中">⊝</button><button type="button" data-align="bottom" title="垂直靠下">⊥</button>
    </div>
    <div class="v-iconrow" aria-label="均分">
      <button type="button" data-dist="x" title="水平均分間距" ${multi ? '' : 'disabled'}>↔ 均分</button><button type="button" data-dist="y" title="垂直均分間距" ${multi ? '' : 'disabled'}>↕ 均分</button>
    </div>
    <div class="v-grid2">
      <label>對齊至<select id="vp-alignto">
        <option value="selection" ${ed.alignTo !== 'key' && ed.alignTo !== 'artboard' ? 'selected' : ''}>${multi ? '選取範圍' : '選取範圍（單一物件時＝工作區域）'}</option>
        <option value="key" ${ed.alignTo === 'key' ? 'selected' : ''}>關鍵物件（最後點選）</option>
        <option value="artboard" ${ed.alignTo === 'artboard' ? 'selected' : ''}>${type === 'web' ? '區塊' : type === 'ppt' ? '投影片' : '工作區域'}</option>
      </select></label>
      ${numField('vp-gap', `固定間距（${UNIT_NAMES[u]}）`, ed.distGap ?? '', {min: 0})}
    </div>`;
  const combine = multi ? `
    <div class="v-iconrow v-pf">
      <button type="button" data-pf="unite" title="聯集">聯集</button><button type="button" data-pf="minusFront" title="減去上層">減去上層</button>
      <button type="button" data-pf="intersect" title="交集">交集</button><button type="button" data-pf="exclude" title="差集">差集</button><button type="button" data-pf="divide" title="分割">分割</button>
    </div>
    <div class="v-row"><button type="button" id="vp-group">群組</button><button type="button" id="vp-clip" title="最上層物件當遮色片">剪裁遮色片</button></div>`
    : objs[0].type === 'group' && !isButton ? `<div class="v-row"><button type="button" id="vp-ungroup">${objs[0].clipPath ? '釋放遮色片' : '解散群組'}</button><button type="button" id="vp-isolate" ${objs[0].clipPath ? 'disabled' : ''}>隔離編輯</button></div>` : '';
  el.innerHTML = `
    <p class="v-sel-title"><b>${multi ? `已選 ${objs.length} 個物件` : esc(objectName(objs[0]))}</b>${cmyk && !multi && typeof first.fill === 'string' && hexOf(first.fill) ? `<small>${formatCmyk(hexOf(first.fill))}</small>` : ''}</p>
    ${isButton ? psec(ed, 'button', '按鈕', buttonHTML(ed, single)) : ''}
    ${single && (type === 'web' || type === 'ppt') ? psec(ed, 'link', '連結', linkHTML(ed, single), !!single.link || isButton) : ''}
    ${psec(ed, 'look', '顏色與外觀', appearance)}
    ${texts.length ? psec(ed, 'text', '文字', textPanelHTML(ed, texts[0])) : ''}
    ${type === 'package' ? psec(ed, 'pkg', '包裝面', '<p class="note">把物件移到最近的面上，並把它歸屬到該面（3D 預覽與刀模分面使用）。</p><button type="button" id="vp-snap" class="v-wide">⬚ 貼齊包裝面</button>') : ''}
    ${psec(ed, 'transform', '位置與大小', transform, false)}
    ${psec(ed, 'align', '對齊與均分', align, multi)}
    ${combine ? psec(ed, 'combine', multi ? '組合與路徑管理員' : '群組', combine, multi) : ''}
    ${psec(ed, 'stroke', '線條與效果', strokeMore, false)}
    <div class="v-row v-arrange"><button id="vp-front" type="button" title="移至最前（Ctrl+Shift+]）">⤒ 最前</button><button id="vp-back" type="button" title="移至最後（Ctrl+Shift+[）">⤓ 最後</button><button id="vp-lock" type="button" title="鎖定（Ctrl+2）">🔒 鎖定</button><button id="vp-hide" type="button" title="隱藏（Ctrl+3）">◌ 隱藏</button></div>
    <button id="vp-delete" type="button" class="danger v-wide">刪除${multi ? ` ${objs.length} 個物件` : ''}</button>`;
  el.querySelectorAll('.v-psec').forEach(d => d.addEventListener('toggle', () => { ed.psecOpen = {...ed.psecOpen, [d.dataset.psec]: d.open}; }));
  el.querySelectorAll('[data-qrole]').forEach(btn => btn.addEventListener('click', () => {
    objs.forEach(o => ed.setRole(o, btn.dataset.qrole));
    ed.canvas.requestRenderAll(); ed.remember(); ed.refresh('control', 'props');
  }));
  bindCmyk(el, 'vp-fill', hex => { applyStyle(ed, {fill: hex}); ed.refresh('control', 'props'); });
  bindCmyk(el, 'vp-stroke', hex => { applyStyle(ed, {stroke: hex, ...(first.strokeWidth ? {} : {strokeWidth: 1})}); ed.refresh('control', 'props'); });
  el.querySelector('#vp-snap')?.addEventListener('click', () => ed.pkg.snapToFace());
  if (single && (type === 'web' || type === 'ppt')) bindLink(ed, el, single);
  if (isButton) bindButton(ed, el, single);
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  const again = () => ed.refresh('control', 'props');
  if (texts.length) bindTextPanel(ed, el, texts);
  for (const k of ['x', 'y', 'w', 'h', 'angle', 'skewX', 'skewY']) on('vp-' + k, 'change', e => { applyBox(ed, k, Number(e.target.value)); again(); });
  el.querySelectorAll('[data-ref]').forEach(btn => btn.addEventListener('click', () => { ed.refPoint = btn.dataset.ref; ed.refresh('props'); }));
  on('vp-ratio', 'change', e => { ed.lockRatio = e.target.checked; ed.refresh('control'); });
  on('vp-flipx', 'click', () => ed.ops.flip('x'));
  on('vp-flipy', 'click', () => ed.ops.flip('y'));
  el.querySelectorAll('[data-align]').forEach(btn => btn.addEventListener('click', () => ed.ops.align(btn.dataset.align)));
  el.querySelectorAll('[data-dist]').forEach(btn => btn.addEventListener('click', () => {
    const gap = ed.distGap === '' || ed.distGap === undefined || ed.distGap === null ? null : toPx(Number(ed.distGap), u);
    ed.ops.distribute(btn.dataset.dist, Number.isFinite(gap) ? gap : null);
  }));
  on('vp-alignto', 'change', e => { ed.alignTo = e.target.value; });
  on('vp-gap', 'change', e => { ed.distGap = e.target.value === '' ? null : Math.max(0, Number(e.target.value)); });
  el.querySelectorAll('[data-pf]').forEach(btn => btn.addEventListener('click', () => ed.ops.pathfinder(btn.dataset.pf)));
  on('vp-group', 'click', () => ed.ops.group());
  on('vp-clip', 'click', () => ed.ops.makeClip());
  on('vp-ungroup', 'click', () => (objs[0].clipPath ? ed.ops.releaseClip() : ed.ops.ungroup()));
  on('vp-isolate', 'click', () => ed.ops.enterIsolation(objs[0]));
  // 填色
  const setGrad = (kind, a, bb, angle) => {
    parts.forEach(o => { if (o.type !== 'line') o.set({fill: makeGradient(ed, kind, a, bb, angle)}); });
    dirtyGroups();
    ed.canvas.requestRenderAll();
  };
  on('vp-fillkind', 'change', e => {
    const kind = e.target.value;
    if (kind === 'solid') applyStyle(ed, {fill: grad?.a || ed.style.fill || '#F6C9DC'});
    else { const base = hexOf(first.fill) || grad?.a || '#F6C9DC'; setGrad(kind, base, grad?.b || '#F34D93', grad?.angle || 0); ed.remember(); }
    again();
  });
  const gradInput = rec => () => {
    const a = el.querySelector('#vp-ga').value, bb = el.querySelector('#vp-gb').value, ang = Number(el.querySelector('#vp-gangle')?.value || 0);
    setGrad(grad.type, a, bb, ang);
    const bar = el.querySelector('.v-gradbar');
    if (bar) bar.style.background = grad.type === 'radial' ? `radial-gradient(circle, ${a}, ${bb})` : `linear-gradient(${ang + 90}deg, ${a}, ${bb})`;
    if (rec) ed.remember();
  };
  on('vp-ga', 'input', gradInput(false)); on('vp-ga', 'change', gradInput(true));
  on('vp-gb', 'input', gradInput(false)); on('vp-gb', 'change', gradInput(true));
  on('vp-gangle', 'change', gradInput(true));
  on('vp-gswap', 'click', () => { setGrad(grad.type, grad.b, grad.a, grad.angle); ed.remember(); again(); });
  on('vp-fill', 'input', e => applyStyle(ed, {fill: e.target.value}, {record: false}));
  on('vp-fill', 'change', e => { applyStyle(ed, {fill: e.target.value}); ed.refresh('control'); });
  on('vp-stroke', 'input', e => applyStyle(ed, {stroke: e.target.value}, {record: false}));
  on('vp-stroke', 'change', e => { applyStyle(ed, {stroke: e.target.value, ...(first.strokeWidth ? {} : {strokeWidth: 1})}); again(); });
  el.querySelectorAll('[data-none]').forEach(btn => btn.addEventListener('click', () => {
    applyStyle(ed, btn.dataset.none === 'vp-fill' ? {fill: null} : {stroke: null});
    again();
  }));
  on('vp-sw', 'change', e => {
    const w = Math.max(0, Number(e.target.value) || 0);
    parts.forEach(o => o.set({strokeWidth: w, strokeDashArray: dashArray(dashOf(o), w)}));
    dirtyGroups();
    ed.canvas.requestRenderAll(); ed.remember(); ed.refresh('control');
  });
  on('vp-dash', 'change', e => {
    dirtyGroups();
    parts.forEach(o => {
      const patch = {strokeDashArray: dashArray(e.target.value, o.strokeWidth)};
      if (e.target.value === 'dot' || e.target.value === 'dashdot') patch.strokeLineCap = 'round';
      o.set(patch);
    });
    ed.canvas.requestRenderAll(); ed.remember(); again();
  });
  on('vp-cap', 'change', e => applyStyle(ed, {strokeLineCap: e.target.value}));
  on('vp-join', 'change', e => applyStyle(ed, {strokeLineJoin: e.target.value}));
  on('vp-op', 'change', e => { applyStyle(ed, {opacity: Math.max(0, Math.min(100, Number(e.target.value))) / 100}); ed.refresh('control'); });
  on('vp-blend', 'change', e => applyStyle(ed, {globalCompositeOperation: e.target.value}));
  on('vp-shadow', 'change', e => {
    objs.forEach(o => o.set({shadow: e.target.checked ? new ed.fabric.Shadow({color: 'rgba(36,36,36,0.35)', blur: 12, offsetX: 4, offsetY: 4}) : null}));
    ed.canvas.requestRenderAll(); ed.remember(); again();
  });
  const setShadow = () => {
    const c = el.querySelector('#vp-shc').value;
    const sh = {color: c + '59', blur: Number(el.querySelector('#vp-shb').value) || 0, offsetX: Number(el.querySelector('#vp-shx').value) || 0, offsetY: Number(el.querySelector('#vp-shy').value) || 0};
    objs.forEach(o => o.set({shadow: new ed.fabric.Shadow(sh)}));
    ed.canvas.requestRenderAll(); ed.remember();
  };
  ['vp-shc', 'vp-shb', 'vp-shx', 'vp-shy'].forEach(id => on(id, 'change', setShadow));
  on('vp-radius', 'change', e => {
    const r = Math.max(0, Number(e.target.value) || 0);
    first.set({rx: r, ry: r, shapeParams: {radius: r}});
    ed.canvas.requestRenderAll();
    ed.remember();
  });
  on('vp-role', 'change', e => { objs.forEach(o => ed.setRole(o, e.target.value)); ed.canvas.requestRenderAll(); ed.remember(); ed.refresh('control'); });
  on('vp-front', 'click', () => ed.arrange('front'));
  on('vp-back', 'click', () => ed.arrange('back'));
  on('vp-lock', 'click', () => ed.ops.lock());
  on('vp-hide', 'click', () => ed.ops.hide());
  on('vp-delete', 'click', () => ed.deleteSelection());
}

// ---------------------------------------------------------------------------
// 圖層
// ---------------------------------------------------------------------------

export function renderLayers(ed) {
  const el = ed.q('#v-layers');
  if (!el) return;
  const active = new Set(ed.selection());
  const objs = ed.objects().reverse();
  const dieRow = ed.pkg?.isPackage() ? `<li class="v-layer-die">
      <button type="button" class="v-eye" data-die aria-label="${ed.view.showDieline ? '隱藏刀模' : '顯示刀模'}" title="${ed.view.showDieline ? '隱藏刀模' : '顯示刀模'}">${ed.view.showDieline ? '◉' : '◌'}</button>
      <span class="v-lockbtn" title="刀模圖層固定鎖定、永遠在最上層">🔒</span><span class="v-lname">刀模（鎖定）</span></li>` : '';
  el.innerHTML = objs.length || dieRow ? `<ul class="v-layer-list">${dieRow}${objs.map((o, i) => `
    <li class="${active.has(o) ? 'active' : ''}" data-li="${i}">
      <button type="button" class="v-eye" data-layer="hide" aria-label="${o.visible === false ? '顯示' : '隱藏'}" title="${o.visible === false ? '顯示' : '隱藏'}">${o.visible === false ? '◌' : '◉'}</button>
      <button type="button" class="v-lockbtn" data-layer="lock" aria-label="${o.lockedByUser ? '解除鎖定' : '鎖定'}" title="${o.lockedByUser ? '解除鎖定' : '鎖定'}">${o.lockedByUser ? '🔒' : '·'}</button>
      <i class="v-swatch" style="background:${hexOf(typeof o.fill === 'string' ? o.fill : '') || hexOf(o.stroke) || 'transparent'}"></i>
      <button type="button" class="v-lname" data-layer="select">${esc(objectName(o))}</button>
      <button type="button" data-layer="up" aria-label="上移" title="上移">↑</button>
      <button type="button" data-layer="down" aria-label="下移" title="下移">↓</button>
    </li>`).join('')}</ul>${objs.length ? '' : '<p class="note">尚未建立物件。從左側工具列開始繪製，或用「檔案 → 置入」匯入圖片。</p>'}` : '<p class="note">尚未建立物件。從左側工具列開始繪製，或用「檔案 → 置入」匯入圖片。</p>';
  el.querySelector('[data-die]')?.addEventListener('click', () => { ed.view.showDieline = !ed.view.showDieline; ed.canvas.requestRenderAll(); ed.refresh('layers', 'package'); });
  el.querySelectorAll('[data-layer]').forEach(b => b.addEventListener('click', e => {
    const o = objs[Number(b.closest('li').dataset.li)];
    const c = ed.canvas;
    const act = b.dataset.layer;
    if (act === 'select') {
      if (o.visible === false || o.lockedByUser) return;
      if (e.shiftKey && c.getActiveObjects().length) {
        const list = [...new Set([...c.getActiveObjects(), o])];
        c.discardActiveObject();
        c.setActiveObject(list.length > 1 ? new ed.fabric.ActiveSelection(list, {canvas: c}) : list[0]);
      } else {
        c.setActiveObject(o);
      }
      c.requestRenderAll();
      ed.refresh('layers', 'props', 'control');
      return;
    }
    c.discardActiveObject();
    if (act === 'hide') o.visible = o.visible === false;
    if (act === 'lock') ed.setLocked(o, !o.lockedByUser);
    if (act === 'up') c.bringForward(o);
    if (act === 'down') c.sendBackwards(o);
    c.requestRenderAll();
    ed.remember();
    ed.refresh('layers', 'props', 'control');
  }));
}

// ---------------------------------------------------------------------------
// 工作區域／投影片
// ---------------------------------------------------------------------------

export function renderPages(ed) {
  const el = ed.q('#v-pages');
  if (!el) return;
  const doc = ed.doc;
  const abs = ed.page.artboards, u = doc.unit;
  el.innerHTML = `<ol class="v-slide-list">${abs.map((a, i) => `<li class="${i === doc.artboard ? 'active' : ''}"><button type="button" data-ab="${i}"><b>${i + 1}</b> ${esc(a.name)} <small>${formatLength(a.w, u)}×${formatLength(a.h, u)} ${UNIT_NAMES[u]}</small></button></li>`).join('')}</ol>
    <label>名稱<input id="vg-name" type="text" maxlength="80" value="${esc(ed.artboard.name)}"></label>
    <div class="v-row"><button type="button" id="vg-abadd" class="primary">＋ 新增工作區域…</button><button type="button" id="vg-abdel" ${abs.length < 2 ? 'disabled' : ''}>刪除</button></div>`;
  el.querySelectorAll('[data-ab]').forEach(b => b.addEventListener('click', () => ed.setArtboard(Number(b.dataset.ab))));
  el.querySelector('#vg-name')?.addEventListener('change', e => { ed.artboard.name = e.target.value.trim() || ed.artboard.name; ed.remember(); ed.refresh('pages', 'status'); ed.canvas.requestRenderAll(); });
  el.querySelector('#vg-abadd')?.addEventListener('click', () => ed.openAddDialog());
  el.querySelector('#vg-abdel')?.addEventListener('click', () => ed.deleteArtboard());
}

/** 新增投影片或複製目前投影片（資料層）。 */
export function newSlide(ed, duplicate) {
  const doc = ed.doc, cur = ed.page, ab = cur.artboards[0];
  const page = duplicate
    ? {...JSON.parse(JSON.stringify(cur)), id: uid('pg'), name: cur.name + ' 複本'}
    : makePage(layoutArtboards(1, ab.w, ab.h, [`投影片 ${doc.pages.length + 1}`]), `投影片 ${doc.pages.length + 1}`);
  page.artboards.forEach(a => { a.id = uid('ab'); });
  return page;
}

// ---------------------------------------------------------------------------
// 色票
// ---------------------------------------------------------------------------

// ---- 使用者匯入的色票（存在這個瀏覽器） ----
const IMPORTED_KEY = 'colorverse-vector-palettes-v1';
export function loadImportedPalettes() {
  try {
    const list = JSON.parse(localStorage.getItem(IMPORTED_KEY) || '[]');
    return Array.isArray(list) ? list.filter(p => p && Array.isArray(p.colors) && p.colors.length).map(p => ({id: String(p.id), name: `匯入・${p.name}`, colors: p.colors, imported: true})) : [];
  } catch { return []; }
}
function saveImportedPalettes(list) {
  try { localStorage.setItem(IMPORTED_KEY, JSON.stringify(list.map(p => ({id: p.id, name: p.name.replace(/^匯入・/, ''), colors: p.colors})))); return true; } catch { return false; }
}

/** 色票分兩類：系統精選（cat:）與「我的色票」（實驗室目前色票、收藏、匯入、素材檔與範例帶來的）。 */
const isSystemPalette = s => String(s.id).startsWith('cat:');
const MINE_GROUPS = [
  ['實驗室目前色票', s => s.id === 'current'],
  ['我的收藏', s => String(s.id).startsWith('fav:')],
  ['我匯入的色票', s => s.imported],
  ['素材檔與範例帶來的', s => String(s.id).startsWith('kit:')],
];

export function renderSwatches(ed) {
  const el = ed.q('#v-swatches');
  if (!el) return;
  const sources = ed.paletteSources();
  if (!sources.some(s => s.id === ed.swatchSource)) ed.swatchSource = sources[0]?.id;
  const src = sources.find(s => s.id === ed.swatchSource) || {colors: []};
  const system = sources.filter(isSystemPalette), mine = sources.filter(s => !isSystemPalette(s));
  if (!ed.paletteTab) ed.paletteTab = isSystemPalette(src) ? 'system' : 'mine';
  const tab = ed.paletteTab;
  const docColors = ed.doc.swatches;
  const chip = c => `<button type="button" class="v-chip" data-chip="${c}" style="background:${c}" title="${c}（點＝填色，Shift＋點＝筆畫）" aria-label="${c}"></button>`;
  const sel = ed.selection().length, multiPage = ed.doc.pages.length > 1;
  const scope = ed.paletteScope === 'selection' && !sel ? (multiPage ? 'doc' : 'page') : ed.paletteScope || (multiPage ? 'doc' : 'page');
  const pageWord = ed.doc.type === 'ppt' ? '投影片' : '頁';
  const card = s => `<span class="v-pal-item"><button type="button" class="v-pal-card ${s.id === ed.swatchSource ? 'active' : ''}" data-pal="${esc(s.id)}" title="一鍵套用「${esc(s.name)}」">
      <span class="v-pal-strip">${s.colors.slice(0, 6).map(c => `<i style="background:${c}"></i>`).join('')}</span><small>${esc(s.name.replace(/^(精選|收藏|匯入)・/, ''))}</small></button>${s.imported ? `<button type="button" class="v-pal-del" data-pal-del="${esc(s.id)}" title="刪除這組匯入的色票" aria-label="刪除「${esc(s.name)}」">✕</button>` : ''}</span>`;
  const mineHTML = () => {
    const groups = MINE_GROUPS.map(([title, test]) => [title, mine.filter(test)]).filter(([, list]) => list.length);
    return `${groups.map(([title, list]) => `<p class="v-pal-group">${esc(title)}（${list.length}）</p><div class="v-pal-list">${list.map(card).join('')}</div>`).join('')}
      ${mine.some(s => String(s.id).startsWith('fav:')) ? '' : '<p class="note">在「實驗室」把喜歡的配色按「收藏」，就會出現在這裡。</p>'}
      <button type="button" id="vs-import" class="v-wide">⇪ 匯入色票…</button>`;
  };
  el.innerHTML = `
    <p class="v-hero-note"><b>一鍵套用色票</b>點一組配色，整個作品立刻換色；有「配色角色」的物件會依角色上色，其他顏色依明暗自動對應。</p>
    <div class="v-seg v-pal-tabs" role="tablist" aria-label="色票來源">
      <button type="button" role="tab" data-pal-tab="system" aria-selected="${tab === 'system'}" class="${tab === 'system' ? 'active' : ''}">系統色票（${system.length}）</button>
      <button type="button" role="tab" data-pal-tab="mine" aria-selected="${tab === 'mine'}" class="${tab === 'mine' ? 'active' : ''}">我的色票（${mine.length}）</button>
    </div>
    <p class="eyebrow">套用到</p>
    <div class="v-seg" role="radiogroup" aria-label="套用範圍">
      ${sel ? `<button type="button" role="radio" data-scope="selection" aria-checked="${scope === 'selection'}" class="${scope === 'selection' ? 'active' : ''}">選取物件</button>` : ''}
      <button type="button" role="radio" data-scope="page" aria-checked="${scope === 'page'}" class="${scope === 'page' ? 'active' : ''}">這一${pageWord}</button>
      ${multiPage ? `<button type="button" role="radio" data-scope="doc" aria-checked="${scope === 'doc'}" class="${scope === 'doc' ? 'active' : ''}">全部 ${ed.doc.pages.length} ${pageWord}</button>` : ''}
    </div>
    ${tab === 'system' ? `<div class="v-pal-list">${system.map(card).join('')}</div>` : mineHTML()}
    <details class="v-psec"><summary>目前色票的單色（${esc(src.name || '')}）</summary>
    <p class="note">點色塊：把這個顏色設成選取物件的填色；按住 Shift 再點：設成外框（筆畫）顏色。</p>
    <div class="v-chips">${src.colors.map(chip).join('')}</div>
    </details>
    <details class="v-psec"><summary>文件色票</summary>
    <p class="note">把這份文件目前用到的所有顏色收集起來存在文件裡，方便之後重複使用同樣的顏色（點色塊同樣可以上色）。</p>
    <div class="v-chips">${docColors.map(chip).join('') || '<span class="note">尚無</span>'}</div>
    <div class="v-row"><button type="button" id="vs-collect">收集文件用色</button>${docColors.length ? '<button type="button" id="vs-clear">清除</button>' : ''}</div>
    </details>`;
  const on = (sel, ev, fn) => el.querySelector(sel)?.addEventListener(ev, fn);
  el.querySelectorAll('[data-pal-tab]').forEach(b => b.addEventListener('click', () => { ed.paletteTab = b.dataset.palTab; renderSwatches(ed); }));
  el.querySelectorAll('[data-pal-del]').forEach(b => b.addEventListener('click', () => {
    saveImportedPalettes(loadImportedPalettes().filter(p => p.id !== b.dataset.palDel));
    renderSwatches(ed);
  }));
  on('#vs-import', 'click', () => openPaletteImport(ed));
  el.querySelectorAll('[data-scope]').forEach(b => b.addEventListener('click', () => { ed.paletteScope = b.dataset.scope; renderSwatches(ed); }));
  el.querySelectorAll('[data-pal]').forEach(b => b.addEventListener('click', () => {
    const s = sources.find(x => x.id === b.dataset.pal);
    if (!s) return;
    ed.swatchSource = s.id;
    ed.applyPalette(s.colors, s.name, {scope});
  }));
  el.querySelectorAll('[data-chip]').forEach(b => b.addEventListener('click', e => {
    applyStyle(ed, e.shiftKey ? {stroke: b.dataset.chip, ...(ed.selection()[0]?.strokeWidth ? {} : {strokeWidth: 1})} : {fill: b.dataset.chip});
    ed.refresh('control', 'props', 'layers');
  }));
  on('#vs-collect', 'click', () => {
    const used = new Set(ed.doc.swatches);
    collectColors(ed.objects()).forEach(c => used.add(c.hex));
    ed.doc.swatches = [...used].slice(0, 200);
    ed.saveSoon();
    renderSwatches(ed);
  });
  on('#vs-clear', 'click', () => { ed.doc.swatches = []; ed.saveSoon(); renderSwatches(ed); });
}

/** 匯入色票：貼上色碼或選擇檔案（.txt／.json／.gpl／COLORVERSE 素材檔）。 */
function openPaletteImport(ed) {
  ed.openModal('匯入色票', `<p>貼上色碼，或選擇色票檔。匯入的色票存在這個瀏覽器，會出現在「我的色票」。</p>
    <label>色票名稱<input id="vpi-name" maxlength="40" placeholder="例如：品牌色"></label>
    <label>色碼（可貼多行，每行一組）<textarea id="vpi-text" rows="5" placeholder="#F34D93 #242424 #F9E15B #F8F6F0\n海邊：#0077B6 #90E0EF #CAF0F8"></textarea></label>
    <label>或選擇檔案<input id="vpi-file" type="file" accept=".txt,.json,.gpl,.hex,text/plain,application/json"></label>
    <p class="note">支援：任意文字中的 #RRGGBB 色碼、JSON（色碼陣列或 {name, colors}）、GIMP／Inkscape 色票（.gpl）、COLORVERSE 素材檔（.cvkit.json）。每組最多 12 色。</p>
    <div class="row"><button type="button" class="primary" id="vpi-go">匯入</button><button type="button" data-dismiss>取消</button></div>`);
  const box = document.querySelector('#vpi-go')?.closest('div')?.parentElement;
  if (!box) return;
  box.querySelector('#vpi-file').addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    box.querySelector('#vpi-text').value = await f.text();
    if (!box.querySelector('#vpi-name').value) box.querySelector('#vpi-name').value = f.name.replace(/\.(cvkit\.json|json|gpl|txt|hex)$/i, '');
  });
  box.querySelector('#vpi-go').addEventListener('click', () => {
    const name = box.querySelector('#vpi-name').value.trim() || '匯入色票';
    const found = parsePaletteText(box.querySelector('#vpi-text').value, name);
    if (!found.length) { ed.toast('沒有找到色碼，請確認格式（例如 #F34D93）。'); return; }
    const list = loadImportedPalettes();
    const added = found.map((p, i) => ({id: `imp:${Date.now().toString(36)}${i}`, name: p.name, colors: p.colors}));
    if (!saveImportedPalettes([...added, ...list].slice(0, 60))) { ed.toast('瀏覽器儲存空間不足，無法匯入。'); return; }
    ed.closeModal();
    ed.paletteTab = 'mine';
    ed.swatchSource = added[0].id;
    renderSwatches(ed);
    ed.toast(`已匯入 ${added.length} 組色票；點色票卡片就能一鍵套用。`);
  });
}

/** 套用色票「選取物件」範圍時的對象：有選取用選取，否則用目前工作區域內的物件。 */
function recolorTargets(ed) {
  const sel = ed.selection();
  if (sel.length) return sel;
  const a = ed.artboard;
  return ed.objects().filter(o => {
    if (o.lockedByUser || o.visible === false) return false;
    const r = o.getBoundingRect(true, true);
    return r.left < a.x + a.w && r.left + r.width > a.x && r.top < a.y + a.h && r.top + r.height > a.y;
  });
}
export function fixTextContrast(ed, objs, colors) {
  const roles = assignRoles(colors);
  for (const o of objs) {
    if (!isTextObj(o) || !roles[o.paletteRole]) continue;
    const parent = o.group;
    const base = parent?.customType === 'button' ? parent.getObjects().find(x => x.type === 'rect') : null;
    const bg = base ? hexOf(base.fill) || ed.backgroundBehind(parent) : ed.backgroundBehind(o);
    if (!bg) continue;
    if (!['text', 'background'].includes(o.paletteRole)) {
      // 主色／輔色／點綴色的文字（例如標題）：對比夠（大字 3:1）就保留；不夠時改用其他彩色角色，再不行改用文字色或背景色
      const size = (o.fontSize || 16) * Math.abs(o.scaleY || 1);
      const need = size >= 24 || (size >= 18.6 && Number(o.fontWeight) >= 700) ? 3 : 4.5;
      if (contrast(bg, roles[o.paletteRole]) >= need) continue;
      const alt = ['primary', 'secondary', 'accent'].filter(r => r !== o.paletteRole && roles[r] && contrast(bg, roles[r]) >= need)
        .sort((a, b) => contrast(bg, roles[b]) - contrast(bg, roles[a]))[0];
      if (alt) { o.set({fill: roles[alt]}); continue; }
      o.set({fill: betterOn(bg, roles.text, roles.background)});
      continue;
    }
    const pick = betterOn(bg, roles.text, roles.background);
    o.paletteRole = pick === roles.text ? 'text' : 'background';
    o.set({fill: pick});
  }
}

export function applyColorSet(ed, colors, {record = true, targets = recolorTargets(ed)} = {}) {
  const roleObjs = [], plain = [];
  // 群組（例如按鈕）裡的子物件也各自依角色上色
  const walk = list => list.forEach(o => {
    if (o.paletteRole && o.paletteRole !== 'none') roleObjs.push(o);
    else if (o.type === 'group' && !o.clipPath && o.getObjects().some(c => c.paletteRole && c.paletteRole !== 'none')) { o.dirty = true; walk(o.getObjects()); }
    else plain.push(o);
  });
  walk(targets);
  roleObjs.forEach(o => {
    const c = ed.roleColor(o.paletteRole, colors);
    if (!c) return;
    if (o.type === 'line' || (!o.fill && o.stroke)) o.set({stroke: c}); else o.set({fill: c});
  });
  const used = collectColors(plain).map(c => c.hex);
  recolor(plain, autoMap(used, colors));
  fixTextContrast(ed, roleObjs, colors);
  ed.canvas.requestRenderAll();
  if (record) { ed.remember(); ed.refresh('control', 'props', 'layers', 'swatches'); }
}

export function renderSuggestions(ed) {
  const el = ed.q('#v-suggest');
  if (!el) return;
  const sel = ed.selection()[0];
  const selFill = sel ? hexOf(typeof sel.fill === 'string' ? sel.fill : '') || hexOf(sel.stroke) : null;
  const base = ed.suggestBase || selFill || ed.currentColors()[0] || '#F34D93';
  const docColors = collectColors(ed.objects()).map(c => c.hex);
  const catalog = ed.paletteSources().filter(s => s.id.startsWith('cat:'));
  const near = docColors.length ? closestPalettes(docColors.slice(0, 8), catalog, 3) : [];
  const groups = [...harmonies(base).map(h => ({key: h.id, name: h.name, colors: h.colors})),
    ...near.map(p => ({key: p.id, name: p.name.replace(/^精選・/, ''), colors: p.colors, near: true}))];
  // 可讀性
  const text = sel && isTextObj(sel) ? hexOf(sel.fill) : null;
  const bg = text ? ed.backgroundBehind(sel) : null;
  const read = text && bg ? readability(text, bg, {fontSize: sel.fontSize * (sel.scaleY || 1), bold: Number(sel.fontWeight) >= 700 || sel.fontWeight === 'bold'}) : null;
  const fixes = read && !read.aa ? suggestTextColors(text, bg, read.large ? 3 : 4.5) : [];
  const row = g => `<div class="v-sugg-row">
      <span class="v-sugg-name">${esc(g.name)}</span>
      <span class="v-sugg-chips">${g.colors.map(c => `<i style="background:${c}" title="${c}"></i>`).join('')}</span>
      <button type="button" class="v-mini" data-preview="${esc(g.key)}" title="滑過或聚焦時暫時套用，移開還原">預覽</button>
      <button type="button" class="v-mini primary" data-use="${esc(g.key)}">套用</button>
    </div>`;
  el.innerHTML = `
    ${read ? `<div class="v-contrast ${read.aa ? 'pass' : 'fail'}">
      <p><b>文字對比 ${read.ratio.toFixed(2)}：1</b>　<i class="v-dot" style="background:${text}"></i>文字 / <i class="v-dot" style="background:${bg}"></i>背景</p>
      <p>AA ${read.aa ? '通過' : '未通過'} · AAA ${read.aaa ? '通過' : '未通過'}${read.large ? '（大字標準）' : ''}</p>
      ${fixes.length ? `<p class="note">建議改用：</p><div class="v-row">${fixes.map(c => `<button type="button" class="v-fix" data-fix="${c}"><i class="v-dot" style="background:${c}"></i>${c}</button>`).join('')}</div>` : ''}
    </div>` : ''}
    <div class="v-grid2">
      <label class="v-color"><span>基準色</span><input id="vg-base" type="color" value="${base}"></label>
      ${ed.suggestBase ? '<button type="button" id="vg-reset" title="改回選取物件或色票主色">還原基準</button>' : '<span class="note">預設為選取物件或色票主色</span>'}
    </div>
    ${groups.filter(g => !g.near).map(row).join('')}
    <p class="eyebrow">最接近目前用色的精選配色</p>
    ${near.length ? groups.filter(g => g.near).map(row).join('') : '<p class="note">文件裡還沒有顏色。</p>'}
    <p class="note">套用到${ed.selection().length ? '選取物件' : '目前工作區域'}：有配色角色的物件依角色，其餘依明度對應。</p>`;
  const find = key => groups.find(g => g.key === key);
  let preview = null;
  const startPreview = key => {
    stopPreview();
    preview = styleBackup(recolorTargets(ed));
    applyColorSet(ed, find(key).colors, {record: false});
  };
  const stopPreview = () => {
    if (!preview) return;
    restoreBackup(preview);
    preview = null;
    ed.canvas.requestRenderAll();
  };
  el.querySelectorAll('[data-preview]').forEach(b => {
    b.addEventListener('mouseenter', () => startPreview(b.dataset.preview));
    b.addEventListener('focus', () => startPreview(b.dataset.preview));
    b.addEventListener('mouseleave', stopPreview);
    b.addEventListener('blur', stopPreview);
    b.addEventListener('click', () => startPreview(b.dataset.preview));
  });
  el.querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', () => {
    stopPreview();
    applyColorSet(ed, find(b.dataset.use).colors);
  }));
  el.querySelector('#vg-base')?.addEventListener('change', e => { ed.suggestBase = e.target.value.toUpperCase(); renderSuggestions(ed); });
  el.querySelector('#vg-reset')?.addEventListener('click', () => { ed.suggestBase = null; renderSuggestions(ed); });
  el.querySelectorAll('[data-fix]').forEach(b => b.addEventListener('click', () => {
    sel.set({fill: b.dataset.fix});
    ed.canvas.requestRenderAll();
    ed.remember();
    ed.refresh('suggest', 'props', 'control');
  }));
}


// ---------------------------------------------------------------------------
// 連結與按鈕（網頁、PPT）
// ---------------------------------------------------------------------------

/** 可連結的目標：分頁、所有分頁的區塊（網頁）；投影片（PPT）。 */
function linkTargets(ed) {
  const pages = ed.doc.pages;
  if (ed.doc.type === 'ppt') return {slide: pages.map((p, i) => [p.id, `${i + 1}. ${p.name}`])};
  return {
    page: pages.map(p => [p.id, p.name]),
    section: pages.flatMap(p => p.artboards.map(a => [a.id, `${p.name} › ${a.name}`])),
  };
}

function linkHTML(ed, o) {
  const l = o.link || {};
  const t = linkTargets(ed);
  const types = ed.doc.type === 'ppt'
    ? [['', '無連結'], ['slide', '跳到投影片'], ['url', '開啟網址']]
    : [['', '無連結'], ['page', '切換到分頁'], ['section', '捲動到區塊'], ['url', '開啟網址']];
  const kind = l.type || '';
  const opts = list => list.map(([id, n]) => `<option value="${esc(id)}" ${id === l.target ? 'selected' : ''}>${esc(n)}</option>`).join('');
  return `
    <div class="v-seg" role="radiogroup" aria-label="連結類型">${types.map(([k, n]) => `<button type="button" role="radio" data-lk="${k}" aria-checked="${k === kind}" class="${k === kind ? 'active' : ''}">${n}</button>`).join('')}</div>
    ${kind === 'url' ? `<label>網址<input id="vp-lurl" type="url" placeholder="https://… 或 mailto:…" value="${esc(l.target || '')}"></label>
      <label class="v-check"><input id="vp-lnew" type="checkbox" ${l.newTab ? 'checked' : ''}> 在新分頁開啟</label>` : ''}
    ${kind && kind !== 'url' ? `<label>目標<select id="vp-ltarget"><option value="">請選擇…</option>${opts(t[kind] || [])}</select></label>` : ''}
    <p class="note">${ed.doc.type === 'ppt' ? '播放與匯出 PPTX／簡報 HTML 時，點這個物件會跳轉。' : '匯出網站後點這個物件會跳轉；可用來做導覽列。'}</p>`;
}

function bindLink(ed, el, o) {
  const save = link => {
    const l = normalizeLink(link);
    if (link && link.type === 'url' && link.target && !l) { ed.toast('網址需以 https://、http://、mailto: 或 tel: 開頭。'); return; }
    o.link = l;
    ed.remember();
    ed.canvas.requestRenderAll();
  };
  el.querySelectorAll('[data-lk]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.lk;
    if (!k) o.link = null;
    else o.link = {type: k, target: o.link?.type === k ? o.link.target : '', newTab: false};
    if (!k) ed.remember();
    ed.psecOpen = {...ed.psecOpen, link: true};
    ed.refresh('props');
    ed.canvas.requestRenderAll();
  }));
  el.querySelector('#vp-lurl')?.addEventListener('change', e => save({type: 'url', target: e.target.value, newTab: el.querySelector('#vp-lnew')?.checked}));
  el.querySelector('#vp-lnew')?.addEventListener('change', e => save({type: 'url', target: el.querySelector('#vp-lurl').value, newTab: e.target.checked}));
  el.querySelector('#vp-ltarget')?.addEventListener('change', e => save({type: o.link?.type, target: e.target.value}));
}

function buttonParts(g) {
  const items = g.getObjects?.() || [];
  return {base: items.find(x => x.type === 'rect') || items[0], label: items.find(x => isTextObj(x))};
}

function buttonHTML(ed, g) {
  const {base, label} = buttonParts(g);
  if (!base || !label) return '';
  const roleSel = (id, cur) => `<select id="${id}">${Object.entries(ROLES).filter(([k]) => k !== 'none').map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  return `
    <label>按鈕文字<input id="vp-btext" type="text" maxlength="40" value="${esc(label.text)}"></label>
    <div class="v-grid2">
      <label>底色角色${roleSel('vp-brole', base.paletteRole || 'primary')}</label>
      <label>文字色角色${roleSel('vp-btrole', label.paletteRole || 'background')}</label>
      ${numField('vp-bsize', '字級', Math.round(label.fontSize), {min: 6, step: 1, suffix: 'px'})}
      ${numField('vp-bradius', '圓角', Math.round(base.rx || 0), {min: 0, step: 1, suffix: 'px'})}
    </div>
    <div class="v-row"><button type="button" id="vp-bstyle-fill">實心</button><button type="button" id="vp-bstyle-line">外框</button><button type="button" id="vp-bstyle-pill">膠囊</button></div>`;
}

function bindButton(ed, el, g) {
  const {base, label} = buttonParts(g);
  if (!base || !label) return;
  const relayout = () => {
    label.set({width: base.width * (base.scaleX || 1) / (label.scaleX || 1)});
    label.initDimensions?.();
    label.set({left: base.left, top: base.top + (base.height * (base.scaleY || 1) - label.height * (label.scaleY || 1)) / 2});
    g.dirty = true;
    ed.canvas.requestRenderAll();
    ed.remember();
    ed.refresh('layers');
  };
  el.querySelector('#vp-btext')?.addEventListener('change', e => {
    const text = e.target.value.trim() || '按鈕';
    label.set({text});
    g.name = `按鈕：${text}`;
    relayout();
  });
  el.querySelector('#vp-bsize')?.addEventListener('change', e => { label.set({fontSize: Math.max(6, Number(e.target.value) || 16)}); relayout(); });
  el.querySelector('#vp-bradius')?.addEventListener('change', e => {
    const r = Math.max(0, Number(e.target.value) || 0);
    base.set({rx: r, ry: r, shapeParams: {radius: r}});
    relayout();
  });
  el.querySelector('#vp-brole')?.addEventListener('change', e => { ed.setRole(base, e.target.value); if (!base.fill) base.set({stroke: ed.roleColor(e.target.value)}); relayout(); });
  el.querySelector('#vp-btrole')?.addEventListener('change', e => { ed.setRole(label, e.target.value); relayout(); });
  const style = kind => {
    const role = base.paletteRole || 'primary';
    const c = ed.roleColor(role);
    if (kind === 'line') {
      base.set({fill: null, stroke: c, strokeWidth: 2});
      label.set({fill: c, paletteRole: role});
    } else {
      base.set({fill: c, strokeWidth: 0, stroke: null});
      label.set({fill: ed.roleColor('background'), paletteRole: 'background'});
    }
    const r = kind === 'pill' ? base.height / 2 : Math.min(base.rx || 0, 12);
    base.set({rx: r, ry: r});
    relayout();
    ed.refresh('props');
  };
  el.querySelector('#vp-bstyle-fill')?.addEventListener('click', () => style('fill'));
  el.querySelector('#vp-bstyle-line')?.addEventListener('click', () => style('line'));
  el.querySelector('#vp-bstyle-pill')?.addEventListener('click', () => style('pill'));
}
