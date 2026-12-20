// 印前檢查（純函式）：送印刷廠或包裝工廠前，找出常見的印刷問題。
// 座標都是畫布 px（96dpi）；呼叫端負責把 Fabric 物件整理成 items。

import {inkCoverage} from './vector-core.js?v=7931bd99c2';

const MM = 96 / 25.4;
const PT = 96 / 72;

/** 線段與矩形的最短距離（相交時為 0）。 */
export function segmentRectDistance([[x1, y1], [x2, y2]], r) {
  const inside = (x, y) => x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;
  if (inside(x1, y1) || inside(x2, y2)) return 0;
  const edges = [
    [[r.left, r.top], [r.left + r.width, r.top]], [[r.left + r.width, r.top], [r.left + r.width, r.top + r.height]],
    [[r.left + r.width, r.top + r.height], [r.left, r.top + r.height]], [[r.left, r.top + r.height], [r.left, r.top]],
  ];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const hit = ([p1, p2], [p3, p4]) => cross(p1, p2, p3) * cross(p1, p2, p4) < 0 && cross(p3, p4, p1) * cross(p3, p4, p2) < 0;
  if (edges.some(e => hit([[x1, y1], [x2, y2]], e))) return 0;
  const ptSeg = ([px, py], [[ax, ay], [bx, by]]) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  const corners = [[r.left, r.top], [r.left + r.width, r.top], [r.left, r.top + r.height], [r.left + r.width, r.top + r.height]];
  return Math.min(...corners.map(c => ptSeg(c, [[x1, y1], [x2, y2]])), ...edges.flatMap(e => [ptSeg([x1, y1], e), ptSeg([x2, y2], e)]));
}

/**
 * items：[{id, name, kind: 'text'|'image'|'shape', box, fontPt, strokePt, imageDpi, fill, contrast}]
 * opts：{type, trim, bleed(px), safe(px), cuts, folds}（cuts／folds：[[[x,y],[x,y]], …]，包裝用）
 * 回傳 [{level, code, id, message}]，依嚴重程度排序。
 */
export function preflight(items, {type = 'print', trim, bleed = 3 * MM, safe = 3 * MM, cuts = [], folds = []} = {}) {
  const out = [];
  const add = (level, code, it, message) => out.push({level, code, id: it?.id ?? null, message});
  const T = trim;
  for (const it of items) {
    const b = it.box, name = it.name || '物件';
    const right = b.left + b.width, bottom = b.top + b.height;
    if (T && type === 'print') {
      const outside = right < T.x - bleed || b.left > T.x + T.w + bleed || bottom < T.y - bleed || b.top > T.y + T.h + bleed;
      if (outside) { add('info', 'outside', it, `「${name}」在出血範圍外，不會被印出。`); continue; }
      if (it.kind !== 'text' && bleed > 0) {
        // 超出裁切線、卻沒有延伸到出血邊：裁切時可能露白邊
        const sides = [
          b.left < T.x - 0.5 && b.left > T.x - bleed + 0.5,
          right > T.x + T.w + 0.5 && right < T.x + T.w + bleed - 0.5,
          b.top < T.y - 0.5 && b.top > T.y - bleed + 0.5,
          bottom > T.y + T.h + 0.5 && bottom < T.y + T.h + bleed - 0.5,
        ];
        const flush = [Math.abs(b.left - T.x) < 0.5, Math.abs(right - T.x - T.w) < 0.5, Math.abs(b.top - T.y) < 0.5, Math.abs(bottom - T.y - T.h) < 0.5];
        if (sides.some(Boolean)) add('warn', 'bleed', it, `「${name}」超出裁切線但沒有延伸到出血邊，裁切後可能露出白邊。`);
        else if (flush.some(Boolean)) add('warn', 'bleed', it, `「${name}」剛好貼齊裁切線，建議延伸到出血邊（多 ${Math.round(bleed / MM * 10) / 10}mm）。`);
      }
      if (it.kind === 'text') {
        const inSafe = b.left >= T.x + safe - 0.5 && right <= T.x + T.w - safe + 0.5 && b.top >= T.y + safe - 0.5 && bottom <= T.y + T.h - safe + 0.5;
        if (!inSafe) add('warn', 'safe', it, `文字「${name}」離裁切線不到 ${Math.round(safe / MM)}mm，裁切時可能被切到。`);
      }
    }
    if (type === 'package' && it.kind === 'text') {
      if (folds.some(f => segmentRectDistance(f, b) === 0)) add('warn', 'fold', it, `文字「${name}」跨過摺線，摺好後會被折斷。`);
      else if (cuts.some(c => segmentRectDistance(c, b) < safe)) add('warn', 'safe', it, `文字「${name}」離裁切線不到 ${Math.round(safe / MM)}mm。`);
    }
    if (it.kind === 'text' && it.fontPt > 0 && it.fontPt < 6) add('warn', 'small', it, `文字「${name}」只有 ${Math.round(it.fontPt * 10) / 10}pt，印刷後不易閱讀（建議 6pt 以上）。`);
    if (it.strokePt > 0 && it.strokePt < 0.25) add('warn', 'hairline', it, `「${name}」線條只有 ${Math.round(it.strokePt * 100) / 100}pt，可能印不出來（建議 0.25pt 以上）。`);
    if (it.kind === 'image' && it.imageDpi > 0 && it.imageDpi < 300) add(it.imageDpi < 150 ? 'error' : 'warn', 'dpi', it, `圖片「${name}」實際解析度約 ${Math.round(it.imageDpi)}dpi，印刷建議 300dpi。`);
    if (it.fill && inkCoverage(it.fill) > 300) add('warn', 'ink', it, `「${name}」總墨量 ${inkCoverage(it.fill)}%，超過 300% 容易背印。`);
    if (it.kind === 'text' && it.contrast && it.contrast < 3) add('warn', 'contrast', it, `文字「${name}」與背景對比只有 ${Math.round(it.contrast * 10) / 10}:1，不易閱讀。`);
  }
  const rank = {error: 0, warn: 1, info: 2};
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

export const pxToPt = px => px / PT;
