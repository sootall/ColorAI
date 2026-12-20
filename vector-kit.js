// 共用素材庫（.cvkit.json）：把做好的物件與色票存起來，匯入到其他類型的文件重複使用。
// 素材只保存物件本身與色票，插入時依目標類型清掉用不到的屬性（例如印刷品不需要動畫與連結），
// 不影響新文件的尺寸、出血或匯出設定。

import {KIT_FORMAT, kitFile, readKitFile, adaptKitObject, normalizeKitItem, uid, typeName} from './vector-core.js?v=7931bd99c2';
import {esc, boxOf} from './vector-panels.js?v=7931bd99c2';
import {download, renderArtboard} from './vector-export.js?v=7931bd99c2';

const KIT_KEY = 'colorverse-vector-kit-v1';
const MAX_BYTES = 3_500_000;

export function loadLibrary() {
  try {
    const raw = JSON.parse(localStorage.getItem(KIT_KEY) || '[]');
    return Array.isArray(raw) ? raw.map(readKitFile).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveLibrary(ed, lib) {
  const text = JSON.stringify(lib.map(k => ({...kitFile(k), id: k.id})));
  if (text.length > MAX_BYTES) { ed.toast('素材庫太大了（圖片佔空間），請先匯出備份後刪除部分素材。'); return false; }
  try {
    localStorage.setItem(KIT_KEY, text);
    return true;
  } catch {
    ed.toast('瀏覽器儲存空間不足，素材沒有存入；請匯出素材檔保存。');
    return false;
  }
}

/** 把目前選取的物件做成一個素材（座標改成相對於素材左上角）。 */
async function itemFromSelection(ed, name) {
  const objs = ed.selection();
  if (!objs.length) return null;
  const {canvas} = ed;
  const target = canvas.getActiveObject();
  const box = boxOf(target);
  canvas.discardActiveObject();
  const sorted = [...objs].sort((a, b) => canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b));
  const data = sorted.map(o => {
    const j = o.toObject(ed.PROPS);
    j.left -= box.left;
    j.top -= box.top;
    return j;
  });
  // 縮圖：暫時只顯示選取物件
  let thumb = '';
  const hidden = ed.objects().filter(o => !sorted.includes(o) && o.visible !== false);
  hidden.forEach(o => { o.visible = false; });
  try {
    const ab = {x: box.left, y: box.top, w: Math.max(1, box.width), h: Math.max(1, box.height)};
    thumb = renderArtboard(ed, {ab, multiplier: Math.min(2, 160 / Math.max(ab.w, ab.h)), transparent: true});
  } catch { /* 跨來源圖片時沒有縮圖 */ }
  hidden.forEach(o => { o.visible = true; });
  if (sorted.length === 1) canvas.setActiveObject(sorted[0]);
  else canvas.setActiveObject(new ed.fabric.ActiveSelection(sorted, {canvas}));
  canvas.requestRenderAll();
  return normalizeKitItem({id: uid('kit'), name, w: box.width, h: box.height, objects: data, thumb, source: ed.doc.type});
}

/** 插入素材：放在目前工作區域中央，太大時等比例縮到 80%。 */
async function insertItem(ed, item) {
  const {fabric, canvas} = ed;
  const ab = ed.artboard;
  const data = item.objects.map(o => adaptKitObject(o, ed.doc.type));
  const list = await new Promise(resolve => fabric.util.enlivenObjects(data, resolve));
  const s = Math.min(1, (ab.w * 0.8) / item.w, (ab.h * 0.8) / item.h);
  const ox = ab.x + (ab.w - item.w * s) / 2, oy = ab.y + (ab.h - item.h * s) / 2;
  list.forEach(o => {
    o.set({left: ox + o.left * s, top: oy + o.top * s, scaleX: (o.scaleX || 1) * s, scaleY: (o.scaleY || 1) * s});
    canvas.add(o);
    o.setCoords();
  });
  canvas.discardActiveObject();
  if (list.length === 1) canvas.setActiveObject(list[0]);
  else if (list.length) canvas.setActiveObject(new fabric.ActiveSelection(list, {canvas}));
  canvas.requestRenderAll();
  ed.remember();
  ed.refresh('layers', 'props', 'control');
  ed.toast(`已插入「${item.name}」${s < 1 ? `（縮放為 ${Math.round(s * 100)}%）` : ''}。`);
}

/** 匯出素材檔。scope：'library' 整個素材庫；'page' 目前頁面所有工作區域（每個工作區域一組素材）。 */
export async function exportKit(ed, scope = 'library') {
  let kit;
  if (scope === 'page') {
    const {canvas} = ed;
    canvas.discardActiveObject();
    const items = [];
    for (const ab of ed.page.artboards) {
      const inside = ed.exportObjects().filter(o => {
        const b = boxOf(o);
        const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        return cx >= ab.x && cx <= ab.x + ab.w && cy >= ab.y && cy <= ab.y + ab.h;
      });
      if (!inside.length) continue;
      let thumb = '';
      try { thumb = renderArtboard(ed, {ab, multiplier: 160 / Math.max(ab.w, ab.h), format: 'jpeg', quality: 0.7}); } catch { /* 無縮圖 */ }
      items.push({id: uid('kit'), name: `${ed.page.name}・${ab.name}`, w: ab.w, h: ab.h, thumb, source: ed.doc.type,
        objects: inside.map(o => { const j = o.toObject(ed.PROPS); j.left -= ab.x; j.top -= ab.y; return j; })});
    }
    kit = kitFile({name: ed.doc.name, palette: ed.currentColors(), items});
  } else {
    const lib = loadLibrary();
    kit = kitFile({name: '我的素材庫', palette: lib.flatMap(k => k.palette).slice(0, 12), items: lib.flatMap(k => k.items)});
  }
  if (!kit.items.length) { ed.toast(scope === 'page' ? '這一頁沒有物件可以匯出。' : '素材庫是空的；先選取物件按「加入素材庫」。'); return; }
  download(`${(scope === 'page' ? ed.doc.name : '素材庫').replace(/[\\/:*?"<>|]/g, '_')}.cvkit.json`, JSON.stringify(kit), 'application/json');
  ed.toast(`已匯出 ${kit.items.length} 組素材與色票；可在其他類型的文件「素材庫」匯入。`);
}

export function renderLibrary(ed) {
  const el = ed.q('#v-library');
  if (!el) return;
  const lib = loadLibrary();
  const sel = ed.selection().length;
  el.innerHTML = `
    <p class="note">把常用的標誌、標題樣式、按鈕存成素材，就能在海報、簡報、網頁、包裝之間共用，維持一致風格。</p>
    <button type="button" id="vl-add" class="primary v-wide" ${sel ? '' : 'disabled'}>＋ 把選取的物件加入素材庫</button>
    <div class="v-row"><button type="button" id="vl-import">⇪ 匯入素材檔</button><button type="button" id="vl-export" ${lib.length ? '' : 'disabled'}>⇩ 匯出素材庫</button></div>
    <button type="button" id="vl-page" class="v-wide">⇩ 把這一頁匯出成素材檔</button>
    <input type="file" id="vl-file" accept=".json,.cvkit,application/json" hidden>
    ${lib.length ? lib.map((k, ki) => `
      <section class="v-kit">
        <header><b>${esc(k.name)}</b><button type="button" class="v-mini" data-kdel="${ki}" title="移除這組素材" aria-label="移除 ${esc(k.name)}">✕</button></header>
        ${k.palette.length ? `<div class="v-kit-pal">${k.palette.map(c => `<i style="background:${c}" title="${c}"></i>`).join('')}<button type="button" data-kpal="${ki}">套用此色票</button></div>` : ''}
        <ul class="v-kit-items">${k.items.map((it, ii) => `<li>
          <button type="button" data-kins="${ki}:${ii}" title="插入「${esc(it.name)}」">
            <span class="v-kit-thumb">${it.thumb ? `<img src="${it.thumb}" alt="">` : '▦'}</span>
            <small>${esc(it.name)}${it.source ? `<em>${esc(typeName(it.source))}</em>` : ''}</small>
          </button>
          <button type="button" class="v-mini" data-kidel="${ki}:${ii}" aria-label="刪除素材 ${esc(it.name)}">✕</button>
        </li>`).join('')}</ul>
      </section>`).join('') : '<p class="note">素材庫還是空的。</p>'}`;
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  on('vl-add', 'click', () => {
    ed.openModal('加入素材庫', `<form id="vl-form"><label>素材名稱<input id="vl-name" type="text" maxlength="60" value="${esc(ed.selection().length === 1 ? (ed.selection()[0].name || '素材') : '素材組')}" required></label>
      <div class="row"><button type="submit" class="primary">加入</button><button type="button" data-dismiss>取消</button></div></form>`);
    const form = document.querySelector('#vl-form');
    form?.addEventListener('submit', async e => {
      e.preventDefault();
      const name = form.querySelector('#vl-name').value.trim() || '素材';
      ed.closeModal();
      const item = await itemFromSelection(ed, name);
      if (!item) return;
      const lib2 = loadLibrary();
      let mine = lib2.find(k => k.id === 'mine');
      if (!mine) { mine = {id: 'mine', name: '我的素材', palette: [...ed.currentColors()], fonts: [], items: []}; lib2.unshift(mine); }
      mine.items.unshift(item);
      if (saveLibrary(ed, lib2)) ed.toast(`已加入「${name}」。`);
      ed.refresh('library');
    });
  });
  on('vl-import', 'click', () => el.querySelector('#vl-file').click());
  on('vl-file', 'change', e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) { ed.toast('素材檔太大（超過 3.5MB）。'); return; }
    file.text().then(text => {
      let kit = null;
      try { kit = readKitFile(JSON.parse(text)); } catch { kit = null; }
      if (!kit) { ed.toast(`這不是 COLORVERSE 素材檔（format: ${KIT_FORMAT}）。`); return; }
      const lib2 = loadLibrary();
      lib2.push({...kit, id: uid('kitf')});
      if (saveLibrary(ed, lib2)) ed.toast(`已匯入「${kit.name}」：${kit.items.length} 組素材${kit.palette.length ? `、${kit.palette.length} 色色票` : ''}。`);
      ed.refresh('library');
    });
  });
  on('vl-export', 'click', () => exportKit(ed, 'library'));
  on('vl-page', 'click', () => exportKit(ed, 'page'));
  el.querySelectorAll('[data-kins]').forEach(b => b.addEventListener('click', () => {
    const [ki, ii] = b.dataset.kins.split(':').map(Number);
    const it = lib[ki]?.items[ii];
    if (it) insertItem(ed, it);
  }));
  el.querySelectorAll('[data-kidel]').forEach(b => b.addEventListener('click', () => {
    const [ki, ii] = b.dataset.kidel.split(':').map(Number);
    lib[ki]?.items.splice(ii, 1);
    if (lib[ki] && !lib[ki].items.length && !lib[ki].palette.length) lib.splice(ki, 1);
    saveLibrary(ed, lib);
    ed.refresh('library');
  }));
  el.querySelectorAll('[data-kdel]').forEach(b => b.addEventListener('click', () => {
    const k = lib[Number(b.dataset.kdel)];
    ed.openModal('移除素材組', `<p>確定從素材庫移除「${esc(k.name)}」（${k.items.length} 組素材）？已插入文件的物件不受影響。</p><div class="row"><button class="danger" id="vl-confirm">移除</button><button data-dismiss>取消</button></div>`);
    document.querySelector('#vl-confirm')?.addEventListener('click', () => {
      ed.closeModal();
      lib.splice(Number(b.dataset.kdel), 1);
      saveLibrary(ed, lib);
      ed.refresh('library');
    });
  }));
  el.querySelectorAll('[data-kpal]').forEach(b => b.addEventListener('click', () => {
    const k = lib[Number(b.dataset.kpal)];
    ed.applyPalette(k.palette, k.name);
  }));
}
