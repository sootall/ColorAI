// 右側面板：上方常駐圖示列（dock）＋依情境顯示的面板。
// ・有選取物件：只顯示和物件有關的設定（內容；PPT／網頁另有動畫）。
// ・沒有選取：只顯示「圖層」與「工作區域」（包裝為「包裝」尺寸面板）。
// ・點圖示：只顯示該功能，其他全部隱藏；再點一次回到情境顯示。

import {preflight, pxToPt} from './vector-preflight.js?v=7931bd99c2';
import {usesCmyk} from './vector-core.js?v=7931bd99c2';
import {esc, boxOf, isTextObj, hexOf, objectName} from './vector-panels.js?v=7931bd99c2';
import {readability} from './vector-color.js?v=7931bd99c2';

/** 圖示列項目；panels：點了要顯示的面板，action：直接執行的動作。 */
export function dockItems(type) {
  const all = [
    {id: 'swatches', head: '色票', icon: '🎨', name: '色票', title: '色票：一鍵套用整組配色', panels: ['swatches']},
    {id: 'suggest', head: '配色建議', icon: '💡', name: '配色', title: '配色建議與文字對比檢查', panels: ['suggest']},
    {id: 'samples', head: '範例模板', icon: '📚', name: '範例', title: '範例模板：10 個完整作品，一鍵套用後再修改', panels: ['samples']},
    {id: 'library', head: '素材庫', icon: '🧩', name: '素材', title: '共用素材庫：跨類型重複使用物件與色票', panels: ['library']},
    {id: 'anim', head: type === 'ppt' ? '動畫與轉場' : '動畫', icon: '✨', name: type === 'ppt' ? '動畫' : '動畫', title: type === 'ppt' ? '動畫與轉場' : '捲動與進場動畫', panels: type === 'ppt' ? ['trans', 'anim'] : ['anim'], types: ['ppt', 'web']},
    {id: 'play', head: '播放', icon: '▶', name: '播放', title: type === 'ppt' ? '在工作區從目前投影片開始播放，和實際放映一樣（Esc 或再按一次結束）' : '在工作區把設計變成實際網頁，測試動畫與按鈕連結（Esc 或再按一次結束）', action: 'play', types: ['ppt', 'web']},
    {id: 'fold', head: '3D 預覽', icon: '🧊', name: '3D', title: '3D 摺疊預覽', action: 'fold', types: ['package']},
    {id: 'preflight', head: '印前檢查', icon: '✅', name: '檢查', title: '印前檢查：出血、安全範圍、字級、解析度', panels: ['preflight'], types: ['print', 'package']},
    {id: 'doc', head: '文件設定', icon: '⚙', name: '文件', title: '文件設定：名稱、尺寸、單位、出血', panels: ['doc']},
    {id: 'export', head: '匯出', icon: '⬇', name: '匯出', title: '依用途匯出（印刷、簡報、網站…）與共用素材檔', panels: ['export']},
  ];
  return all.filter(d => !d.types || d.types.includes(type));
}

const PANEL_TITLES = {
  props: '物件設定', anim: '動畫', trans: '轉場', layers: '圖層', pages: '工作區域', package: '包裝',
  swatches: '色票', suggest: '配色建議', samples: '範例模板', library: '素材庫', preflight: '印前檢查', doc: '文件設定', export: '匯出',
};

/** 目前應該顯示的面板。 */
export function visiblePanels(ed) {
  const type = ed.doc.type;
  const item = ed.dock && dockItems(type).find(d => d.id === ed.dock && d.panels);
  if (item) return item.panels;
  if (ed.selection().length) return ['props', ...(type === 'ppt' || type === 'web' ? ['anim'] : [])];
  return ['layers', type === 'package' ? 'package' : 'pages'];
}

export function renderDock(ed) {
  const bar = ed.q('#v-dock');
  if (!bar) return;
  const type = ed.doc.type;
  const items = dockItems(type);
  if (ed.dock && !items.some(d => d.id === ed.dock)) ed.dock = null;
  const sig = type + items.map(d => d.id).join();
  if (bar.dataset.sig !== sig) {
    bar.dataset.sig = sig;
    bar.innerHTML = items.map(d => `<button type="button" data-dock="${d.id}" class="${d.action ? 'is-action' : ''}" title="${esc(d.title)}" aria-label="${esc(d.title)}"${d.action ? '' : ' aria-pressed="false"'}><b aria-hidden="true">${d.icon}</b><span>${esc(d.name)}</span></button>`).join('');
    bar.querySelectorAll('[data-dock]').forEach(b => b.addEventListener('click', () => {
      const d = items.find(x => x.id === b.dataset.dock);
      if (d.action) { ed.dockAction(d.action); return; }
      ed.dock = ed.dock === d.id ? null : d.id;
      renderDock(ed);
    }));
  }
  bar.querySelectorAll('[data-dock]').forEach(b => {
    const on = b.dataset.dock === ed.dock;
    b.classList.toggle('active', on);
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', on);
  });
  applyPanels(ed);
}

