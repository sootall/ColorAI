// 2D 向量排版的純函式（不依賴 Fabric／DOM），供 vector*.js 與 node:test 使用。
// 內部座標：畫布以 96dpi 的 px 為單位（1in = 96px），文件單位只影響顯示與匯出尺寸。

import {buildDieline} from './package-core.js?v=7931bd99c2';

export const PX_PER_INCH = 96;
export const STORE_KEY = 'colorverse-vector-v2';
export const LEGACY_KEY = 'colorverse-vector-v1';
export const MAX_RECENT = 5;
export const HISTORY_LIMIT = 60;

// ---------------------------------------------------------------------------
// 單位換算
// ---------------------------------------------------------------------------

export const UNITS = {px: 1, mm: PX_PER_INCH / 25.4, cm: PX_PER_INCH / 2.54, in: PX_PER_INCH};
export const UNIT_NAMES = {px: 'px', mm: 'mm', cm: 'cm', in: 'in'};
export const isUnit = u => Object.prototype.hasOwnProperty.call(UNITS, u);

/** 文件單位 → 畫布 px（96dpi）。 */
export const toPx = (value, unit = 'px') => Number(value) * (UNITS[unit] || 1);
/** 畫布 px → 文件單位。 */
export const fromPx = (px, unit = 'px') => Number(px) / (UNITS[unit] || 1);

/** 依單位決定顯示的小數位數。 */
export const unitDigits = unit => ({px: 0, mm: 1, cm: 2, in: 3}[unit] ?? 1);

/** 畫布 px → 顯示用字串（不含單位）。 */
export function formatLength(px, unit = 'px', digits = unitDigits(unit)) {
  const v = fromPx(px, unit);
  const f = 10 ** digits;
  return String(Math.round(v * f) / f);
}

/** 指定 dpi 下，畫布 px 長度實際輸出的像素數。 */
export const pixelsAt = (px, dpi) => Math.round((px * dpi) / PX_PER_INCH);
/** 輸出 dpi → Fabric toDataURL 的 multiplier。 */
export const dpiMultiplier = dpi => dpi / PX_PER_INCH;

/** 尺規刻度：回傳主刻度間距（文件單位），讓螢幕上的間距至少 minScreen px。 */
export function rulerStep(zoom, unit = 'px', minScreen = 56) {
  const perUnit = (UNITS[unit] || 1) * zoom; // 1 文件單位在螢幕上的 px
  const raw = minScreen / perUnit;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (pow * m >= raw) return pow * m;
  return pow * 10;
}

// ---------------------------------------------------------------------------
// 文件類型與模板
// ---------------------------------------------------------------------------

export const DOC_TYPES = [
  {id: 'print', name: '一般印刷品', note: '以 mm 為單位、300dpi 輸出，預設出血 3mm'},
  {id: 'package', name: '包裝展開圖', note: '幾何紙盒，依尺寸自動產生刀模'},
  {id: 'ppt', name: 'PPT 製作', note: '多頁投影片，可設定動畫與轉場'},
  {id: 'web', name: '網頁設計', note: '一頁式網站：區塊上下相連，可加分頁與按鈕連結'},
];
export const DOC_TYPE_IDS = DOC_TYPES.map(t => t.id);
export const typeName = id => DOC_TYPES.find(t => t.id === id)?.name || id;

/** 包裝紙盒的參數（單位 mm）。實際刀模幾何由 package-core.js 產生。 */
export const PACKAGE_PARAMS = {
  cube: [['a', '邊長', 60]],
  cuboid: [['l', '長', 80], ['w', '寬', 50], ['h', '高', 150]],
  traylid: [['l', '長', 120], ['w', '寬', 90], ['h', '高', 50], ['lid', '蓋高', 25]],
  tetra: [['a', '邊長', 80]],
  pyramid: [['a', '底邊長', 80], ['h', '高', 70]],
  triprism: [['a', '三角形邊長', 60], ['l', '柱長', 140]],
  hexprism: [['a', '六角形邊長', 35], ['h', '柱高', 120]],
  pillow: [['l', '長', 140], ['w', '寬', 80], ['t', '厚', 30]],
};
export const PACKAGE_COMMON = [['thickness', '紙張厚度', 0.3], ['glue', '黏貼邊寬', 10], ['tuck', '插舌長度', 15], ['bleed', '出血', 3]];

