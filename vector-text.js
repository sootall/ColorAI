// 文字：字型按需載入、字元／段落面板、段落間距、點文字與區域文字互換。

const GOOGLE_CSS = 'https://fonts.googleapis.com/css2?';

/** css：寫進 Fabric fontFamily 的字串（含退回字體）；google：Google Fonts 的 family 參數。 */
export const FONTS = [
  {id: 'noto-sans', label: 'Noto Sans TC（黑體）', css: "'Noto Sans TC', sans-serif", family: 'Noto Sans TC', google: 'Noto+Sans+TC:wght@300;400;500;700;900', weights: [300, 400, 500, 700, 900]},
  {id: 'noto-serif', label: 'Noto Serif TC（明體）', css: "'Noto Serif TC', serif", family: 'Noto Serif TC', google: 'Noto+Serif+TC:wght@300;400;500;700;900', weights: [300, 400, 500, 700, 900]},
  {id: 'wenkai', label: '霞鶩文楷 TC（手寫楷體）', css: "'LXGW WenKai TC', serif", family: 'LXGW WenKai TC', google: 'LXGW+WenKai+TC:wght@300;400;700', weights: [300, 400, 700]},
  {id: 'space', label: 'Space Grotesk', css: "'Space Grotesk', sans-serif", family: 'Space Grotesk', google: 'Space+Grotesk:wght@300;400;500;700', weights: [300, 400, 500, 700]},
  {id: 'inter', label: 'Inter', css: "'Inter', sans-serif", family: 'Inter', google: 'Inter:ital,wght@0,300;0,400;0,500;0,700;0,900;1,400;1,700', weights: [300, 400, 500, 700, 900]},
  {id: 'playfair', label: 'Playfair Display（襯線）', css: "'Playfair Display', serif", family: 'Playfair Display', google: 'Playfair+Display:ital,wght@0,400;0,500;0,700;0,900;1,400;1,700', weights: [400, 500, 700, 900]},
  {id: 'mono', label: 'Roboto Mono（等寬）', css: "'Roboto Mono', monospace", family: 'Roboto Mono', google: 'Roboto+Mono:ital,wght@0,300;0,400;0,500;0,700;1,400', weights: [300, 400, 500, 700]},
  {id: 'sys-sans', label: '系統黑體', css: "'Microsoft JhengHei', 'PingFang TC', sans-serif", family: null, google: null, weights: [400, 700]},
  {id: 'sys-serif', label: '系統明體', css: "'PMingLiU', 'Songti TC', serif", family: null, google: null, weights: [400, 700]},
];
const WEIGHT_NAMES = {300: '細', 400: '標準', 500: '中等', 700: '粗體', 900: '特粗'};

