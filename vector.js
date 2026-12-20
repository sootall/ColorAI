// 2D 向量排版編輯器（仿 Illustrator 版面）：掛載、文件狀態、選單、快捷鍵、存檔。
// 版面與 3D 頁一致：精簡頁首、上方工具列、左工具列＋中間畫布＋右側可收合面板。

import {TYPE_HELP, typeHelpHTML} from './vector-help.js?v=7931bd99c2';
import {STORE_KEY, LEGACY_KEY, HISTORY_LIMIT, createDocument, parseStore, buildStore, readProjectFile, stripGuides, typeName, UNIT_NAMES, formatLength, layoutArtboards} from './vector-core.js?v=7931bd99c2';
import {ensureFabric, ensureVectorCSS} from './vector-libs.js?v=7931bd99c2';
import {openStartScreen} from './vector-start.js?v=7931bd99c2';
import {createView} from './vector-view.js?v=7931bd99c2';
import {TOOLS, toolById, createTools, matchToolKey} from './vector-tools.js?v=7931bd99c2';
import {createPathEdit} from './vector-pathedit.js?v=7931bd99c2';
import {createObjects} from './vector-objects.js?v=7931bd99c2';
import {createPackage, renderPackagePanel} from './vector-package.js?v=7931bd99c2';
import {assignRoles} from './vector-color.js?v=7931bd99c2';
import {installParagraphSpacing, watchFontLoading, loadDocumentFonts, FONTS, ensureFont, refreshTextMetrics, changeCase, convertText, nudgeSize} from './vector-text.js?v=7931bd99c2';
import {esc, renderControl, renderProps, renderDoc, renderLayers, renderPages, renderSwatches, renderSuggestions, newSlide, hexOf, isTextObj, applyColorSet} from './vector-panels.js?v=7931bd99c2';
import {renderAnimation, renderTransition, renderSlides, updateThumb, playAnimations, stopAnimations} from './vector-anim.js?v=7931bd99c2';
import {openExportDialog, exportPPTX, exportProject, renderExportPanel, runExport, exportSlideshow, renderArtboard} from './vector-export.js?v=7931bd99c2';
import {togglePlay, stopPlay} from './vector-play.js?v=7931bd99c2';
import {renderDock, panelVisible} from './vector-dock.js?v=7931bd99c2';
import {renderPreflight} from './vector-dock.js?v=7931bd99c2';
import {renderLibrary} from './vector-kit.js?v=7931bd99c2';
import {renderSamples} from './vector-sample-apply.js?v=7931bd99c2';
import {loadImportedPalettes} from './vector-panels.js?v=7931bd99c2';
import {createWeb, renderWebPages} from './vector-web.js?v=7931bd99c2';
import {openAddDialog, applySlideLayout, makeButton} from './vector-layouts.js?v=7931bd99c2';

/** 序列化時要保留的自訂屬性。 */
export const PROPS = ['paletteRole', 'animation', 'guide', 'excludeFromExport', 'customType', 'shapeParams', 'name', 'lockedByUser',
  'paraBefore', 'paraAfter', 'pkgFace', 'link', 'selectable', 'evented', 'lockMovementX', 'lockMovementY', 'lockScalingX', 'lockScalingY', 'lockRotation', 'hasControls'];
const SAVE_DELAY = 500;
const isField = el => ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName) || el?.isContentEditable;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

function layoutHTML() {
  const seen = new Set();
  const tools = TOOLS.map(t => {
    if (t.sep) return '<i class="space-tools-sep"></i>';
    if (seen.has(t.group)) return '';
    seen.add(t.group);
    const multi = TOOLS.filter(x => x.group === t.group).length > 1;
    return `<button type="button" data-group="${t.group}" data-tool="${t.id}" class="${multi ? 'has-sub' : ''}" aria-label="${esc(t.name)}"><b>${esc(t.icon)}</b><span>${esc(t.name)}</span>${multi ? '<i class="v-sub" aria-hidden="true"></i>' : ''}</button>`;
  }).join('');
  const menus = [['file', '檔案'], ['edit', '編輯'], ['object', '物件'], ['type', '文字'], ['view', '檢視'], ['help', '說明']];
  return `
  <div class="space-topbar v-menubar-row">
    <nav class="v-menubar" aria-label="選單列">${menus.map(([id, n]) => `<button type="button" data-menu="${id}" aria-haspopup="true" aria-expanded="false">${n}</button>`).join('')}</nav>
    <div class="v-docname"><b id="v-doc-name"></b><small id="v-doc-meta"></small></div>
    <button type="button" id="v-undo" title="復原（${MOD}Z）">↶</button><button type="button" id="v-redo" title="重做（${MOD}Shift+Z）">↷</button>
    <span id="v-save-state" class="note" role="status"></span>
  </div>
  <div class="space-topbar v-control" id="v-control" role="toolbar" aria-label="控制列"></div>
  <div class="space-layout v-layout">
    <div class="v-tools panel" role="toolbar" aria-label="工具列" aria-orientation="vertical">${tools}</div>
    <div class="space-stage panel v-stage">
      <div class="v-rulers">
        <span class="v-ruler-corner" id="v-ruler-unit" title="尺規單位"></span>
        <canvas class="v-ruler v-ruler-x" id="v-ruler-x" aria-hidden="true"></canvas>
        <canvas class="v-ruler v-ruler-y" id="v-ruler-y" aria-hidden="true"></canvas>
        <div class="v-canvas-host" id="v-canvas-host"><canvas id="vector-canvas"></canvas></div>
      </div>
      <div class="v-statusbar">
        <label class="v-zoom">縮放<select id="v-zoom">${[0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 8].map(z => `<option value="${z}">${Math.round(z * 100)}%</option>`).join('')}<option value="fit">符合視窗</option></select><b id="v-zoom-now"></b></label>
        <span id="v-cursor" class="v-cursor"></span>
        <span id="v-tool-name"></span>
        <span class="v-ab-switch"><button type="button" id="v-ab-prev" aria-label="上一個工作區域">‹</button><select id="v-ab" aria-label="工作區域"></select><button type="button" id="v-ab-next" aria-label="下一個工作區域">›</button></span>
      </div>
    </div>
    <aside class="space-panel panel space-right v-panels" id="v-right" aria-label="面板">
      <div class="space-panel-head"><h3 id="v-right-title">面板</h3><button type="button" id="v-dock-back" class="v-dock-back" hidden title="回到物件／圖層">✕</button><button type="button" class="space-collapse" data-collapse="v-right" aria-expanded="true">收合</button></div>
      <div class="v-dock" id="v-dock" role="toolbar" aria-label="功能圖示"></div>
      <div class="space-body">
        <details class="space-sec" data-panel="props" open><summary>物件設定</summary><div id="v-props"></div></details>
        <details class="space-sec" data-panel="trans" open hidden><summary>轉場</summary><div id="v-trans"></div></details>
        <details class="space-sec" data-panel="anim" open hidden><summary>動畫</summary><div id="v-anim"></div></details>
        <details class="space-sec" data-panel="layers" open><summary>圖層</summary><div id="v-layers"></div></details>
        <details class="space-sec" data-panel="package" open hidden><summary>包裝</summary><div id="v-package"></div></details>
        <details class="space-sec" data-panel="pages" open><summary id="v-pages-title">工作區域</summary><div id="v-pages"></div></details>
        <details class="space-sec" data-panel="swatches" open hidden><summary>色票</summary><div id="v-swatches"></div></details>
        <details class="space-sec" data-panel="suggest" open hidden><summary>配色建議</summary><div id="v-suggest"></div></details>
        <details class="space-sec" data-panel="samples" open hidden><summary>範例模板</summary><div id="v-samples"></div></details>
        <details class="space-sec" data-panel="library" open hidden><summary>素材庫</summary><div id="v-library"></div></details>
        <details class="space-sec" data-panel="preflight" open hidden><summary>印前檢查</summary><div id="v-preflight"></div></details>
        <details class="space-sec" data-panel="doc" open hidden><summary>文件設定</summary><div id="v-doc"></div></details>
        <details class="space-sec" data-panel="export" open hidden><summary>匯出</summary><div id="v-export"></div></details>
      </div>
    </aside>
  </div>
  <input type="file" id="v-file-image" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" hidden>
  <input type="file" id="v-file-project" accept=".json,application/json" hidden>
  <div class="v-menu-pop" id="v-menu-pop" role="menu" hidden></div>
  <div class="v-flyout" id="v-flyout" role="menu" hidden></div>`;
}