export const TEMPLATES = {
  print: [
    {id: 'a4', name: 'A4', w: 210, h: 297, unit: 'mm'},
    {id: 'a5', name: 'A5', w: 148, h: 210, unit: 'mm'},
    {id: 'a3', name: 'A3', w: 297, h: 420, unit: 'mm'},
    {id: 'b5', name: 'B5', w: 182, h: 257, unit: 'mm', note: 'JIS B5（台灣常用）'},
    {id: 'card', name: '名片', w: 90, h: 54, unit: 'mm'},
    {id: 'postcard', name: '明信片', w: 148, h: 100, unit: 'mm'},
    {id: 'a2', name: '海報 A2', w: 420, h: 594, unit: 'mm'},
    {id: 'trifold', name: 'DM 三折頁', w: 297, h: 210, unit: 'mm', folds: [100, 200], note: '含摺線（內摺頁 97mm）'},
    {id: 'ig', name: 'IG 正方形貼文', w: 1080, h: 1080, unit: 'px', bleed: 0, note: '供印刷前預覽'},
  ],
  package: [
    {id: 'cube', name: '正方體紙盒', note: '插舌式'},
    {id: 'cuboid', name: '長方體紙盒', note: '插舌式'},
    {id: 'traylid', name: '長方體天地盒', note: '盒身＋盒蓋兩片'},
    {id: 'tetra', name: '三角錐', note: '正四面體'},
    {id: 'pyramid', name: '四角錐', note: '金字塔'},
    {id: 'triprism', name: '三角柱紙盒'},
    {id: 'hexprism', name: '六角柱紙盒'},
    {id: 'pillow', name: '枕頭盒', note: '曲線摺線'},
  ].map(t => ({...t, unit: 'mm', params: PACKAGE_PARAMS[t.id]})),
  ppt: [
    {id: 'wide', name: '16:9 寬螢幕', w: 1920, h: 1080, unit: 'px'},
    {id: 'classic', name: '4:3 標準', w: 1024, h: 768, unit: 'px'},
    {id: 'a4l', name: 'A4 橫式', w: 297, h: 210, unit: 'mm', bleed: 0},
  ],
  web: [
    {id: 'desktop', name: '桌機', w: 1440, h: 900, unit: 'px'},
    {id: 'laptop', name: '筆電', w: 1280, h: 800, unit: 'px'},
    {id: 'tablet', name: '平板', w: 768, h: 1024, unit: 'px'},
    {id: 'mobile', name: '手機', w: 390, h: 844, unit: 'px'},
  ],
};

export const findTemplate = (type, id) => TEMPLATES[type]?.find(t => t.id === id) || null;
export const defaultBleed = (type, template) => {
  const t = template && typeof template === 'object' ? template : findTemplate(type, template);
  if (t && Number.isFinite(t.bleed)) return t.bleed;
  return type === 'print' || type === 'package' ? 3 : 0;
};

/** 包裝參數 → 預設值物件。 */
export function packageDefaults(id) {
  const out = {};
  for (const [k, , v] of [...(PACKAGE_PARAMS[id] || []), ...PACKAGE_COMMON]) out[k] = v;
  return out;
}

/** 包裝文件：刀模外框到工作區域邊緣的留白（mm，另加出血）。 */
export const PACKAGE_MARGIN = 10;

/** 展開圖外框（mm，不含出血），由 package-core.js 的實際刀模計算。 */
export function estimatePackageSize(id, p = packageDefaults(id)) {
  try {
    const d = buildDieline(id, {...packageDefaults(id), ...p});
    return {w: d.bounds.w, h: d.bounds.h};
  } catch {
    return {w: 200, h: 200};
  }
}

// ---------------------------------------------------------------------------
// 文件模型 v2
// ---------------------------------------------------------------------------

let idCounter = 0;
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const round3 = n => Math.round(n * 1000) / 1000;

/** 多個工作區域水平排列（px）。 */
export function layoutArtboards(count, w, h, names = []) {
  const gap = Math.max(40, Math.round(Math.min(w, h) * 0.12));
  return Array.from({length: Math.max(1, count)}, (_, i) => ({
    id: uid('ab'),
    name: names[i] || `工作區域 ${i + 1}`,
    x: round3(i * (w + gap)),
    y: 0,
    w: round3(w),
    h: round3(h),
  }));
}

export const emptyCanvasJSON = () => ({version: '5.3.0', objects: []});

export function makePage(artboards, name = '頁面 1') {
  return {id: uid('pg'), name, json: emptyCanvasJSON(), artboards, guides: [], notes: '', transition: 'none', transitionDuration: 0.6};
}

/**
 * 依起始畫面的選擇建立新文件。
 * spec: {type, template, w, h, unit, bleed, count, orientation, name, params}
 * w/h 以 spec.unit 表示；package 類型的尺寸由參數估算。
 */