function applyPanels(ed) {
  const show = visiblePanels(ed);
  const right = ed.q('#v-right');
  let changed = [];
  ed.qa('#v-right [data-panel]').forEach(sec => {
    const on = show.includes(sec.dataset.panel);
    if (sec.hidden === on) changed.push(sec.dataset.panel);
    sec.hidden = !on;
    if (on && ed.dock) sec.open = true;
  });
  const title = ed.q('#v-right-title');
  const item = ed.dock && dockItems(ed.doc.type).find(d => d.id === ed.dock);
  if (title) title.textContent = item ? item.head : ed.selection().length ? '物件設定' : ed.doc.type === 'package' ? '圖層與包裝' : ed.doc.type === 'ppt' ? '圖層與投影片' : ed.doc.type === 'web' ? '圖層與頁面' : '圖層與工作區域';
  const back = ed.q('#v-dock-back');
  if (back) back.hidden = !ed.dock;
  right?.classList.toggle('is-docked', !!ed.dock);
  // 剛顯示的面板重新繪製（隱藏時不更新，節省效能）
  changed = changed.filter(k => show.includes(k)).map(k => (k === 'trans' ? 'anim' : k));
  if (changed.length) ed.refresh(...new Set(changed));
}

/** 面板是否顯示中（隱藏的面板不需要重繪）。 */
export function panelVisible(ed, key) {
  const panel = {trans: 'anim'}[key] || key;
  const sec = ed.q(`#v-right [data-panel="${panel}"]`);
  return !sec || !sec.hidden || (key === 'anim' && !ed.q('#v-right [data-panel="trans"]')?.hidden);
}

export const panelTitle = k => PANEL_TITLES[k] || k;

// ---------------------------------------------------------------------------
// 印前檢查
// ---------------------------------------------------------------------------

function preflightItems(ed) {
  return ed.exportObjects().map((o, i) => {
    const b = boxOf(o);
    const kind = isTextObj(o) ? 'text' : o.type === 'image' ? 'image' : 'shape';
    const scale = Math.abs(o.scaleY || 1);
    const strokePt = typeof o.stroke === 'string' && o.stroke && o.strokeWidth > 0 ? pxToPt(o.strokeWidth * (o.strokeUniform ? 1 : Math.min(Math.abs(o.scaleX || 1), scale))) : 0;
    let contrast = 0;
    if (kind === 'text') {
      const fg = hexOf(o.fill), bg = ed.backgroundBehind(o);
      if (fg && bg) contrast = readability(fg, bg, {fontSize: o.fontSize * scale}).ratio;
    }
    return {
      id: i, obj: o, name: objectName(o), kind, box: {left: b.left, top: b.top, width: b.width, height: b.height},
      fontPt: kind === 'text' ? pxToPt(o.fontSize * scale) : 0,
      strokePt,
      imageDpi: kind === 'image' ? 96 / Math.max(1e-6, Math.abs(o.scaleX || 1)) : 0,
      fill: typeof o.fill === 'string' ? hexOf(o.fill) : null,
      contrast,
    };
  });
}

