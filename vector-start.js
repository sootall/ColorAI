// 2D 頁「新增文件」起始畫面：選類型 → 選模板或自訂尺寸 → 建立。

import {buildDieline, dielineSVG} from './package-core.js?v=7931bd99c2';
import {DOC_TYPES, TEMPLATES, PACKAGE_COMMON, UNIT_NAMES, packageDefaults, defaultBleed, typeName, toPx, fromPx} from './vector-core.js?v=7931bd99c2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = n => String(Math.round(n * 10) / 10);

function thumb(type, t) {
  if (type === 'package') {
    try { return dielineSVG(buildDieline(t.id, packageDefaults(t.id)), {width: 90, height: 80, pad: 4}); } catch { return ''; }
  }
  const w = toPx(t.w, t.unit), h = toPx(t.h, t.unit);
  const s = Math.min(78 / w, 62 / h);
  const bw = w * s, bh = h * s, x = (90 - bw) / 2, y = (74 - bh) / 2;
  const folds = (t.folds || []).map(f => {
    const fx = x + toPx(f, t.unit) * s;
    return `<line x1="${fx}" y1="${y}" x2="${fx}" y2="${y + bh}" stroke="#F34D93" stroke-dasharray="3 2"/>`;
  }).join('');
  const bleed = defaultBleed(type, t) > 0 ? `<rect x="${x - 2}" y="${y - 2}" width="${bw + 4}" height="${bh + 4}" fill="none" stroke="#F34D93" stroke-width=".8" stroke-dasharray="2 2"/>` : '';
  return `<svg viewBox="0 0 90 80" aria-hidden="true">${bleed}<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="#fff" stroke="#242424" stroke-width="1.4"/>${folds}</svg>`;
}

function sizeLabel(type, t) {
  if (type === 'package') return t.note || '依尺寸產生刀模';
  return `${fmt(t.w)} × ${fmt(t.h)} ${UNIT_NAMES[t.unit]}`;
}

/**
 * 顯示起始畫面。回傳 Promise：
 *  - {spec}：建立新文件
 *  - {recent: id}：開啟最近的文件
 *  - null：取消（只在 canCancel 時可能）
 */
