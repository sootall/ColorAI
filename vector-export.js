// 2D 編輯器的匯出：匯出對話框、向量 PDF、PNG／JPG、SVG、PPTX、網頁 ZIP、專案檔。

import {pptTimingXML, insertTiming} from './ppt-anim-core.js?v=7931bd99c2';
import {fromPx, dpiMultiplier, pxToInches, pptColor, projectFile, normalizeAnimation, animationTimeline, hexToCmyk, findTemplate, PACKAGE_PARAMS} from './vector-core.js?v=7931bd99c2';
import {ensureJsPDF, ensureSvg2pdf, ensurePptx, ensureJSZip} from './vector-libs.js?v=7931bd99c2';
import {esc, boxOf, isTextObj, leaves} from './vector-panels.js?v=7931bd99c2';
import {buildSite, buildSlideshow, textTag, ROLE_VARS} from './web-export-core.js?v=7931bd99c2';

export function download(name, data, mime) {
  const a = document.createElement('a');
  const url = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type: mime}));
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (!url.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const safeName = s => String(s || 'colorverse').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60) || 'colorverse';
const isPrintDoc = ed => ['print', 'package'].includes(ed.doc.type);
/** 文件出血（mm）。包裝的出血已經包含在工作區域裡，所以匯出時不再往外加。 */
const docBleed = ed => (ed.doc.type === 'package' ? 0 : Math.max(0, ed.doc.bleed || 0));
const solid = v => typeof v === 'string' && v !== 'transparent' && v !== '';

/** 工作區域的輸出範圍（可含出血），文件 px。 */
export function exportRect(ed, ab = ed.artboard, withBleed = false) {
  const b = withBleed ? docBleed(ed) * 96 / 25.4 : 0;
  return {left: ab.x - b, top: ab.y - b, width: ab.w + 2 * b, height: ab.h + 2 * b};
}

/** 在「匯出模式」下（不畫貼上板、參考線、選取框；刀模依 opts.dieline）執行 fn。 */
export function withExportMode(ed, opts, fn) {
  ed.stopAnimations?.();
  ed.ops?.exitIsolation();
  const c = ed.canvas;
  const active = c.getActiveObject();
  c.discardActiveObject();
  const hidden = ed.objects().filter(o => o.excludeFromExport && o.visible !== false);
  hidden.forEach(o => { o.visible = false; });
  ed.exporting = {transparent: !!opts.transparent, background: opts.background, dieline: !!opts.dieline};
  // Fabric 的裁切範圍是螢幕座標：匯出時暫時把檢視重設成 1:1，裁切範圍就等於文件座標
  const vpt = c.viewportTransform.slice();
  c.viewportTransform = [1, 0, 0, 1, 0, 0];
  c.getObjects().forEach(o => o.setCoords());
  try {
    return fn();
  } finally {
    c.viewportTransform = vpt;
    c.getObjects().forEach(o => o.setCoords());
    ed.exporting = null;
    hidden.forEach(o => { o.visible = true; });
    if (active && c.getObjects().includes(active)) c.setActiveObject(active);
    c.requestRenderAll();
  }
}

/** 輸出工作區域成 dataURL。 */
export function renderArtboard(ed, {ab = ed.artboard, dpi = 96, multiplier, bleed = false, transparent = false, dieline = false, format = 'png', quality = 0.92} = {}) {
  const r = exportRect(ed, ab, bleed);
  return withExportMode(ed, {transparent, dieline}, () => ed.canvas.toDataURL({format, quality, ...r, multiplier: multiplier ?? dpiMultiplier(dpi)}));
}

/**
 * 依範圍逐一處理工作區域：scope＝current（目前工作區域）或 all
 * （PPT 為每張投影片、其他類型為目前頁面的所有工作區域）。fn(ab, index) 可以是 async。
 */
async function eachTarget(ed, scope, fn) {
  const doc = ed.doc;
  if (scope !== 'all') { await fn(ed.artboard, doc.type === 'ppt' ? doc.page : doc.artboard); return 1; }
  if (doc.type !== 'ppt') {
    const abs = ed.page.artboards;
    for (let i = 0; i < abs.length; i++) await fn(abs[i], i);
    return abs.length;
  }
  const original = doc.page;
  ed.flushPage();
  try {
    for (let i = 0; i < doc.pages.length; i++) {
      await ed.loadPageForExport(i);
      await fn(doc.pages[i].artboards[0], i);
    }
  } finally {
    await ed.loadPageForExport(original, {restore: true});
  }
  return doc.pages.length;
}

/** 逐頁載入（任何類型），fn(page, index) 時畫布上是該頁內容；結束後回到原本的頁面。 */
async function eachPage(ed, fn) {
  const doc = ed.doc, original = doc.page;
  ed.flushPage();
  try {
    for (let i = 0; i < doc.pages.length; i++) {
      await ed.loadPageForExport(i);
      await fn(doc.pages[i], i);
    }
  } finally {
    await ed.loadPageForExport(original, {restore: true});
  }
}

// ---------------------------------------------------------------------------
// 匯出對話框
// ---------------------------------------------------------------------------