export function renderPreflight(ed) {
  const el = ed.q('#v-preflight');
  if (!el) return;
  const type = ed.doc.type;
  const items = preflightItems(ed);
  const MM = 96 / 25.4;
  let issues = [];
  if (type === 'package') {
    const seg = ed.pkg.segmentsPx();
    issues = preflight(items, {type, cuts: seg.cuts, folds: seg.folds, safe: 3 * MM});
    if (!ed.objects().some(o => o.name === '包裝底色')) issues.push({level: 'info', code: 'bg', id: null, message: '還沒有鋪底色；用下方按鈕一鍵鋪滿刀模＋出血。'});
  } else {
    for (const ab of ed.page.artboards) {
      const inside = items.filter(it => {
        const cx = it.box.left + it.box.width / 2, cy = it.box.top + it.box.height / 2;
        const pad = (ed.doc.bleed || 0) * MM + 1;
        return cx >= ab.x - pad && cx <= ab.x + ab.w + pad && cy >= ab.y - pad && cy <= ab.y + ab.h + pad;
      });
      const res = preflight(inside, {type, trim: ab, bleed: (ed.doc.bleed || 0) * MM, safe: 3 * MM});
      issues.push(...(ed.page.artboards.length > 1 ? res.map(r => ({...r, message: `［${ab.name}］${r.message}`})) : res));
    }
  }
  const counts = {error: 0, warn: 0, info: 0};
  issues.forEach(i => { counts[i.level]++; });
  const icon = {error: '⛔', warn: '⚠', info: 'ℹ'};
  el.innerHTML = `
    <p class="v-pf-sum ${counts.error ? 'bad' : counts.warn ? 'warn' : 'ok'}">${issues.length ? `${counts.error ? `${counts.error} 個錯誤、` : ''}${counts.warn} 個提醒${counts.info ? `、${counts.info} 個資訊` : ''}` : '✓ 沒有發現印刷問題'}</p>
    ${issues.length ? `<ul class="v-pf-list">${issues.map((it, k) => `<li class="lv-${it.level}"><button type="button" data-pfi="${k}" ${it.id === null ? 'disabled' : ''}><b aria-hidden="true">${icon[it.level]}</b>${esc(it.message)}</button>${it.code === 'bleed' && items[it.id]?.obj.type === 'rect' && !items[it.id].obj.angle ? `<button type="button" class="v-mini v-pf-fix" data-pffix="${k}">延伸到出血</button>` : ''}</li>`).join('')}</ul>` : ''}
    <div class="v-row"><button type="button" id="vpf-run">↻ 重新檢查</button>${type === 'package' ? '<button type="button" id="vpf-bg">🪣 鋪底色</button>' : ''}</div>
    <p class="note">檢查項目：出血與裁切、安全範圍（3mm）、文字小於 6pt、線條小於 0.25pt、圖片低於 300dpi、總墨量超過 300%、文字對比。${usesCmyk(type) ? '顏色以 CMYK 換算顯示（未套 ICC 描述檔），重要專色請與印刷廠確認。' : ''}</p>`;
  el.querySelectorAll('[data-pfi]').forEach(b => b.addEventListener('click', () => {
    const it = items[issues[Number(b.dataset.pfi)].id];
    if (!it) return;
    ed.canvas.setActiveObject(it.obj);
    ed.canvas.requestRenderAll();
    ed.view.frame({x: it.box.left, y: it.box.top, w: Math.max(it.box.width, 40), h: Math.max(it.box.height, 40)}, 120, 2);
  }));
  el.querySelectorAll('[data-pffix]').forEach(b => b.addEventListener('click', () => {
    const it = items[issues[Number(b.dataset.pffix)].id];
    if (it) extendToBleed(ed, it.obj);
    renderPreflight(ed);
  }));
  el.querySelector('#vpf-run')?.addEventListener('click', () => renderPreflight(ed));
  el.querySelector('#vpf-bg')?.addEventListener('click', () => { ed.pkg.fillBackground(); renderPreflight(ed); });
}

/** 一鍵修正：矩形貼齊或略超過裁切線的邊，延伸到出血邊。 */
function extendToBleed(ed, o) {
  const MM = 96 / 25.4, bleed = (ed.doc.bleed || 0) * MM;
  const b = boxOf(o);
  const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  const ab = ed.page.artboards.find(a => cx >= a.x - bleed && cx <= a.x + a.w + bleed && cy >= a.y - bleed && cy <= a.y + a.h + bleed) || ed.artboard;
  let {left, top} = b, right = b.left + b.width, bottom = b.top + b.height;
  const near = (v, edge) => Math.abs(v - edge) <= bleed + 0.5;
  if (near(left, ab.x)) left = ab.x - bleed;
  if (near(top, ab.y)) top = ab.y - bleed;
  if (near(right, ab.x + ab.w)) right = ab.x + ab.w + bleed;
  if (near(bottom, ab.y + ab.h)) bottom = ab.y + ab.h + bleed;
  const sw = o.strokeWidth && o.stroke ? o.strokeWidth : 0;
  o.set({left, top, width: (right - left) / Math.abs(o.scaleX || 1) - sw, height: (bottom - top) / Math.abs(o.scaleY || 1) - sw, originX: 'left', originY: 'top'});
  o.setCoords();
  ed.canvas.requestRenderAll();
  ed.remember();
  ed.toast('已把色塊延伸到出血邊。');
}