export function openStartScreen(host, {canCancel = false, recent = [], initialType = 'print'} = {}) {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'v-start';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '新增文件');
    host.appendChild(el);
    let type = DOC_TYPES.some(t => t.id === initialType) ? initialType : 'print';
    let selected = TEMPLATES[type][0].id;

    const finish = value => {
      el.remove();
      document.removeEventListener('keydown', onKey, true);
      resolve(value);
    };
    const onKey = e => {
      if (e.key === 'Escape' && canCancel) { e.stopPropagation(); finish(null); }
    };
    document.addEventListener('keydown', onKey, true);

    const render = () => {
      const tpl = TEMPLATES[type].find(t => t.id === selected) || TEMPLATES[type][0];
      el.innerHTML = `
        <div class="v-start-box panel">
          <header class="v-start-head">
            <div><p class="eyebrow">NEW DOCUMENT</p><h2>新增文件</h2></div>
            ${canCancel ? '<button class="v-start-close" data-start-cancel aria-label="關閉起始畫面">✕ 返回目前文件</button>' : ''}
          </header>
          <div class="v-start-body">
            <nav class="v-start-types" aria-label="製作類型">
              ${DOC_TYPES.map(t => `<button data-start-type="${t.id}" class="${t.id === type ? 'active' : ''}" aria-pressed="${t.id === type}"><b>${esc(t.name)}</b><small>${esc(t.note)}</small></button>`).join('')}
              ${recent.length ? `<div class="v-start-recent"><p class="eyebrow">最近開啟</p>${recent.map(d => `<button data-start-recent="${esc(d.id)}"><b>${esc(d.name)}</b><small>${esc(typeName(d.type))} · ${new Date(d.updated).toLocaleString('zh-TW', {dateStyle: 'short', timeStyle: 'short'})}</small></button>`).join('')}</div>` : ''}
            </nav>
            <section class="v-start-main">
              <h3>${esc(typeName(type))}模板</h3>
              <div class="v-start-cards">
                ${TEMPLATES[type].map(t => `<button class="v-start-card ${t.id === tpl.id ? 'active' : ''}" data-start-tpl="${t.id}" aria-pressed="${t.id === tpl.id}">
                  ${thumb(type, t)}<b>${esc(t.name)}</b><small>${esc(sizeLabel(type, t))}</small>${t.note && type !== 'package' ? `<small class="v-start-note">${esc(t.note)}</small>` : ''}</button>`).join('')}
              </div>
              ${type === 'package' ? packageForm(tpl) : customForm(type, tpl)}
            </section>
          </div>
        </div>`;
      bind(tpl);
    };

    function customForm(t, tpl) {
      const unit = tpl.unit;
      const portrait = tpl.h >= tpl.w;
      const isPrint = t === 'print';
      return `<form class="v-start-form" data-start-form>
        <h3>尺寸</h3>
        <div class="v-start-grid">
          <label>寬<input name="w" type="number" min="1" step="any" value="${fmt(tpl.w)}" required></label>
          <label>高<input name="h" type="number" min="1" step="any" value="${fmt(tpl.h)}" required></label>
          <label>單位<select name="unit">${Object.keys(UNIT_NAMES).map(u => `<option value="${u}" ${u === unit ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
          <label>方向<select name="orientation"><option value="portrait" ${portrait ? 'selected' : ''}>直式</option><option value="landscape" ${portrait ? '' : 'selected'}>橫式</option></select></label>
          <label>出血（mm）<input name="bleed" type="number" min="0" max="20" step="0.5" value="${defaultBleed(t, tpl)}"></label>
          <label>${t === 'ppt' ? '投影片頁數' : t === 'web' ? '區塊數' : '工作區域數'}<input name="count" type="number" min="1" max="${t === 'ppt' ? 50 : 10}" step="1" value="1"></label>
          <label class="v-start-wide">文件名稱<input name="name" type="text" maxlength="80" value="${esc(tpl.name)}"></label>
        </div>
        <p class="note v-start-color">${isPrint
          ? '色彩用途：印刷。瀏覽器以 sRGB 設計與預覽，PDF／PNG 以實際 mm 尺寸及 300dpi 輸出；CMYK 轉換請交由印刷廠或專業軟體處理。'
          : t === 'ppt' ? '色彩用途：螢幕簡報（sRGB）。可匯出可編輯 PPTX，並設定進場動畫與轉場。'
            : '色彩用途：螢幕網頁（sRGB）。可匯出 HTML＋CSS，顏色會寫成 CSS 變數。'}</p>
        <div class="v-start-actions"><span class="note" data-start-size></span><button class="primary" type="submit">建立文件</button></div>
      </form>`;
    }

    function packageForm(tpl) {
      const d = packageDefaults(tpl.id);
      const field = ([k, label]) => `<label>${esc(label)}（mm）<input name="${k}" type="number" min="${k === 'thickness' || k === 'bleed' ? 0 : 1}" step="${k === 'thickness' ? 0.05 : 0.5}" value="${d[k]}" required></label>`;
      return `<form class="v-start-form" data-start-form>
        <h3>${esc(tpl.name)} 尺寸</h3>
        <div class="v-start-grid">${tpl.params.map(field).join('')}</div>
        <h3>共用參數</h3>
        <div class="v-start-grid">${PACKAGE_COMMON.map(field).join('')}
          <label class="v-start-wide">文件名稱<input name="name" type="text" maxlength="80" value="${esc(tpl.name)}"></label></div>
        <div class="v-start-preview" data-start-preview aria-label="展開圖預覽"></div>
        <p class="note v-start-color">色彩用途：印刷。刀模放在獨立鎖定的「刀模」圖層；PDF 可選是否包含刀模。</p>
        <div class="v-start-actions"><span class="note" data-start-size></span><button class="primary" type="submit">建立展開圖</button></div>
      </form>`;
    }

    function readForm(form, tpl) {
      const fd = new FormData(form);
      const num = k => Number(fd.get(k));
      if (type === 'package') {
        const params = {};
        for (const [k] of [...tpl.params, ...PACKAGE_COMMON]) params[k] = num(k);
        return {type, template: tpl.id, unit: 'mm', params, bleed: params.bleed, name: fd.get('name')};
      }
      const unit = fd.get('unit');
      const changed = Math.abs(num('w') - tpl.w) > 1e-6 || Math.abs(num('h') - tpl.h) > 1e-6 || unit !== tpl.unit;
      return {
        type,
        template: changed ? 'custom' : tpl.id,
        w: num('w'), h: num('h'), unit,
        orientation: fd.get('orientation'),
        bleed: num('bleed'),
        count: num('count'),
        name: fd.get('name') || (changed ? '自訂尺寸' : tpl.name),
      };
    }

    function bind(tpl) {
      el.querySelector('[data-start-cancel]')?.addEventListener('click', () => finish(null));
      el.querySelectorAll('[data-start-type]').forEach(b => b.addEventListener('click', () => {
        type = b.dataset.startType;
        selected = TEMPLATES[type][0].id;
        render();
        el.querySelector(`[data-start-type="${type}"]`)?.focus();
      }));
      el.querySelectorAll('[data-start-recent]').forEach(b => b.addEventListener('click', () => finish({recent: b.dataset.startRecent})));
      el.querySelectorAll('[data-start-tpl]').forEach(b => {
        b.addEventListener('click', () => {
          selected = b.dataset.startTpl;
          render();
          el.querySelector(`[data-start-tpl="${selected}"]`)?.focus();
        });
        b.addEventListener('dblclick', () => {
          const form = el.querySelector('[data-start-form]');
          if (form?.reportValidity()) finish({spec: readForm(form, TEMPLATES[type].find(t => t.id === b.dataset.startTpl))});
        });
      });
      const form = el.querySelector('[data-start-form]');
      const sizeOut = el.querySelector('[data-start-size]');
      const update = () => {
        const s = readForm(form, tpl);
        if (type === 'package') {
          const preview = el.querySelector('[data-start-preview]');
          try {
            const d = buildDieline(tpl.id, s.params);
            sizeOut.textContent = `展開尺寸 ${fmt(d.bounds.w)} × ${fmt(d.bounds.h)} mm（另加出血 ${fmt(s.params.bleed)} mm）`;
            preview.innerHTML = dielineSVG(d, {width: 320, height: 200, pad: 8});
          } catch (err) {
            sizeOut.textContent = err.message;
            preview.innerHTML = '';
          }
          return;
        }
        // 單位切換時把數值換算過去，避免 210 mm 被當成 210 px
        const unitSel = form.elements.unit;
        if (unitSel.dataset.prev && unitSel.dataset.prev !== s.unit) {
          for (const k of ['w', 'h']) {
            const v = toPx(Number(form.elements[k].value), unitSel.dataset.prev);
            form.elements[k].value = fmt(fromPx(v, s.unit) * (s.unit === 'px' ? 1 : 1));
          }
        }
        unitSel.dataset.prev = s.unit;
        const w = Number(form.elements.w.value), h = Number(form.elements.h.value);
        const [a, b] = (s.orientation === 'landscape') === (w >= h) ? [w, h] : [h, w];
        sizeOut.textContent = `${fmt(a)} × ${fmt(b)} ${s.unit}${s.bleed > 0 ? `，出血 ${s.bleed}mm` : ''}`;
      };
      form.elements.unit && (form.elements.unit.dataset.prev = form.elements.unit.value);
      form.addEventListener('input', update);
      form.addEventListener('change', update);
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (form.reportValidity()) finish({spec: readForm(form, tpl)});
      });
      update();
    }

    render();
    el.querySelector('.v-start-types .active')?.focus();
  });
}