export async function mountVector(root, {getPaletteSources = () => [], getPalette = () => [], toast = () => {}, openModal, closeModal} = {}) {
  ensureVectorCSS();
  root.innerHTML = '<p class="v-loading">正在載入 2D 編輯器（Fabric.js）…</p>';
  let fabric;
  try {
    fabric = await ensureFabric();
  } catch {
    root.innerHTML = '<p class="v-loading">Fabric.js 載入失敗，請確認網路連線後重新整理。</p>';
    toast('Fabric.js 尚未載入，請確認網路連線後重新整理。');
    return () => {};
  }
  if (!root.isConnected) return () => {};
  installParagraphSpacing(fabric);
  // Fabric 5 會設定不存在的 textBaseline 'alphabetical'，瀏覽器每次繪製都跳警告；改成正確的 'alphabetic'
  const ctxProto = window.CanvasRenderingContext2D?.prototype;
  const baseline = ctxProto && Object.getOwnPropertyDescriptor(ctxProto, 'textBaseline');
  if (baseline?.set && !ctxProto.__cvBaseline) {
    Object.defineProperty(ctxProto, 'textBaseline', {
      ...baseline,
      set(v) { baseline.set.call(this, v === 'alphabetical' ? 'alphabetic' : v); },
    });
    ctxProto.__cvBaseline = true;
  }
  root.innerHTML = layoutHTML();

  const q = s => root.querySelector(s);
  const qa = s => [...root.querySelectorAll(s)];
  const cleanups = [];
  const listen = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); };

  // ---- 儲存區 ----
  let store = {docs: [], current: null};
  let migrated = false;
  try {
    const parsed = parseStore(localStorage.getItem(STORE_KEY), localStorage.getItem(LEGACY_KEY));
    store = {docs: parsed.docs, current: parsed.current};
    migrated = parsed.migrated;
  } catch { /* 讀不到 localStorage 時從新文件開始 */ }

  const canvas = new fabric.Canvas('vector-canvas', {
    preserveObjectStacking: true, selection: true, stopContextMenu: true, fireMiddleClick: true,
    width: 600, height: 400, backgroundColor: '#d9d6d1', uniformScaling: false, uniScaleKey: 'shiftKey', centeredKey: 'altKey',
  });
  fabric.Object.prototype.set({borderColor: '#F34D93', cornerColor: '#ffffff', cornerStrokeColor: '#F34D93', cornerStyle: 'rect', transparentCorners: false, cornerSize: 9, borderScaleFactor: 1.4});

  /** 編輯器共用狀態，傳給各模組。 */
  const ed = {
    fabric, canvas, root, q, qa, toast, openModal, closeModal,
    doc: null, tool: 'select', style: {fill: '#F6C9DC', stroke: '#242424', strokeWidth: 1, textFill: '#242424'},
    textDefaults: {fontFamily: FONTS[0].css, fontWeight: 400, lineHeight: 1.3, charSpacing: 0, textAlign: 'left'},
    lockRatio: false, spaceDown: false, exporting: null, swatchSource: null,
    get page() { return ed.doc.pages[ed.doc.page]; },
    get artboard() { return ed.page.artboards[ed.doc.artboard] || ed.page.artboards[0]; },
    extraSources: [],
    paletteSources: () => {
      let list = [];
      try { list = getPaletteSources() || []; } catch { list = []; }
      return [...ed.extraSources, ...loadImportedPalettes(), ...list];
    },
    currentColors: () => {
      const src = ed.paletteSources().find(s => s.id === ed.swatchSource);
      return src?.colors?.length ? src.colors : getPalette() || ['#F6C9DC', '#F34D93', '#242424', '#F9E15B', '#F8F6F0'];
    },
    objects: () => canvas.getObjects().filter(o => !o.guide),
    exportObjects: () => canvas.getObjects().filter(o => !o.guide && !o.excludeFromExport && o.visible !== false),
    selection: () => canvas.getActiveObjects().filter(o => !o.guide),
  };

  // ---- 歷史與存檔 ----
  let history = [], future = [], busy = false, saveTimer = null;
  const pageJSON = () => (ed.ops ? ed.ops.plainLook(() => stripGuides(canvas.toJSON(PROPS))) : stripGuides(canvas.toJSON(PROPS)));
  const snapshot = () => JSON.stringify({json: pageJSON(), artboards: ed.page.artboards, guides: ed.page.guides || [], artboard: ed.doc.artboard});
  ed.flushPage = () => { if (ed.doc && !busy) ed.page.json = pageJSON(); };
  ed.pageJSON = pageJSON;

  function writeStore() {
    saveTimer = null;
    if (!ed.doc || ed.doc.temp || busy) return;
    ed.flushPage();
    if (ed.doc.type === 'ppt') {
      updateThumb(ed);
      refresh('pages');
    }
    ed.doc.updated = Date.now();
    const data = buildStore(store.docs, ed.doc);
    store = {docs: data.docs, current: data.current};
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      setSaveState('已自動儲存');
    } catch {
      setSaveState('儲存失敗');
      toast('瀏覽器儲存空間不足，草稿未能儲存；建議用「檔案 → 另存專案檔」下載備份，或移除大型圖片。');
    }
  }
  function setSaveState(text) {
    const el = q('#v-save-state');
    if (el) el.textContent = text;
  }
  ed.saveSoon = () => {
    if (busy || !ed.doc) return;
    clearTimeout(saveTimer);
    setSaveState('儲存中…');
    saveTimer = setTimeout(writeStore, SAVE_DELAY);
  };
  ed.remember = () => {
    if (busy || !ed.doc) return;
    const snap = snapshot();
    if (history.at(-1) === snap) return;
    history.push(snap);
    if (history.length > HISTORY_LIMIT) history.shift();
    future = [];
    ed.saveSoon();
    refresh('history');
  };
  const resetHistory = () => { history = [snapshot()]; future = []; refresh('history'); };

  const loadJSON = data => new Promise(resolve => {
    canvas.loadFromJSON(stripGuides(data || {objects: []}), () => {
      canvas.getObjects().filter(o => o.guide).forEach(o => canvas.remove(o));
      resolve();
    });
  });
  async function loadPage(json) {
    busy = true;
    canvas.discardActiveObject();
    await loadJSON(json);
    canvas.requestRenderAll();
    busy = false;
    loadDocumentFonts(ed);
  }
  async function restore(snap) {
    const s = JSON.parse(snap);
    ed.page.artboards = s.artboards;
    ed.page.guides = s.guides || [];
    ed.doc.artboard = Math.min(s.artboard ?? 0, s.artboards.length - 1);
    await loadPage(s.json);
    ed.saveSoon();
    refresh('all');
  }
  ed.undo = () => {
    if (history.length < 2 || busy) return;
    ed.ops.exitIsolation();
    future.push(history.pop());
    restore(history.at(-1));
  };
  ed.redo = () => {
    if (!future.length || busy) return;
    ed.ops.exitIsolation();
    const next = future.pop();
    history.push(next);
    restore(next);
  };

  // ---- 介面更新 ----
  const renderers = {
    title: () => {
      q('#v-doc-name').textContent = ed.doc.name;
      const ab = ed.artboard, u = ed.doc.unit;
      q('#v-doc-meta').textContent = `${typeName(ed.doc.type)} · ${formatLength(ab.w, u)}×${formatLength(ab.h, u)} ${UNIT_NAMES[u]}${ed.doc.bleed ? ` · 出血 ${ed.doc.bleed}mm` : ''}`;
    },
    tools: () => qa('[data-group]').forEach(b => {
      const g = b.dataset.group, cur = toolById(ed.groupTool[g]) || TOOLS.find(t => t.group === g);
      const on = toolById(ed.tool)?.group === g;
      b.dataset.tool = cur.id;
      b.querySelector('b').textContent = cur.icon;
      b.querySelector('span').textContent = cur.name;
      b.title = `${cur.name}${cur.key ? `（${cur.key}）` : ''}：${cur.hint}${b.classList.contains('has-sub') ? '\n長按或右鍵：更多工具' : ''}`;
      b.setAttribute('aria-label', cur.name);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on);
    }),
    control: () => renderControl(ed),
    props: () => renderProps(ed),
    layers: () => renderLayers(ed),
    pages: () => {
      const t = ed.doc.type;
      q('#v-pages-title').textContent = t === 'ppt' ? `投影片（${ed.doc.pages.length}）` : t === 'web' ? `頁面與區塊（${ed.doc.pages.length} 頁）` : `工作區域（${ed.page.artboards.length}）`;
      if (t === 'ppt') renderSlides(ed);
      else if (t === 'web') renderWebPages(ed);
      else renderPages(ed);
    },
    dock: () => renderDock(ed),
    doc: () => renderDoc(ed),
    library: () => renderLibrary(ed),
    samples: () => renderSamples(ed),
    export: () => renderExportPanel(ed),
    preflight: () => renderPreflight(ed),
    swatches: () => renderSwatches(ed),
    package: () => renderPackagePanel(ed),
    suggest: () => renderSuggestions(ed),
    anim: () => {
      if (!['ppt', 'web'].includes(ed.doc.type)) return;
      renderAnimation(ed);
      if (ed.doc.type === 'ppt') renderTransition(ed);
    },
    history: () => {
      q('#v-undo').disabled = history.length < 2;
      q('#v-redo').disabled = !future.length;
    },
    status: () => {
      const z = canvas.getZoom();
      q('#v-zoom-now').textContent = `${Math.round(z * 100)}%`;
      const sel = q('#v-zoom');
      sel.value = [...sel.options].some(o => Math.abs(Number(o.value) - z) < 1e-6) ? String(z) : '';
      q('#v-cursor').textContent = ed.view?.cursorLabel() || '';
      const t = toolById(ed.tool);
      q('#v-tool-name').textContent = `工具：${t?.name || ''}`;
      const abSel = q('#v-ab');
      const abs = ed.page.artboards;
      const opts = abs.map((a, i) => `<option value="${i}">${i + 1}. ${esc(a.name)}</option>`).join('');
      if (abSel.dataset.opts !== opts) { abSel.innerHTML = opts; abSel.dataset.opts = opts; }
      abSel.value = String(ed.doc.artboard);
      q('#v-ab-prev').disabled = ed.doc.artboard <= 0;
      q('#v-ab-next').disabled = ed.doc.artboard >= abs.length - 1;
    },
  };
  let pending = new Set(), raf = 0;
  function refresh(...parts) {
    if (!ed.doc) return;
    for (const p of parts) {
      if (p === 'all') Object.keys(renderers).forEach(k => pending.add(k));
      else pending.add(p);
    }
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const list = [...pending];
      pending = new Set();
      for (const k of list) {
        // 正在輸入的面板不重繪，避免打斷輸入
        const host = {control: '#v-control', props: '#v-props', anim: '#v-anim', pages: '#v-pages', package: '#v-package', doc: '#v-doc', library: '#v-library', swatches: '#v-swatches'}[k];
        if (host && root.querySelector(host)?.contains(document.activeElement) && isField(document.activeElement) && document.activeElement.type !== 'color') continue;
        // 隱藏中的面板不重繪；顯示時由 renderDock 補畫
        if (['props', 'anim', 'layers', 'pages', 'package', 'swatches', 'suggest', 'library', 'samples', 'preflight', 'doc', 'export'].includes(k) && !panelVisible(ed, k)) continue;
        try { renderers[k]?.(); } catch (err) { console.error(err); }
      }
    });
  }
  ed.refresh = refresh;

  // ---- 物件操作 ----
  ed.setRole = (o, role) => {
    o.paletteRole = role;
    const c = ed.roleColor(role);
    if (!c) return;
    if (o.type === 'line' || (!o.fill && o.stroke)) o.set({stroke: c});
    else o.set({fill: c});
  };
  // 角色依明度與彩度分配（最亮＝背景、最暗＝文字、最鮮豔＝主色），換任何色票都維持層次
  ed.roleColor = (role, colors = ed.currentColors()) => assignRoles(colors)[role] || null;

  ed.setLocked = (o, locked) => {
    o.lockedByUser = locked;
    o.set({selectable: !locked, evented: !locked});
  };
  ed.deleteSelection = () => {
    const objs = ed.selection();
    if (!objs.length) return;
    canvas.discardActiveObject();
    objs.forEach(o => canvas.remove(o));
    canvas.requestRenderAll();
    ed.remember();
    refresh('layers', 'props', 'control', 'suggest', 'anim');
  };
  ed.arrange = where => {
    const objs = ed.selection();
    if (!objs.length) return;
    const ordered = [...objs].sort((a, b) => canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b));
    if (where === 'front') ordered.forEach(o => canvas.bringToFront(o));
    if (where === 'back') [...ordered].reverse().forEach(o => canvas.sendToBack(o));
    if (where === 'forward') [...ordered].reverse().forEach(o => canvas.bringForward(o));
    if (where === 'backward') ordered.forEach(o => canvas.sendBackwards(o));
    canvas.requestRenderAll();
    ed.remember();
    refresh('layers');
  };
  ed.selectAll = () => {
    const objs = ed.objects().filter(o => o.visible !== false && o.selectable !== false);
    canvas.discardActiveObject();
    if (objs.length) canvas.setActiveObject(objs.length > 1 ? new fabric.ActiveSelection(objs, {canvas}) : objs[0]);
    canvas.requestRenderAll();
    refresh('layers', 'props', 'control');
  };
  /** 文字下方的背景色：找重疊且在下層、有純色填色的物件，沒有則為工作區域白色。 */
  ed.backgroundBehind = o => {
    const objs = canvas.getObjects(), idx = objs.indexOf(o), b = o.getBoundingRect(true, true);
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    // 由上往下疊：半透明的色塊要和下面的顏色混合，才是眼睛看到的底色
    const layers = [];
    for (let i = idx - 1; i >= 0; i--) {
      const u = objs[i];
      if (u.guide || u.visible === false || isTextObj(u)) continue;
      const r = u.getBoundingRect(true, true);
      if (cx >= r.left && cx <= r.left + r.width && cy >= r.top && cy <= r.top + r.height && hexOf(u.fill)) {
        const a = Math.max(0, Math.min(1, u.opacity ?? 1));
        layers.push([hexOf(u.fill), a]);
        if (a >= 0.99) break;
      }
    }
    const ch = (h, k) => parseInt(h.slice(1 + k * 2, 3 + k * 2), 16);
    return layers.reverse().reduce((base, [c, a]) => '#' + [0, 1, 2].map(k => Math.round(ch(base, k) * (1 - a) + ch(c, k) * a).toString(16).padStart(2, '0')).join('').toUpperCase(), '#FFFFFF');
  };
  ed.setBusy = v => { busy = !!v; };
  ed.playAnimations = objs => playAnimations(ed, objs);
  ed.stopAnimations = stopAnimations;

  // ---- 匯入圖片／SVG ----
  const centerOf = () => ({x: ed.artboard.x + ed.artboard.w / 2, y: ed.artboard.y + ed.artboard.h / 2});
  function placeObject(o, kind) {
    const c = centerOf(), ab = ed.artboard;
    const s = Math.min(1, (ab.w * 0.6) / (o.width * (o.scaleX || 1)), (ab.h * 0.6) / (o.height * (o.scaleY || 1)));
    o.scale((o.scaleX || 1) * s);
    o.set({left: c.x, top: c.y, originX: 'center', originY: 'center', customType: kind, paletteRole: 'none'});
    canvas.add(o);
    o.setCoords();
    ed.setTool('select');
    canvas.setActiveObject(o);
    ed.remember();
    refresh('layers', 'props', 'control');
  }
  /** 過大的點陣圖先縮到 2400px 以內並重新壓縮，避免 localStorage 爆量。 */
  function compressImage(dataURL) {
    return new Promise(resolve => {
      if (dataURL.length < 1.2e6) { resolve(dataURL); return; }
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 2400 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/webp', 0.86);
        resolve(out.startsWith('data:image/webp') && out.length < dataURL.length ? out : dataURL);
      };
      img.onerror = () => resolve(dataURL);
      img.src = dataURL;
    });
  }
  ed.importFile = file => {
    if (!file) return;
    const reader = new FileReader();
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
      reader.onload = e => fabric.loadSVGFromString(String(e.target.result), (objs, opts) => {
        if (!objs?.length) { toast('無法解析這個 SVG。'); return; }
        placeObject(fabric.util.groupSVGElements(objs.filter(Boolean), opts), 'svg');
        toast('SVG 已置入為群組；「物件 → 解散群組」後可個別編輯路徑。');
      });
      reader.readAsText(file);
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toast('只支援 PNG、JPG、WebP 與 SVG。'); return; }
    reader.onload = async e => {
      const url = await compressImage(String(e.target.result));
      fabric.Image.fromURL(url, img => placeObject(img, 'image'));
    };
    reader.readAsDataURL(file);
  };

  /**
   * 一鍵套用色票。scope：selection（選取物件）、page（這一頁全部物件）、doc（每一頁）。
   * 有配色角色的物件依角色上色，其他顏色依明暗自動對應到新色票。
   */
  /** 把一組顏色設成目前色票（沒有的話加進色票來源），不改變物件。 */
  ed.usePalette = (colors, name = '色票') => {
    let src = ed.paletteSources().find(s => s.colors.join() === colors.join());
    if (!src) {
      src = {id: 'kit:' + Date.now().toString(36), name, colors: [...colors]};
      ed.extraSources.unshift(src);
    }
    ed.swatchSource = src.id;
    return src;
  };
  ed.applyPalette = async (colors, name = '色票', {scope = 'page'} = {}) => {
    if (!colors?.length) return;
    ed.usePalette(colors, `素材・${name}`);
    const all = () => ed.objects().filter(o => !o.lockedByUser && o.visible !== false);
    if (scope === 'selection') applyColorSet(ed, colors, {targets: ed.selection()});
    else if (scope === 'doc' && ed.doc.pages.length > 1) {
      ed.flushPage();
      const cur = ed.doc.page;
      for (let i = 0; i < ed.doc.pages.length; i++) {
        if (i === cur) continue;
        await ed.loadPageForExport(i);
        applyColorSet(ed, colors, {record: false, targets: all()});
        ed.doc.pages[i].json = pageJSON();
        if (ed.doc.type === 'ppt') {
          const ab = ed.doc.pages[i].artboards[0];
          try { ed.doc.pages[i].thumb = renderArtboard(ed, {ab, multiplier: 200 / ab.w, format: 'jpeg', quality: 0.7}); } catch { /* 略過縮圖 */ }
        }
      }
      await ed.loadPageForExport(cur, {restore: true});
      applyColorSet(ed, colors, {targets: all()});
    } else applyColorSet(ed, colors, {targets: all()});
    if (ed.doc.type === 'ppt') updateThumb(ed);
    ed.saveSoon();
    refresh('swatches', 'suggest', 'pages', 'props', 'control', 'layers');
    toast(`已套用「${name.replace(/^(精選|收藏)・/, '')}」${scope === 'doc' ? `到全部 ${ed.doc.pages.length} ${ed.doc.type === 'ppt' ? '張投影片' : '頁'}` : scope === 'selection' ? '到選取物件' : ''}。`);
  };
  ed.dockAction = action => {
    if (action === 'play') togglePlay(ed);
    else if (action === 'fold') ed.openFold3D();
  };

  // ---- 頁面／工作區域 ----
  ed.setArtboard = (i, {frame = true} = {}) => {
    if (i < 0 || i >= ed.page.artboards.length) return;
    ed.doc.artboard = i;
    if (frame) ed.view.fit();
    canvas.requestRenderAll();
    ed.saveSoon();
    refresh('title', 'pages', 'status', 'props', 'control');
  };
  ed.switchPage = async (i, {save = true} = {}) => {
    stopAnimations();
    ed.ops.exitIsolation();
    if (i < 0 || i >= ed.doc.pages.length) return;
    if (save) {
      ed.flushPage();
      updateThumb(ed);
    }
    ed.doc.page = i;
    ed.doc.artboard = 0;
    await loadPage(ed.page.json);
    resetHistory();
    ed.view.fit();
    ed.saveSoon();
    refresh('all');
  };
  ed.loadPageForExport = async (i, {restore: back = false} = {}) => {
    ed.ops.exitIsolation();
    if (!back) { busy = true; await loadJSON(ed.doc.pages[i].json); busy = true; return; }
    ed.doc.page = i;
    await loadPage(ed.page.json);
    busy = false;
    refresh('all');
  };
  ed.addPage = async ({duplicate = false, layout = null} = {}) => {
    ed.flushPage();
    const page = newSlide(ed, duplicate);
    ed.doc.pages.splice(ed.doc.page + 1, 0, page);
    await ed.switchPage(ed.doc.page + 1, {save: false});
    if (layout && layout !== 'blank' && !duplicate) {
      applySlideLayout(ed, layout);
      ed.remember();
      refresh('layers', 'pages');
    }
  };
  ed.openAddDialog = () => openAddDialog(ed);
  ed.deletePage = () => {
    if (ed.doc.pages.length < 2) return;
    openModal('刪除投影片', `<p>確定刪除「${esc(ed.page.name)}」？這個動作無法用復原救回。</p><div class="row"><button class="danger" id="v-confirm-del">刪除</button><button data-dismiss>取消</button></div>`);
    document.querySelector('#v-confirm-del')?.addEventListener('click', () => {
      closeModal();
      ed.doc.pages.splice(ed.doc.page, 1);
      ed.switchPage(Math.max(0, ed.doc.page - 1), {save: false});
    });
  };
  ed.reorderPage = (from, to) => {
    const pages = ed.doc.pages;
    if (from === to || from < 0 || to < 0 || from >= pages.length || to >= pages.length) return;
    ed.flushPage();
    const current = pages[ed.doc.page];
    const [p] = pages.splice(from, 1);
    pages.splice(to, 0, p);
    ed.doc.page = pages.indexOf(current);
    ed.saveSoon();
    refresh('pages', 'status', 'title');
  };
  ed.movePage = d => {
    const i = ed.doc.page, j = i + d;
    if (j < 0 || j >= ed.doc.pages.length) return;
    ed.flushPage();
    const pages = ed.doc.pages;
    [pages[i], pages[j]] = [pages[j], pages[i]];
    ed.doc.page = j;
    ed.saveSoon();
    refresh('pages');
  };
  ed.addArtboard = ({w, h, name} = {}) => {
    if (ed.doc.type === 'web') { ed.web.addSection('blank'); return; }
    const abs = ed.page.artboards, cur = ed.artboard;
    const last = abs.reduce((m, a) => (a.x + a.w > m.x + m.w ? a : m), abs[0]);
    const [nb] = layoutArtboards(1, w || cur.w, h || cur.h, [name ? `${name}（${abs.length + 1}）` : `工作區域 ${abs.length + 1}`]);
    nb.x = last.x + last.w + Math.max(40, Math.round(Math.min(cur.w, cur.h) * 0.12));
    nb.y = last.y;
    abs.push(nb);
    ed.remember();
    ed.setArtboard(abs.length - 1, {frame: false});
    ed.view.fitAll();
  };
  ed.deleteArtboard = () => {
    const abs = ed.page.artboards;
    if (abs.length < 2) return;
    if (ed.doc.type === 'web') { ed.web.deleteSection(ed.doc.artboard); return; }
    abs.splice(ed.doc.artboard, 1);
    ed.doc.artboard = Math.max(0, ed.doc.artboard - 1);
    ed.remember();
    canvas.requestRenderAll();
    refresh('all');
    toast('已刪除工作區域；上面的物件保留在貼上板，可再移到其他工作區域。');
  };

  // ---- 開檔 ----
  async function openDocument(doc, {fit = true} = {}) {
    stopPlay(ed);
    ed.ops?.exitIsolation();
    if (ed.doc && !ed.doc.temp) writeStore();
    ed.doc = doc;
    ed.dock = null;
    ed.swatchSource = ed.swatchSource || ed.paletteSources()[0]?.id;
    await loadPage(ed.page.json);
    resetHistory();
    if (fit) ed.view?.fit();
    writeStore();
    refresh('all');
  }
  ed.openDocument = openDocument;
  ed.newDocument = async () => {
    const recent = store.docs.filter(d => d.id !== ed.doc?.id);
    const res = await openStartScreen(root, {canCancel: !!ed.doc && !ed.doc.temp, recent, initialType: ed.doc?.type});
    if (!root.isConnected || !res) return;
    if (res.recent) {
      const d = store.docs.find(x => x.id === res.recent);
      if (d) await openDocument(d);
      return;
    }
    await openDocument(createDocument(res.spec));
    toast(`已建立「${ed.doc.name}」。`);
  };
  ed.openProjectFile = file => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async e => {
      let doc = null;
      try { doc = readProjectFile(JSON.parse(String(e.target.result))); } catch { doc = null; }
      if (!doc) { toast('專案檔格式無效，未覆蓋目前文件。'); return; }
      await openDocument(doc);
      toast(`已開啟專案檔「${doc.name}」。`);
    };
    reader.readAsText(file);
  };

  // ---- 選單 ----
  const menuDefs = {
    file: () => [
      ['新增…', '', () => ed.newDocument()],
      ['開啟最近', '', null, store.docs.filter(d => d.id !== ed.doc.id).map(d => [`${d.name}（${typeName(d.type)}）`, '', () => openDocument(d)])],
      ['開啟專案檔…', '', () => q('#v-file-project').click()],
      ['另存專案檔（.colorverse.json）', `${MOD}S`, () => exportProject(ed)],
      '-',
      ['置入圖片／SVG…', `${MOD}Shift+P`, () => q('#v-file-image').click()],
      '-',
      ['匯出', '', null, [
        ...({
          print: [['印刷用 PDF（CMYK、出血、裁切標記）', '', () => runExport(ed, 'print-pdf')], ['PDF…', '', () => openExportDialog(ed, 'pdf')]],
          package: [['工廠生產檔 ZIP', '', () => runExport(ed, 'factory')], ['印刷稿 PDF（CMYK＋刀模）', '', () => runExport(ed, 'print-pdf')]],
          ppt: [['PowerPoint（PPTX）', '', () => exportPPTX(ed)], ['簡報 HTML（含動畫）', '', () => runExport(ed, 'slideshow')], ['PDF…', '', () => openExportDialog(ed, 'pdf')]],
          web: [['網站 ZIP（多頁 HTML）', '', () => runExport(ed, 'site')], ['單一 HTML 檔', '', () => runExport(ed, 'html')]],
        }[ed.doc.type] || []),
        ['PNG／JPG…', `${MOD}Shift+E`, () => openExportDialog(ed, 'image')],
        ...(ed.doc.type === 'web' ? [] : [['SVG…', '', () => openExportDialog(ed, 'svg')]]),
        '-',
        ['共用素材檔（.cvkit.json）', '', () => runExport(ed, 'kit')],
        ['專案檔（.colorverse.json）', '', () => exportProject(ed)],
      ]],
    ],
    edit: () => [
      ['復原', `${MOD}Z`, ed.undo, null, history.length < 2],
      ['重做', `${MOD}Shift+Z`, ed.redo, null, !future.length],
      '-',
      ['剪下', `${MOD}X`, () => ed.ops.cut(), null, !ed.selection().length],
      ['拷貝', `${MOD}C`, () => ed.ops.copy(), null, !ed.selection().length],
      ['貼上', `${MOD}V`, () => ed.ops.paste('offset'), null, !ed.objectsState.clipboard],
      ['貼至上層（原位置）', `${MOD}F`, () => ed.ops.paste('front'), null, !ed.objectsState.clipboard],
      ['貼至下層（原位置）', `${MOD}B`, () => ed.ops.paste('back'), null, !ed.objectsState.clipboard],
      ['再製', `${MOD}D`, () => ed.ops.duplicate(), null, !ed.selection().length],
      '-',
      ['全選', `${MOD}A`, ed.selectAll],
      ['刪除', 'Delete', ed.deleteSelection, null, !ed.selection().length],
    ],
    object: () => [
      ['群組', `${MOD}G`, () => ed.ops.group(), null, ed.selection().length < 2],
      ['解散群組', `${MOD}Shift+G`, () => ed.ops.ungroup(), null, !ed.selection().some(o => o.type === 'group')],
      ['鎖定選取物件', `${MOD}2`, () => ed.ops.lock(), null, !ed.selection().length],
      ['全部解除鎖定', `${MOD}Alt+2`, () => ed.ops.unlockAll(), null, !ed.objects().some(o => o.lockedByUser)],
      ['隱藏選取物件', `${MOD}3`, () => ed.ops.hide(), null, !ed.selection().length],
      ['全部顯示', `${MOD}Alt+3`, () => ed.ops.showAll(), null, !ed.objects().some(o => o.visible === false)],
      '-',
      ['變形', '', null, [
        ['水平鏡射', '', () => ed.ops.flip('x')],
        ['垂直鏡射', '', () => ed.ops.flip('y')],
        ['旋轉 90°', '', () => ed.ops.transform({angle: ((canvas.getActiveObject()?.angle || 0) + 90) % 360})],
      ], !ed.selection().length],
      ['剪裁遮色片', '', null, [
        ['製作', `${MOD}7`, () => ed.ops.makeClip()],
        ['釋放', `${MOD}Alt+7`, () => ed.ops.releaseClip()],
      ]],
      ['路徑管理員', '', null, [
        ['聯集', '', () => ed.ops.pathfinder('unite')],
        ['減去上層', '', () => ed.ops.pathfinder('minusFront')],
        ['交集', '', () => ed.ops.pathfinder('intersect')],
        ['差集（排除重疊）', '', () => ed.ops.pathfinder('exclude')],
        ['分割', '', () => ed.ops.pathfinder('divide')],
      ]],
      '-',
      ['移至最前', `${MOD}Shift+]`, () => ed.arrange('front'), null, !ed.selection().length],
      ['前移', `${MOD}]`, () => ed.arrange('forward'), null, !ed.selection().length],
      ['後移', `${MOD}[`, () => ed.arrange('backward'), null, !ed.selection().length],
      ['移至最後', `${MOD}Shift+[`, () => ed.arrange('back'), null, !ed.selection().length],
      ...(ed.pkg.isPackage() ? [['貼齊到所在的面', '', () => ed.pkg.snapToFace(), null, !ed.selection().length], ['3D 摺疊預覽', '', () => ed.openFold3D?.(), null, !ed.pkg.dieline()?.fold3d]] : []),
      '-',
      [{web: '新增區塊…', ppt: '新增投影片…'}[ed.doc.type] || '新增工作區域…', '', () => ed.openAddDialog(), null, ed.doc.type === 'package'],
      ...(ed.doc.type === 'web' ? [['新增分頁', '', () => ed.web.addWebPage()]] : []),
      ...(ed.doc.type === 'web' || ed.doc.type === 'ppt' ? [['插入按鈕', '', () => insertButton()]] : []),
    ],
    type: () => {
      const texts = ed.selection().filter(isTextObj), none = !texts.length;
      const fontItem = f => [f.label, '', async () => {
        texts.forEach(t => { t.set({fontFamily: f.css}); t.initDimensions(); });
        ed.textDefaults.fontFamily = f.css;
        canvas.requestRenderAll(); ed.remember(); refresh('props');
        if (!(await ensureFont(f.css)) && f.google) toast(`「${f.label}」載入失敗（可能離線），暫時以系統字體顯示。`);
        refreshTextMetrics(ed, f.css);
      }];
      const align = k => () => { texts.forEach(t => t.set({textAlign: k})); canvas.requestRenderAll(); ed.remember(); refresh('props'); };
      return [
        ['文字工具', 'T', () => ed.setTool('text')],
        ['字體', '', null, FONTS.map(fontItem), none],
        ['字級放大', `${MOD}Shift+>`, () => nudgeSize(ed, texts, 1), null, none],
        ['字級縮小', `${MOD}Shift+<`, () => nudgeSize(ed, texts, -1), null, none],
        ['段落對齊', '', null, [
          ['靠左', `${MOD}Shift+L`, align('left')], ['置中', `${MOD}Shift+C`, align('center')],
          ['靠右', `${MOD}Shift+R`, align('right')], ['左右對齊', `${MOD}Shift+J`, align('justify')],
        ], none],
        '-',
        ['全部大寫', '', () => changeCase(ed, texts, 'upper'), null, none],
        ['全部小寫', '', () => changeCase(ed, texts, 'lower'), null, none],
        ['字首大寫', '', () => changeCase(ed, texts, 'title'), null, none],
        ['點文字 ↔ 區域文字', '', () => convertText(ed, texts), null, none],
        '-',
        ['建立外框（尚不支援）', '', () => openModal('建立外框', '<p>瀏覽器無法直接取得字型的字形輪廓，所以目前不能把文字轉成路徑。</p><p class="note">匯出 SVG／PDF 時文字會保留為文字（PDF 會內嵌成向量或點陣）；若印刷廠要求外框字，請在 Illustrator 開啟匯出的 SVG 後執行「建立外框」。</p>')],
      ];
    },
    view: () => [
      ['放大', `${MOD}+`, () => ed.view.zoomBy(1.25)],
      ['縮小', `${MOD}-`, () => ed.view.zoomBy(0.8)],
      ['符合視窗（目前工作區域）', `${MOD}0`, ed.view.fit],
      ['全部工作區域', `${MOD}Alt+0`, ed.view.fitAll],
      ['實際尺寸 100%', `${MOD}1`, ed.view.actualSize],
      '-',
      [`${ed.view.outline ? '✓ ' : ''}外框檢視`, `${MOD}Y`, () => { ed.view.outline = !ed.view.outline; canvas.requestRenderAll(); }],
      [`${ed.view.showRulers ? '✓ ' : ''}尺規`, `${MOD}R`, () => toggleRulers()],
      [`${ed.view.showBleed ? '✓ ' : ''}出血線`, '', () => { ed.view.showBleed = !ed.view.showBleed; canvas.requestRenderAll(); }, null, !(ed.doc.bleed > 0)],
      ...(ed.pkg.isPackage() ? [
        [`${ed.view.showDieline ? '✓ ' : ''}刀模`, '', () => { ed.view.showDieline = !ed.view.showDieline; canvas.requestRenderAll(); refresh('package', 'layers'); }],
        [`${ed.view.showFaceLabels ? '✓ ' : ''}面名稱`, '', () => { ed.view.showFaceLabels = !ed.view.showFaceLabels; canvas.requestRenderAll(); refresh('package'); }],
      ] : []),
      [`${ed.view.showFolds ? '✓ ' : ''}摺線`, '', () => { ed.view.showFolds = !ed.view.showFolds; canvas.requestRenderAll(); }, null, !ed.doc.folds.length],
      [`${ed.view.smartGuides ? '✓ ' : ''}智慧型參考線`, `${MOD}U`, () => { ed.view.smartGuides = !ed.view.smartGuides; }],
      [`${ed.view.showGuides ? '✓ ' : ''}參考線`, `${MOD};`, () => { ed.view.showGuides = !ed.view.showGuides; canvas.requestRenderAll(); }],
      [`${ed.view.lockGuides ? '✓ ' : ''}鎖定參考線`, '', () => { ed.view.lockGuides = !ed.view.lockGuides; canvas.requestRenderAll(); }],
      ['清除參考線', '', () => ed.ops.clearGuides(), null, !(ed.page.guides || []).length],
      [`${ed.view.showGridLines ? '✓ ' : ''}格點`, `${MOD}'`, () => { ed.view.showGridLines = !ed.view.showGridLines; canvas.requestRenderAll(); }],
      [`${ed.view.snapGrid ? '✓ ' : ''}靠齊格點`, `${MOD}Shift+'`, () => { ed.view.snapGrid = !ed.view.snapGrid; }],
      ...(ed.doc.type === 'web' ? [[`${ed.view.showGrid ? '✓ ' : ''}版面欄格`, '', () => { ed.view.showGrid = !ed.view.showGrid; canvas.requestRenderAll(); }]] : []),
    ],
    help: () => [
      ['快捷鍵一覽', '', showShortcuts],
      ...TYPE_HELP.map(h => [`${h.type === ed.doc.type ? '✓ ' : ''}${h.name}`, '', () => openModal(`${h.name}：設計功能與特色`, typeHelpHTML(h, h.type === ed.doc.type))]),
    ],
  };
  function toggleRulers() {
    ed.view.showRulers = !ed.view.showRulers;
    q('.v-rulers').classList.toggle('no-rulers', !ed.view.showRulers);
  }
  function showShortcuts() {
    const rows = [
      ...TOOLS.filter(t => t.key).map(t => [t.name, t.key]),
      ['平移畫面', '按住空白鍵拖曳'], ['縮放', `${MOD}＋滾輪`], ['符合視窗', `${MOD}0`], ['100%', `${MOD}1`],
      ['復原／重做', `${MOD}Z／${MOD}Shift+Z`], ['刪除', 'Delete'], ['全選', `${MOD}A`], ['另存專案檔', `${MOD}S`],
      ['排列', `${MOD}[ ] ／ ${MOD}Shift+[ ]`], ['方向鍵移動', '1px，Shift 10px'],
      ['剪下／拷貝／貼上', `${MOD}X／C／V`], ['貼至上層／下層', `${MOD}F／${MOD}B`], ['再製', `${MOD}D（或 Alt＋拖曳）`],
      ['群組／解散', `${MOD}G／${MOD}Shift+G`], ['鎖定／全部解鎖', `${MOD}2／${MOD}Alt+2`], ['隱藏／全部顯示', `${MOD}3／${MOD}Alt+3`],
      ['剪裁遮色片製作／釋放', `${MOD}7／${MOD}Alt+7`], ['智慧型參考線', `${MOD}U`], ['參考線', `${MOD};（從尺規拖出）`], ['格點／靠齊格點', `${MOD}'／${MOD}Shift+'`],
      ['隔離編輯群組', '雙擊群組，Esc 離開'], ['外框檢視', `${MOD}Y`],
      ['字級放大／縮小', `${MOD}Shift+> ／ <`], ['文字對齊 左／中／右／左右', `${MOD}Shift+L／C／R／J`],
    ];
    openModal('快捷鍵', `<table class="detail-codes">${rows.map(([a, b]) => `<tr><th>${esc(a)}</th><td><kbd>${esc(b)}</kbd></td></tr>`).join('')}</table>`);
  }
  const pop = q('#v-menu-pop');
  let openMenu = null;
  function closeMenu() {
    pop.hidden = true;
    openMenu = null;
    qa('[data-menu]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  function showMenu(btn, items = null, sub = false) {
    const list = items || menuDefs[btn.dataset.menu]();
    const html = list.map((it, i) => {
      if (it === '-') return '<hr>';
      const [label, keys, , children, disabled] = it;
      return `<button type="button" role="menuitem" data-mi="${i}" ${disabled || (children && !children.length) ? 'disabled' : ''}><span>${esc(label)}</span>${children ? '<em>›</em>' : keys ? `<kbd>${esc(keys)}</kbd>` : ''}</button>`;
    }).join('');
    pop.innerHTML = html || '<p class="note">（沒有項目）</p>';
    pop.hidden = false;
    const r = btn.getBoundingClientRect(), host = root.getBoundingClientRect();
    pop.style.left = `${Math.max(0, Math.min(r.left - host.left + (sub ? r.width : 0), host.width - pop.offsetWidth - 4))}px`;
    pop.style.top = `${r.bottom - host.top + (sub ? -r.height : 2)}px`;
    if (!sub) {
      openMenu = btn.dataset.menu;
      qa('[data-menu]').forEach(b => b.setAttribute('aria-expanded', String(b === btn)));
    }
    pop.querySelectorAll('[data-mi]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const it = list[Number(b.dataset.mi)];
      if (it[3]) { showMenu(b, it[3], true); return; }
      closeMenu();
      it[2]?.();
    }));
    pop.querySelector('[data-mi]:not([disabled])')?.focus();
  }
  qa('[data-menu]').forEach(b => {
    listen(b, 'click', e => { e.stopPropagation(); if (openMenu === b.dataset.menu) closeMenu(); else showMenu(b); });
    listen(b, 'mouseenter', () => { if (openMenu && openMenu !== b.dataset.menu) showMenu(b); });
  });
  listen(document, 'pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-menu]')) closeMenu(); });
  listen(pop, 'keydown', e => {
    const items = [...pop.querySelectorAll('[data-mi]:not([disabled])')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    if (e.key === 'Escape') { e.preventDefault(); const m = openMenu; closeMenu(); q(`[data-menu="${m}"]`)?.focus(); }
  });

  // ---- 檢視、工具 ----
  // 先用不存檔的暫時文件建立檢視；真正的文件由 openDocument 載入（避免空畫布覆蓋草稿）
  const first = store.docs.find(d => d.id === store.current) || null;
  ed.doc = {...createDocument({type: first?.type || 'print', template: 'a4'}), temp: true};
  ed.view = createView(ed);
  const tools = createTools(ed);
  ed.setTool = tools.setTool;
  ed.pathTools = createPathEdit(ed);
  ed.ops = createObjects(ed, PROPS);
  ed.pkg = createPackage(ed);
  ed.web = createWeb(ed);
  ed.view.showSafe = true;
  ed.PROPS = PROPS;
  function insertButton() {
    const ab = ed.artboard, w = Math.round(Math.max(140, ab.w * 0.12)), h = Math.round(w * 0.32);
    const b = makeButton(ed, {x: ab.x + (ab.w - w) / 2, y: ab.y + (ab.h - h) / 2, w, h, text: '按鈕', size: Math.round(h * 0.4), radius: h / 2});
    canvas.add(b);
    canvas.setActiveObject(b);
    ed.psecOpen = {...ed.psecOpen, link: true, button: true};
    canvas.requestRenderAll();
    ed.remember();
    refresh('layers');
    toast('已插入按鈕；在右側「連結」設定要跳到哪一頁或哪個網址。');
  }
  ed.insertButton = insertButton;
  listen(q('#v-dock-back'), 'click', () => { ed.dock = null; refresh('dock'); });
  ed.openFold3D = async () => {
    if (!ed.pkg.dieline()) return;
    ed.ops.exitIsolation();
    try {
      const mod = await import('./package-fold3d.js?v=7931bd99c2');
      mod.openFold3D(ed);
    } catch (err) {
      console.error(err);
      toast('3D 預覽載入失敗，請確認網路連線（需要從 CDN 載入 Three.js）。');
    }
  };
  cleanups.push(watchFontLoading(ed));

  // 工具列：點一下選工具；長按／右鍵／點小三角展開同組子工具
  const flyout = q('#v-flyout');
  const closeFlyout = () => { flyout.hidden = true; };
  function openFlyout(btn) {
    const g = btn.dataset.group, list = TOOLS.filter(t => t.group === g);
    if (list.length < 2) return;
    flyout.innerHTML = list.map(t => `<button type="button" role="menuitem" data-pick="${t.id}" class="${t.id === ed.tool ? 'active' : ''}"><b>${esc(t.icon)}</b><span>${esc(t.name)}</span>${t.key ? `<kbd>${esc(t.key)}</kbd>` : ''}</button>`).join('');
    const r = btn.getBoundingClientRect(), host = root.getBoundingClientRect();
    flyout.hidden = false;
    const narrow = matchMedia('(max-width: 760px)').matches;
    flyout.style.left = `${Math.min(narrow ? r.left - host.left : r.right - host.left + 4, host.width - flyout.offsetWidth - 4)}px`;
    flyout.style.top = `${narrow ? r.bottom - host.top + 4 : r.top - host.top}px`;
    flyout.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => { closeFlyout(); ed.setTool(b.dataset.pick); }));
    flyout.querySelector('.active, [data-pick]')?.focus();
  }
  qa('[data-group]').forEach(b => {
    let timer = 0, long = false;
    listen(b, 'pointerdown', e => {
      long = false;
      if (e.button !== 0) return;
      if (e.target.closest('.v-sub')) { long = true; openFlyout(b); return; }
      timer = setTimeout(() => { long = true; openFlyout(b); }, 380);
    });
    const cancel = () => clearTimeout(timer);
    listen(b, 'pointerup', cancel);
    listen(b, 'pointerleave', cancel);
    listen(b, 'click', () => { if (!long) { closeFlyout(); ed.setTool(b.dataset.tool); } });
    listen(b, 'contextmenu', e => { e.preventDefault(); openFlyout(b); });
  });
  listen(document, 'pointerdown', e => { if (!flyout.hidden && !flyout.contains(e.target) && !e.target.closest('[data-group]')) closeFlyout(); });
  listen(flyout, 'keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closeFlyout(); } });
  listen(q('#v-undo'), 'click', ed.undo);
  listen(q('#v-redo'), 'click', ed.redo);
  listen(q('#v-zoom'), 'change', e => { if (e.target.value === 'fit') ed.view.fit(); else if (e.target.value) ed.view.zoomTo(Number(e.target.value)); });
  listen(q('#v-ab'), 'change', e => ed.setArtboard(Number(e.target.value)));
  listen(q('#v-ab-prev'), 'click', () => ed.setArtboard(ed.doc.artboard - 1));
  listen(q('#v-ab-next'), 'click', () => ed.setArtboard(ed.doc.artboard + 1));
  listen(q('#v-file-image'), 'change', e => { ed.importFile(e.target.files[0]); e.target.value = ''; });
  listen(q('#v-file-project'), 'change', e => { ed.openProjectFile(e.target.files[0]); e.target.value = ''; });
  qa('[data-collapse]').forEach(b => listen(b, 'click', () => {
    const panel = q('#' + b.dataset.collapse);
    const collapsed = panel.classList.toggle('is-collapsed');
    b.textContent = collapsed ? '展開' : '收合';
    b.setAttribute('aria-expanded', String(!collapsed));
    requestAnimationFrame(() => ed.view.resize());
  }));
  // 拖放匯入
  const stage = q('.v-stage');
  listen(stage, 'dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); stage.classList.add('is-drop'); } });
  listen(stage, 'dragleave', () => stage.classList.remove('is-drop'));
  listen(stage, 'drop', e => {
    stage.classList.remove('is-drop');
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    files.forEach(f => (/\.colorverse\.json$|\.json$/i.test(f.name) ? ed.openProjectFile(f) : ed.importFile(f)));
  });
  listen(q('#v-canvas-host'), 'mouseleave', () => { ed.view.setCursor(null); refresh('status'); });

  // ---- 畫布事件 ----
  // 選取物件時，文件設定與匯出面板自動收起，改顯示物件設定（色票、素材等仍保留，方便直接套用）
  const onSelect = () => { if (ed.selection().length && ['doc', 'export'].includes(ed.dock)) ed.dock = null; refresh('dock', 'layers', 'props', 'control', 'suggest', 'anim', 'package', 'swatches', 'library'); };
  canvas.on('selection:created', onSelect);
  canvas.on('selection:updated', onSelect);
  canvas.on('selection:cleared', onSelect);
  canvas.on('object:modified', () => { ed.remember(); refresh('props', 'control', 'layers'); });
  canvas.on('object:moving', () => refresh('control'));
  canvas.on('object:scaling', () => refresh('control'));
  canvas.on('text:editing:exited', () => { ed.remember(); refresh('layers', 'props'); });
  canvas.on('text:changed', () => refresh('layers'));

  function textAlign(k) {
    const texts = ed.selection().filter(isTextObj);
    if (!texts.length) return;
    texts.forEach(t => t.set({textAlign: k}));
    canvas.requestRenderAll();
    ed.remember();
    refresh('props');
  }

  // ---- 鍵盤 ----
  const onKeyDown = e => {
    if (!root.isConnected || !ed.doc || root.querySelector('.v-start') || document.querySelector('dialog[open]')) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (isField(document.activeElement) || canvas.getActiveObject()?.isEditing) {
      if (e.key === 'Escape' && canvas.getActiveObject()?.isEditing) { canvas.getActiveObject().exitEditing(); canvas.requestRenderAll(); }
      return;
    }
    if (e.code === 'Space' && !mod) {
      e.preventDefault();
      if (!ed.spaceDown) { ed.spaceDown = true; canvas.defaultCursor = 'grab'; canvas.setCursor('grab'); canvas.selection = false; canvas.skipTargetFind = true; }
      return;
    }
    if (mod) {
      const handled = {
        z: () => (e.shiftKey ? ed.redo() : ed.undo()),
        a: ed.selectAll,
        s: () => exportProject(ed),
        e: () => { if (e.shiftKey) openExportDialog(ed, 'image'); },
        0: () => (e.altKey ? ed.view.fitAll() : ed.view.fit()),
        1: ed.view.actualSize,
        '=': () => ed.view.zoomBy(1.25), '+': () => ed.view.zoomBy(1.25), '-': () => ed.view.zoomBy(0.8),
        r: () => (e.shiftKey ? textAlign('right') : toggleRulers()),
        ']': () => ed.arrange(e.shiftKey ? 'front' : 'forward'),
        '}': () => ed.arrange('front'),
        '[': () => ed.arrange(e.shiftKey ? 'back' : 'backward'),
        '{': () => ed.arrange('back'),
        p: () => (e.shiftKey ? q('#v-file-image').click() : null),
        c: () => (e.shiftKey ? textAlign('center') : ed.ops.copy()),
        l: () => (e.shiftKey ? textAlign('left') : null),
        j: () => (e.shiftKey ? textAlign('justify') : null),
        '>': () => nudgeSize(ed, ed.selection().filter(isTextObj), 1),
        '.': () => (e.shiftKey ? nudgeSize(ed, ed.selection().filter(isTextObj), 1) : null),
        '<': () => nudgeSize(ed, ed.selection().filter(isTextObj), -1),
        ',': () => (e.shiftKey ? nudgeSize(ed, ed.selection().filter(isTextObj), -1) : null),
        y: () => { ed.view.outline = !ed.view.outline; canvas.requestRenderAll(); },
        x: () => ed.ops.cut(),
        v: () => ed.ops.paste('offset'),
        f: () => ed.ops.paste('front'),
        b: () => ed.ops.paste('back'),
        d: () => ed.ops.duplicate(),
        g: () => (e.shiftKey ? ed.ops.ungroup() : ed.ops.group()),
        2: () => (e.altKey ? ed.ops.unlockAll() : ed.ops.lock()),
        3: () => (e.altKey ? ed.ops.showAll() : ed.ops.hide()),
        7: () => (e.altKey ? ed.ops.releaseClip() : ed.ops.makeClip()),
        u: () => { ed.view.smartGuides = !ed.view.smartGuides; toast(`智慧型參考線：${ed.view.smartGuides ? '開' : '關'}`); },
        ';': () => { ed.view.showGuides = !ed.view.showGuides; canvas.requestRenderAll(); },
        "'": () => {
          if (e.shiftKey) { ed.view.snapGrid = !ed.view.snapGrid; toast(`靠齊格點：${ed.view.snapGrid ? '開' : '關'}`); }
          else { ed.view.showGridLines = !ed.view.showGridLines; canvas.requestRenderAll(); }
        },
      }[/^Digit\d$/.test(e.code) ? Number(e.code.slice(5)) : e.code === 'Quote' ? "'" : e.code === 'Semicolon' ? ';' : key];
      if (handled) { e.preventDefault(); handled(); }
      return;
    }
    if (ed.pathTools.key(e)) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (ed.selection().length) { e.preventDefault(); ed.deleteSelection(); }
      return;
    }
    if (e.key === 'Escape') {
      if (ed.ops.exitIsolation()) return;
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      if (ed.tool !== 'select') ed.setTool('select');
      return;
    }
    if (e.key.startsWith('Arrow') && ed.selection().length) {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1, t = canvas.getActiveObject();
      t.set({left: t.left + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0), top: t.top + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0)});
      t.setCoords();
      canvas.requestRenderAll();
      ed.remember();
      refresh('control', 'props');
      return;
    }
    const tool = TOOLS.find(t => !t.sep && matchToolKey(t, e));
    if (tool) { e.preventDefault(); ed.setTool(tool.id); }
  };
  const onKeyUp = e => {
    if (e.code === 'Space' && ed.spaceDown) {
      ed.spaceDown = false;
      ed.setTool(ed.tool);
    }
  };
  const onBlur = () => { if (ed.spaceDown) { ed.spaceDown = false; ed.setTool(ed.tool); } };
  listen(window, 'keydown', onKeyDown);
  listen(window, 'keyup', onKeyUp);
  listen(window, 'blur', onBlur);
  listen(window, 'beforeunload', () => { if (saveTimer) { clearTimeout(saveTimer); writeStore(); } });

  // ---- 開啟文件：有草稿直接開，沒有則顯示起始畫面 ----
  ed.view.resize();
  ed.setTool('select');
  let disposed = false;
  (async () => {
    if (first) {
      await openDocument(first);
      if (migrated) toast('已把舊版（v1）2D 草稿轉換成新格式並開啟。');
      return;
    }
    await loadPage(ed.page.json);
    resetHistory();
    ed.view.fit();
    refresh('all');
    const res = await openStartScreen(root, {canCancel: false, recent: []});
    if (!disposed && res?.spec) await openDocument(createDocument(res.spec));
  })();

  return () => {
    disposed = true;
    if (saveTimer) { clearTimeout(saveTimer); writeStore(); }
    cleanups.forEach(fn => fn());
    tools.destroy();
    ed.view.destroy();
    ed.pathTools.destroy();
    ed.ops.destroy();
    ed.pkg.destroy();
    if (raf) cancelAnimationFrame(raf);
    canvas.dispose();
  };
}