export function createDocument(spec = {}) {
  const type = DOC_TYPE_IDS.includes(spec.type) ? spec.type : 'print';
  const tpl = findTemplate(type, spec.template);
  const unit = isUnit(spec.unit) ? spec.unit : tpl?.unit || (type === 'print' ? 'mm' : 'px');
  let w = Number(spec.w), h = Number(spec.h);
  let pkg = null;
  if (type === 'package') {
    const id = tpl ? tpl.id : 'cuboid';
    const params = {...packageDefaults(id), ...(spec.params || {})};
    pkg = {template: id, params};
    if (!(w > 0 && h > 0)) {
      const est = estimatePackageSize(id, params);
      const pad = 2 * ((params.bleed ?? 3) + PACKAGE_MARGIN);
      w = est.w + pad;
      h = est.h + pad;
    }
  }
  if (!(w > 0 && h > 0)) {
    w = tpl?.w ?? 210;
    h = tpl?.h ?? 297;
    if (tpl && tpl.unit !== unit) {
      w = fromPx(toPx(w, tpl.unit), unit);
      h = fromPx(toPx(h, tpl.unit), unit);
    }
  }
  let swapped = false;
  if ((spec.orientation === 'landscape' && w < h) || (spec.orientation === 'portrait' && w > h)) {
    [w, h] = [h, w];
    swapped = true;
  }
  const wPx = toPx(w, unit), hPx = toPx(h, unit);
  const count = Math.max(1, Math.min(50, Math.round(Number(spec.count) || 1)));
  const bleed = Number.isFinite(Number(spec.bleed)) && spec.bleed !== '' && spec.bleed !== null && spec.bleed !== undefined
    ? Math.max(0, Number(spec.bleed)) : defaultBleed(type, tpl);
  const pages = type === 'ppt'
    ? Array.from({length: count}, (_, i) => makePage(layoutArtboards(1, wPx, hPx, [`投影片 ${i + 1}`]), `投影片 ${i + 1}`))
    : type === 'web'
      ? [makePage(stackSections(Array.from({length: count}, (_, i) => ({id: uid('ab'), name: i ? `區塊 ${i + 1}` : '首屏', x: 0, y: 0, w: wPx, h: hPx}))), '首頁')]
      : [makePage(layoutArtboards(count, wPx, hPx, count === 1 && tpl ? [tpl.name] : []))];
  const folds = tpl?.folds && !swapped ? tpl.folds.map(at => ({axis: 'x', at: toPx(at, tpl.unit)})) : [];
  const now = Date.now();
  return {
    version: 2,
    id: uid('doc'),
    name: String(spec.name || (tpl ? `${tpl.name}` : '未命名文件')).slice(0, 80),
    type,
    template: tpl?.id || 'custom',
    unit,
    bleed,
    folds,
    package: pkg,
    pages,
    page: 0,
    artboard: 0,
    swatches: [],
    created: now,
    updated: now,
  };
}

/** 移除序列化結果中的參考線物件（guide:true），回傳新的物件，不修改輸入。 */
export function stripGuides(json) {
  if (!json || typeof json !== 'object') return {version: '5.3.0', objects: []};
  const objects = Array.isArray(json.objects) ? json.objects.filter(o => o && !o.guide).map(fixTextStyles) : [];
  return {...json, objects};
}

/** Fabric 5 的文字物件缺少 styles 時序列化會出錯，補上空陣列。 */
function fixTextStyles(o) {
  if (['i-text', 'textbox', 'text'].includes(o.type) && !o.styles) return {...o, styles: []};
  if (Array.isArray(o.objects)) return {...o, objects: o.objects.filter(Boolean).map(fixTextStyles)};
  return o;
}

const finite = n => typeof n === 'number' && Number.isFinite(n);
const str = (v, fallback, max = 120) => (typeof v === 'string' && v.length <= max ? v : fallback);

function normalizeArtboard(a, i) {
  if (!a || typeof a !== 'object') return null;
  if (![a.x, a.y, a.w, a.h].every(finite) || a.w <= 0 || a.h <= 0) return null;
  const out = {id: str(a.id, uid('ab'), 80), name: str(a.name, `工作區域 ${i + 1}`, 80), x: a.x, y: a.y, w: a.w, h: a.h};
  if (a.sticky === true) out.sticky = true;
  if (typeof a.bg === 'string' && /^#[\da-f]{6}$/i.test(a.bg)) out.bg = a.bg.toUpperCase();
  if (typeof a.bgRole === 'string' && ROLE_IDS.includes(a.bgRole)) out.bgRole = a.bgRole;
  return out;
}

/** 驗證並修正 v2 文件；無效時回傳 null。 */
export function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 2) return null;
  if (!DOC_TYPE_IDS.includes(raw.type) || !Array.isArray(raw.pages) || !raw.pages.length) return null;
  const pages = [];
  for (const [i, p] of raw.pages.entries()) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.artboards)) return null;
    const artboards = p.artboards.map(normalizeArtboard);
    if (!artboards.length || artboards.some(a => !a)) return null;
    pages.push({
      id: str(p.id, uid('pg'), 80),
      name: str(p.name, `頁面 ${i + 1}`, 80),
      json: stripGuides(p.json),
      artboards,
      guides: Array.isArray(p.guides) ? p.guides.filter(g => g && (g.axis === 'x' || g.axis === 'y') && finite(g.at)).map(g => ({axis: g.axis, at: g.at})).slice(0, 200) : [],
      notes: str(p.notes, '', 20000),
      transition: TRANSITION_IDS.includes(p.transition) ? p.transition : 'none',
      transitionDuration: finite(p.transitionDuration) ? Math.min(3, Math.max(0.2, p.transitionDuration)) : 0.6,
      thumb: typeof p.thumb === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(p.thumb) && p.thumb.length < 80000 ? p.thumb : '',
    });
  }
  const page = Number.isInteger(raw.page) && raw.page >= 0 && raw.page < pages.length ? raw.page : 0;
  const artboard = Number.isInteger(raw.artboard) && raw.artboard >= 0 && raw.artboard < pages[page].artboards.length ? raw.artboard : 0;
  const pkg = raw.package && typeof raw.package === 'object' && PACKAGE_PARAMS[raw.package.template]
    ? {template: raw.package.template, params: {...packageDefaults(raw.package.template), ...sanitizeParams(raw.package.params)}}
    : null;
  return {
    version: 2,
    id: str(raw.id, uid('doc'), 80),
    name: str(raw.name, '未命名文件', 80),
    type: raw.type,
    template: str(raw.template, 'custom', 40),
    unit: isUnit(raw.unit) ? raw.unit : 'px',
    bleed: finite(raw.bleed) && raw.bleed >= 0 ? raw.bleed : 0,
    folds: Array.isArray(raw.folds) ? raw.folds.filter(f => f && (f.axis === 'x' || f.axis === 'y') && finite(f.at)).map(f => ({axis: f.axis, at: f.at})) : [],
    package: raw.type === 'package' ? pkg : null,
    pages,
    page,
    artboard,
    swatches: Array.isArray(raw.swatches) ? raw.swatches.filter(c => typeof c === 'string' && /^#[\da-f]{6}$/i.test(c)).slice(0, 200) : [],
    created: finite(raw.created) ? raw.created : Date.now(),
    updated: finite(raw.updated) ? raw.updated : Date.now(),
  };
}

