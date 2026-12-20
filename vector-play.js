// 播放模式：不存檔、不開新分頁，直接在工作區顯示實際放映／實際網頁。
// ・PPT：從目前投影片開始，「點擊時」的動畫要點擊才會播放，和真正放映一樣。
// ・網頁：工作區變成實際網頁，可以捲動、看動畫、點按鈕切換分頁或捲到區塊。
// ・設定網址的連結一律在瀏覽器新分頁開啟。
// ・Esc 或再按一次「播放」結束。

import {buildPlayHTML} from './vector-export.js?v=7931bd99c2';

let state = null; // {ed, overlay, url, onKey}

export const isPlaying = () => !!state;

export async function togglePlay(ed) {
  if (state) { stopPlay(ed); return; }
  const stage = ed.q('.v-stage');
  if (!stage) return;
  const overlay = document.createElement('div');
  overlay.className = `v-play is-${ed.doc.type}`;
  overlay.innerHTML = `
    <div class="v-play-bar">
      <b>▶ 播放中</b>
      <span>${ed.doc.type === 'ppt' ? '點擊畫面或按 → 前進、← 返回' : '捲動、點按鈕測試連結（網址開新分頁）'}</span>
      <button type="button" class="v-play-stop">■ 結束（Esc）</button>
    </div>
    <div class="v-play-loading">準備播放…</div>`;
  stage.append(overlay);
  state = {ed, overlay, url: null, onKey: null};
  setDockState(ed, true);
  overlay.querySelector('.v-play-stop').addEventListener('click', () => stopPlay(ed));
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stopPlay(ed); } };
  document.addEventListener('keydown', onKey, true);
  state.onKey = onKey;

  let built;
  try {
    built = await buildPlayHTML(ed);
  } catch (err) {
    console.error(err);
    ed.toast('播放失敗：' + err.message);
    stopPlay(ed);
    return;
  }
  if (!state || state.overlay !== overlay) return; // 準備期間已經結束
  state.url = URL.createObjectURL(new Blob([built.html], {type: 'text/html'}));
  const frame = document.createElement('iframe');
  frame.className = 'v-play-frame';
  frame.title = ed.doc.type === 'ppt' ? '簡報播放' : '網頁播放';
  frame.src = state.url + built.hash;
  frame.addEventListener('load', () => wireFrame(ed, frame));
  overlay.querySelector('.v-play-loading').replaceWith(frame);
}

/** iframe 內：Esc 結束播放；網址連結改成在新分頁開啟。 */
function wireFrame(ed, frame) {
  const win = frame.contentWindow;
  if (!win) return;
  win.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); stopPlay(ed); } }, true);
  win.document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (/^(https?:|mailto:|tel:)/i.test(href)) {
      e.preventDefault();
      e.stopPropagation();
      window.open(href, '_blank', 'noopener');
    }
  }, true);
  frame.focus();
  win.focus();
}

export function stopPlay(ed) {
  if (!state) return;
  const {overlay, url, onKey} = state;
  state = null;
  document.removeEventListener('keydown', onKey, true);
  overlay.remove();
  if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
  setDockState(ed, false);
}

function setDockState(ed, on) {
  const b = ed.q('#v-dock [data-dock="play"]');
  if (!b) return;
  b.classList.toggle('active', on);
  b.querySelector('b').textContent = on ? '■' : '▶';
  b.querySelector('span').textContent = on ? '結束' : '播放';
}
