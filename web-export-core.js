// 網頁與簡報 HTML 匯出的純函式：由「頁面／區塊／項目」資料產生檔案字串。
// 不依賴 DOM 或 Fabric，可用 node:test 測試。Fabric 物件轉成項目（items）在 vector-export.js。

import {animationCSS, animationKeyframes, animationTimeline, pageFile, sectionAnchor} from './vector-core.js?v=7931bd99c2';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const r1 = n => Math.round(n * 10) / 10;
export const ROLE_VARS = ['primary', 'secondary', 'accent', 'background', 'text'];

/** :root 的配色 CSS 變數。roles：{primary:'#..', ...}。 */
export function cssVariables(roles = {}) {
  const lines = ROLE_VARS.filter(k => /^#[\da-f]{6}$/i.test(roles[k] || '')).map(k => `  --${k}: ${roles[k].toUpperCase()};`);
  return lines.length ? `:root {\n${lines.join('\n')}\n}\n` : '';
}

/** 依字級決定標籤：大標 h1、次標 h2、其他 p。 */
export function textTag(fontPx) {
  return fontPx >= 40 ? 'h1' : fontPx >= 26 ? 'h2' : 'p';
}

/**
 * 連結 → href。single：單一 HTML 檔（分頁用 #/p/索引 切換）。
 * pages：[{id, sections:[{id}]}]；current：目前頁面索引。
 */
export function resolveLink(link, pages, current, single = false) {
  if (!link) return '';
  if (link.type === 'url') return link.target;
  if (link.type === 'page') {
    const i = pages.findIndex(p => p.id === link.target);
    if (i < 0) return '';
    return single ? `#/p/${i}` : pageFile(i);
  }
  if (link.type === 'section') {
    const i = pages.findIndex(p => p.sections.some(s => s.id === link.target));
    if (i < 0) return '';
    const anchor = sectionAnchor(link.target);
    if (single) return `#/p/${i}/${anchor}`;
    return i === current ? `#${anchor}` : `${pageFile(i)}#${anchor}`;
  }
  return '';
}

function itemHTML(it, href, anim, scroll) {
  const attrs = `${it.attrs ? ' ' + it.attrs : ''}${scroll ? ' data-reveal' : ''}`;
  const style = `${it.style}${anim}`;
  const target = it.link?.newTab ? ' target="_blank" rel="noopener"' : '';
  if (it.kind === 'button') {
    // 按鈕：真正的 <a>，文字可被搜尋引擎與螢幕閱讀器讀到
    const tag = href ? 'a' : 'span';
    return `<${tag} class="v-object v-btn"${attrs}${href ? ` href="${esc(href)}"${target}` : ''} style="${style}">${it.html}</${tag}>`;
  }
  const inner = it.tag === 'img'
    ? `<img class="v-fill" src="${esc(it.src)}" alt="${esc(it.alt || '')}">`
    : null;
  if (href) {
    // 有連結的物件：外層 <a> 負責定位與動畫
    const body = inner || `<${it.tag} class="v-fill"${it.innerAttrs ? ' ' + it.innerAttrs : ''}${it.innerStyle ? ` style="${it.innerStyle}"` : ''}>${it.html ?? ''}</${it.tag}>`;
    return `<a class="v-object v-link"${attrs} href="${esc(href)}"${target} style="${style}">${body}</a>`;
  }
  if (it.tag === 'img') return `<img class="v-object"${attrs} style="${style}" src="${esc(it.src)}" alt="${esc(it.alt || '')}">`;
  return `<${it.tag} class="v-object"${attrs} style="${style}">${it.html ?? ''}</${it.tag}>`;
}

function sectionHTML(sec, pages, pi, single, flags) {
  const tl = new Map();
  animationTimeline(sec.items.filter(it => it.animation).map(it => ({id: it, animation: it.animation}))).forEach(e => tl.set(e.id, e));
  const body = sec.items.map(it => {
    const t = tl.get(it);
    const scroll = it.animation?.trigger === 'scroll';
    if (scroll) flags.scroll = true;
    const anim = t ? animationCSS(it.animation, {delay: t.start}) : '';
    return '      ' + itemHTML(it, resolveLink(it.link, pages, pi, single), anim, scroll);
  }).join('\n');
  const style = `height:${r1(sec.h)}px;${sec.background ? `background:${sec.background};` : ''}`;
  return `    <section id="${sectionAnchor(sec.id)}" class="v-section${sec.sticky ? ' is-sticky' : ''}" aria-label="${esc(sec.name)}" style="${style}">\n${body}\n    </section>`;
}

function siteCSS({width, roles, background}) {
  return `${cssVariables(roles)}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
html, body { margin: 0; }
body { background: ${background}; font-family: "Noto Sans TC", "Helvetica Neue", Arial, sans-serif; overflow-x: hidden; }
.site { width: ${r1(width)}px; margin: 0 auto; zoom: var(--fit, 1); }
.v-section { position: relative; overflow: hidden; }
.v-section.is-sticky { position: sticky; top: 0; z-index: 10; overflow: visible; }
.v-object { position: absolute; margin: 0; display: block; }
.v-fill { display: block; width: 100%; height: 100%; margin: 0; font: inherit; color: inherit; letter-spacing: inherit; text-align: inherit; white-space: inherit; text-decoration: inherit; }
h1.v-object, h2.v-object, p.v-object { font-weight: inherit; }
svg.v-object, .v-link svg { overflow: visible; }
a.v-link { color: inherit; text-decoration: none; }
.v-btn { display: flex; align-items: center; justify-content: center; text-align: center; text-decoration: none; cursor: pointer; transition: filter .15s, transform .15s; }
a.v-btn:hover, a.v-link:hover { filter: brightness(1.08); }
a.v-btn:focus-visible, a.v-link:focus-visible { outline: 3px solid var(--accent, #F34D93); outline-offset: 3px; }
/* 物件的 animation 寫在 inline style（會把 play-state 重設成 running），所以暫停要用 !important */
.v-object[data-reveal]:not(.in-view) { animation-play-state: paused !important; }
.v-page[hidden] { display: none; }
${animationKeyframes.replace(/}@keyframes/g, '}\n@keyframes')}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .v-object { animation: none !important; }
}
`;
}

/** 視窗比設計寬度窄時等比例縮小整個網站；「捲動到可見時」的動畫；單一檔案的分頁切換。 */
function siteJS({width, single}) {
  return `// 視窗比設計寬度（${r1(width)}px）窄時，整個網站等比例縮小
function fit() {
  document.documentElement.style.setProperty('--fit', String(Math.min(1, window.innerWidth / ${r1(width)})));
}
fit();
window.addEventListener('resize', fit);

// 「捲動到可見時」的動畫：物件進入畫面才開始播放
const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('in-view');
      observer.unobserve(entry.target);
    }
  }
}, {threshold: 0.2}) : null;
document.querySelectorAll('[data-reveal]').forEach(el => observer ? observer.observe(el) : el.classList.add('in-view'));
${single ? `
// 單一檔案：網址 #/p/頁碼/錨點 切換分頁
function route() {
  const m = location.hash.match(/^#\\/p\\/(\\d+)(?:\\/([\\w-]+))?/);
  const index = m ? Number(m[1]) : 0;
  document.querySelectorAll('.v-page').forEach((page, i) => { page.hidden = i !== index; });
  const target = m && m[2] ? document.getElementById(m[2]) : null;
  if (target) target.scrollIntoView();
  else if (m) window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
` : ''}`;
}

/**
 * 產生網站檔案。
 * pages：[{id, name, sections:[{id, name, w, h, sticky, background, items}]}]
 * items：{tag, style, html, attrs, src, alt, animation, link, kind:'button'?}
 * single：true 時回傳一個自給自足的 index.html（CSS、JS 內嵌、分頁以 # 切換）。
 * 回傳 {files: {檔名: 內容}}
 */
export function buildSite({title = 'COLORVERSE', pages, roles = {}, background = '#FFFFFF', single = false}) {
  const width = Math.max(...pages.flatMap(p => p.sections.map(s => s.w)), 320);
  const flags = {scroll: false};
  const css = siteCSS({width, roles, background});
  const js = siteJS({width, single});
  const head = (name, inline) => `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}</title>
${inline ? `<style>\n${css}</style>` : '<link rel="stylesheet" href="styles.css">'}
</head>
<body>
`;
  if (single) {
    const body = pages.map((p, i) => `  <div class="v-page site" id="page-${i + 1}" aria-label="${esc(p.name)}"${i ? ' hidden' : ''}>\n${p.sections.map(s => sectionHTML(s, pages, i, true, flags)).join('\n')}\n  </div>`).join('\n');
    return {files: {'index.html': `${head(title, true)}${body}\n<script>\n${js}</script>\n</body>\n</html>\n`}};
  }
  const files = {};
  pages.forEach((p, i) => {
    const body = `  <main class="site">\n${p.sections.map(s => sectionHTML(s, pages, i, false, flags)).join('\n')}\n  </main>`;
    files[pageFile(i)] = `${head(pages.length > 1 && i ? `${p.name}｜${title}` : title, false)}${body}\n<script src="script.js" defer></script>\n</body>\n</html>\n`;
  });
  files['styles.css'] = css;
  files['script.js'] = js;
  return {files};
}

// ---------------------------------------------------------------------------
// 簡報 HTML（播放投影片）：點擊或方向鍵前進，依觸發順序播放動畫，換頁時播放轉場
// ---------------------------------------------------------------------------

const TRANSITION_CSS = `
@keyframes cv-t-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes cv-t-push { from { transform: translateX(100%); } to { transform: none; } }
@keyframes cv-t-wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes cv-t-zoom { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: none; } }`;

/**
 * slides：[{name, w, h, background, transition, transitionDuration, notes, items}]
 * 每張投影片的動畫依 animationTimeline 分步：第 0 步進入投影片就播，其餘每點一下播一步。
 */
export function buildSlideshow({title = '簡報', slides, roles = {}}) {
  const w = slides[0]?.w || 1920, h = slides[0]?.h || 1080;
  const html = slides.map((sl, si) => {
    const tl = new Map();
    animationTimeline(sl.items.filter(it => it.animation).map(it => ({id: it, animation: it.animation}))).forEach(e => tl.set(e.id, e));
    const steps = Math.max(0, ...[...tl.values()].map(e => e.step));
    const items = sl.items.map(it => {
      const t = tl.get(it);
      const anim = t ? animationCSS(it.animation, {delay: t.start}) : '';
      const step = t ? ` data-step="${t.step}"` : '';
      const href = it.link?.type === 'slide' ? `#${Number(it.link.target) || 1}` : it.link?.type === 'url' ? it.link.target : '';
      return '    ' + itemHTML({...it, attrs: `${it.attrs || ''}${step}`.trim(), link: it.link?.type === 'url' ? it.link : null}, href, anim, false);
    }).join('\n');
    return `  <section class="slide" data-steps="${steps}" data-transition="${esc(sl.transition || 'none')}" style="--td:${sl.transitionDuration || 0.6}s;${sl.background ? `background:${sl.background};` : ''}" aria-label="${esc(`${si + 1}. ${sl.name || ''}`)}">\n${items}\n  </section>`;
  }).join('\n');
  const css = `${cssVariables(roles)}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: #111; overflow: hidden; font-family: "Noto Sans TC", Arial, sans-serif; }
.deck { position: absolute; left: 50%; top: 50%; width: ${w}px; height: ${h}px; transform: translate(-50%, -50%) scale(var(--fit, 1)); }
.slide { position: absolute; inset: 0; background: #fff; overflow: hidden; visibility: hidden; }
.slide.active { visibility: visible; z-index: 2; }
.slide.leaving { visibility: visible; z-index: 1; }
.slide.active[data-transition="fade"] { animation: cv-t-fade var(--td) ease both; }
.slide.active[data-transition="push"] { animation: cv-t-push var(--td) ease both; }
.slide.active[data-transition="wipe"] { animation: cv-t-wipe var(--td) ease both; }
.slide.active[data-transition="zoom"] { animation: cv-t-zoom var(--td) ease both; }
.slide.no-anim { animation: none !important; }
.v-object { position: absolute; margin: 0; display: block; }
.v-fill { display: block; width: 100%; height: 100%; margin: 0; font: inherit; color: inherit; letter-spacing: inherit; text-align: inherit; white-space: inherit; text-decoration: inherit; }
.v-btn { display: flex; align-items: center; justify-content: center; text-decoration: none; }
a.v-link { color: inherit; text-decoration: none; }
.slide:not(.active) .v-object { animation: none !important; }
/* 物件的 animation 寫在 inline style（會把 play-state 重設成 running），所以暫停要用 !important */
.v-object[data-step]:not(.go) { animation-play-state: paused !important; }
.hud { position: fixed; right: 12px; bottom: 10px; color: #bbb; font-size: 13px; z-index: 9; user-select: none; }
.hud button { background: #333; color: #fff; border: 0; padding: 6px 10px; margin-left: 4px; cursor: pointer; }
${animationKeyframes.replace(/}@keyframes/g, '}\n@keyframes')}
${TRANSITION_CSS}
`;
  const js = `const slides = [...document.querySelectorAll('.slide')];
let index = 0, step = 0;
function fit() {
  document.documentElement.style.setProperty('--fit', String(Math.min(window.innerWidth / ${w}, window.innerHeight / ${h})));
}
function play(slide, n) {
  slide.querySelectorAll('[data-step="' + n + '"]').forEach(el => el.classList.add('go'));
}
function show(i, {instant = false} = {}) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  const prev = slides[index];
  slides.forEach(s => s.classList.remove('active', 'leaving', 'no-anim'));
  if (prev && prev !== slides[i] && !instant) {
    prev.classList.add('leaving');
    setTimeout(() => prev.classList.remove('leaving'), 1200);
  }
  index = i;
  step = 0;
  const slide = slides[i];
  slide.querySelectorAll('.go').forEach(el => el.classList.remove('go'));
  if (instant) slide.classList.add('no-anim');
  void slide.offsetWidth;
  slide.classList.add('active');
  play(slide, 0);
  document.querySelector('#count').textContent = (i + 1) + ' / ' + slides.length;
  history.replaceState(null, '', '#' + (i + 1));
}
function next() {
  const slide = slides[index];
  if (step < Number(slide.dataset.steps)) { step++; play(slide, step); return; }
  if (index < slides.length - 1) show(index + 1);
}
function prev() { if (index > 0) show(index - 1, {instant: true}); }
document.addEventListener('keydown', e => {
  if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); next(); }
  if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); prev(); }
  if (e.key === 'Home') show(0, {instant: true});
  if (e.key === 'End') show(slides.length - 1, {instant: true});
  if (e.key === 'f') document.documentElement.requestFullscreen?.();
});
document.querySelector('.deck').addEventListener('click', e => { if (!e.target.closest('a')) next(); });
document.querySelector('#fs').addEventListener('click', () => document.documentElement.requestFullscreen?.());
window.addEventListener('resize', fit);
window.addEventListener('hashchange', () => { const n = Number(location.hash.slice(1)); if (n && n - 1 !== index) show(n - 1, {instant: true}); });
fit();
show(Math.max(0, (Number(location.hash.slice(1)) || 1) - 1), {instant: true});
`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${css}</style>
</head>
<body>
<div class="deck">
${html}
</div>
<div class="hud"><span id="count"></span><button type="button" id="fs" title="全螢幕（F）">⛶</button></div>
<script>
${js}</script>
</body>
</html>
`;
}