function sanitizeParams(p) {
  const out = {};
  if (p && typeof p === 'object') for (const [k, v] of Object.entries(p)) if (finite(v) && v >= 0) out[k] = v;
  return out;
}

/** v1 的模板尺寸（px），只供轉換舊草稿。 */
export const LEGACY_TEMPLATES = {
  print: {a4: [794, 1123], card: [340, 204], poster: [794, 1123]},
  package: {box: [600, 420], bag: [700, 800], square: [600, 600]},
  ppt: {wide: [1280, 720], classic: [960, 720]},
  web: {desktop: [1440, 900], mobile: [390, 844]},
};

/** 驗證並修正從 localStorage 讀回的 v1 專案；無效時回傳 null。 */
export function normalizeProject(raw, templates) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pages) || !raw.pages.length) return null;
  const type = templates && templates[raw.type] ? raw.type : 'print';
  const keys = templates ? Object.keys(templates[type]) : [];
  const template = templates && templates[type][raw.template] ? raw.template : keys[0];
  const width = Number(raw.width), height = Number(raw.height);
  if (!(width > 0 && height > 0)) return null;
  const pages = raw.pages.map(p => (p && typeof p === 'object' ? stripGuides(p) : null));
  const page = Number.isInteger(raw.page) && raw.page >= 0 && raw.page < pages.length ? raw.page : 0;
  return {type, template, width, height, unit: raw.unit === 'mm' ? 'mm' : 'px', pages, page};
}

/** v1 草稿 → v2 文件；物件座標不變（v1 畫布原點即工作區域左上角）。 */
export function migrateV1(raw) {
  const v1 = normalizeProject(raw, LEGACY_TEMPLATES);
  if (!v1) return null;
  const names = {a4: 'A4 印刷品', card: '名片', poster: '海報', box: '天地盒', bag: '手提袋', square: '方形紙盒', wide: '16:9 簡報', classic: '4:3 簡報', desktop: '桌機網頁', mobile: '手機網頁'};
  const pages = v1.pages.map((json, i) => ({
    ...makePage(layoutArtboards(1, v1.width, v1.height, [v1.type === 'ppt' ? `投影片 ${i + 1}` : names[v1.template] || '工作區域 1']), v1.type === 'ppt' ? `投影片 ${i + 1}` : `頁面 ${i + 1}`),
    json: stripGuides(json || emptyCanvasJSON()),
  }));
  const now = Date.now();
  return {
    version: 2,
    id: uid('doc'),
    name: `${names[v1.template] || '舊版草稿'}（v1 轉換）`,
    type: v1.type,
    template: 'v1-' + v1.template,
    unit: v1.unit,
    bleed: 0,
    folds: [],
    package: null,
    pages,
    page: v1.page,
    artboard: 0,
    swatches: [],
    created: now,
    updated: now,
  };
}

/**
 * 讀取儲存區：v2 為 {version:2, current, docs:[]}；只有 v1 時自動轉換。
 * 回傳 {docs, current, migrated}；current 為目前文件 id 或 null。
 */