const check = (id, label, on) => `<label class="v-check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
const scopeField = ed => {
  const n = ed.doc.type === 'ppt' ? ed.doc.pages.length : ed.page.artboards.length;
  if (n < 2) return '';
  const all = ed.doc.type === 'ppt' ? `全部投影片（${n} 張）` : `全部工作區域（${n} 個）`;
  return `<label>範圍<select id="vx-scope"><option value="current">目前${ed.doc.type === 'ppt' ? '投影片' : '工作區域'}</option><option value="all" ${ed.doc.type !== 'print' ? 'selected' : ''}>${all}</option></select></label>`;
};

export function openExportDialog(ed, kind) {
  const doc = ed.doc, print = isPrintDoc(ed), pkg = doc.type === 'package', bleed = docBleed(ed);
  const bleedBox = bleed > 0 ? check('vx-bleed', `含出血（${bleed} mm）`, print) : '';
  const dieBox = pkg ? check('vx-die', '包含刀模（裁切線、摺線）', kind === 'pdf') : '';
  let body = '', title = '';
  if (kind === 'pdf') {
    title = '匯出 PDF';
    body = `${scopeField(ed)}${bleedBox}${check('vx-marks', '裁切標記', doc.type === 'print')}${dieBox}${print ? check('vx-cmyk', 'CMYK 色彩（印刷用）', true) : ''}
      <p class="note">圖形、漸層、圖片與剪裁遮色片輸出為向量；文字、陰影與混合模式的物件會轉成 300dpi 點陣（瀏覽器無法把中文字型嵌入 PDF）。</p>`;
  } else if (kind === 'image') {
    title = '匯出 PNG／JPG';
    const res = print
      ? [['72', '72 dpi'], ['150', '150 dpi'], ['300', '300 dpi']]
      : [['x1', '1x'], ['x2', '2x'], ['x3', '3x']];
    body = `${scopeField(ed)}
      <div class="v-grid2"><label>格式<select id="vx-fmt"><option value="png">PNG</option><option value="jpeg">JPG</option></select></label>
      <label>解析度<select id="vx-res">${res.map(([k, v]) => `<option value="${k}" ${k === (print ? '300' : 'x2') ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      ${check('vx-trans', '透明背景（僅 PNG）', false)}${bleedBox}${dieBox}
      <p class="note" id="vx-size"></p>`;
  } else {
    title = '匯出 SVG';
    body = `${bleedBox}${dieBox}<p class="note">輸出目前工作區域；不含參考線與畫布外的貼上板，文字保留為可編輯文字。</p>`;
  }
  ed.openModal(title, `<form id="vx-form" class="v-export">${body}<div class="row"><button type="submit" class="primary">匯出</button><button type="button" data-cancel>取消</button></div></form>`);
  const form = document.querySelector('#vx-form');
  if (!form) return;
  form.querySelector('[data-cancel]').addEventListener('click', () => ed.closeModal());
  const val = id => form.querySelector('#' + id);
  const opts = () => ({
    scope: val('vx-scope')?.value || 'current',
    bleed: !!val('vx-bleed')?.checked,
    marks: !!val('vx-marks')?.checked,
    dieline: !!val('vx-die')?.checked,
    format: val('vx-fmt')?.value || 'png',
    res: val('vx-res')?.value || 'x1',
    transparent: !!val('vx-trans')?.checked,
    cmyk: !!val('vx-cmyk')?.checked,
  });
  const sizeNote = () => {
    const out = val('vx-size');
    if (!out) return;
    const o = opts(), r = exportRect(ed, ed.artboard, o.bleed);
    const m = o.res.startsWith('x') ? Number(o.res.slice(1)) : dpiMultiplier(Number(o.res));
    out.textContent = `輸出大小（目前工作區域）：${Math.round(r.width * m)} × ${Math.round(r.height * m)} px`;
    val('vx-trans').disabled = o.format !== 'png';
  };
  form.addEventListener('change', sizeNote);
  sizeNote();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const o = opts();
    ed.closeModal();
    if (kind === 'pdf') await exportPDF(ed, o);
    else if (kind === 'image') await exportImages(ed, o);
    else exportSVG(ed, o);
  });
}

// ---------------------------------------------------------------------------
// PNG／JPG
// ---------------------------------------------------------------------------

export async function exportImages(ed, {scope = 'current', format = 'png', res = '300', bleed = false, transparent = false, dieline = false} = {}) {
  const multiplier = res.startsWith('x') ? Number(res.slice(1)) : dpiMultiplier(Number(res));
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const files = [];
  await eachTarget(ed, scope, (ab, i) => {
    const url = renderArtboard(ed, {ab, multiplier, bleed, transparent: transparent && format === 'png', dieline, format, quality: 0.92});
    files.push({name: `${safeName(ed.doc.name)}-${String(i + 1).padStart(2, '0')}.${ext}`, url});
  });
  if (files.length === 1) {
    download(`${safeName(ed.doc.name)}.${ext}`, files[0].url);
  } else {
    const Z = await ensureJSZip().catch(() => null);
    if (!Z) { ed.toast('JSZip 載入失敗，請確認網路連線。'); return; }
    const zip = new Z();
    files.forEach(f => zip.file(f.name, f.url.split(',')[1], {base64: true}));
    download(`${safeName(ed.doc.name)}-${ext}.zip`, await zip.generateAsync({type: 'blob'}));
  }
  const r = exportRect(ed, ed.artboard, bleed);
  ed.toast(`${ext.toUpperCase()} 已匯出 ${files.length} 張（${Math.round(r.width * multiplier)}×${Math.round(r.height * multiplier)} px${res.startsWith('x') ? '' : `，${res}dpi`}${bleed && docBleed(ed) ? '，含出血' : ''}${files.length > 1 ? '，打包成 ZIP' : ''}）。`);
}

// ---------------------------------------------------------------------------
// SVG 與向量 PDF
// ---------------------------------------------------------------------------

/** PDF 無法向量化的物件：文字（字型）、陰影、混合模式。 */
function needsRaster(o) {
  return [o, ...leaves([o])].some(p => isTextObj(p) || p.shadow || (p.globalCompositeOperation && p.globalCompositeOperation !== 'source-over'));
}

/**
 * 把指定物件暫時換成同位置的高解析點陣圖（在匯出模式內呼叫）。
 * 混合模式要連同下方內容一起算，所以保留下方物件、不透明背景；其他只畫物件本身、透明背景。
 * 回傳還原函式。
 */
