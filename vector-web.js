// 網頁（一頁式網站）：區塊上下相連、分頁、導覽列；以及網頁用的「工作區域」面板。
// 區塊＝工作區域，排列規則（stackSections）在 vector-core.js，方便測試。

import {stackSections, sectionMoves, artboardAt, uid, makePage} from './vector-core.js?v=7931bd99c2';
import {SECTION_BLOCKS, sectionElements} from './vector-blocks.js?v=7931bd99c2';
import {applySectionBlock, openSectionDialog, addElements} from './vector-layouts.js?v=7931bd99c2';
import {esc, boxOf} from './vector-panels.js?v=7931bd99c2';
import {bindDragList} from './vector-anim.js?v=7931bd99c2';

export function createWeb(ed) {
  const {canvas} = ed;

  /** 依「舊位置 → 新位置」搬移各區塊裡的物件（以物件中心判斷屬於哪個區塊）。 */
  function moveContents(before, after) {
    const moves = sectionMoves(before, after);
    for (const o of ed.objects()) {
      const b = boxOf(o);
      const i = artboardAt(before, b.left + b.width / 2, b.top + b.height / 2);
      const m = i >= 0 ? moves[before[i].id] : null;
      if (!m || (!m.dx && !m.dy)) continue;
      o.set({left: o.left + m.dx, top: o.top + m.dy});
      o.setCoords();
    }
  }

  /** 重新把區塊上下接起來。byPosition：依目前畫面上的上下位置排序；否則依陣列順序。 */
  function restack({byPosition = false} = {}) {
    const abs = ed.page.artboards;
    if (!abs.length) return;
    const current = ed.artboard;
    const before = abs.map(a => ({...a}));
    const after = stackSections(abs, byPosition ? null : abs.map((_, i) => i));
    moveContents(before, after);
    ed.page.artboards = after;
    ed.doc.artboard = Math.max(0, after.findIndex(a => a.id === current?.id));
    canvas.requestRenderAll();
  }

  /** 在目前區塊下方加入新區塊（套用版型）。 */
  function addSection(blockId = 'blank') {
    const block = SECTION_BLOCKS.find(b => b.id === blockId) || SECTION_BLOCKS[0];
    const abs = ed.page.artboards, cur = ed.artboard;
    const i = ed.doc.artboard;
    const nb = {id: uid('ab'), name: block.id === 'blank' ? `區塊 ${abs.length + 1}` : block.name, x: cur.x, y: cur.y + cur.h, w: cur.w, h: block.h};
    if (block.sticky) nb.sticky = true;
    const before = abs.map(a => ({...a}));
    const list = [...abs];
    list.splice(i + 1, 0, nb);
    const after = stackSections(list, list.map((_, k) => k));
    moveContents(before, after.filter(a => a.id !== nb.id));
    ed.page.artboards = after;
    ed.doc.artboard = i + 1;
    const placed = after[i + 1];
    if (block.id !== 'blank') applySectionBlock(ed, block.id, placed, ed.doc.pages.map(p => ({id: p.id, name: p.name})));
    ed.remember();
    ed.view.frame(placed);
    ed.refresh('all');
  }

  function moveSection(from, to) {
    const abs = ed.page.artboards;
    if (from === to || to < 0 || to >= abs.length) return;
    const current = ed.artboard;
    const before = abs.map(a => ({...a}));
    const list = [...abs];
    const [x] = list.splice(from, 1);
    list.splice(to, 0, x);
    const after = stackSections(list, list.map((_, k) => k));
    moveContents(before, after);
    ed.page.artboards = after;
    ed.doc.artboard = after.findIndex(a => a.id === current.id);
    ed.remember();
    ed.refresh('all');
    canvas.requestRenderAll();
  }

  function setHeight(i, h) {
    const abs = ed.page.artboards;
    if (!(h > 10) || !abs[i]) return;
    abs[i].h = h;
    restack();
    ed.remember();
    ed.refresh('all');
  }

  /** 刪除區塊與裡面的物件（先確認）。 */
  function deleteSection(i) {
    const abs = ed.page.artboards;
    if (abs.length < 2) return;
    const a = abs[i];
    ed.openModal('刪除區塊', `<p>確定刪除「${esc(a.name)}」與裡面的物件？下方的區塊會往上接起來。</p><div class="row"><button class="danger" id="v-confirm-del">刪除</button><button data-dismiss>取消</button></div>`);
    document.querySelector('#v-confirm-del')?.addEventListener('click', () => {
      ed.closeModal();
      const inside = ed.objects().filter(o => {
        const b = boxOf(o);
        return artboardAt([a], b.left + b.width / 2, b.top + b.height / 2) === 0;
      });
      inside.forEach(o => canvas.remove(o));
      abs.splice(i, 1);
      ed.doc.artboard = Math.min(i, abs.length - 1);
      restack();
      ed.remember();
      ed.refresh('all');
    });
  }

  /** 新增分頁：新的頁面（同樣寬度），預設帶導覽列與首屏區塊，方便和首頁維持一致。 */
  async function addWebPage() {
    ed.flushPage();
    const w = ed.artboard.w;
    const n = ed.doc.pages.length + 1;
    const page = makePage(stackSections([
      {id: uid('ab'), name: '導覽列', x: 0, y: 0, w, h: 84, sticky: true},
      {id: uid('ab'), name: '內容', x: 0, y: 0, w, h: 720},
    ], [0, 1]), `分頁 ${n}`);
    ed.doc.pages.push(page);
    await ed.switchPage(ed.doc.pages.length - 1, {save: false});
    // 新分頁放導覽列，並同步所有分頁的導覽列按鈕
    const pages = ed.doc.pages.map(p => ({id: p.id, name: p.name}));
    applySectionBlock(ed, 'navbar', ed.page.artboards[0], pages);
    await syncNav({quiet: true});
    ed.toast(`已新增「${page.name}」，所有分頁的導覽列都已加入這一頁的按鈕。`);
  }

  function deleteWebPage(i) {
    if (ed.doc.pages.length < 2) return;
    const p = ed.doc.pages[i];
    ed.openModal('刪除分頁', `<p>確定刪除分頁「${esc(p.name)}」？這個動作無法用復原救回；連到這一頁的按鈕會失去連結。</p><div class="row"><button class="danger" id="v-confirm-del">刪除</button><button data-dismiss>取消</button></div>`);
    document.querySelector('#v-confirm-del')?.addEventListener('click', async () => {
      ed.closeModal();
      ed.flushPage();
      ed.doc.pages.splice(i, 1);
      await ed.switchPage(Math.max(0, Math.min(i, ed.doc.pages.length - 1)), {save: false});
      await syncNav({quiet: true});
    });
  }

  /** 目前畫布上的導覽列：換成連到所有分頁的按鈕（保留第一個按鈕的配色角色）。 */
  function rebuildNavHere(pages) {
    const nav = ed.page.artboards.find(a => a.sticky);
    if (!nav) return false;
    const inNav = o => { const b = boxOf(o); return artboardAt([nav], b.left + b.width / 2, b.top + b.height / 2) === 0; };
    const old = ed.objects().filter(o => o.customType === 'button' && inNav(o) && (!o.link || o.link.type === 'page' || o.link.type === 'section'));
    const first = old[0]?.getObjects?.();
    const role = first?.find(x => x.type === 'rect')?.paletteRole;
    const textRole = first?.find(x => x.text !== undefined)?.paletteRole;
    old.forEach(o => canvas.remove(o));
    const els = sectionElements('navbar', nav.w, nav.h, {pages}).filter(e => e.kind === 'button')
      .map(e => (role && e.role !== 'primary' ? {...e, role, textRole: textRole || e.textRole} : e));
    addElements(ed, els, nav.x, nav.y);
    return true;
  }

  /** 導覽列同步：每個分頁的導覽列都列出全部分頁。 */
  async function syncNav({quiet = false} = {}) {
    // 只有一頁：導覽列按鈕捲動到各區塊；多頁：切換分頁
    const pages = ed.doc.pages.length > 1
      ? ed.doc.pages.map(p => ({id: p.id, name: p.name}))
      : ed.page.artboards.filter(a => !a.sticky).slice(0, 5).map(a => ({name: a.name, link: {type: 'section', target: a.id}}));
    ed.flushPage();
    const cur = ed.doc.page;
    let n = 0;
    for (let i = 0; i < ed.doc.pages.length; i++) {
      if (i === cur) continue;
      await ed.loadPageForExport(i);
      if (rebuildNavHere(pages)) { ed.doc.pages[i].json = ed.pageJSON(); n++; }
    }
    await ed.loadPageForExport(cur, {restore: true});
    if (rebuildNavHere(pages)) n++;
    ed.remember();
    ed.saveSoon();
    if (!quiet) ed.toast(n ? `已更新 ${n} 個分頁的導覽列（共 ${pages.length} 個連結）。` : '沒有找到導覽列；請先新增「導覽列」區塊，或勾選區塊的「固定在畫面頂端」。');
  }

  return {restack, addSection, moveSection, setHeight, deleteSection, addWebPage, deleteWebPage, syncNav};
}