export function parseStore(v2Text, v1Text) {
  let data = null;
  try { data = v2Text ? JSON.parse(v2Text) : null; } catch { data = null; }
  if (data && data.version === 2 && Array.isArray(data.docs)) {
    const docs = data.docs.map(normalizeDocument).filter(Boolean).slice(0, MAX_RECENT);
    const current = docs.some(d => d.id === data.current) ? data.current : docs[0]?.id ?? null;
    if (docs.length) return {docs, current, migrated: false};
  }
  let v1 = null;
  try { v1 = v1Text ? JSON.parse(v1Text) : null; } catch { v1 = null; }
  const doc = migrateV1(v1);
  if (doc) return {docs: [doc], current: doc.id, migrated: true};
  return {docs: [], current: null, migrated: false};
}

/** 把目前文件放到最近清單最前面（最多 5 份），回傳要寫入 localStorage 的物件。 */
export function buildStore(docs, current) {
  const list = [...docs];
  const i = list.findIndex(d => d.id === current?.id);
  if (current) {
    if (i >= 0) list.splice(i, 1);
    list.unshift(current);
  }
  return {version: 2, current: current?.id ?? null, docs: list.slice(0, MAX_RECENT)};
}

/** 專案檔（.colorverse.json）內容。 */
export const projectFile = doc => ({format: 'colorverse-vector', version: 2, exported: new Date().toISOString(), doc});

/** 驗證匯入的專案檔：接受 {format, doc} 或 v2 文件本身，也接受 v1 草稿；無效時回傳 null。 */
export function readProjectFile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.format === 'colorverse-vector') return normalizeDocument(raw.doc);
  if (raw.version === 2) return normalizeDocument(raw);
  return migrateV1(raw);
}

// ---------------------------------------------------------------------------
// 動畫與匯出換算（沿用 v1）
// ---------------------------------------------------------------------------

/** 動畫效果：kind＝entrance（進場）或 emphasis（強調）。 */
export const ANIM_EFFECTS = [
  {id: 'fade', name: '淡入', kind: 'entrance'},
  {id: 'slide-left', name: '由左滑入', kind: 'entrance'},
  {id: 'slide-right', name: '由右滑入', kind: 'entrance'},
  {id: 'slide-up', name: '由下滑入', kind: 'entrance'},
  {id: 'slide-down', name: '由上滑入', kind: 'entrance'},
  {id: 'pop', name: '縮放彈出', kind: 'entrance'},
  {id: 'spin', name: '旋轉進入', kind: 'entrance'},
  {id: 'pulse', name: '脈動', kind: 'emphasis'},
  {id: 'shake', name: '搖晃', kind: 'emphasis'},
];
export const effectOf = id => ANIM_EFFECTS.find(e => e.id === id) || null;
export const ANIM_TRIGGERS = {
  ppt: [['click', '點擊時'], ['with', '與上一個同時'], ['after', '上一個之後']],
  web: [['load', '載入時'], ['scroll', '捲動到可見時']],
};

/** 清理物件上的動畫設定；無效時回傳 null。 */
export function normalizeAnimation(a, docType = 'ppt') {
  if (!a || typeof a !== 'object' || !effectOf(a.name)) return null;
  const triggers = ANIM_TRIGGERS[docType] || ANIM_TRIGGERS.ppt;
  return {
    name: a.name,
    duration: Math.min(20, Math.max(0.1, Number(a.duration) || 0.6)),
    delay: Math.min(60, Math.max(0, Number(a.delay) || 0)),
    trigger: triggers.some(([k]) => k === a.trigger) ? a.trigger : triggers[0][0],
    order: Number.isFinite(Number(a.order)) ? Number(a.order) : 0,
  };
}

/**
 * 依順序與觸發方式排出時間軸。items：[{id, animation}]（已含 order）。
 * 回傳 [{id, step, start, end, at, atEnd}]：step＝第幾次點擊（或捲動）才開始，
 * start/end＝該步驟內的秒數，at/atEnd＝連續預覽時的絕對秒數（步驟之間空 gap 秒）。
 */
export function animationTimeline(items, {gap = 0.5} = {}) {
  const list = items.filter(it => effectOf(it.animation?.name)).sort((a, b) => (a.animation.order ?? 0) - (b.animation.order ?? 0));
  const out = [];
  let step = 0, prevStart = 0, prevEnd = 0, stepStart = 0, stepEnd = 0, first = true;
  for (const it of list) {
    const a = it.animation, d = Math.max(0.1, Number(a.duration) || 0.6), delay = Math.max(0, Number(a.delay) || 0);
    let base;
    if (a.trigger === 'click' || a.trigger === 'scroll') {
      if (!first || a.trigger === 'click') { step++; stepStart = stepEnd + (first ? 0 : gap); }
      base = 0;
    } else if (a.trigger === 'with') base = prevStart;
    else if (a.trigger === 'after') base = prevEnd;
    else base = 0; // load
    const start = base + delay, end = start + d;
    out.push({id: it.id, step, start, end, at: stepStart + start, atEnd: stepStart + end});
    prevStart = start;
    prevEnd = end;
    stepEnd = Math.max(stepEnd, stepStart + end);
    first = false;
  }
  return out;
}

