// PPT 與網頁的動畫：動畫面板（效果、時間、觸發、順序）、整頁預覽，
// 以及投影片清單（縮圖、拖曳排序、轉場、演講者備註）。
// 時間軸與效果數值來自 vector-core.js（animationTimeline、effectFrame），畫布預覽與網頁輸出一致。

import {ANIM_EFFECTS, ANIM_TRIGGERS, TRANSITIONS, effectOf, normalizeAnimation, animationTimeline, effectFrame} from './vector-core.js?v=7931bd99c2';
import {esc, objectName} from './vector-panels.js?v=7931bd99c2';
import {renderArtboard} from './vector-export.js?v=7931bd99c2';


/** 目前頁面有動畫的物件，依順序排列。 */
export function animatedObjects(ed) {
  return ed.objects()
    .filter(o => effectOf(o.animation?.name))
    .sort((a, b) => (a.animation.order ?? 0) - (b.animation.order ?? 0));
}

function renumber(list) {
  list.forEach((o, i) => { o.animation = {...o.animation, order: i}; });
}

// ---------------------------------------------------------------------------
// 預覽：依時間軸在畫布上播放（不記錄歷史、播完還原）
// ---------------------------------------------------------------------------

let playing = null;
export function stopAnimations() {
  playing?.stop();
}