/** 網頁的「工作區域」面板：分頁標籤＋區塊清單。 */
export function renderWebPages(ed) {
  const el = ed.q('#v-pages');
  if (!el) return;
  const doc = ed.doc, abs = ed.page.artboards, cur = ed.artboard;
  el.innerHTML = `
    <p class="eyebrow">分頁</p>
    <div class="v-page-tabs" role="tablist">${doc.pages.map((p, i) => `<button type="button" role="tab" data-wp="${i}" aria-selected="${i === doc.page}" class="${i === doc.page ? 'active' : ''}">${i === 0 ? '⌂ ' : ''}${esc(p.name)}</button>`).join('')}
      <button type="button" id="vw-addpage" class="v-add" title="新增一個分頁（另一個 HTML 頁面）">＋ 新增分頁</button></div>
    <div class="v-grid2"><label>分頁名稱<input id="vw-pname" type="text" maxlength="40" value="${esc(ed.page.name)}"></label>
      <button type="button" id="vw-delpage" ${doc.pages.length < 2 ? 'disabled' : ''}>刪除分頁</button></div>
    <button type="button" id="vw-sync" class="v-wide" title="一頁式：導覽列按鈕捲動到各區塊；多頁：每個分頁的導覽列都連到所有分頁">☰ 同步導覽列按鈕</button>
    <p class="eyebrow">區塊（由上到下）</p>
    <ol class="v-section-list">${abs.map((a, i) => `<li draggable="true" data-si="${i}" class="${i === doc.artboard ? 'active' : ''}">
      <span class="v-grip" aria-hidden="true">⋮⋮</span>
      <button type="button" data-sec-pick="${i}"><b>${i + 1}</b> ${esc(a.name)}${a.sticky ? ' 📌' : ''}<small>${Math.round(a.h)}px</small></button>
      <button type="button" class="v-mini" data-sec-up="${i}" ${i ? '' : 'disabled'} aria-label="往上">▲</button>
      <button type="button" class="v-mini" data-sec-down="${i}" ${i < abs.length - 1 ? '' : 'disabled'} aria-label="往下">▼</button>
    </li>`).join('')}</ol>
    <button type="button" id="vw-addsec" class="primary v-wide">＋ 新增區塊（接在下方）</button>
    <div class="v-grid2">
      <label>區塊名稱<input id="vw-sname" type="text" maxlength="40" value="${esc(cur.name)}"></label>
      <label class="v-num"><span>高度</span><input id="vw-sh" type="number" min="20" step="10" value="${Math.round(cur.h)}"><em>px</em></label>
    </div>
    <label class="v-check"><input id="vw-sticky" type="checkbox" ${cur.sticky ? 'checked' : ''}> 固定在畫面頂端（導覽列）</label>
    <button type="button" id="vw-delsec" class="danger v-wide" ${abs.length < 2 ? 'disabled' : ''}>刪除這個區塊</button>
    <p class="note">區塊名稱會成為網頁錨點，按鈕可以「捲動到區塊」。</p>`;
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  el.querySelectorAll('[data-wp]').forEach(b => b.addEventListener('click', () => { if (Number(b.dataset.wp) !== doc.page) ed.switchPage(Number(b.dataset.wp)); }));
  on('vw-addpage', 'click', () => ed.web.addWebPage());
  on('vw-delpage', 'click', () => ed.web.deleteWebPage(doc.page));
  on('vw-pname', 'change', e => { ed.page.name = e.target.value.trim() || ed.page.name; ed.saveSoon(); ed.refresh('pages', 'title'); ed.web.syncNav({quiet: true}); });
  on('vw-sync', 'click', () => ed.web.syncNav());
  el.querySelectorAll('[data-sec-pick]').forEach(b => b.addEventListener('click', () => ed.setArtboard(Number(b.dataset.secPick))));
  el.querySelectorAll('[data-sec-up]').forEach(b => b.addEventListener('click', () => ed.web.moveSection(Number(b.dataset.secUp), Number(b.dataset.secUp) - 1)));
  el.querySelectorAll('[data-sec-down]').forEach(b => b.addEventListener('click', () => ed.web.moveSection(Number(b.dataset.secDown), Number(b.dataset.secDown) + 1)));
  bindDragList(el.querySelector('.v-section-list'), 'si', (from, to) => ed.web.moveSection(from, to));
  on('vw-addsec', 'click', () => openSectionDialog(ed));
  on('vw-sname', 'change', e => { cur.name = e.target.value.trim() || cur.name; ed.remember(); ed.refresh('pages', 'status'); ed.canvas.requestRenderAll(); });
  on('vw-sh', 'change', e => ed.web.setHeight(doc.artboard, Number(e.target.value)));
  on('vw-sticky', 'change', e => { cur.sticky = e.target.checked || undefined; if (!cur.sticky) delete cur.sticky; ed.remember(); ed.refresh('pages'); });
  on('vw-delsec', 'click', () => ed.web.deleteSection(doc.artboard));
}
