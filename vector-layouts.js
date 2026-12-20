// 版型積木 → Fabric 物件，以及「新增工作區域／投影片／區塊」時的版型選擇視窗。
// 版型內容（vector-blocks.js）都帶配色角色，一鍵套用色票時會跟著換色。

import {sectionElements, slideElements, SECTION_BLOCKS, SLIDE_LAYOUTS} from './vector-blocks.js?v=7931bd99c2';
import {TEMPLATES, toPx, formatLength, UNIT_NAMES, normalizeLink} from './vector-core.js?v=7931bd99c2';
import {FONTS} from './vector-text.js?v=7931bd99c2';
import {fixTextContrast, leaves} from './vector-panels.js?v=7931bd99c2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** 建立按鈕：圓角矩形＋置中文字的群組，customType 'button'，可設定連結。 */
export function makeButton(ed, {x, y, w, h, text = '按鈕', role = 'primary', textRole = 'background', size = 18, radius = 12, link = null, name}) {
  const {fabric} = ed;
  const fill = ed.roleColor(role) || '#F34D93';
  const ink = ed.roleColor(textRole) || '#FFFFFF';
  const r = Math.min(radius, h / 2, w / 2);
  const rect = new fabric.Rect({left: x, top: y, width: w, height: h, rx: r, ry: r, fill, strokeWidth: 0, paletteRole: role, customType: 'roundrect', shapeParams: {radius: r}, name: '按鈕底'});
  const label = new fabric.Textbox(text, {left: x, top: y, width: w, fontSize: size, fill: ink, paletteRole: textRole, textAlign: 'center', fontFamily: ed.textDefaults.fontFamily, fontWeight: 700, lineHeight: 1.1, customType: 'areatext', splitByGrapheme: false, name: '按鈕文字'});
  label.set({top: y + (h - label.height) / 2});
  const g = new fabric.Group([rect, label], {customType: 'button', name: name || `按鈕：${text}`, subTargetCheck: false});
  const l = normalizeLink(link);
  if (l) g.link = l;
  return g;
}

/** 版型元素 → Fabric 物件並加到畫布（ox、oy：版型原點）。回傳新物件。 */
export function addElements(ed, els, ox, oy, {decorate = null} = {}) {
  const {fabric, canvas} = ed;
  const out = [];
  for (const e of els) {
    const color = ed.roleColor(e.role) || '#F6C9DC';
    const common = {paletteRole: e.role, name: e.name, opacity: e.opacity ?? 1};
    // 只有外框的圖形：填色留空，配色角色套在筆畫上
    const paint = e.stroke ? {fill: '', stroke: color, strokeWidth: e.stroke, strokeUniform: true} : {fill: color, strokeWidth: 0};
    let o = null;
    if (e.kind === 'triangle') {
      o = new fabric.Polygon([{x: e.w / 2, y: 0}, {x: e.w, y: e.h}, {x: 0, y: e.h}], {left: ox + e.x, top: oy + e.y, ...paint, customType: 'polygon', ...common});
    } else if (e.kind === 'rect') {
      const r = e.radius || 0;
      o = new fabric.Rect({left: ox + e.x, top: oy + e.y, width: e.w, height: e.h, rx: r, ry: r, ...paint, customType: r ? 'roundrect' : 'rect', shapeParams: r ? {radius: r} : undefined, ...common});
    } else if (e.kind === 'ellipse') {
      o = new fabric.Ellipse({left: ox + e.x, top: oy + e.y, rx: e.w / 2, ry: e.h / 2, ...paint, customType: 'ellipse', ...common});
    } else if (e.kind === 'text' || e.kind === 'textbox') {
      const font = e.font && FONTS.find(f => f.id === e.font);
      const base = {...ed.textDefaults, ...(font ? {fontFamily: font.css} : {}), left: ox + e.x, top: oy + e.y, fontSize: e.size || 24, fontWeight: e.weight || 400, fill: color, textAlign: e.align || 'left', lineHeight: e.lineHeight || 1.3, charSpacing: e.cs || 0, ...common};
      o = e.kind === 'textbox'
        ? new fabric.Textbox(e.text, {...base, width: e.w, customType: 'areatext', splitByGrapheme: true})
        : new fabric.IText(e.text, {...base, customType: 'pointtext'});
    } else if (e.kind === 'button') {
      o = makeButton(ed, {x: ox + e.x, y: oy + e.y, w: e.w, h: e.h, text: e.text, role: e.role, textRole: e.textRole, size: e.size, radius: e.radius, link: e.link, name: e.name});
      o.set({opacity: e.opacity ?? 1});
    }
    if (!o) continue;
    if (e.angle) { o.rotate(e.angle); o.setCoords(); }
    if (e.pkgFace) o.pkgFace = e.pkgFace;
    decorate?.(o, e);
    canvas.add(o);
    out.push(o);
  }
  // 依實際底色選擇文字用深色或淺色
  fixTextContrast(ed, leaves(out), ed.currentColors());
  canvas.requestRenderAll();
  return out;
}