/** 播放一組物件的動畫；objs 省略時播放整頁。 */
export function playAnimations(ed, objs = animatedObjects(ed)) {
  stopAnimations();
  const items = objs.map(o => ({id: o, animation: o.animation}));
  const tl = animationTimeline(items);
  if (!tl.length) { ed.toast('這一頁還沒有設定動畫。'); return; }
  const {canvas, fabric} = ed;
  canvas.discardActiveObject();
  ed.setBusy(true);
  const saved = tl.map(({id: o}) => ({o, s: {opacity: o.opacity ?? 1, left: o.left, top: o.top, scaleX: o.scaleX, scaleY: o.scaleY, angle: o.angle || 0}, c: o.getCenterPoint()}));
  const total = Math.max(...tl.map(e => e.atEnd));
  const started = performance.now();
  let raf = 0;
  const frame = now => {
    const t = (now - started) / 1000;
    tl.forEach((e, i) => {
      const {o, s, c} = saved[i];
      const fx = effectOf(o.animation.name);
      const p = (t - e.at) / Math.max(0.05, e.atEnd - e.at);
      // 進場效果開始前保持隱藏；強調效果開始前保持原狀
      const f = p < 0 ? (fx.kind === 'entrance' ? effectFrame(fx.id, 0) : effectFrame(fx.id, 1)) : effectFrame(fx.id, p);
      o.set({opacity: s.opacity * f.opacity, scaleX: s.scaleX * f.scale, scaleY: s.scaleY * f.scale, angle: s.angle + f.angle});
      o.setPositionByOrigin(new fabric.Point(c.x + f.dx, c.y + f.dy), 'center', 'center');
    });
    canvas.requestRenderAll();
    if (t < total + 0.05) raf = requestAnimationFrame(frame);
    else finish();
  };
  function finish() {
    cancelAnimationFrame(raf);
    saved.forEach(({o, s}) => { o.set(s); o.setCoords(); });
    canvas.requestRenderAll();
    ed.setBusy(false);
    playing = null;
  }
  playing = {stop: finish};
  raf = requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// 動畫面板
// ---------------------------------------------------------------------------

export function renderAnimation(ed) {
  const el = ed.q('#v-anim');
  if (!el) return;
  const type = ed.doc.type === 'web' ? 'web' : 'ppt';
  const triggers = ANIM_TRIGGERS[type];
  const sel = ed.selection();
  const o = sel.length === 1 ? sel[0] : null;
  const a = o ? normalizeAnimation(o.animation, type) : null;
  const list = animatedObjects(ed);
  const opt = (k, v, cur) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(v)}</option>`;
  const effectSelect = cur => `<select id="va-name"><option value="none">無</option>
    <optgroup label="進場">${ANIM_EFFECTS.filter(f => f.kind === 'entrance').map(f => opt(f.id, f.name, cur)).join('')}</optgroup>
    <optgroup label="強調">${ANIM_EFFECTS.filter(f => f.kind === 'emphasis').map(f => opt(f.id, f.name, cur)).join('')}</optgroup></select>`;
  const triggerName = k => triggers.find(([id]) => id === k)?.[1] || '';
  el.innerHTML = `
    ${o ? `
      <label>效果${effectSelect(a?.name || 'none')}</label>
      <div class="v-grid2">
        <label class="v-num"><span>秒數</span><input id="va-dur" type="number" min="0.1" max="20" step="0.1" value="${a?.duration ?? 0.6}"></label>
        <label class="v-num"><span>延遲</span><input id="va-delay" type="number" min="0" max="60" step="0.1" value="${a?.delay ?? 0}"></label>
      </div>
      <label>開始<select id="va-trigger">${triggers.map(([k, v]) => opt(k, v, a?.trigger || triggers[0][0])).join('')}</select></label>
      <button type="button" id="va-one" ${a ? '' : 'disabled'}>預覽這個動畫</button>`
    : `<p class="note">${sel.length > 1 ? '一次只能設定一個物件的動畫。' : '選取單一物件後可設定進場或強調動畫。'}</p>`}
    <h4 class="v-sub">順序（${list.length}）</h4>
    ${list.length ? `<ol class="v-anim-list">${list.map((x, i) => `<li draggable="true" data-ai="${i}" class="${x === o ? 'active' : ''}">
        <span class="v-grip" aria-hidden="true">⋮⋮</span>
        <button type="button" data-apick="${i}"><b>${i + 1}</b> ${esc(objectName(x))}<small>${esc(effectOf(x.animation.name).name)}・${esc(triggerName(normalizeAnimation(x.animation, type).trigger))}</small></button>
        <button type="button" class="v-mini" data-aup="${i}" ${i ? '' : 'disabled'} aria-label="往前">▲</button>
        <button type="button" class="v-mini" data-adown="${i}" ${i < list.length - 1 ? '' : 'disabled'} aria-label="往後">▼</button>
      </li>`).join('')}</ol><p class="note">拖曳或用 ▲▼ 調整播放順序。</p>` : '<p class="note">這一頁還沒有動畫。</p>'}
    <button type="button" id="va-all" class="primary v-wide" ${list.length ? '' : 'disabled'}>預覽整頁動畫</button>
    ${type === 'web' ? '<p class="note">網頁匯出時，「捲動到可見時」會等物件進入畫面才播放。</p>' : '<p class="note">「點擊時」的動畫在整頁預覽中會依序自動播放。</p>'}`;

  if (o) {
    const save = () => {
      const name = el.querySelector('#va-name').value;
      if (name === 'none') {
        o.animation = null;
      } else {
        const prev = normalizeAnimation(o.animation, type);
        o.animation = normalizeAnimation({
          name,
          duration: el.querySelector('#va-dur').value,
          delay: el.querySelector('#va-delay').value,
          trigger: el.querySelector('#va-trigger').value,
          order: prev ? prev.order : Math.max(-1, ...list.map(x => x.animation.order ?? 0)) + 1,
        }, type);
      }
      renumber(animatedObjects(ed));
      ed.remember();
      ed.refresh('anim');
    };
    el.querySelectorAll('#va-name, #va-dur, #va-delay, #va-trigger').forEach(i => i.addEventListener('change', save));
    el.querySelector('#va-one')?.addEventListener('click', () => playAnimations(ed, [o]));
  }
  const move = (from, to) => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = [...list];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    renumber(next);
    ed.remember();
    ed.refresh('anim');
  };
  el.querySelectorAll('[data-apick]').forEach(b => b.addEventListener('click', () => {
    const x = list[Number(b.dataset.apick)];
    ed.canvas.setActiveObject(x);
    ed.canvas.requestRenderAll();
  }));
  el.querySelectorAll('[data-aup]').forEach(b => b.addEventListener('click', () => move(Number(b.dataset.aup), Number(b.dataset.aup) - 1)));
  el.querySelectorAll('[data-adown]').forEach(b => b.addEventListener('click', () => move(Number(b.dataset.adown), Number(b.dataset.adown) + 1)));
  bindDragList(el.querySelector('.v-anim-list'), 'ai', move);
  el.querySelector('#va-all')?.addEventListener('click', () => playAnimations(ed));
}

/** HTML5 拖放排序：li[data-<key>]，放下時呼叫 move(from, to)。 */
export function bindDragList(listEl, key, move) {
  if (!listEl) return;
  let from = null;
  listEl.querySelectorAll(`[data-${key}]`).forEach(li => {
    li.addEventListener('dragstart', e => {
      from = Number(li.dataset[key]);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(from));
      li.classList.add('dragging');
    });
    li.addEventListener('dragend', () => { li.classList.remove('dragging'); listEl.querySelectorAll('.drop-before').forEach(x => x.classList.remove('drop-before')); });
    li.addEventListener('dragover', e => {
      e.preventDefault();
      listEl.querySelectorAll('.drop-before').forEach(x => x.classList.remove('drop-before'));
      li.classList.add('drop-before');
    });
    li.addEventListener('drop', e => {
      e.preventDefault();
      const to = Number(li.dataset[key]);
      if (from !== null) move(from, to);
      from = null;
    });
  });
}

// ---------------------------------------------------------------------------
// 投影片清單（PPT）
// ---------------------------------------------------------------------------

/** 更新目前投影片的縮圖（小張 JPEG，存在 page.thumb）。 */
export function updateThumb(ed) {
  if (ed.doc?.type !== 'ppt' || playing) return;
  const ab = ed.page.artboards[0];
  try {
    ed.page.thumb = renderArtboard(ed, {ab, multiplier: 200 / ab.w, format: 'jpeg', quality: 0.7});
  } catch { /* 有跨來源圖片時無法輸出，保留舊縮圖 */ }
}

export function renderSlides(ed) {
  const el = ed.q('#v-pages');
  const doc = ed.doc;
  const ab = ed.page.artboards[0];
  const ratio = `${ab.w} / ${ab.h}`;
  el.innerHTML = `
    <ol class="v-slide-thumbs">${doc.pages.map((p, i) => `<li draggable="true" data-si="${i}" class="${i === doc.page ? 'active' : ''}">
      <button type="button" data-slide="${i}" aria-label="第 ${i + 1} 張：${esc(p.name)}${p.transition !== 'none' ? '（有轉場）' : ''}">
        <b>${i + 1}</b>
        <span class="v-thumb" style="aspect-ratio:${ratio}">${p.thumb ? `<img src="${p.thumb}" alt="">` : ''}</span>
        <small>${esc(p.name)}${p.transition !== 'none' ? ' ✦' : ''}${p.notes ? ' ✎' : ''}</small>
      </button></li>`).join('')}</ol>
    <div class="v-row"><button type="button" id="vg-add">新增</button><button type="button" id="vg-dup">複製</button><button type="button" id="vg-del" ${doc.pages.length < 2 ? 'disabled' : ''}>刪除</button></div>
    <p class="note">拖曳縮圖可調整順序。</p>
    <label>投影片名稱<input id="vg-pname" type="text" maxlength="80" value="${esc(ed.page.name)}"></label>
    <p class="note">轉場在上方「動畫與轉場」設定（投影片名稱後的 ✦ 表示有轉場）。</p>
    <label>演講者備註<textarea id="vg-notes" rows="4" maxlength="20000" placeholder="報告時要說的重點（匯出 PPTX 會帶入備註）">${esc(ed.page.notes || '')}</textarea></label>`;
  el.querySelectorAll('[data-slide]').forEach(b => b.addEventListener('click', () => ed.switchPage(Number(b.dataset.slide))));
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  on('vg-add', 'click', () => ed.openAddDialog());
  on('vg-dup', 'click', () => ed.addPage({duplicate: true}));
  on('vg-del', 'click', () => ed.deletePage());
  on('vg-pname', 'change', e => { ed.page.name = e.target.value.trim() || ed.page.name; ed.saveSoon(); ed.refresh('pages', 'status'); });
  on('vg-notes', 'input', e => { ed.page.notes = e.target.value; ed.saveSoon(); });
  bindDragList(el.querySelector('.v-slide-thumbs'), 'si', (from, to) => ed.reorderPage(from, to));
}

/** 轉場設定（PPT「動畫與轉場」面板）：效果、秒數、預覽、套用到全部投影片。 */
export function renderTransition(ed) {
  const el = ed.q('#v-trans');
  if (!el) return;
  const p = ed.page;
  el.innerHTML = `
    <p class="note">進入「${esc(p.name)}」時播放的轉場效果。</p>
    <div class="v-trans-grid" role="radiogroup" aria-label="轉場效果">${TRANSITIONS.map(t => `<button type="button" role="radio" data-trans="${t.id}" aria-checked="${t.id === p.transition}" class="${t.id === p.transition ? 'active' : ''}"><b aria-hidden="true">${{none: '∅', fade: '◐', push: '⇠', wipe: '▤', zoom: '⤢'}[t.id]}</b><span>${esc(t.name)}</span></button>`).join('')}</div>
    <label class="v-num"><span>轉場秒數</span><input id="vtr-dur" type="number" min="0.2" max="3" step="0.1" value="${p.transitionDuration ?? 0.6}"></label>
    <div class="v-row"><button type="button" id="vtr-prev" ${p.transition === 'none' ? 'disabled' : ''}>▶ 預覽轉場</button><button type="button" id="vtr-all">套用到全部投影片</button></div>`;
  el.querySelectorAll('[data-trans]').forEach(b => b.addEventListener('click', () => {
    p.transition = b.dataset.trans;
    ed.saveSoon();
    ed.refresh('anim', 'pages');
    previewTransition(ed);
  }));
  el.querySelector('#vtr-dur').addEventListener('change', e => {
    p.transitionDuration = Math.min(3, Math.max(0.2, Number(e.target.value) || 0.6));
    ed.saveSoon();
  });
  el.querySelector('#vtr-prev').addEventListener('click', () => previewTransition(ed));
  el.querySelector('#vtr-all').addEventListener('click', () => {
    ed.doc.pages.forEach(x => { x.transition = p.transition; x.transitionDuration = p.transitionDuration ?? 0.6; });
    ed.saveSoon();
    ed.refresh('pages');
    ed.toast(`已把「${TRANSITIONS.find(t => t.id === p.transition)?.name}」套用到全部 ${ed.doc.pages.length} 張投影片。`);
  });
}

/** 在畫布外框上播放一次轉場效果（只動畫面，不改文件）。 */
export function previewTransition(ed) {
  const wrap = ed.canvas.wrapperEl;
  const kind = ed.page.transition;
  if (!wrap || kind === 'none') return;
  const frames = {
    push: [{transform: 'translateX(100%)'}, {transform: 'none'}],
    wipe: [{clipPath: 'inset(0 100% 0 0)'}, {clipPath: 'inset(0 0 0 0)'}],
    zoom: [{opacity: 0, transform: 'scale(.85)'}, {opacity: 1, transform: 'none'}],
  }[kind] || [{opacity: 0}, {opacity: 1}];
  wrap.animate(frames, {duration: (ed.page.transitionDuration || 0.6) * 1000, easing: 'ease'});
}
