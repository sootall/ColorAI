// 配色：蒐集文件用色、一鍵重新上色的自動對應、配色關係、最接近的精選配色、文字可讀性建議。
// 只依賴 color.js，可在 Node 測試。

import {toHsl, hsl, hex, rgb, contrast, distance, oklab, clamp} from './color.js?v=7931bd99c2';

export const normHex = v => {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (/^#[\da-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[\da-f]{3}$/i.test(s)) return ('#' + s.slice(1).split('').map(c => c + c).join('')).toUpperCase();
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m && (m[4] === undefined || Number(m[4]) > 0)) return hex(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
};
const isGradient = f => !!(f && typeof f === 'object' && Array.isArray(f.colorStops));
const childrenOf = o => (typeof o.getObjects === 'function' ? o.getObjects() : Array.isArray(o.objects) ? o.objects : []);
const isGroup = o => o.type === 'group';

/** 走訪物件（含群組內）的每個顏色位置：fn(hex, kind)。 */
function eachColor(objs, fn) {
  for (const o of objs) {
    if (!o || o.guide) continue;
    if (isGroup(o)) { eachColor(childrenOf(o), fn); continue; }
    for (const kind of ['fill', 'stroke']) {
      const v = o[kind];
      if (isGradient(v)) v.colorStops.forEach(s => { const h = normHex(s.color); if (h) fn(h, kind); });
      else { const h = normHex(v); if (h) fn(h, kind); }
    }
  }
}

/** 物件用到的顏色（依使用次數排序）。 */
export function collectColors(objs) {
  const count = new Map();
  eachColor(objs, h => count.set(h, (count.get(h) || 0) + 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([hex, n]) => ({hex, count: n}));
}

const lightness = c => oklab(c)[0];
const chroma = c => { const [, a, b] = oklab(c); return Math.hypot(a, b); };

/**
 * 原色 → 色票自動對應：依明度排名對到色票（最淺對最淺、最深對最深），
 * 原色比色票多時平均分配；明度相同時彩度高的優先對彩度高的。
 * locked 內的原色維持不變。
 */
export function autoMap(sources, palette, locked = new Set()) {
  const map = {};
  const pal = [...new Set(palette.map(normHex).filter(Boolean))];
  const src = sources.map(normHex).filter(Boolean);
  if (!pal.length) { src.forEach(c => { map[c] = c; }); return map; }
  const free = src.filter(c => !locked.has(c));
  src.filter(c => locked.has(c)).forEach(c => { map[c] = c; });
  const byL = (a, b) => lightness(a) - lightness(b) || chroma(a) - chroma(b);
  const s = [...free].sort(byL), p = [...pal].sort(byL);
  s.forEach((c, i) => {
    const t = s.length === 1 ? (p.length - 1) / 2 : i * (p.length - 1) / (s.length - 1);
    map[c] = p[Math.round(t)];
  });
  return map;
}

/** 依對照表替換物件顏色（含漸層色標）；回傳被改到的物件數。 */
export function recolor(objs, map) {
  let changed = 0;
  const swap = v => { const h = normHex(v); return h && map[h] && map[h] !== h ? map[h] : null; };
  const visit = list => list.forEach(o => {
    if (!o || o.guide) return;
    if (isGroup(o)) { visit(childrenOf(o)); o.dirty = true; return; }
    let touched = false;
    for (const kind of ['fill', 'stroke']) {
      const v = o[kind];
      if (isGradient(v)) {
        v.colorStops.forEach(stop => { const n = swap(stop.color); if (n) { stop.color = n; touched = true; } });
      } else {
        const n = swap(v);
        if (n) { if (typeof o.set === 'function') o.set({[kind]: n}); else o[kind] = n; touched = true; }
      }
    }
    if (touched) { o.dirty = true; changed++; }
  });
  visit(objs);
  return changed;
}

/** 記下物件外觀（預覽重新上色後還原用）。 */
export function styleBackup(objs) {
  const out = [];
  const visit = list => list.forEach(o => {
    if (!o || o.guide) return;
    if (isGroup(o)) { visit(childrenOf(o)); out.push({o, group: true}); return; }
    const keep = v => (isGradient(v) ? v.colorStops.map(s => s.color) : v);
    out.push({o, fill: keep(o.fill), stroke: keep(o.stroke)});
  });
  visit(objs);
  return out;
}
export function restoreBackup(backup) {
  for (const r of backup) {
    if (r.group) { r.o.dirty = true; continue; }
    for (const kind of ['fill', 'stroke']) {
      const v = r.o[kind];
      if (isGradient(v) && Array.isArray(r[kind])) v.colorStops.forEach((s, i) => { s.color = r[kind][i] ?? s.color; });
      else r.o[kind] = r[kind];
    }
    r.o.dirty = true;
  }
}

// ---------------------------------------------------------------------------
// 配色關係
// ---------------------------------------------------------------------------

const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(...x.map((v, i) => v + (y[i] - v) * t)); };

/** 七種配色關係，每組 5 色，第一色接近基準色。 */
export function harmonies(base) {
  const c = normHex(base) || '#F34D93';
  const [h, s0, l0] = toHsl(c);
  const s = Math.max(s0, 8), l = l0;
  const tone = (dh, ds = 0, dl = 0) => hsl(h + dh, clamp(s + ds, 0, 100), clamp(l + dl, 6, 96));
  return [
    {id: 'analogous', name: '類似色', colors: [c, tone(-30), tone(30), tone(-55, -10, 12), tone(55, -10, -12)]},
    {id: 'complement', name: '互補色', colors: [c, tone(180), tone(0, -25, 28), tone(180, -25, 28), tone(180, 0, -22)]},
    {id: 'split', name: '分裂互補', colors: [c, tone(150), tone(210), tone(0, -30, 30), tone(180, -40, -30)]},
    {id: 'triad', name: '三等分', colors: [c, tone(120), tone(240), tone(120, -25, 25), tone(240, -25, -20)]},
    {id: 'tetrad', name: '四方', colors: [c, tone(90), tone(180), tone(270), tone(0, -45, 35)]},
    {id: 'mono', name: '單色階', colors: [0, 1, 2, 3, 4].map(i => hsl(h, clamp(s - Math.abs(i - 2) * 12, 0, 100), clamp(18 + i * 17, 8, 94)))},
    {id: 'shades', name: '明暗階', colors: [mix(c, '#000000', 0.55), mix(c, '#000000', 0.28), c, mix(c, '#FFFFFF', 0.4), mix(c, '#FFFFFF', 0.75)]},
  ];
}

/** 兩組顏色的相似度（雙向最近色平均 OKLab 距離，越小越像）。 */
export function paletteDistance(a, b) {
  const A = a.map(normHex).filter(Boolean), B = b.map(normHex).filter(Boolean);
  if (!A.length || !B.length) return Infinity;
  const near = (x, list) => Math.min(...list.map(y => distance(x, y)));
  const ab = A.reduce((n, x) => n + near(x, B), 0) / A.length;
  const ba = B.reduce((n, y) => n + near(y, A), 0) / B.length;
  return (ab + ba) / 2;
}

/** 精選配色中與目前用色最接近的 n 組。 */
export function closestPalettes(colors, catalog, n = 3) {
  return catalog
    .map(p => ({...p, score: paletteDistance(colors, p.colors)}))
    .filter(p => Number.isFinite(p.score))
    .sort((a, b) => a.score - b.score)
    .slice(0, n);
}

// ---------------------------------------------------------------------------
// 可讀性
// ---------------------------------------------------------------------------

/** WCAG：大字（≥24px，或 ≥18.66px 粗體）AA 只要 3:1。 */
export function readability(text, bg, {fontSize = 16, bold = false} = {}) {
  const ratio = contrast(text, bg);
  const large = fontSize >= 24 || (bold && fontSize >= 18.66);
  return {ratio, large, aa: ratio >= (large ? 3 : 4.5), aaa: ratio >= (large ? 4.5 : 7)};
}

/**
 * 不通過時的建議色：保留文字的色相與彩度，只調明度到剛好通過（往較近的方向），
 * 另附黑白中對比較高的那個。
 */
export function suggestTextColors(text, bg, target = 4.5) {
  const [h, s, l] = toHsl(normHex(text) || '#242424');
  const out = [];
  for (const dir of [-1, 1]) {
    for (let v = l; v >= 0 && v <= 100; v += dir * 2) {
      const c = hsl(h, s, v);
      if (contrast(c, bg) >= target) { out.push({color: c, delta: Math.abs(v - l)}); break; }
    }
  }
  out.sort((a, b) => a.delta - b.delta);
  const bw = contrast('#242424', bg) >= contrast('#FFFFFF', bg) ? '#242424' : '#FFFFFF';
  const list = out.map(x => x.color);
  if (!list.includes(bw)) list.push(bw);
  return list.slice(0, 3);
}

// ---------------------------------------------------------------------------
// 配色角色：依明度與彩度把色票分配到角色，讓非設計背景的使用者套用後也有好的層次與可讀性
// ---------------------------------------------------------------------------

const luminanceOf = c => { const [, , l] = toHsl(c); return l; };
const chromaOf = c => { const [, a, b] = oklab(c); return Math.hypot(a, b); };

/**
 * colors → {primary, secondary, accent, background, text}
 * ・背景色：最亮的顏色（不夠亮時用暖白 #FFFFFF 混入）
 * ・文字色：最暗的顏色（不夠暗時用 #242424）
 * ・主色、輔色、點綴色：其餘顏色依彩度高低；點綴色挑和主色色相差最多的
 */
export function assignRoles(colors) {
  const list = [...new Set((colors || []).map(normHex).filter(Boolean))];
  if (!list.length) return {primary: '#F34D93', secondary: '#F6C9DC', accent: '#F9E15B', background: '#FFFFFF', text: '#242424'};
  const byLight = [...list].sort((a, b) => luminanceOf(b) - luminanceOf(a));
  const lightest = byLight[0], darkest = byLight[byLight.length - 1];
  const background = luminanceOf(lightest) >= 85 ? lightest : mix(lightest, '#FFFFFF', 0.85);
  const text = luminanceOf(darkest) <= 30 ? darkest : '#242424';
  let rest = list.filter(c => c !== background && c !== text);
  if (!rest.length) rest = [list[0]];
  rest.sort((a, b) => chromaOf(b) - chromaOf(a));
  const primary = rest[0];
  const hueGap = c => { const d = Math.abs(toHsl(c)[0] - toHsl(primary)[0]) % 360; return Math.min(d, 360 - d); };
  const others = rest.slice(1);
  const accent = others.length ? [...others].sort((a, b) => hueGap(b) - hueGap(a) || chromaOf(b) - chromaOf(a))[0] : primary;
  const secondary = others.find(c => c !== accent) || mix(primary, background, 0.55);
  return {primary, secondary, accent, background, text};
}

/** 在底色上，文字用 a 或 b 哪個比較清楚。 */
export const betterOn = (bg, a, b) => (contrast(a, bg) >= contrast(b, bg) ? a : b);
