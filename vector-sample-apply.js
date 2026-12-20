// 「範例」面板：列出目前類型的 10 個範例模板，一鍵套用成新文件。
// 範例內容在 vector-samples.js（純資料）；這裡把計畫轉成文件、物件、動畫與連結。

import {SAMPLES, sampleThumb, resolveSampleLink} from './vector-samples.js?v=7931bd99c2';
import {createDocument, makePage, layoutArtboards, stackSections, uid, normalizeAnimation, normalizeLink, typeName} from './vector-core.js?v=7931bd99c2';
import {addElements} from './vector-layouts.js?v=7931bd99c2';
import {loadDocumentFonts} from './vector-text.js?v=7931bd99c2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const thumbs = new Map();

export function renderSamples(ed) {
  const el = ed.q('#v-samples');
  if (!el) return;
  const type = ed.doc.type;
  const list = SAMPLES[type] || [];
  if (el.dataset.type === type) return; // 內容只跟類型有關
  el.dataset.type = type;
  el.innerHTML = `<p class="v-hero-note">不知道從哪裡開始？挑一個範例，一鍵建立完整作品，再改成你的文字與圖片。${type === 'ppt' || type === 'web' ? '動畫、轉場與按鈕連結都已設定好。' : ''}套用後換色票，整份作品會一起換色。</p>
    <label class="v-check"><input type="checkbox" id="vs-mine"> 改用目前選取的色票（不用範例配色）</label>
    <div class="v-sample-list">${list.map(s => {
      if (!thumbs.has(s.id)) thumbs.set(s.id, sampleThumb(s));
      return `<button type="button" class="v-sample-card" data-sample="${esc(s.id)}" title="套用「${esc(s.name)}」">
        <span class="v-sample-thumb is-${type}">${thumbs.get(s.id)}</span>
        <span class="v-sample-meta"><b>${esc(s.icon)} ${esc(s.name)}</b><small>${esc(s.desc)}</small>
        <span class="v-pal-strip">${s.palette.map(c => `<i style="background:${c}"></i>`).join('')}</span></span>
      </button>`;
    }).join('')}</div>`;
  el.querySelectorAll('[data-sample]').forEach(b => b.addEventListener('click', () => {
    const s = list.find(x => x.id === b.dataset.sample);
    const mine = el.querySelector('#vs-mine').checked;
    confirmApply(ed, s, mine);
  }));
}

function confirmApply(ed, sample, mine) {
  ed.openModal(`套用範例：${sample.name}`, `<p>會建立一份新的${esc(typeName(sample.type))}文件「${esc(sample.name)}」，目前的文件不會被改動（可從「最近開啟」回來）。</p>
    <p class="note">${esc(sample.desc)}${mine ? '　・使用目前選取的色票' : '　・使用範例配色，之後可在「色票」一鍵換色'}</p>
    <div class="row"><button type="button" class="primary" id="vs-go">建立</button><button type="button" data-dismiss>取消</button></div>`);
  document.querySelector('#vs-go')?.addEventListener('click', async () => {
    ed.closeModal();
    await applySample(ed, sample, {mine});
  });
}

/** 把範例建成新文件。 */
export async function applySample(ed, sample, {mine = false} = {}) {
  const plan = sample.build();
  const doc = createDocument(plan.spec);
  doc.name = sample.name;
  const type = doc.type;
  if (type === 'ppt') {
    const {w, h} = doc.pages[0].artboards[0];
    doc.pages = plan.pages.map(p => {
      const page = makePage(layoutArtboards(1, w, h, [p.name]), p.name);
      page.transition = p.transition || 'none';
      page.transitionDuration = p.transitionDuration || 0.6;
      page.notes = p.notes || '';
      return page;
    });
  } else if (type === 'web') {
    const w = doc.pages[0].artboards[0].w;
    doc.pages = plan.pages.map(p => makePage(stackSections(p.sections.map(s => ({id: uid('ab'), name: s.name, x: 0, y: 0, w, h: s.h, sticky: !!s.sticky}))), p.name));
  } else if (plan.boardNames) {
    doc.pages[0].artboards.forEach((a, i) => { if (plan.boardNames[i]) a.name = plan.boardNames[i]; });
  }

  ed.toast(`正在建立「${sample.name}」…`);
  await ed.openDocument(doc);
  if (!mine) ed.usePalette(sample.palette, `範例・${sample.name}`);

  for (let i = 0; i < plan.pages.length; i++) {
    if (i > 0) await ed.switchPage(i);
    const page = ed.page;
    let order = 0;
    page.artboards.forEach((ab, j) => {
      const els = plan.pages[i].boards[j] || [];
      const objs = addElements(ed, els, ab.x, ab.y, {
        decorate: (o, e) => {
          if (e.anim) { const a = normalizeAnimation({...e.anim, order: order++}, type); if (a) o.animation = a; }
          if (e.link && e.kind !== 'button') { const l = normalizeLink(resolveSampleLink(e.link, ed.doc.pages, page)); if (l) o.link = l; }
          if (e.link && e.kind === 'button') { const l = normalizeLink(resolveSampleLink(e.link, ed.doc.pages, page)); o.link = l || undefined; }
        },
      });
      // 背景放到最底層（倒序送，保持彼此順序）
      els.map((e, k) => (e.back ? objs[k] : null)).filter(Boolean).reverse().forEach(o => ed.canvas.sendToBack(o));
    });
    ed.flushPage();
  }
  if (plan.pages.length > 1) await ed.switchPage(0);
  await loadDocumentFonts(ed);
  ed.canvas.requestRenderAll();
  ed.view.fit();
  ed.remember();
  ed.saveSoon();
  ed.refresh('all');
  const extra = type === 'ppt' ? `${plan.pages.length} 張投影片，含動畫與轉場` : type === 'web' ? `${plan.pages.length} 個分頁，含動畫與按鈕連結；按 ▶ 播放可以測試` : type === 'package' ? '按 🧊3D 看摺好的樣子' : '可在「匯出」輸出印刷用 PDF';
  ed.toast(`已建立「${sample.name}」（${extra}）。到「色票」點任一組配色就能整份換色。`);
}