function flattenObjects(ed, objs, dpi = 300) {
  const c = ed.canvas, f = ed.fabric, mult = dpiMultiplier(dpi);
  const swaps = [];
  const prevRender = c.renderOnAddRemove;
  c.renderOnAddRemove = false;
  for (const o of objs) {
    const all = c.getObjects(), i = all.indexOf(o);
    const blend = [o, ...leaves([o])].some(p => p.globalCompositeOperation && p.globalCompositeOperation !== 'source-over');
    const sh = o.shadow ? Math.abs(o.shadow.offsetX || 0) + Math.abs(o.shadow.offsetY || 0) + (o.shadow.blur || 0) * 1.5 : 0;
    const m = 2 + sh;
    const b = boxOf(o);
    const region = {left: b.left - m, top: b.top - m, width: b.width + 2 * m, height: b.height + 2 * m};
    const toggled = all.filter((x, j) => x !== o && x.visible !== false && (j > i || !blend));
    toggled.forEach(x => { x.visible = false; });
    const prevT = ed.exporting.transparent;
    ed.exporting.transparent = !blend;
    const el = c.toCanvasElement(mult, region);
    ed.exporting.transparent = prevT;
    toggled.forEach(x => { x.visible = true; });
    const img = new f.Image(el, {left: region.left, top: region.top, originX: 'left', originY: 'top', scaleX: 1 / mult, scaleY: 1 / mult});
    c.insertAt(img, i, false);
    o.visible = false;
    swaps.push({o, img});
  }
  return () => {
    swaps.forEach(({o, img}) => { c.remove(img); o.visible = true; });
    c.renderOnAddRemove = prevRender;
  };
}

/** 工作區域（含出血）的 SVG 字串。flatten：PDF 用，把無法向量化的物件換成點陣。 */
function artboardSVG(ed, ab, {bleed, dieline, flatten = false} = {}) {
  const r = exportRect(ed, ab, bleed);
  const mm = isPrintDoc(ed);
  let count = 0;
  const svg = withExportMode(ed, {dieline}, () => {
    const targets = flatten ? ed.exportObjects().filter(o => {
      const b = boxOf(o);
      return b.left < r.left + r.width && b.left + b.width > r.left && b.top < r.top + r.height && b.top + b.height > r.top && needsRaster(o);
    }) : [];
    count = targets.length;
    const restore = targets.length ? flattenObjects(ed, targets) : () => {};
    try {
      return ed.canvas.toSVG({
        suppressPreamble: false,
        viewBox: {x: r.left, y: r.top, width: r.width, height: r.height},
        width: mm ? `${Math.round(fromPx(r.width, 'mm') * 100) / 100}mm` : r.width,
        height: mm ? `${Math.round(fromPx(r.height, 'mm') * 100) / 100}mm` : r.height,
      });
    } finally {
      restore();
    }
  });
  // 白色紙張底＋（包裝）刀模群組
  let out = svg.replace(/(<svg[^>]*>)/, `$1\n<rect x="${r.left}" y="${r.top}" width="${r.width}" height="${r.height}" fill="#FFFFFF"/>`);
  if (dieline && ed.pkg?.isPackage()) out = out.replace(/<\/svg>\s*$/, `${ed.pkg.svgGroup()}\n</svg>`);
  return {svg: out, rasterized: count};
}

export function exportSVG(ed, {bleed = false, dieline = false} = {}) {
  const {svg} = artboardSVG(ed, ed.artboard, {bleed, dieline});
  download(`${safeName(ed.doc.name)}.svg`, svg, 'image/svg+xml');
  ed.toast(`SVG 已匯出（目前工作區域${dieline ? '，含刀模' : ''}）。`);
}

/**
 * 讓 jsPDF 的顏色改用 CMYK：svg2pdf 給 RGB 時換算成 CMYK（純灰階只用 K）。
 * 點陣化的物件（文字、陰影）與漸層仍是 RGB。
 */
export function useCmyk(pdf) {
  const toCmyk = args => {
    let hex = null;
    if (args.length === 3 && args.every(Number.isFinite)) {
      const f = args.some(v => v > 1) ? 1 : 255;
      hex = '#' + args.map(v => Math.round(Math.max(0, Math.min(255, v * f))).toString(16).padStart(2, '0')).join('');
    } else if (args.length === 1 && typeof args[0] === 'string' && /^#[\da-f]{6}$/i.test(args[0])) hex = args[0];
    const v = hex ? hexToCmyk(hex) : null;
    return v ? v.map(x => x / 100) : null;
  };
  for (const m of ['setFillColor', 'setDrawColor', 'setTextColor']) {
    const orig = pdf[m].bind(pdf);
    pdf[m] = (...args) => {
      const c = toCmyk(args);
      return c ? orig(c[0], c[1], c[2], c[3]) : orig(...args);
    };
  }
  return pdf;
}

export async function exportPDF(ed, {scope = isPrintDoc(ed) ? 'current' : 'all', bleed = isPrintDoc(ed), marks = false, dieline = false, cmyk = false, fileName = null, returnBlob = false} = {}) {
  let J;
  try { J = await ensureJsPDF(); await ensureSvg2pdf(); } catch { J = null; }
  if (!J) { ed.toast('jsPDF／svg2pdf 載入失敗，請確認網路連線。'); return; }
  ed.toast('PDF 產生中…');
  const b = bleed ? docBleed(ed) : 0;
  const pad = marks ? 10 : 0;
  let pdf = null, rasterized = 0, pages = 0;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden';
  document.body.appendChild(host);
  try {
    await eachTarget(ed, scope, async ab => {
      const out = artboardSVG(ed, ab, {bleed: b > 0, dieline, flatten: true});
      rasterized += out.rasterized;
      const trimW = fromPx(ab.w, 'mm'), trimH = fromPx(ab.h, 'mm');
      const w = trimW + 2 * (b + pad), h = trimH + 2 * (b + pad);
      const orientation = w >= h ? 'landscape' : 'portrait';
      if (!pdf) {
        pdf = new J({orientation, unit: 'mm', format: [w, h], compress: true});
        if (cmyk) useCmyk(pdf);
      } else pdf.addPage([w, h], orientation);
      host.innerHTML = out.svg.slice(out.svg.indexOf('<svg'));
      await pdf.svg(host.querySelector('svg'), {x: pad, y: pad, width: trimW + 2 * b, height: trimH + 2 * b});
      if (marks) {
        // 遮掉出血框外面（其他工作區域的內容），再畫裁切標記
        pdf.setFillColor(255, 255, 255);
        pdf.rect(0, 0, w, pad, 'F');
        pdf.rect(0, h - pad, w, pad, 'F');
        pdf.rect(0, 0, pad, h, 'F');
        pdf.rect(w - pad, 0, pad, h, 'F');
        drawCropMarks(pdf, {x: pad + b, y: pad + b, w: trimW, h: trimH, bleed: b});
      }
      pages++;
    });
    if (returnBlob) return pdf.output('blob');
    pdf.save(fileName || `${safeName(ed.doc.name)}.pdf`);
    ed.toast(`${cmyk ? 'CMYK ' : ''}向量 PDF 已匯出（${pages} 頁${b ? '，含出血' : ''}${marks ? '，含裁切標記' : ''}）${rasterized ? `；${rasterized} 個文字／陰影／混合模式物件以 300dpi 點陣輸出` : ''}。`);
  } catch (err) {
    console.error(err);
    ed.toast('PDF 匯出失敗：' + err.message);
  } finally {
    host.remove();
  }
  return null;
}

/** 四角裁切標記：在成品框外、距離出血 1mm 開始，長 6mm。 */
export function drawCropMarks(pdf, {x, y, w, h, bleed}) {
  const gap = bleed + 1, len = 6;
  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.25);
  for (const [cx, sx] of [[x, -1], [x + w, 1]]) {
    for (const [cy, sy] of [[y, -1], [y + h, 1]]) {
      pdf.line(cx + sx * gap, cy, cx + sx * (gap + len), cy);
      pdf.line(cx, cy + sy * gap, cx, cy + sy * (gap + len));
    }
  }
}