const easeOut = p => 1 - (1 - p) ** 3;
const backOut = p => { const c = 1.70158; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; };
/**
 * 動畫在進度 p（0～1）時相對原狀的變化：{opacity, dx, dy, scale, angle}。p≥1 一律是原狀。
 * 畫布預覽與 CSS keyframes 用同一組數值。
 */
export function effectFrame(name, p, distance = 80) {
  const t = Math.max(0, Math.min(1, p)), e = easeOut(t), id = {opacity: 1, dx: 0, dy: 0, scale: 1, angle: 0};
  if (t >= 1) return id;
  switch (name) {
    case 'fade': return {...id, opacity: t};
    case 'slide-left': return {...id, opacity: Math.min(1, t * 2), dx: -distance * (1 - e)};
    case 'slide-right': return {...id, opacity: Math.min(1, t * 2), dx: distance * (1 - e)};
    case 'slide-up': return {...id, opacity: Math.min(1, t * 2), dy: distance * (1 - e)};
    case 'slide-down': return {...id, opacity: Math.min(1, t * 2), dy: -distance * (1 - e)};
    case 'pop': return {...id, opacity: Math.min(1, t * 3), scale: 0.1 + 0.9 * backOut(t)};
    case 'spin': return {...id, opacity: t, angle: -180 * (1 - e), scale: 0.3 + 0.7 * e};
    case 'pulse': return {...id, scale: 1 + 0.12 * Math.sin(Math.PI * t)};
    case 'shake': return {...id, dx: 10 * Math.sin(t * Math.PI * 6) * (1 - t)};
    default: return id;
  }
}

/** 物件動畫設定 → CSS animation 宣告；無動畫時回傳空字串。opts.delay 可覆寫（時間軸算好的開始時間）。 */
export function animationCSS(animation, {delay} = {}) {
  const fx = effectOf(animation?.name);
  if (!fx) return '';
  const duration = Math.max(0.05, Number(animation.duration) || 0.6);
  const wait = Math.max(0, delay ?? (Number(animation.delay) || 0));
  const r = n => Math.round(n * 1000) / 1000;
  // keyframes 已含緩動曲線，所以用 linear
  return `animation:cv-${fx.id} ${r(duration)}s linear ${r(wait)}s ${fx.kind === 'entrance' ? 'both' : 'none'};`;
}

/** 所有效果的 @keyframes（由 effectFrame 取樣，畫布預覽與網頁輸出一致）。 */
export const animationKeyframes = ANIM_EFFECTS.map(fx => {
  const stops = Array.from({length: 11}, (_, i) => i / 10).map(p => {
    const f = effectFrame(fx.id, p), r = n => Math.round(n * 1000) / 1000;
    const tf = [f.dx || f.dy ? `translate(${r(f.dx)}px,${r(f.dy)}px)` : '', f.angle ? `rotate(${r(f.angle)}deg)` : '', f.scale !== 1 ? `scale(${r(f.scale)})` : ''].filter(Boolean).join(' ') || 'none';
    // 透明度乘上物件自己的 --o，動畫結束後仍保留物件原本的不透明度
    return `${Math.round(p * 100)}%{opacity:${f.opacity === 1 ? 'var(--o,1)' : `calc(var(--o,1)*${r(f.opacity)})`};transform:${tf}}`;
  }).join('');
  return `@keyframes cv-${fx.id}{${stops}}`;
}).join('');

/** px 外框（left/top/width/height）→ PPTX 英吋座標。 */
export function pxToInches(rect) {
  const r = n => Math.round((n / PX_PER_INCH) * 1000) / 1000;
  return {x: r(rect.left), y: r(rect.top), w: r(rect.width), h: r(rect.height)};
}