/** 物件 fontFamily 對應的字型（舊資料只寫 'Noto Sans TC' 也認得）。 */
export function fontOf(family) {
  const f = String(family || '');
  return FONTS.find(x => x.css === f) || FONTS.find(x => x.family && f.replace(/["']/g, '').split(',')[0].trim() === x.family) || null;
}

const requested = new Set();
/** 按需載入 Google Fonts；離線或逾時回傳 false（畫面會退回系統字體）。 */
export async function ensureFont(family, weight = 400, style = 'normal') {
  const font = fontOf(family);
  if (!font || !font.google) return true;
  if (!requested.has(font.id)) {
    requested.add(font.id);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${GOOGLE_CSS}family=${font.google}&display=swap`;
    link.dataset.vectorFont = font.id;
    document.head.appendChild(link);
  }
  try {
    const load = document.fonts.load(`${style} ${weight} 32px "${font.family}"`, '永A');
    const res = await Promise.race([load, new Promise(r => setTimeout(() => r('slow'), 8000))]);
    // 逾時但仍在線上：多半只是中文字型檔較大，下載完成後 watchFontLoading 會自動重排
    if (res === 'slow') return navigator.onLine !== false;
    return !!(res && res.length);
  } catch {
    return false;
  }
}

/** 字型載入後重新量測文字寬度並重繪。 */
export function refreshTextMetrics(ed, family = null) {
  const {fabric, canvas} = ed;
  const font = family ? fontOf(family) : null;
  fabric.util.clearFabricFontCache(font?.css);
  if (font?.family) fabric.util.clearFabricFontCache(font.family);
  const walk = list => list.forEach(o => {
    if (o.type === 'group') walk(o.getObjects());
    else if (['i-text', 'textbox', 'text'].includes(o.type)) { o.initDimensions(); o.setCoords(); o.dirty = true; }
  });
  walk(canvas.getObjects());
  canvas.requestRenderAll();
}

/** 載入文件中用到的全部字型。 */
export async function loadDocumentFonts(ed) {
  const used = new Map();
  const walk = list => list.forEach(o => {
    if (o.type === 'group') walk(o.getObjects());
    else if (o.fontFamily) used.set(`${o.fontFamily}|${o.fontWeight}|${o.fontStyle}`, o);
  });
  walk(ed.canvas.getObjects());
  if (!used.size) return;
  await Promise.all([...used.values()].map(o => ensureFont(o.fontFamily, o.fontWeight, o.fontStyle)));
  refreshTextMetrics(ed);
}

/**
 * 段落間距：Fabric 沒有段前／段後，這裡讓「段落最後一行」的行高加上
 * 段後＋下一段的段前（同一個文字物件內各段相同）。
 */
export function installParagraphSpacing(fabric) {
  const proto = fabric.Text.prototype;
  if (proto.__paraSpacing) return;
  proto.__paraSpacing = true;
  const base = proto.getHeightOfLine;
  proto.getHeightOfLine = function (lineIndex) {
    const h = base.call(this, lineIndex);
    const extra = (this.paraBefore || 0) + (this.paraAfter || 0);
    if (!extra || lineIndex >= this._textLines.length - 1) return h;
    const endOfParagraph = this.type === 'textbox' ? this.isEndOfWrapping(lineIndex) : true;
    return endOfParagraph ? h + extra : h;
  };
  // 段落間距與預設樣式要跟著存檔
  for (const k of ['paraBefore', 'paraAfter']) proto[k] = 0;
  installMixedWrap(fabric);
}

// 區域文字換行：中日文逐字可斷、英文以單字為單位，避頭點（，。」等）不放行首、
// 開頭括號（「（等）不留行尾。Fabric 的 splitByGrapheme 只能全部逐字斷。
const CLOSE_RE = /^[，。、．！？；：」』）】》〉〕”’…—,.!?;:)\]}%]$/u;
const OPEN_RE = /^[「『（【《〈〔“‘(\[{]$/u;
const WORD_RE = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}'’\-_@#&/+]$/u;
const SPACE_RE = /^\s$/u;
export function wrapTokens(graphemes) {
  const tokens = [];
  let tok = [], last = '', ended = false, open = false;
  const flush = () => { if (tok.length) tokens.push(tok); tok = []; ended = false; };
  for (const g of graphemes) {
    if (SPACE_RE.test(g) || CLOSE_RE.test(g)) {
      if (tok.length) tok.push(g);
      else if (tokens.length) tokens.at(-1).push(g);
      else tok.push(g);
      if (SPACE_RE.test(g)) ended = true;
      last = 'tail';
      continue;
    }
    if (OPEN_RE.test(g)) { flush(); tok = [g]; open = true; last = 'open'; continue; }
    const word = WORD_RE.test(g);
    if (open) { tok.push(g); open = false; }
    else if (word && last === 'word' && !ended && tok.length) tok.push(g);
    else { flush(); tok = [g]; }
    last = word ? 'word' : 'cjk';
  }
  flush();
  return tokens;
}
function installMixedWrap(fabric) {
  const proto = fabric.Textbox.prototype;
  const original = proto._wrapLine;
  proto._wrapLine = function (text, lineIndex, desiredWidth, reservedSpace = 0) {
    if (!this.splitByGrapheme) return original.call(this, text, lineIndex, desiredWidth, reservedSpace);
    const max = desiredWidth - reservedSpace;
    const lines = [];
    let line = [], width = 0, offset = 0, longest = 0;
    const place = (tok, w, fit) => {
      if (line.length && width + fit > max) { lines.push(line); line = []; width = 0; }
      line = line.concat(tok);
      width += w;
      longest = Math.max(longest, fit);
    };
    for (const tok of wrapTokens(fabric.util.string.graphemeSplit(text))) {
      let end = tok.length;
      while (end > 0 && SPACE_RE.test(tok[end - 1])) end--;
      const w = this._measureWord(tok, lineIndex, offset);
      const fit = end < tok.length ? this._measureWord(tok.slice(0, end), lineIndex, offset) : w;
      if (fit > max && tok.length > 1) {
        // 比欄寬還長的單字：逐字斷開
        tok.forEach((g, i) => { const gw = this._measureWord([g], lineIndex, offset + i); place([g], gw, SPACE_RE.test(g) ? 0 : gw); });
      } else {
        place(tok, w, fit);
      }
      offset += tok.length;
    }
    lines.push(line);
    const cs = this._getWidthOfCharSpacing();
    if (longest + reservedSpace > this.dynamicMinWidth) this.dynamicMinWidth = longest - cs + reservedSpace;
    return lines;
  };
}

/** 字型下載完成時重新量測（第一次載入中文字型可能要數秒）。 */
export function watchFontLoading(ed) {
  if (!document.fonts?.addEventListener) return () => {};
  let timer = 0;
  const onDone = () => { clearTimeout(timer); timer = setTimeout(() => refreshTextMetrics(ed), 60); };
  document.fonts.addEventListener('loadingdone', onDone);
  return () => { clearTimeout(timer); document.fonts.removeEventListener('loadingdone', onDone); };
}

// ---------------------------------------------------------------------------
// 字元／段落面板
// ---------------------------------------------------------------------------

const PT = 96 / 72;
const usesPt = ed => ed.doc.type === 'print' || ed.doc.type === 'package';
const sizeOut = (ed, px) => (usesPt(ed) ? Math.round(px / PT * 10) / 10 : Math.round(px * 10) / 10);
const sizeIn = (ed, v) => (usesPt(ed) ? v * PT : v);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export function textPanelHTML(ed, t) {
  const font = fontOf(t.fontFamily);
  const weights = font ? font.weights : [400, 700];
  const unit = usesPt(ed) ? 'pt' : 'px';
  const align = t.textAlign || 'left';
  const isArea = t.type === 'textbox';
  return `
    <p class="eyebrow">字元</p>
    <label>字體<select id="vt-font">${FONTS.map(f => `<option value="${f.id}" ${font?.id === f.id ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}${font ? '' : `<option selected value="">${esc(t.fontFamily)}</option>`}</select></label>
    <div class="v-grid2">
      <label>字重<select id="vt-weight">${weights.map(w => `<option value="${w}" ${Number(t.fontWeight) === w || (t.fontWeight === 'bold' && w === 700) || (t.fontWeight === 'normal' && w === 400) ? 'selected' : ''}>${w} ${WEIGHT_NAMES[w] || ''}</option>`).join('')}</select></label>
      <label class="v-num"><span>字級（${unit}）</span><input id="vt-size" type="number" min="1" step="1" value="${sizeOut(ed, t.fontSize)}"></label>
      <label class="v-num"><span>行距（倍）</span><input id="vt-lh" type="number" min="0.5" step="0.05" value="${Math.round((t.lineHeight || 1.16) * 100) / 100}"></label>
      <label class="v-num"><span>字距（1/1000 em）</span><input id="vt-cs" type="number" step="10" value="${Math.round(t.charSpacing || 0)}"></label>
    </div>
    <div class="v-iconrow" aria-label="文字樣式">
      <button type="button" data-tstyle="italic" class="${t.fontStyle === 'italic' ? 'active' : ''}" aria-pressed="${t.fontStyle === 'italic'}" title="斜體"><i>I</i></button>
      <button type="button" data-tstyle="underline" class="${t.underline ? 'active' : ''}" aria-pressed="${!!t.underline}" title="底線"><u>U</u></button>
      <button type="button" data-tstyle="linethrough" class="${t.linethrough ? 'active' : ''}" aria-pressed="${!!t.linethrough}" title="刪除線"><s>S</s></button>
      <button type="button" data-tstyle="overline" class="${t.overline ? 'active' : ''}" aria-pressed="${!!t.overline}" title="上線">O̅</button>
    </div>
    <div class="v-iconrow" aria-label="大小寫">
      <button type="button" data-tcase="upper" title="全部大寫">AA</button><button type="button" data-tcase="lower" title="全部小寫">aa</button><button type="button" data-tcase="title" title="字首大寫">Aa</button>
    </div>
    <p class="eyebrow">段落</p>
    <div class="v-iconrow" aria-label="段落對齊">
      ${[['left', '靠左', '⯇≡'], ['center', '置中', '≡'], ['right', '靠右', '≡⯈'], ['justify', '左右對齊', '☰']].map(([k, n, ic]) => `<button type="button" data-talign="${k}" class="${align === k ? 'active' : ''}" aria-pressed="${align === k}" title="${n}">${ic}</button>`).join('')}
    </div>
    <div class="v-grid2">
      <label class="v-num"><span>段前（${unit}）</span><input id="vt-pb" type="number" min="0" step="1" value="${sizeOut(ed, t.paraBefore || 0)}"></label>
      <label class="v-num"><span>段後（${unit}）</span><input id="vt-pa" type="number" min="0" step="1" value="${sizeOut(ed, t.paraAfter || 0)}"></label>
    </div>
    <button type="button" id="vt-convert" class="v-wide">${isArea ? '轉換為點文字' : '轉換為區域文字（自動換行）'}</button>`;
}

/** 綁定字元／段落面板；texts 為選取中的文字物件。 */
export function bindTextPanel(ed, el, texts) {
  const on = (id, ev, fn) => el.querySelector('#' + id)?.addEventListener(ev, fn);
  const apply = (patch, {measure = true} = {}) => {
    texts.forEach(t => { t.set(patch); if (measure) t.initDimensions(); t.setCoords(); t.dirty = true; });
    Object.assign(ed.textDefaults, patch);
    ed.canvas.requestRenderAll();
    ed.remember();
    ed.refresh('control', 'props');
  };
  on('vt-font', 'change', async e => {
    const font = FONTS.find(f => f.id === e.target.value);
    if (!font) return;
    const weight = font.weights.includes(Number(texts[0].fontWeight)) ? Number(texts[0].fontWeight) : 400;
    apply({fontFamily: font.css, fontWeight: weight});
    const ok = await ensureFont(font.css, weight, texts[0].fontStyle);
    if (!ok && font.google) ed.toast(`「${font.label}」載入失敗（可能離線），暫時以系統字體顯示。`);
    refreshTextMetrics(ed, font.css);
  });
  on('vt-weight', 'change', async e => {
    const w = Number(e.target.value);
    apply({fontWeight: w});
    await ensureFont(texts[0].fontFamily, w, texts[0].fontStyle);
    refreshTextMetrics(ed, texts[0].fontFamily);
  });
  on('vt-size', 'change', e => { const v = Number(e.target.value); if (v > 0) apply({fontSize: sizeIn(ed, v)}); });
  on('vt-lh', 'change', e => { const v = Number(e.target.value); if (v > 0) apply({lineHeight: v}); });
  on('vt-cs', 'change', e => apply({charSpacing: Number(e.target.value) || 0}));
  on('vt-pb', 'change', e => apply({paraBefore: sizeIn(ed, Math.max(0, Number(e.target.value) || 0))}));
  on('vt-pa', 'change', e => apply({paraAfter: sizeIn(ed, Math.max(0, Number(e.target.value) || 0))}));
  el.querySelectorAll('[data-tstyle]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.tstyle;
    if (k === 'italic') {
      const style = texts[0].fontStyle === 'italic' ? 'normal' : 'italic';
      apply({fontStyle: style});
      await ensureFont(texts[0].fontFamily, texts[0].fontWeight, style);
      refreshTextMetrics(ed, texts[0].fontFamily);
    } else {
      apply({[k]: !texts[0][k]}, {measure: false});
    }
  }));
  el.querySelectorAll('[data-tcase]').forEach(b => b.addEventListener('click', () => changeCase(ed, texts, b.dataset.tcase)));
  el.querySelectorAll('[data-talign]').forEach(b => b.addEventListener('click', () => apply({textAlign: b.dataset.talign})));
  on('vt-convert', 'click', () => convertText(ed, texts));
}

/** 大小寫轉換（直接改文字內容；中文不受影響）。 */
export function changeCase(ed, texts, mode) {
  texts.forEach(t => {
    const s = t.text || '';
    const next = mode === 'upper' ? s.toUpperCase() : mode === 'lower' ? s.toLowerCase()
      : s.toLowerCase().replace(/(^|[\s\-　(（「『"'])(\p{L})/gu, (m, a, c) => a + c.toUpperCase());
    // 長度不變時保留逐字樣式
    t.set({text: next});
    t.initDimensions();
    t.setCoords();
  });
  ed.canvas.requestRenderAll();
  ed.remember();
  ed.refresh('layers', 'props');
}

const TEXT_KEYS = ['left', 'top', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fill', 'stroke', 'strokeWidth', 'opacity', 'angle', 'scaleX', 'scaleY', 'skewX', 'skewY', 'flipX', 'flipY',
  'lineHeight', 'charSpacing', 'textAlign', 'underline', 'linethrough', 'overline', 'shadow', 'globalCompositeOperation', 'paletteRole', 'animation', 'name', 'paraBefore', 'paraAfter', 'styles', 'textBackgroundColor'];

/** 點文字 ↔ 區域文字。 */
export function convertText(ed, texts) {
  const {canvas, fabric} = ed;
  const created = [];
  canvas.discardActiveObject();
  texts.forEach(t => {
    const props = {};
    TEXT_KEYS.forEach(k => { if (t[k] !== undefined) props[k] = t[k]; });
    let n;
    if (t.type === 'textbox') {
      // 區域文字的自動換行轉成真正的換行
      const lines = t._textLines.map(l => l.join(''));
      n = new fabric.IText(lines.join('\n'), {...props, styles: {}, customType: 'pointtext'});
    } else {
      n = new fabric.Textbox(t.text, {...props, width: Math.max(40, t.width + 2), splitByGrapheme: true, customType: 'areatext'});
    }
    const i = canvas.getObjects().indexOf(t);
    canvas.remove(t);
    canvas.insertAt(n, i, false);
    created.push(n);
  });
  if (created.length === 1) canvas.setActiveObject(created[0]);
  else if (created.length) canvas.setActiveObject(new fabric.ActiveSelection(created, {canvas}));
  canvas.requestRenderAll();
  ed.remember();
  ed.refresh('layers', 'props', 'control');
}

/** 字級加減（Ctrl+Shift+> ／ <）。 */
export function nudgeSize(ed, texts, dir) {
  texts.forEach(t => {
    const step = t.fontSize >= 48 ? 4 : 2;
    t.set({fontSize: Math.max(1, t.fontSize + dir * step)});
    t.initDimensions();
    t.setCoords();
  });
  ed.canvas.requestRenderAll();
  ed.remember();
  ed.refresh('props', 'control');
}