// ---------------------------------------------------------------------------
// PPTX
// ---------------------------------------------------------------------------

/** 未旋轉時的外框（中心點＋寬高），PowerPoint 以中心旋轉。 */
function unrotatedBox(o, ab) {
  const c = o.getCenterPoint();
  const w = o.width * Math.abs(o.scaleX || 1), h = o.height * Math.abs(o.scaleY || 1);
  return pxToInches({left: c.x - w / 2 - ab.x, top: c.y - h / 2 - ab.y, width: w, height: h});
}

/** PowerPoint 轉場 XML（PptxGenJS 不支援轉場，匯出後再寫進每張投影片）。 */
export function pptTransitionXML(kind, duration = 0.6) {
  const spd = duration < 0.5 ? 'fast' : duration > 1 ? 'slow' : 'med';
  const inner = {fade: '<p:fade/>', push: '<p:push dir="l"/>', wipe: '<p:wipe dir="r"/>', zoom: '<p:zoom/>'}[kind];
  return inner ? `<p:transition spd="${spd}">${inner}</p:transition>` : '';
}

let busyPptx = false;
export async function exportPPTX(ed) {
  if (busyPptx) return;
  let P;
  try { P = await ensurePptx(); } catch { P = null; }
  if (!P) { ed.toast('PptxGenJS 載入失敗，請確認網路連線。'); return; }
  busyPptx = true;
  const doc = ed.doc;
  let anims = 0, transitions = 0, images = 0, links = 0;
  // 每張投影片的動畫：物件以 objectName「cv-n」標記，輸出後從 XML 找回形狀編號
  const slideAnims = [];
  const linkOf = o => {
    const l = o.link;
    if (l?.type === 'url') { links++; return {url: l.target}; }
    if (l?.type === 'slide') {
      const n = doc.pages.findIndex(p => p.id === l.target) + 1;
      if (n > 0) { links++; return {slide: n}; }
    }
    return undefined;
  };
  try {
    const first = doc.pages[0].artboards[0];
    const ppt = new P();
    ppt.defineLayout({name: 'COLORVERSE', width: first.w / 96, height: first.h / 96});
    ppt.layout = 'COLORVERSE';
    ppt.title = doc.name;
    await eachTarget(ed, 'all', (ab, i) => {
      const page = doc.pages[i] || ed.page;
      const slide = ppt.addSlide();
      if (page.notes) slide.addNotes(page.notes);
      if (page.transition && page.transition !== 'none') transitions++;
      const animItems = [];
      slideAnims[i] = {items: animItems, w: ab.w, h: ab.h};
      let n = 0;
      for (const o of ed.exportObjects()) {
        const objectName = `cv-${++n}`;
        const animation = normalizeAnimation(o.animation, 'ppt');
        if (animation) { anims++; animItems.push({id: objectName, animation}); }
        const rotate = Math.round((((o.angle || 0) % 360) + 360) % 360);
        const box = unrotatedBox(o, ab);
        const transparency = Math.round((1 - (o.opacity ?? 1)) * 100);
        const hyperlink = linkOf(o);
        if (o.customType === 'button') {
          // 按鈕：圓角矩形＋文字，一個可點的形狀
          const items = o.getObjects(), base = items.find(x => x.type === 'rect'), label = items.find(isTextObj);
          if (base && label) {
            const sx = Math.abs(o.scaleX || 1), sy = Math.abs(o.scaleY || 1);
            const w = base.width * sx, h = base.height * sy;
            slide.addText(label.text || '', {
              ...box, rotate, shape: base.rx ? ppt.ShapeType.roundRect : ppt.ShapeType.rect,
              rectRadius: base.rx ? Math.min(0.5, (base.rx * sx) / Math.min(w, h)) : undefined,
              fill: solid(base.fill) ? {color: pptColor(base.fill), transparency} : {type: 'none'},
              line: solid(base.stroke) && base.strokeWidth ? {color: pptColor(base.stroke), width: base.strokeWidth * 0.75} : {type: 'none'},
              color: pptColor(label.fill), fontSize: Math.max(1, Math.round((label.fontSize || 18) * sy * 0.75 * 10) / 10),
              fontFace: (label.fontFamily || 'Noto Sans TC').split(',')[0].replace(/["']/g, '').trim(),
              bold: Number(label.fontWeight) >= 600 || label.fontWeight === 'bold', align: 'center', valign: 'middle', margin: 0, hyperlink, objectName,
            });
            continue;
          }
        }
        if (isTextObj(o) && solid(o.fill) && !o.flipX && !o.flipY) {
          const size = (o.fontSize || 24) * Math.abs(o.scaleY || 1);
          slide.addText(o.text || '', {
            ...box,
            rotate,
            fontSize: Math.max(1, Math.round(size * 0.75 * 10) / 10),
            fontFace: (o.fontFamily || 'Noto Sans TC').split(',')[0].replace(/["']/g, '').trim(),
            bold: o.fontWeight === 'bold' || Number(o.fontWeight) >= 600,
            italic: o.fontStyle === 'italic',
            underline: o.underline ? {style: 'sng'} : undefined,
            strike: o.linethrough ? 'sngStrike' : undefined,
            color: pptColor(o.fill),
            transparency,
            align: ['left', 'center', 'right', 'justify'].includes(o.textAlign) ? o.textAlign : 'left',
            valign: 'top',
            lineSpacingMultiple: Math.max(0.5, o.lineHeight || 1.16),
            charSpacing: o.charSpacing ? Math.round((o.charSpacing / 1000) * size * 0.75 * 10) / 10 : undefined,
            margin: 0,
            fit: 'none',
            wrap: o.type === 'textbox',
            hyperlink,
            objectName,
          });
          continue;
        }
        const native = {rect: o.rx ? 'roundRect' : 'rect', ellipse: 'ellipse', circle: 'ellipse', line: 'line'}[o.type];
        if (native && (solid(o.fill) || !o.fill || o.fill === 'transparent' || o.type === 'line') && !o.shadow) {
          const line = solid(o.stroke) && o.strokeWidth
            ? {color: pptColor(o.stroke), width: Math.max(0.25, o.strokeWidth * 0.75), transparency, dashType: o.strokeDashArray?.length ? 'dash' : 'solid'}
            : {type: 'none'};
          if (o.type === 'line') {
            // 直線：用外框表示，斜率方向用垂直翻轉
            const p = o.calcLinePoints(), b = boxOf(o);
            slide.addShape(ppt.ShapeType.line, {...pxToInches({left: b.left - ab.x, top: b.top - ab.y, width: Math.max(1, b.width), height: b.height}), line, flipV: (p.x2 - p.x1) * (p.y2 - p.y1) < 0, hyperlink, objectName});
            continue;
          }
          const fill = solid(o.fill) ? {color: pptColor(o.fill, 'F6C9DC'), transparency} : {type: 'none'};
          const w = o.width * Math.abs(o.scaleX || 1), h = o.height * Math.abs(o.scaleY || 1);
          const extra = native === 'roundRect' ? {rectRadius: Math.min(0.5, (o.rx * Math.abs(o.scaleX || 1)) / Math.min(w, h))} : {};
          slide.addShape(ppt.ShapeType[native], {...box, rotate, fill, line, flipH: !!o.flipX, flipV: !!o.flipY, ...extra, hyperlink, objectName});
          continue;
        }
        // 其他（路徑、多邊形、群組、漸層、圖片）：高解析 PNG 放在外框位置
        const b = boxOf(o);
        images++;
        slide.addImage({data: o.toDataURL({format: 'png', multiplier: 3}), ...pxToInches({left: b.left - ab.x, top: b.top - ab.y, width: b.width, height: b.height}), hyperlink, objectName});
      }
    });
    // 轉場與物件動畫：PptxGenJS 不支援，輸出後直接寫進每張投影片的 XML
    let blob = await ppt.write({outputType: 'blob'});
    let wroteTransitions = 0, wroteAnims = 0;
    if (transitions || anims) {
      const Z = await ensureJSZip().catch(() => null);
      if (Z) {
        const zip = await Z.loadAsync(blob);
        for (let i = 0; i < doc.pages.length; i++) {
          const xmlPath = `ppt/slides/slide${i + 1}.xml`;
          const file = zip.file(xmlPath);
          if (!file) continue;
          let xml = await file.async('string');
          const tx = pptTransitionXML(doc.pages[i].transition, doc.pages[i].transitionDuration);
          if (tx) {
            xml = xml.replace(/<p:transition[\s\S]*?<\/p:transition>|<p:transition[^>]*\/>/, '');
            xml = xml.includes('</p:clrMapOvr>') ? xml.replace('</p:clrMapOvr>', `</p:clrMapOvr>${tx}`) : xml.replace('</p:sld>', `${tx}</p:sld>`);
            wroteTransitions++;
          }
          const sa = slideAnims[i];
          if (sa?.items.length) {
            const spids = {};
            for (const m of xml.matchAll(/<p:cNvPr id="(\d+)" name="(cv-\d+)"/g)) spids[m[2]] = Number(m[1]);
            const entries = animationTimeline(sa.items).map(t => {
              const a = sa.items.find(x => x.id === t.id).animation;
              return {spid: spids[t.id], name: a.name, step: t.step, start: t.start, duration: t.end - t.start, dx: 80 / sa.w, dy: 80 / sa.h};
            });
            const timing = pptTimingXML(entries);
            if (timing) { xml = insertTiming(xml, timing); wroteAnims += entries.filter(e => e.spid).length; }
          }
          zip.file(xmlPath, xml);
        }
        blob = await zip.generateAsync({type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
      }
    }
    download(`${safeName(doc.name)}.pptx`, blob);
    const notes = [];
    if (wroteTransitions) notes.push(`${wroteTransitions} 個轉場已帶入`);
    if (links) notes.push(`${links} 個連結`);
    if (images) notes.push(`${images} 個路徑／群組／漸層物件以高解析圖片輸出`);
    if (wroteAnims) notes.push(`${wroteAnims} 個物件動畫已轉成 PowerPoint 動畫`);
    if (anims > wroteAnims) notes.push(`${anims - wroteAnims} 個動畫無法轉換`);
    ed.toast(`PPTX 匯出完成（${doc.pages.length} 張，文字為可編輯文字框）${notes.length ? '；' + notes.join('；') : ''}。`);
  } catch (err) {
    console.error(err);
    ed.toast('PPTX 匯出失敗：' + err.message);
  } finally {
    busyPptx = false;
  }
}

// ---------------------------------------------------------------------------
// 網頁與簡報 HTML
// ---------------------------------------------------------------------------

/**
 * 把 Fabric 物件轉成網頁項目（buildSite／buildSlideshow 的輸入）。
 * 每個項目帶 ab（所在區塊索引）；圖片在 inline 時內嵌 dataURL，否則加進 files。
 */
export function webItems(ed, artboards, objects, files = [], {inline = false} = {}) {
  const roles = Object.fromEntries(ROLE_VARS.map(k => [k, ed.roleColor(k)]));
  const color = (o, v) => {
    if (!solid(v)) return 'transparent';
    const role = o.paletteRole;
    return role && roles[role] && roles[role].toUpperCase() === String(v).toUpperCase() ? `var(--${role})` : v;
  };
  const r1 = n => Math.round(n * 10) / 10;
  const image = (data, alt) => {
    if (inline) return data;
    const name = `images/image-${files.length + 1}.png`;
    files.push({name, data});
    return name;
  };
  const items = [];
  for (const o of objects) {
    const c = o.getCenterPoint();
    const ab = artboards.findIndex(a => c.x >= a.x && c.x <= a.x + a.w && c.y >= a.y && c.y <= a.y + a.h);
    if (ab < 0) continue;
    const A = artboards[ab];
    const op = o.opacity ?? 1;
    const base = {ab, animation: normalizeAnimation(o.animation, ed.doc.type === 'ppt' ? 'ppt' : 'web'), link: o.link || null};
    const opacity = `--o:${op};opacity:${op};`;
    const w = o.width * Math.abs(o.scaleX || 1), h = o.height * Math.abs(o.scaleY || 1);
    const unrot = `left:${r1(c.x - w / 2 - A.x)}px;top:${r1(c.y - h / 2 - A.y)}px;width:${r1(w)}px;height:${r1(h)}px;${o.angle ? `rotate:${r1(o.angle)}deg;` : ''}${opacity}`;
    const b = boxOf(o);
    const bbox = `left:${r1(b.left - A.x)}px;top:${r1(b.top - A.y)}px;width:${r1(b.width)}px;height:${r1(b.height)}px;${opacity}`;
    if (o.customType === 'button') {
      const parts = o.getObjects(), bg = parts.find(x => x.type === 'rect'), label = parts.find(isTextObj);
      if (bg && label) {
        const sx = Math.abs(o.scaleX || 1), sy = Math.abs(o.scaleY || 1);
        const border = solid(bg.stroke) && bg.strokeWidth ? `border:${r1(bg.strokeWidth)}px solid ${color(bg, bg.stroke)};` : '';
        items.push({
          ...base, kind: 'button',
          style: `${unrot}background:${color(bg, bg.fill)};${border}border-radius:${r1((bg.rx || 0) * sx)}px;color:${color(label, label.fill)};font-size:${r1((label.fontSize || 18) * sy)}px;font-weight:${label.fontWeight || 700};font-family:${esc(label.fontFamily || 'sans-serif')};`,
          html: esc(label.text || ''),
        });
        continue;
      }
    }
    if (isTextObj(o) && !o.flipX && !o.flipY) {
      const size = (o.fontSize || 24) * Math.abs(o.scaleY || 1);
      const deco = [o.underline && 'underline', o.linethrough && 'line-through', o.overline && 'overline'].filter(Boolean).join(' ');
      const tag = textTag(size);
      const style = `${unrot}height:auto;color:${color(o, o.fill)};font-size:${r1(size)}px;font-weight:${o.fontWeight || 'normal'};font-style:${o.fontStyle || 'normal'};font-family:${esc(o.fontFamily || 'sans-serif')};text-align:${o.textAlign || 'left'};line-height:${o.lineHeight || 1.16};letter-spacing:${(o.charSpacing || 0) / 1000}em;white-space:${o.type === 'textbox' ? 'pre-wrap' : 'pre'};${deco ? `text-decoration:${deco};` : ''}`;
      items.push({...base, tag, style, html: esc(o.text || '')});
    } else if (['rect', 'ellipse', 'circle'].includes(o.type) && (solid(o.fill) || !o.fill) && !o.shadow) {
      const radius = o.type === 'rect' ? (o.rx ? `border-radius:${r1(o.rx * Math.abs(o.scaleX || 1))}px;` : '') : 'border-radius:50%;';
      const border = solid(o.stroke) && o.strokeWidth ? `border:${r1(o.strokeWidth)}px ${o.strokeDashArray?.length ? 'dashed' : 'solid'} ${color(o, o.stroke)};` : '';
      items.push({...base, tag: 'div', style: `${unrot}background:${color(o, o.fill)};${border}${radius}`, html: ''});
    } else if (o.type === 'image') {
      items.push({...base, tag: 'img', style: bbox, src: image(o.toDataURL({format: 'png', multiplier: 2})), alt: o.name || ''});
    } else {
      // 其他向量圖形：內嵌 SVG（Fabric 物件的 SVG 是畫布座標，用 viewBox 對齊外框）
      const attrs = `viewBox="${r1(b.left)} ${r1(b.top)} ${r1(b.width)} ${r1(b.height)}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"`;
      if (base.link) items.push({...base, tag: 'svg', innerAttrs: attrs, style: bbox, html: o.toSVG()});
      else items.push({...base, tag: 'svg', attrs, style: bbox, html: o.toSVG()});
    }
  }
  return {items, roles};
}

/** 收集所有分頁的區塊與項目。 */
async function collectSite(ed, {inline}) {
  const files = [];
  const pages = [];
  let roles = {};
  await eachPage(ed, page => {
    const artboards = page.artboards;
    const out = withExportMode(ed, {}, () => webItems(ed, artboards, ed.exportObjects(), files, {inline}));
    roles = out.roles;
    pages.push({
      id: page.id, name: page.name,
      sections: artboards.map((a, i) => ({id: a.id, name: a.name, w: a.w, h: a.h, sticky: !!a.sticky, items: out.items.filter(it => it.ab === i)})),
    });
  });
  return {pages, roles, files};
}

/** 網站：ZIP（每個分頁一個 HTML）或單一 HTML 檔（分頁以 #/p/ 切換）。 */
export async function exportSite(ed, {single = false} = {}) {
  let Z = null;
  if (!single) {
    Z = await ensureJSZip().catch(() => null);
    if (!Z) { ed.toast('JSZip 載入失敗，請確認網路連線。'); return; }
  }
  const {pages, roles, files} = await collectSite(ed, {inline: single});
  const site = buildSite({title: ed.doc.name, pages, roles, single});
  const count = pages.reduce((n, p) => n + p.sections.reduce((m, s) => m + s.items.length, 0), 0);
  if (single) {
    download(`${safeName(ed.doc.name)}.html`, site.files['index.html'], 'text/html');
  } else {
    const zip = new Z();
    Object.entries(site.files).forEach(([name, text]) => zip.file(name, text));
    zip.folder('images');
    files.forEach(f => zip.file(f.name, f.data.split(',')[1], {base64: true}));
    download(`${safeName(ed.doc.name)}-website.zip`, await zip.generateAsync({type: 'blob'}));
  }
  ed.toast(`${single ? '單一 HTML 網頁' : '網站 ZIP'} 已匯出（${pages.length} 個分頁、${count} 個物件${files.length ? `、${files.length} 張圖片` : ''}）。`);
}

/**
 * 播放用的 HTML（不存檔）：PPT 為簡報 HTML，網頁為單一 HTML 網站。
 * hash 讓播放從目前的投影片／分頁開始。
 */
export async function buildPlayHTML(ed) {
  if (ed.doc.type === 'ppt') {
    const {slides, roles} = await collectSlides(ed);
    return {html: buildSlideshow({title: ed.doc.name, slides, roles}), hash: `#${ed.doc.page + 1}`};
  }
  const {pages, roles} = await collectSite(ed, {inline: true});
  return {html: buildSite({title: ed.doc.name, pages, roles, single: true}).files['index.html'], hash: ed.doc.page ? `#/p/${ed.doc.page}` : ''};
}

async function collectSlides(ed) {
  const slides = [];
  let roles = {};
  await eachPage(ed, page => {
    const ab = page.artboards[0];
    const out = withExportMode(ed, {}, () => webItems(ed, [ab], ed.exportObjects(), [], {inline: true}));
    roles = out.roles;
    const items = out.items.map(it => {
      if (it.link?.type !== 'slide') return it;
      const n = ed.doc.pages.findIndex(p => p.id === it.link.target) + 1;
      return n > 0 ? {...it, link: {type: 'slide', target: String(n)}} : {...it, link: null};
    });
    slides.push({name: page.name, w: ab.w, h: ab.h, transition: page.transition, transitionDuration: page.transitionDuration, items});
  });
  return {slides, roles};
}

/** 簡報 HTML：保留動畫順序、點擊觸發與轉場，用瀏覽器就能播放。 */
export async function exportSlideshow(ed) {
  const {slides, roles} = await collectSlides(ed);
  const html = buildSlideshow({title: ed.doc.name, slides, roles});
  download(`${safeName(ed.doc.name)}-簡報.html`, html, 'text/html');
  ed.toast(`簡報 HTML 已匯出（${slides.length} 張，含動畫與轉場；用瀏覽器開啟後按 → 或點擊播放，F 全螢幕）。`);
}

// ---------------------------------------------------------------------------
// 包裝：工廠生產包
// ---------------------------------------------------------------------------

/** 包裝生產包 ZIP：印刷稿（CMYK＋刀模）、刀模（PDF／SVG）、打樣圖、說明。 */
export async function exportFactoryPack(ed) {
  const Z = await ensureJSZip().catch(() => null);
  if (!Z) { ed.toast('JSZip 載入失敗，請確認網路連線。'); return; }
  const d = ed.pkg?.dieline();
  if (!d) { ed.toast('這份文件沒有刀模。'); return; }
  ed.toast('正在產生生產檔…');
  const name = safeName(ed.doc.name);
  const zip = new Z();
  const art = await exportPDF(ed, {scope: 'current', bleed: false, marks: false, dieline: true, cmyk: true, returnBlob: true});
  if (!art) return;
  zip.file(`${name}-印刷稿-CMYK.pdf`, art);
  // 只有刀模的 PDF／SVG：暫時隱藏所有物件
  const objs = ed.objects().filter(o => o.visible !== false);
  objs.forEach(o => { o.visible = false; });
  let dieOnly = null;
  try {
    dieOnly = await exportPDF(ed, {scope: 'current', bleed: false, marks: false, dieline: true, cmyk: true, returnBlob: true});
    zip.file(`${name}-刀模.svg`, artboardSVG(ed, ed.artboard, {dieline: true}).svg);
  } finally {
    objs.forEach(o => { o.visible = true; });
    ed.canvas.requestRenderAll();
  }
  if (dieOnly) zip.file(`${name}-刀模.pdf`, dieOnly);
  const proof = renderArtboard(ed, {dpi: 150, dieline: true});
  zip.file(`${name}-打樣預覽.png`, proof.split(',')[1], {base64: true});
  const pkg = ed.doc.package;
  const labels = Object.fromEntries((PACKAGE_PARAMS[pkg.template] || []).map(([k, n]) => [k, n]));
  const dims = Object.entries(pkg.params).filter(([k]) => labels[k]).map(([k, v]) => `${labels[k]} ${v} mm`).join('、');
  const colors = [...new Set(ed.objects().flatMap(o => [o.fill, o.stroke]).filter(v => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v)).map(v => v.toUpperCase()))];
  zip.file('生產說明.txt', [
    `品名：${ed.doc.name}`,
    `盒型：${findTemplate('package', pkg.template)?.name || pkg.template}`,
    `成品尺寸：${dims}`,
    `展開尺寸：${Math.round(d.bounds.w * 10) / 10} × ${Math.round(d.bounds.h * 10) / 10} mm（不含出血）`,
    `出血：${pkg.params.bleed ?? 3} mm　紙張厚度：${pkg.params.thickness ?? 0.3} mm　黏貼邊：${pkg.params.glue ?? 10} mm`,
    '',
    '檔案說明：',
    `・${name}-印刷稿-CMYK.pdf　印刷用完稿，色彩為 CMYK，刀模以洋紅色（裁切）與青色虛線（摺線）標示，製版時請將刀模層設為不印刷。`,
    `・${name}-刀模.pdf／.svg　只有刀模線，供刀模廠製作刀版：洋紅色實線＝裁切線、青色虛線＝摺線。`,
    `・${name}-打樣預覽.png　150dpi 打樣預覽（含刀模），供確認版面。`,
    '',
    '使用顏色（CMYK 為換算參考值，實際請以打樣為準）：',
    ...colors.slice(0, 24).map(c => { const v = hexToCmyk(c); return `・${c}　C${v[0]} M${v[1]} Y${v[2]} K${v[3]}`; }),
    '',
    '注意：文字、陰影與混合模式物件在 PDF 中為 300dpi 點陣圖（RGB）；若需特別色或燙金，請與印刷廠確認。',
  ].join('\r\n'));
  download(`${name}-生產檔.zip`, await zip.generateAsync({type: 'blob'}));
  ed.toast('包裝生產檔已匯出：印刷稿（CMYK）、刀模 PDF／SVG、打樣圖與生產說明。');
}

export function exportProject(ed) {
  ed.flushPage();
  download(`${safeName(ed.doc.name)}.colorverse.json`, JSON.stringify(projectFile(ed.doc)), 'application/json');
  ed.toast('專案檔已下載，可用「檔案 → 開啟專案檔」還原。');
}

// ---------------------------------------------------------------------------
// 「匯出」面板：依文件類型列出適合的輸出格式
// ---------------------------------------------------------------------------

const EXPORTS = {
  print: [
    ['print-pdf', '🖨', '印刷用 PDF', 'CMYK、含出血與裁切標記，直接交給印刷廠'],
    ['pdf', '📄', '一般 PDF', '螢幕閱讀、寄送用（RGB、可選範圍）'],
    ['image', '🖼', 'PNG／JPG', '社群貼文或打樣，最高 300dpi'],
    ['svg', '✒', 'SVG', '向量圖，可在其他軟體繼續編輯'],
  ],
  package: [
    ['factory', '🏭', '工廠生產檔 ZIP', '印刷稿（CMYK＋刀模）、刀模 PDF／SVG、打樣圖、生產說明'],
    ['print-pdf', '🖨', '印刷稿 PDF', 'CMYK，含刀模線'],
    ['svg', '✂', '刀模 SVG', '含裁切線與摺線的向量檔'],
    ['image', '🖼', '展開圖 PNG', '提案與打樣'],
  ],
  ppt: [
    ['pptx', '📊', 'PowerPoint（PPTX）', '文字可編輯，含轉場、備註與連結'],
    ['slideshow', '▶', '簡報 HTML', '保留動畫與轉場，用瀏覽器播放'],
    ['pdf', '📄', 'PDF 講義', '每張投影片一頁'],
    ['image', '🖼', 'PNG／JPG', '每張投影片一張圖'],
  ],
  web: [
    ['site', '🌐', '網站 ZIP', '每個分頁一個 HTML，含 CSS、圖片與動畫，可直接上傳主機'],
    ['html', '📃', '單一 HTML 檔', '所有分頁合成一個檔案，方便寄送或預覽'],
    ['image', '🖼', '設計稿 PNG', '每個區塊一張圖，給客戶確認'],
  ],
};

export function renderExportPanel(ed) {
  const el = ed.q('#v-export');
  if (!el) return;
  const list = EXPORTS[ed.doc.type] || EXPORTS.print;
  el.innerHTML = `
    <ul class="v-export-list">${list.map(([id, icon, name, note]) => `<li><button type="button" data-ex="${id}"><b aria-hidden="true">${icon}</b><span>${name}<small>${note}</small></span></button></li>`).join('')}</ul>
    <p class="eyebrow">共用與備份</p>
    <ul class="v-export-list">
      <li><button type="button" data-ex="kit"><b aria-hidden="true">🧩</b><span>共用素材檔（.cvkit.json）<small>把這一頁的物件與色票匯出，可匯入海報、簡報、網頁、包裝等其他類型重複使用</small></span></button></li>
      <li><button type="button" data-ex="project"><b aria-hidden="true">💾</b><span>專案檔<small>完整備份，之後可開啟繼續編輯</small></span></button></li>
    </ul>`;
  el.querySelectorAll('[data-ex]').forEach(b => b.addEventListener('click', () => runExport(ed, b.dataset.ex)));
}

export async function runExport(ed, id) {
  const pkg = ed.doc.type === 'package';
  const actions = {
    'print-pdf': () => exportPDF(ed, {scope: 'current', bleed: !pkg, marks: ed.doc.type === 'print', dieline: pkg, cmyk: true}),
    pdf: () => openExportDialog(ed, 'pdf'),
    image: () => openExportDialog(ed, 'image'),
    svg: () => (pkg ? exportSVG(ed, {dieline: true}) : openExportDialog(ed, 'svg')),
    factory: () => exportFactoryPack(ed),
    pptx: () => exportPPTX(ed),
    slideshow: () => exportSlideshow(ed),
    site: () => exportSite(ed),
    html: () => exportSite(ed, {single: true}),
    kit: () => import('./vector-kit.js?v=7931bd99c2').then(m => m.exportKit(ed, 'page')),
    project: () => exportProject(ed),
  };
  try {
    ed.setBusyUI?.(true);
    await actions[id]?.();
  } finally {
    ed.setBusyUI?.(false);
  }
}