/** 將色彩值轉成 PptxGenJS 需要的 6 碼 HEX（不含 #）；無法辨識時用 fallback。 */
export function pptColor(value, fallback = '242424') {
  if (typeof value !== 'string') return fallback;
  const m = value.trim().match(/^#?([\da-f]{3}|[\da-f]{6})$/i);
  if (!m) return fallback;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return h.toUpperCase();
}

// ---------------------------------------------------------------------------
// 配色角色、轉場、網頁區塊、連結
// ---------------------------------------------------------------------------

export const ROLE_IDS = ['primary', 'secondary', 'accent', 'background', 'text'];

export const TRANSITIONS = [
  {id: 'none', name: '無'},
  {id: 'fade', name: '淡出淡入'},
  {id: 'push', name: '推入（由右）'},
  {id: 'wipe', name: '擦去（由左）'},
  {id: 'zoom', name: '縮放'},
];
export const TRANSITION_IDS = TRANSITIONS.map(t => t.id);

/**
 * 網頁區塊上下相連：依目前的上下順序（y，再看 x）排好，
 * 全部對齊第一個區塊的 x，從第一個區塊的 y 開始一個接一個往下排。回傳新的陣列（不改輸入）。
 */
export function stackSections(artboards, order = null) {
  if (!artboards.length) return [];
  const list = order ? order.map(i => artboards[i]) : [...artboards].sort((a, b) => a.y - b.y || a.x - b.x);
  const x0 = Math.min(...artboards.map(a => a.x)), y0 = Math.min(...artboards.map(a => a.y));
  let y = y0;
  return list.map(a => {
    const out = {...a, x: x0, y};
    y += a.h;
    return out;
  });
}

/** 依舊、新兩組區塊位置，算出每個區塊要移動多少（id → dy），讓區塊內的物件跟著搬。 */
export function sectionMoves(before, after) {
  const map = {};
  for (const a of after) {
    const b = before.find(x => x.id === a.id);
    if (b) map[a.id] = {dx: a.x - b.x, dy: a.y - b.y};
  }
  return map;
}

/** 點 (x, y) 落在哪個區塊／工作區域（回傳索引，找不到為 -1）。 */
export const artboardAt = (artboards, x, y) => artboards.findIndex(a => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h);

const SAFE_URL = /^(https?:\/\/|mailto:|tel:|#)/i;
/**
 * 物件連結：{type: 'page'|'section'|'url'|'slide', target, newTab}。
 * 網址只接受 http(s)、mailto、tel 與 #錨點，其餘（例如 javascript:）視為無效。
 */
export function normalizeLink(l) {
  if (!l || typeof l !== 'object') return null;
  const type = ['page', 'section', 'url', 'slide'].includes(l.type) ? l.type : null;
  const target = typeof l.target === 'string' ? l.target.trim().slice(0, 500) : '';
  if (!type || !target) return null;
  if (type === 'url' && !SAFE_URL.test(target)) return null;
  return {type, target, newTab: type === 'url' && l.newTab === true};
}

/** 網頁分頁的檔名：第一頁 index.html，其他依順序 page-2.html…（中文名稱不適合當檔名）。 */
export const pageFile = i => (i === 0 ? 'index.html' : `page-${i + 1}.html`);
/** 區塊錨點：用區塊 id 的安全字元。 */
export const sectionAnchor = id => 'sec-' + String(id).replace(/[^a-z0-9-]/gi, '').slice(-24);

// ---------------------------------------------------------------------------
// CMYK（印刷品與包裝的顯示方式）
// 簡化的 RGB↔CMYK 換算（未套 ICC 色彩描述檔），數值為 0～100 的百分比。
// ---------------------------------------------------------------------------

export function hexToCmyk(hex) {
  const m = /^#?([\da-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 1 - 1e-9) return [0, 0, 0, 100];
  const c = (1 - r - k) / (1 - k), mm = (1 - g - k) / (1 - k), y = (1 - b - k) / (1 - k);
  return [c, mm, y, k].map(v => Math.round(v * 100));
}

export function cmykToHex(c, m, y, k) {
  const f = v => Math.max(0, Math.min(100, Number(v) || 0)) / 100;
  const [C, M, Y, K] = [c, m, y, k].map(f);
  const ch = v => Math.round(255 * (1 - v) * (1 - K)).toString(16).padStart(2, '0');
  return ('#' + ch(C) + ch(M) + ch(Y)).toUpperCase();
}

export const formatCmyk = hex => {
  const v = hexToCmyk(hex);
  return v ? `C${v[0]} M${v[1]} Y${v[2]} K${v[3]}` : '';
};

/** 印刷總墨量（%），超過 300% 容易背印、難乾。 */
export const inkCoverage = hex => (hexToCmyk(hex) || [0, 0, 0, 0]).reduce((s, v) => s + v, 0);

/** 是否以 CMYK 顯示顏色。 */
export const usesCmyk = type => type === 'print' || type === 'package';

// ---------------------------------------------------------------------------
// 共用素材檔（.cvkit.json）：跨類型重複使用物件與色票
// ---------------------------------------------------------------------------

export const KIT_FORMAT = 'colorverse-kit';
const isHex = c => typeof c === 'string' && /^#[\da-f]{6}$/i.test(c);

/** 素材組：{id, name, w, h, objects（Fabric 物件 JSON，座標相對於素材左上角）, thumb}。 */
export function normalizeKitItem(it, i = 0) {
  if (!it || typeof it !== 'object' || !Array.isArray(it.objects) || !it.objects.length) return null;
  if (!finite(it.w) || !finite(it.h) || it.w <= 0 || it.h <= 0) return null;
  const objects = it.objects.filter(o => o && typeof o === 'object' && typeof o.type === 'string').slice(0, 500);
  if (!objects.length) return null;
  return {
    id: str(it.id, uid('kit'), 80),
    name: str(it.name, `素材 ${i + 1}`, 80),
    w: it.w,
    h: it.h,
    objects: stripGuides({objects}).objects,
    thumb: typeof it.thumb === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(it.thumb) && it.thumb.length < 120000 ? it.thumb : '',
    source: DOC_TYPE_IDS.includes(it.source) ? it.source : '',
  };
}

export function kitFile({name = '共用素材', palette = [], items = [], fonts = []} = {}) {
  return {
    format: KIT_FORMAT,
    version: 1,
    exported: new Date().toISOString(),
    name: String(name).slice(0, 80),
    palette: palette.filter(isHex).map(c => c.toUpperCase()).slice(0, 12),
    fonts: fonts.filter(f => typeof f === 'string').slice(0, 20),
    items: items.map(normalizeKitItem).filter(Boolean),
  };
}

/** 驗證匯入的素材檔；無效時回傳 null。 */
export function readKitFile(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== KIT_FORMAT || raw.version !== 1 || !Array.isArray(raw.items)) return null;
  const items = raw.items.map(normalizeKitItem).filter(Boolean);
  if (!items.length && !(Array.isArray(raw.palette) && raw.palette.some(isHex))) return null;
  return {
    id: str(raw.id, uid('kitf'), 80),
    name: str(raw.name, '共用素材', 80),
    palette: Array.isArray(raw.palette) ? raw.palette.filter(isHex).map(c => c.toUpperCase()).slice(0, 12) : [],
    fonts: Array.isArray(raw.fonts) ? raw.fonts.filter(f => typeof f === 'string' && f.length < 200).slice(0, 20) : [],
    items,
  };
}

/** 依目標文件類型清掉用不到的屬性（例如印刷品不需要動畫與網頁連結、包裝面的歸屬）。 */
export function adaptKitObject(o, type) {
  const out = {...o};
  if (type === 'print' || type === 'package') { delete out.animation; delete out.link; }
  if (type !== 'package') delete out.pkgFace;
  if (type === 'ppt' && out.link && !['url', 'slide'].includes(out.link.type)) delete out.link;
  if (type === 'web' && out.link?.type === 'slide') delete out.link;
  if (Array.isArray(out.objects)) out.objects = out.objects.map(c => adaptKitObject(c, type));
  return out;
}

// ---------------------------------------------------------------------------
// 匯入色票：從文字、JSON、GIMP .gpl 讀出顏色
// ---------------------------------------------------------------------------

/**
 * 解析使用者匯入的色票，回傳 [{name, colors}]（每組最多 12 色、去重複）。
 * 支援：任意文字裡的 #RGB／#RRGGBB；JSON（字串陣列、{name, colors}、陣列的陣列、COLORVERSE 素材檔的 palette）；
 * GIMP 色票（.gpl，每行「R G B 名稱」）。一行一組時（每行至少 2 色）會分成多組。
 */
export function parsePaletteText(text, fallbackName = '匯入色票') {
  const src = String(text || '').trim();
  if (!src) return [];
  const norm = h => {
    let s = h.replace('#', '').toUpperCase();
    if (s.length === 3) s = [...s].map(c => c + c).join('');
    return /^[0-9A-F]{6}$/.test(s) ? '#' + s : null;
  };
  const uniq = list => [...new Set(list.map(norm).filter(Boolean))].slice(0, 12);
  const group = (name, colors) => { const c = uniq(colors); return c.length ? [{name: String(name || fallbackName).slice(0, 40), colors: c}] : []; };
  if (/^[[{]/.test(src)) {
    try {
      const data = JSON.parse(src);
      const fromAny = (v, name) => {
        if (Array.isArray(v) && v.every(x => typeof x === 'string')) return group(name, v);
        if (Array.isArray(v)) return v.flatMap((x, i) => fromAny(x, `${name || fallbackName} ${i + 1}`));
        if (v && typeof v === 'object') {
          if (Array.isArray(v.colors)) return group(v.name || name, v.colors.map(c => (typeof c === 'string' ? c : c?.hex || '')));
          if (Array.isArray(v.palette)) return group(v.name || name, v.palette);
          if (Array.isArray(v.palettes)) return fromAny(v.palettes, name);
        }
        return [];
      };
      const out = fromAny(data, fallbackName);
      if (out.length) return out;
    } catch { /* 不是 JSON，當一般文字處理 */ }
  }
  if (/^GIMP Palette/i.test(src)) {
    const name = src.match(/^Name:\s*(.+)$/mi)?.[1]?.trim() || fallbackName;
    const colors = src.split(/\r?\n/).map(l => l.trim().match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})/)).filter(Boolean)
      .map(m => '#' + m.slice(1, 4).map(n => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join(''));
    return group(name, colors);
  }
  const hexes = l => l.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/gi) || [];
  const rows = src.split(/\r?\n/).map(l => ({label: l.replace(/#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/gi, '').replace(/[,，;；:：|]/g, ' ').trim(), colors: hexes(l)})).filter(r => r.colors.length);
  if (rows.length > 1 && rows.every(r => r.colors.length >= 2)) return rows.flatMap((r, i) => group(r.label || `${fallbackName} ${i + 1}`, r.colors));
  return group(fallbackName, rows.flatMap(r => r.colors));
}
