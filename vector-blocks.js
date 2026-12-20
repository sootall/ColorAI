// 版型積木（純資料）：網頁區塊、投影片版面。
// 每個元素都帶配色角色（role），套用色票時會一起換色，非設計背景的使用者也能維持一致的配色。
// 座標以區塊／投影片左上角為原點（px）。

export const SECTION_BLOCKS = [
  {id: 'blank', name: '空白區塊', icon: '▭', h: 600},
  {id: 'navbar', name: '導覽列', icon: '☰', h: 84, sticky: true},
  {id: 'hero', name: '主視覺', icon: '★', h: 720},
  {id: 'features', name: '三欄特色', icon: '▥', h: 620},
  {id: 'imageText', name: '圖文並排', icon: '◧', h: 560},
  {id: 'cta', name: '行動呼籲', icon: '➜', h: 380},
  {id: 'footer', name: '頁尾', icon: '▁', h: 240},
];

export const SLIDE_LAYOUTS = [
  {id: 'blank', name: '空白', icon: '▭'},
  {id: 'title', name: '標題頁', icon: 'T'},
  {id: 'titleContent', name: '標題與內文', icon: '☰'},
  {id: 'twoCol', name: '兩欄', icon: '◫'},
  {id: 'section', name: '章節頁', icon: '§'},
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * 網頁區塊內容。w、h：區塊寬高；pages：[{id, name}] 供導覽列建立連結。
 * 回傳元素陣列：{kind, x, y, w, h, role, text, size, weight, align, radius, opacity, link}
 */
export function sectionElements(id, w, h, {pages = [], title = '你的品牌'} = {}) {
  const s = clamp(w / 1440, 0.45, 1.2);
  const pad = Math.round(clamp(w * 0.07, 20, 120));
  const narrow = w < 700;
  const bg = role => ({kind: 'rect', x: 0, y: 0, w, h, role, name: '區塊底色'});
  switch (id) {
    case 'navbar': {
      const links = (pages.length ? pages : [{id: '', name: '首頁'}, {id: '', name: '關於'}, {id: '', name: '聯絡'}]).slice(0, narrow ? 2 : 5);
      const bw = Math.round(120 * s + 20), gap = Math.round(12 * s), bh = Math.round(h * 0.5);
      const startX = w - pad - links.length * bw - (links.length - 1) * gap;
      return [
        bg('background'),
        {kind: 'text', x: pad, y: Math.round(h * 0.28), w: 300, h: Math.round(30 * s), role: 'text', text: title, size: Math.round(28 * s), weight: 700, name: '標誌文字'},
        ...links.map((p, i) => ({kind: 'button', x: startX + i * (bw + gap), y: Math.round((h - bh) / 2), w: bw, h: bh, role: i === links.length - 1 ? 'primary' : 'background', textRole: i === links.length - 1 ? 'background' : 'text', text: p.name, size: Math.round(16 * s + 2), radius: Math.round(bh / 2), link: p.link || (p.id ? {type: 'page', target: p.id} : null), name: `導覽：${p.name}`})),
      ];
    }
    case 'hero': {
      const tw = narrow ? w - pad * 2 : w * 0.52;
      return [
        bg('background'),
        {kind: 'ellipse', x: narrow ? w * 0.45 : w * 0.62, y: h * 0.14, w: narrow ? w * 0.5 : w * 0.34, h: narrow ? w * 0.5 : w * 0.34, role: 'secondary', opacity: 0.85, name: '裝飾圓'},
        {kind: 'ellipse', x: narrow ? w * 0.7 : w * 0.82, y: h * 0.58, w: w * 0.12, h: w * 0.12, role: 'accent', name: '點綴圓'},
        {kind: 'textbox', x: pad, y: h * 0.26, w: tw, h: 160 * s, role: 'text', text: '用色彩說出\n你的故事', size: Math.round(72 * s + 8), weight: 800, lineHeight: 1.15, name: '主標'},
        {kind: 'textbox', x: pad, y: h * 0.26 + 200 * s + 20, w: tw, h: 60, role: 'text', text: '一句話介紹你提供的服務或產品，讓訪客三秒內看懂。', size: Math.round(20 * s + 4), opacity: 0.8, name: '副標'},
        {kind: 'button', x: pad, y: h * 0.26 + 290 * s + 40, w: 200 * s + 40, h: 56 * s + 8, role: 'primary', textRole: 'background', text: '立即了解', size: Math.round(18 * s + 4), radius: 999, name: '主要按鈕'},
      ];
    }
    case 'features': {
      const cols = narrow ? 1 : 3, gap = Math.round(32 * s);
      const cw = (w - pad * 2 - gap * (cols - 1)) / cols;
      const top = 150 * s + 40;
      const ch = narrow ? (h - top - 40) / 3 - gap : h - top - 70 * s;
      const items = [['快速上手', '三步驟完成設定，馬上開始使用。'], ['風格一致', '一鍵套用色票，全站配色同步更新。'], ['安心可靠', '資料保存在你的裝置，隨時可以匯出。']];
      return [
        bg('background'),
        {kind: 'textbox', x: pad, y: 60 * s, w: w - pad * 2, h: 60, role: 'text', text: '為什麼選擇我們', size: Math.round(44 * s + 6), weight: 800, align: 'center', name: '區塊標題'},
        ...items.flatMap(([t, d], i) => {
          const x = narrow ? pad : pad + i * (cw + gap), y = narrow ? top + i * (ch + gap) : top;
          return [
            {kind: 'rect', x, y, w: cw, h: ch, role: 'secondary', opacity: 0.22, radius: 18 * s, name: `卡片 ${i + 1}`},
            {kind: 'ellipse', x: x + 28 * s, y: y + 28 * s, w: 56 * s + 8, h: 56 * s + 8, role: ['primary', 'accent', 'secondary'][i], name: `圖示 ${i + 1}`},
            {kind: 'textbox', x: x + 28 * s, y: y + 110 * s + 8, w: cw - 56 * s, h: 40, role: 'text', text: t, size: Math.round(24 * s + 4), weight: 700, name: `卡片標題 ${i + 1}`},
            {kind: 'textbox', x: x + 28 * s, y: y + 160 * s + 12, w: cw - 56 * s, h: 60, role: 'text', text: d, size: Math.round(16 * s + 3), opacity: 0.8, name: `卡片說明 ${i + 1}`},
          ];
        }),
      ];
    }
    case 'imageText': {
      const half = narrow ? w - pad * 2 : (w - pad * 3) / 2;
      const imgH = narrow ? h * 0.45 : h - pad * 1.4;
      const tx = narrow ? pad : pad * 2 + half, ty = narrow ? pad * 0.7 + imgH + 24 : h * 0.24;
      return [
        bg('background'),
        {kind: 'rect', x: pad, y: narrow ? pad * 0.7 : pad * 0.7, w: half, h: imgH, role: 'secondary', radius: 20 * s, name: '圖片位置（可置入圖片後用剪裁遮色片）'},
        {kind: 'textbox', x: tx, y: ty, w: half, h: 60, role: 'text', text: '把重點說清楚', size: Math.round(40 * s + 6), weight: 800, name: '標題'},
        {kind: 'textbox', x: tx, y: ty + 80 * s + 20, w: half, h: 120, role: 'text', text: '用兩三句話說明特色與好處。段落保持短句，搭配一張圖片，閱讀起來更輕鬆。', size: Math.round(17 * s + 3), lineHeight: 1.6, opacity: 0.85, name: '內文'},
        {kind: 'button', x: tx, y: ty + 230 * s + 40, w: 180 * s + 30, h: 50 * s + 8, role: 'accent', textRole: 'text', text: '看更多', size: Math.round(16 * s + 3), radius: 12 * s, name: '按鈕'},
      ];
    }
    case 'cta':
      return [
        bg('primary'),
        {kind: 'textbox', x: pad, y: h * 0.24, w: w - pad * 2, h: 60, role: 'background', text: '準備好開始了嗎？', size: Math.round(48 * s + 6), weight: 800, align: 'center', name: '標題'},
        {kind: 'button', x: (w - (220 * s + 40)) / 2, y: h * 0.24 + 110 * s + 20, w: 220 * s + 40, h: 58 * s + 8, role: 'accent', textRole: 'text', text: '聯絡我們', size: Math.round(18 * s + 4), radius: 999, name: '按鈕'},
      ];
    case 'footer':
      return [
        bg('text'),
        {kind: 'text', x: pad, y: h * 0.3, w: 300, h: 30, role: 'background', text: title, size: Math.round(24 * s + 4), weight: 700, name: '頁尾標誌'},
        {kind: 'textbox', x: pad, y: h * 0.3 + 50 * s + 10, w: w - pad * 2, h: 30, role: 'background', text: '© 2026 你的品牌．聯絡信箱 hello@example.com', size: Math.round(14 * s + 3), opacity: 0.7, name: '版權說明'},
      ];
    default:
      return [bg('background')];
  }
}

/** 投影片版面內容。 */
export function slideElements(id, w, h, {title = '簡報標題'} = {}) {
  const s = Math.min(w / 1920, h / 1080);
  const pad = 110 * s;
  const bg = role => ({kind: 'rect', x: 0, y: 0, w, h, role, name: '背景'});
  switch (id) {
    case 'title':
      return [
        bg('background'),
        {kind: 'rect', x: 0, y: h - 60 * s, w, h: 60 * s, role: 'primary', name: '底部色帶'},
        {kind: 'rect', x: pad, y: h * 0.3, w: 14 * s, h: 220 * s, role: 'accent', name: '強調線'},
        {kind: 'textbox', x: pad + 50 * s, y: h * 0.3, w: w * 0.7, h: 140 * s, role: 'text', text: title, size: Math.round(96 * s), weight: 800, name: '標題'},
        {kind: 'textbox', x: pad + 50 * s, y: h * 0.3 + 150 * s, w: w * 0.7, h: 60 * s, role: 'text', text: '副標題・報告者・日期', size: Math.round(40 * s), opacity: 0.75, name: '副標題'},
      ];
    case 'titleContent':
      return [
        bg('background'),
        {kind: 'textbox', x: pad, y: pad * 0.8, w: w - pad * 2, h: 90 * s, role: 'text', text: '投影片標題', size: Math.round(72 * s), weight: 800, name: '標題'},
        {kind: 'rect', x: pad, y: pad * 0.8 + 100 * s, w: 120 * s, h: 10 * s, role: 'primary', name: '標題底線'},
        {kind: 'textbox', x: pad, y: pad * 0.8 + 160 * s, w: w - pad * 2, h: h * 0.55, role: 'text', text: '• 第一個重點\n• 第二個重點\n• 第三個重點', size: Math.round(48 * s), lineHeight: 1.6, name: '內文'},
      ];
    case 'twoCol': {
      const cw = (w - pad * 3) / 2, top = pad * 0.8 + 170 * s;
      return [
        bg('background'),
        {kind: 'textbox', x: pad, y: pad * 0.8, w: w - pad * 2, h: 90 * s, role: 'text', text: '比較與對照', size: Math.round(72 * s), weight: 800, name: '標題'},
        {kind: 'rect', x: pad, y: top, w: cw, h: h - top - pad, role: 'secondary', opacity: 0.25, radius: 24 * s, name: '左欄底'},
        {kind: 'rect', x: pad * 2 + cw, y: top, w: cw, h: h - top - pad, role: 'accent', opacity: 0.25, radius: 24 * s, name: '右欄底'},
        {kind: 'textbox', x: pad + 40 * s, y: top + 40 * s, w: cw - 80 * s, h: 300 * s, role: 'text', text: '左欄重點\n說明文字', size: Math.round(44 * s), lineHeight: 1.5, name: '左欄'},
        {kind: 'textbox', x: pad * 2 + cw + 40 * s, y: top + 40 * s, w: cw - 80 * s, h: 300 * s, role: 'text', text: '右欄重點\n說明文字', size: Math.round(44 * s), lineHeight: 1.5, name: '右欄'},
      ];
    }
    case 'section':
      return [
        bg('primary'),
        {kind: 'textbox', x: pad, y: h * 0.32, w: w * 0.3, h: 200 * s, role: 'background', text: '01', size: Math.round(160 * s), weight: 800, opacity: 0.5, name: '章節號'},
        {kind: 'textbox', x: pad, y: h * 0.32 + 200 * s, w: w - pad * 2, h: 100 * s, role: 'background', text: '章節名稱', size: Math.round(80 * s), weight: 800, name: '章節名稱'},
      ];
    default:
      return [];
  }
}