function cards(list, attr) {
  return `<div class="v-tpl-grid">${list.map(t => `<button type="button" class="v-tpl-card" data-${attr}="${esc(t.id)}">
    <b aria-hidden="true">${esc(t.icon || '▭')}</b><span>${esc(t.name)}</span>${t.note ? `<small>${esc(t.note)}</small>` : ''}</button>`).join('')}</div>`;
}

/** 新增工作區域：依文件類型選模板（印刷品＝紙張尺寸、網頁＝區塊版型、PPT＝投影片版面）。 */
export function openAddDialog(ed) {
  const type = ed.doc.type;
  if (type === 'package') {
    ed.toast('包裝文件只有一張展開圖；要改尺寸請到「包裝」面板。');
    return;
  }
  if (type === 'web') return openSectionDialog(ed);
  if (type === 'ppt') return openSlideDialog(ed);
  const u = ed.doc.unit;
  const list = TEMPLATES.print.map(t => ({...t, icon: t.w >= t.h ? '▭' : '▯', note: `${t.w}×${t.h} ${t.unit}`}));
  ed.openModal('新增工作區域', `<p class="note">選一個尺寸，新的工作區域會排在最右邊。</p>${cards(list, 'abt')}
    <p class="eyebrow">自訂尺寸</p>
    <form id="v-abt-form" class="v-grid3">
      <label>寬（${UNIT_NAMES[u]}）<input id="v-abt-w" type="number" min="1" step="any" value="${formatLength(ed.artboard.w, u)}"></label>
      <label>高（${UNIT_NAMES[u]}）<input id="v-abt-h" type="number" min="1" step="any" value="${formatLength(ed.artboard.h, u)}"></label>
      <button type="submit" class="primary">新增</button>
    </form>`);
  const box = document.querySelector('.v-tpl-grid')?.parentElement;
  if (!box) return;
  box.querySelectorAll('[data-abt]').forEach(b => b.addEventListener('click', () => {
    const t = TEMPLATES.print.find(x => x.id === b.dataset.abt);
    ed.closeModal();
    ed.addArtboard({w: toPx(t.w, t.unit), h: toPx(t.h, t.unit), name: t.name});
  }));
  box.querySelector('#v-abt-form').addEventListener('submit', e => {
    e.preventDefault();
    const w = toPx(Number(box.querySelector('#v-abt-w').value), u), h = toPx(Number(box.querySelector('#v-abt-h').value), u);
    if (!(w > 1 && h > 1)) { ed.toast('請輸入大於 0 的尺寸。'); return; }
    ed.closeModal();
    ed.addArtboard({w, h, name: '自訂尺寸'});
  });
}

export function openSectionDialog(ed) {
  ed.openModal('新增區塊', `<p class="note">新區塊會接在目前區塊的下方；版型裡的色塊與文字都有配色角色，換色票時會一起變色。</p>${cards(SECTION_BLOCKS.map(b => ({...b, note: `高 ${b.h}px`})), 'sec')}`);
  document.querySelectorAll('[data-sec]').forEach(b => b.addEventListener('click', () => {
    ed.closeModal();
    ed.web.addSection(b.dataset.sec);
  }));
}

export function openSlideDialog(ed, {duplicate = false} = {}) {
  ed.openModal('新增投影片', `<p class="note">版面裡的色塊與文字都有配色角色，套用色票時整份簡報一起換色。</p>${cards(SLIDE_LAYOUTS, 'lay')}
    <div class="row"><button type="button" id="v-lay-dup">複製目前投影片</button></div>`);
  document.querySelectorAll('[data-lay]').forEach(b => b.addEventListener('click', () => {
    ed.closeModal();
    ed.addPage({layout: b.dataset.lay});
  }));
  document.querySelector('#v-lay-dup')?.addEventListener('click', () => { ed.closeModal(); ed.addPage({duplicate: true}); });
  void duplicate;
}

/** 在目前投影片放入版面內容。 */
export function applySlideLayout(ed, id) {
  const ab = ed.artboard;
  const els = slideElements(id, ab.w, ab.h, {title: ed.doc.name});
  const objs = addElements(ed, els, ab.x, ab.y);
  objs.filter(o => o.name === '背景').forEach(o => ed.canvas.sendToBack(o));
  return objs;
}

/** 在區塊放入版型內容。 */
export function applySectionBlock(ed, id, ab, pages) {
  const els = sectionElements(id, ab.w, ab.h, {pages, title: ed.doc.name});
  return addElements(ed, els, ab.x, ab.y);
}
