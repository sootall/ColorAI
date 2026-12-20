// 範例模板（純資料＋純函式）：四種類型各 10 個完整作品，一鍵套用成新文件。
// 每個範例的 build() 回傳「計畫」：
//   {spec, palette, boardNames?, pages:[{name, transition, transitionDuration, notes, sections?, boards:[元素陣列]}]}
// 元素座標以工作區域左上角為原點（px），都帶配色角色，套用任何色票都會整體換色。
// 連結以符號表示：{section:i}、{page:i}、{slide:i}、{url, newTab}，套用時換成實際 id。

import {buildDieline, centroid, polygonBounds} from './package-core.js?v=7931bd99c2';
import {toPx, packageDefaults, PACKAGE_MARGIN} from './vector-core.js?v=7931bd99c2';
import {assignRoles} from './vector-color.js?v=7931bd99c2';

// ---------------------------------------------------------------------------
// 元素小工具
// ---------------------------------------------------------------------------

const R = (x, y, w, h, role, o = {}) => ({kind: 'rect', x, y, w, h, role, ...o});
const E = (x, y, w, h, role, o = {}) => ({kind: 'ellipse', x, y, w, h, role, ...o});
const C = (cx, cy, r, role, o = {}) => E(cx - r, cy - r, r * 2, r * 2, role, o);
const TRI = (x, y, w, h, role, o = {}) => ({kind: 'triangle', x, y, w, h, role, ...o});
const RING = (cx, cy, r, role, width = 4, o = {}) => ({kind: 'ellipse', x: cx - r, y: cy - r, w: r * 2, h: r * 2, role, stroke: width, ...o});
const BOX = (x, y, w, h, role, width = 3, o = {}) => ({kind: 'rect', x, y, w, h, role, stroke: width, ...o});

/** 估計文字行數（中文約一字一個字級寬）。 */
function lines(text, size, w) {
  return String(text).split('\n').reduce((n, line) => {
    let units = 0;
    for (const ch of line) units += /[\u0000-ɏ]/.test(ch) ? 0.55 : 1;
    return n + Math.max(1, Math.ceil((units * size) / Math.max(size, w)));
  }, 0);
}
/** 區域文字。 */
const T = (x, y, w, text, size, role = 'text', o = {}) => ({
  kind: 'textbox', x, y, w, text, size, role,
  h: lines(text, size, w) * size * (o.lineHeight || 1.3), ...o,
});
const BTN = (x, y, w, h, text, o = {}) => ({kind: 'button', x, y, w, h, text, role: 'primary', textRole: 'background', size: Math.round(h * 0.36), radius: Math.round(h / 2), ...o});
const A = (name, trigger, duration = 0.6, delay = 0) => ({name, trigger, duration, delay});
const BG = (w, h, role = 'background') => R(0, 0, w, h, role, {name: '背景', back: true});

/** 條碼（細長矩形）。 */
function barcode(x, y, w, h, role = 'text') {
  const out = [R(x - 6, y - 6, w + 12, h + 22, 'background', {name: '條碼底'})];
  const pattern = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 1, 3, 2, 1, 2];
  const unit = w / pattern.reduce((a, b) => a + b * 2, 0);
  let cx = x;
  pattern.forEach(p => { out.push(R(cx, y, Math.max(0.6, p * unit), h, role, {name: '條碼'})); cx += p * unit * 2; });
  out.push(T(x, y + h + 2, w, '4 710000 123456', Math.max(6, h * 0.22), role, {align: 'center', font: 'mono', name: '條碼數字'}));
  return out;
}

// ---------------------------------------------------------------------------
// 一般印刷品
// ---------------------------------------------------------------------------

const A4 = [794, 1123], A5 = [559, 794], CARD = [340, 204], POST = [559, 378];

const PRINT = [
  {
    id: 'p-cafe', name: '咖啡店開幕海報', desc: 'A4 直式・新店開幕、優惠資訊', icon: '☕',
    palette: ['#F8F1E7', '#3B2A20', '#C8875A', '#E9C46A', '#7A9E7E'],
    build: () => {
      const [w, h] = A4;
      return {spec: {type: 'print', template: 'a4'}, pages: [{boards: [[
        BG(w, h),
        C(w * 0.7, h * 0.22, 230, 'primary', {opacity: 0.9, name: '主視覺圓'}),
        C(w * 0.18, h * 0.42, 90, 'accent', {name: '點綴圓'}),
        C(w * 0.62, h * 0.36, 46, 'secondary', {name: '小圓'}),
        T(60, 70, 360, 'GRAND OPENING', 20, 'text', {weight: 700, cs: 300, font: 'space', name: '英文標'}),
        T(60, 400, 674, '慢慢喝，\n好好過日子', 84, 'text', {weight: 900, lineHeight: 1.15, name: '主標'}),
        R(60, 640, 120, 8, 'primary', {name: '分隔線'}),
        T(60, 680, 520, '巷口的小咖啡館正式開幕。每天現烘豆子、手沖單品與自家烘焙甜點，等你來坐坐。', 22, 'text', {lineHeight: 1.7, name: '內文'}),
        R(60, 830, 674, 150, 'secondary', {radius: 16, name: '優惠框'}),
        T(90, 858, 300, '開幕週限定', 22, 'background', {weight: 700, name: '優惠標'}),
        T(90, 898, 400, '全品項第二杯半價', 40, 'background', {weight: 900, name: '優惠內容'}),
        T(500, 880, 210, '5.20 – 5.26', 30, 'background', {weight: 700, align: 'right', font: 'space', name: '日期'}),
        T(60, 1030, 674, '台北市大安區溫州街 18 號　｜　08:00 – 18:00　｜　@slowcup.cafe', 16, 'text', {name: '店家資訊'}),
      ]]}]};
    },
  },
  {
    id: 'p-music', name: '音樂祭活動海報', desc: 'A4 直式・大字排版、演出陣容', icon: '🎵',
    palette: ['#16131F', '#FF4D6D', '#FFD23F', '#3BCEAC', '#F5F3FF'],
    build: () => {
      const [w, h] = A4;
      return {spec: {type: 'print', template: 'a4'}, pages: [{boards: [[
        BG(w, h, 'text'),
        C(w * 0.5, h * 0.34, 300, 'primary', {name: '太陽'}),
        R(0, h * 0.34, w, 18, 'accent', {name: '光帶 1'}),
        R(0, h * 0.34 + 44, w, 18, 'accent', {name: '光帶 2', opacity: 0.7}),
        R(0, h * 0.34 + 88, w, 18, 'accent', {name: '光帶 3', opacity: 0.4}),
        TRI(-40, h * 0.5, 520, 300, 'secondary', {name: '山 1'}),
        TRI(320, h * 0.46, 560, 340, 'background', {name: '山 2', opacity: 0.9}),
        T(50, 60, 694, 'SUMMER SOUND FEST 2026', 26, 'background', {weight: 700, cs: 200, font: 'space', align: 'center', name: '英文標'}),
        T(50, 790, 694, '夏日聲音祭', 104, 'background', {weight: 900, align: 'center', name: '主標'}),
        T(50, 930, 694, '落日飛車　Sunset Rollercoaster　・　草東沒有派對\n告五人　・　魚丁糸　・　Hello Nico　・　更多演出', 20, 'background', {align: 'center', lineHeight: 1.7, name: '演出陣容'}),
        R(197, 1020, 400, 56, 'accent', {radius: 28, name: '日期底'}),
        T(197, 1033, 400, '8.15 – 8.16　大佳河濱公園', 22, 'text', {weight: 700, align: 'center', name: '日期地點'}),
      ]]}]};
    },
  },
  {
    id: 'p-card-min', name: '品牌名片・簡約款', desc: '90×54mm・正反兩面', icon: '💳',
    palette: ['#FAFAF7', '#1F2A44', '#3E7CB1', '#F2A541', '#DDE3EA'],
    build: () => {
      const [w, h] = CARD;
      return {spec: {type: 'print', template: 'card', count: 2}, boardNames: ['名片正面', '名片背面'], pages: [{boards: [[
        BG(w, h),
        R(0, 0, 10, h, 'primary', {name: '色條'}),
        T(34, 34, 260, '林品妤', 26, 'text', {weight: 700, name: '姓名'}),
        T(34, 72, 260, 'Pin-Yu Lin ・ 品牌設計師', 11, 'text', {cs: 50, name: '職稱'}),
        R(34, 104, 40, 3, 'accent', {name: '分隔'}),
        T(34, 120, 280, '0912-345-678\nhello@studio-lin.tw\n台北市信義區松仁路 100 號', 10, 'text', {lineHeight: 1.6, name: '聯絡資訊'}),
      ], [
        BG(w, h, 'primary'),
        C(w / 2, 82, 34, 'accent', {name: '標誌圓'}),
        T(w / 2 - 30, 64, 60, 'L', 34, 'primary', {weight: 900, align: 'center', font: 'playfair', name: '標誌字'}),
        T(20, 132, w - 40, 'LIN DESIGN STUDIO', 14, 'background', {weight: 700, cs: 300, align: 'center', font: 'space', name: '品牌名'}),
        T(20, 156, w - 40, '讓品牌被好好記住', 10, 'background', {align: 'center', name: '標語'}),
      ]]}]};
    },
  },
  {
    id: 'p-card-pop', name: '創意工作室名片', desc: '90×54mm・活潑幾何圖形', icon: '🔶',
    palette: ['#FFF8EC', '#2B2D42', '#EF476F', '#FFD166', '#06D6A0'],
    build: () => {
      const [w, h] = CARD;
      return {spec: {type: 'print', template: 'card', count: 2}, boardNames: ['名片正面', '名片背面'], pages: [{boards: [[
        BG(w, h),
        C(w - 30, 30, 70, 'primary', {name: '圓'}),
        TRI(w - 120, h - 70, 90, 70, 'accent', {name: '三角'}),
        R(w - 60, h - 54, 40, 40, 'secondary', {radius: 8, angle: 15, name: '方塊'}),
        T(26, 40, 200, '陳大文', 24, 'text', {weight: 900, name: '姓名'}),
        T(26, 76, 200, '插畫 ／ 動態設計', 11, 'text', {name: '職稱'}),
        T(26, 132, 220, 'IG @dawen.draws\ndawen@pop.studio', 10, 'text', {lineHeight: 1.6, name: '聯絡資訊'}),
      ], [
        BG(w, h, 'secondary'),
        C(70, 102, 50, 'primary', {name: '圓 1'}),
        C(130, 102, 50, 'accent', {name: '圓 2', opacity: 0.85}),
        T(170, 80, 150, 'POP\nSTUDIO', 22, 'text', {weight: 900, font: 'space', lineHeight: 1.05, name: '品牌名'}),
      ]]}]};
    },
  },
  {
    id: 'p-postcard', name: '旅行明信片', desc: '148×100mm・橫式風景插圖', icon: '🏝',
    palette: ['#FDF6E3', '#264653', '#2A9D8F', '#E9C46A', '#F4A261'],
    build: () => {
      const [w, h] = POST;
      return {spec: {type: 'print', template: 'postcard', count: 2}, boardNames: ['明信片正面', '明信片背面'], pages: [{boards: [[
        BG(w, h, 'accent'),
        C(w * 0.72, h * 0.32, 60, 'secondary', {name: '太陽'}),
        TRI(-60, h * 0.36, 380, 200, 'primary', {name: '山 1'}),
        TRI(200, h * 0.3, 420, 240, 'text', {name: '山 2', opacity: 0.85}),
        R(0, h * 0.72, w, h * 0.28, 'primary', {name: '海'}),
        R(40, h * 0.8, 120, 4, 'background', {name: '浪 1', opacity: 0.7}),
        R(220, h * 0.86, 160, 4, 'background', {name: '浪 2', opacity: 0.7}),
        T(30, 26, 400, 'Greetings from', 18, 'text', {font: 'playfair', name: '英文'}),
        T(30, 50, 400, '花蓮', 56, 'text', {weight: 900, name: '地名'}),
      ], [
        BG(w, h),
        R(w / 2, 30, 2, h - 60, 'text', {opacity: 0.3, name: '中線'}),
        BOX(w - 100, 26, 70, 84, 'primary', 2, {name: '郵票框'}),
        T(30, 30, 230, '寫給你的話', 18, 'text', {weight: 700, name: '標題'}),
        T(30, 70, 230, '這裡的海很藍，風很大，想起你說過想來看看。下次一起來吧！', 13, 'text', {lineHeight: 1.8, name: '內文'}),
        R(w / 2 + 30, 170, 230, 1.5, 'text', {opacity: 0.5, name: '地址線 1'}),
        R(w / 2 + 30, 215, 230, 1.5, 'text', {opacity: 0.5, name: '地址線 2'}),
        R(w / 2 + 30, 260, 230, 1.5, 'text', {opacity: 0.5, name: '地址線 3'}),
      ]]}]};
    },
  },
  {
    id: 'p-menu', name: '餐廳菜單', desc: 'A4 直式・分類品項與價格', icon: '🍝',
    palette: ['#FBF7F0', '#2F2A26', '#B5523B', '#D9A441', '#6B8F71'],
    build: () => {
      const [w, h] = A4;
      const items = (x, y, title, list) => [
        T(x, y, 300, title, 28, 'primary', {weight: 900, name: `分類：${title}`}),
        R(x, y + 46, 300, 2, 'primary', {name: '分類線'}),
        ...list.flatMap(([n, d, p], i) => [
          T(x, y + 66 + i * 82, 230, n, 20, 'text', {weight: 700, name: '品名'}),
          T(x + 230, y + 66 + i * 82, 70, p, 20, 'text', {weight: 700, align: 'right', font: 'space', name: '價格'}),
          T(x, y + 96 + i * 82, 300, d, 13, 'text', {opacity: 0.75, name: '說明'}),
        ]),
      ];
      return {spec: {type: 'print', template: 'a4'}, pages: [{boards: [[
        BG(w, h),
        R(0, 0, w, 210, 'text', {name: '頁首色塊'}),
        T(60, 60, 674, 'TRATTORIA', 22, 'background', {cs: 400, align: 'center', font: 'playfair', name: '英文名'}),
        T(60, 100, 674, '小義廚房　菜單', 46, 'background', {weight: 900, align: 'center', name: '店名'}),
        ...items(60, 260, '前菜', [['凱薩沙拉', '蘿蔓、帕瑪森、自製麵包丁', '220'], ['炸花枝圈', '檸檬美乃滋', '260'], ['番茄布切塔', '烤麵包、羅勒、橄欖油', '180']]),
        ...items(434, 260, '義大利麵', [['青醬蛤蜊麵', '新鮮羅勒、白酒蛤蜊', '320'], ['肉醬寬扁麵', '慢燉六小時牛肉醬', '300'], ['松露野菇燉飯', '義大利米、黑松露醬', '360']]),
        ...items(60, 640, '甜點', [['提拉米蘇', '馬斯卡彭、濃縮咖啡', '160'], ['義式奶酪', '莓果醬', '140']]),
        ...items(434, 640, '飲品', [['手工檸檬氣泡飲', '新鮮檸檬、薄荷', '120'], ['義式濃縮', '單份／雙份', '90']]),
        R(60, 1010, 674, 60, 'secondary', {radius: 30, name: '附註底'}),
        T(60, 1028, 674, '以上價格另收 10% 服務費　｜　素食餐點請告知服務人員', 15, 'background', {align: 'center', name: '附註'}),
      ]]}]};
    },
  },
  {
    id: 'p-flyer', name: '課程招生傳單', desc: 'A5 直式・課程特色與報名資訊', icon: '📚',
    palette: ['#F7F9FC', '#1B2B48', '#2F80ED', '#F2C94C', '#56CCF2'],
    build: () => {
      const [w, h] = A5;
      const feat = (y, n, t, d) => [
        C(64, y + 22, 22, 'accent', {name: '序號底'}),
        T(46, y + 10, 36, n, 18, 'text', {weight: 900, align: 'center', font: 'space', name: '序號'}),
        T(100, y, 400, t, 20, 'text', {weight: 700, name: '特色標題'}),
        T(100, y + 30, 400, d, 13, 'text', {opacity: 0.8, name: '特色說明'}),
      ];
      return {spec: {type: 'print', template: 'a5'}, pages: [{boards: [[
        BG(w, h),
        R(0, 0, w, 330, 'primary', {name: '頁首色塊'}),
        C(w - 40, 40, 120, 'secondary', {opacity: 0.35, name: '裝飾圓'}),
        T(40, 50, 400, '暑期密集班', 18, 'background', {weight: 700, cs: 100, name: '小標'}),
        T(40, 86, 480, '零基礎學\nPython 程式設計', 44, 'background', {weight: 900, lineHeight: 1.2, name: '主標'}),
        T(40, 230, 480, '8 週帶你寫出第一個自動化小工具', 18, 'background', {name: '副標'}),
        ...feat(370, '1', '小班制 12 人', '每位學員都有助教一對一看程式碼'),
        ...feat(450, '2', '實作專題導向', '從爬蟲、表單自動化到資料視覺化'),
        ...feat(530, '3', '終身複習', '課程影片與講義永久觀看'),
        R(40, 640, w - 80, 110, 'accent', {radius: 14, name: '報名框'}),
        T(64, 660, 300, '早鳥優惠 NT$ 8,800', 22, 'text', {weight: 900, name: '價格'}),
        T(64, 698, 300, '7/10 前報名・7/20 開課・週六上午', 13, 'text', {name: '日期'}),
        T(360, 676, 140, '立即報名 →', 18, 'text', {weight: 700, align: 'right', name: '行動'}),
      ]]}]};
    },
  },
  {
    id: 'p-ig', name: 'IG 新品貼文', desc: '1080×1080px・社群方形貼文', icon: '📱',
    palette: ['#FFF1F3', '#3D1A2E', '#FF5C8A', '#FFC145', '#8FD3C9'],
    build: () => {
      const w = 1080, h = 1080;
      return {spec: {type: 'print', template: 'ig'}, pages: [{boards: [[
        BG(w, h),
        C(760, 520, 330, 'primary', {name: '主視覺圓'}),
        R(600, 330, 300, 400, 'background', {radius: 150, name: '產品瓶身'}),
        R(690, 270, 120, 80, 'text', {radius: 12, name: '瓶蓋'}),
        C(930, 200, 70, 'secondary', {name: '點綴圓'}),
        C(560, 840, 50, 'accent', {name: '點綴圓 2'}),
        T(80, 120, 520, 'NEW', 40, 'primary', {weight: 900, cs: 400, font: 'space', name: '標籤'}),
        T(80, 190, 520, '玫瑰保濕\n精華露', 96, 'text', {weight: 900, lineHeight: 1.15, name: '主標'}),
        T(80, 450, 440, '一滴補水 72 小時，給乾燥肌的溫柔照顧。', 30, 'text', {lineHeight: 1.6, name: '說明'}),
        BTN(80, 900, 360, 90, '限時 85 折', {name: '優惠按鈕'}),
      ]]}]};
    },
  },
  {
    id: 'p-wedding', name: '婚禮邀請卡', desc: 'A5 直式・典雅明體排版', icon: '💍',
    palette: ['#FBF8F3', '#3E3A36', '#B08968', '#DDB892', '#E6CCB2'],
    build: () => {
      const [w, h] = A5;
      return {spec: {type: 'print', template: 'a5'}, pages: [{boards: [[
        BG(w, h),
        BOX(30, 30, w - 60, h - 60, 'primary', 2, {name: '外框'}),
        BOX(42, 42, w - 84, h - 84, 'secondary', 1, {name: '內框'}),
        RING(w / 2, 170, 60, 'primary', 2, {name: '花圈'}),
        T(w / 2 - 50, 140, 100, '囍', 48, 'primary', {align: 'center', font: 'noto-serif', weight: 700, name: '囍字'}),
        T(60, 270, w - 120, 'WEDDING INVITATION', 14, 'text', {cs: 400, align: 'center', font: 'playfair', name: '英文'}),
        T(60, 320, w - 120, '王志明　&　李佳穎', 32, 'text', {align: 'center', font: 'noto-serif', weight: 700, name: '新人'}),
        R(w / 2 - 40, 390, 80, 1.5, 'primary', {name: '分隔'}),
        T(70, 420, w - 140, '誠摯邀請您\n一同見證我們的幸福時刻', 18, 'text', {align: 'center', font: 'noto-serif', lineHeight: 1.8, name: '邀請語'}),
        T(70, 530, w - 140, '2026 年 10 月 10 日（星期六）\n中午 12:00 入席', 16, 'text', {align: 'center', font: 'noto-serif', lineHeight: 1.8, name: '時間'}),
        T(70, 620, w - 140, '台北晶華酒店　三樓宴會廳\n台北市中山區中山北路二段 39 巷 3 號', 13, 'text', {align: 'center', lineHeight: 1.8, opacity: 0.8, name: '地點'}),
      ]]}]};
    },
  },
  {
    id: 'p-report', name: '年度報告封面', desc: 'A4 直式・企業報告書封面', icon: '📊',
    palette: ['#F4F6F8', '#0B2545', '#13315C', '#8DA9C4', '#EEB902'],
    build: () => {
      const [w, h] = A4;
      return {spec: {type: 'print', template: 'a4'}, pages: [{boards: [[
        BG(w, h, 'text'),
        R(0, 0, w, h * 0.62, 'primary', {name: '上半色塊'}),
        TRI(w * 0.35, h * 0.3, w * 0.9, h * 0.45, 'secondary', {opacity: 0.6, name: '幾何 1'}),
        R(w * 0.55, h * 0.12, 260, 260, 'accent', {angle: 45, opacity: 0.5, name: '幾何 2'}),
        T(70, 90, 400, 'ANNUAL REPORT', 18, 'background', {cs: 300, weight: 700, font: 'space', name: '英文'}),
        T(70, 130, 600, '2026', 150, 'background', {weight: 900, font: 'space', name: '年份'}),
        T(70, 760, 650, '年度永續報告書', 52, 'background', {weight: 900, name: '主標'}),
        R(70, 850, 100, 8, 'accent', {name: '強調線'}),
        T(70, 880, 650, '以創新與責任，打造更好的明天', 22, 'background', {name: '副標'}),
        T(70, 1040, 650, '晨光科技股份有限公司　Morning Light Technology Co., Ltd.', 14, 'background', {opacity: 0.8, name: '公司'}),
      ]]}]};
    },
  },
];

// ---------------------------------------------------------------------------
// PPT：共用版面產生器＋各範例的風格與內容
// ---------------------------------------------------------------------------

const SW = 1920, SH = 1080;

/** 各風格的背景裝飾。kind：cover／content／closing。 */
function slideDeco(style, kind) {
  const bg = BG(SW, SH);
  const dark = kind !== 'content';
  switch (style) {
    case 'band': return dark
      ? [BG(SW, SH, 'primary'), R(SW * 0.62, 0, SW * 0.38, SH, 'secondary', {name: '色帶'}), R(SW * 0.62 - 24, 0, 24, SH, 'accent', {name: '細帶'})]
      : [bg, R(0, 0, 36, SH, 'primary', {name: '側帶'}), R(36, 0, 10, SH, 'accent', {name: '細帶'})];
    case 'circle': return dark
      ? [BG(SW, SH, 'primary'), C(SW - 400, 400, 340, 'secondary', {opacity: 0.6, name: '大圓'}), C(SW - 760, SH - 200, 120, 'accent', {opacity: 0.8, name: '圓'})]
      : [bg, C(SW - 170, 170, 120, 'secondary', {opacity: 0.35, name: '角落圓'}), C(SW - 300, 300, 36, 'accent', {name: '小圓'})];
    case 'split': return dark
      ? [bg, R(SW / 2, 0, SW / 2, SH, 'primary', {name: '右半'}), C(SW * 0.75, SH * 0.5, 260, 'secondary', {name: '圓'}), R(SW * 0.75 - 90, SH * 0.5 - 90, 180, 180, 'accent', {angle: 45, name: '方塊'})]
      : [bg, R(0, 0, SW, 14, 'primary', {name: '頂帶'})];
    case 'frame': return dark
      ? [BG(SW, SH, 'text'), BOX(60, 60, SW - 120, SH - 120, 'accent', 4, {name: '外框'}), C(SW - 200, 200, 70, 'primary', {name: '點'})]
      : [bg, BOX(40, 40, SW - 80, SH - 80, 'secondary', 3, {name: '外框'})];
    case 'diag': return dark
      ? [BG(SW, SH, 'primary'), TRI(SW * 0.45, SH * 0.2, SW * 0.55, SH * 0.8, 'secondary', {opacity: 0.7, name: '大三角'}), TRI(SW * 0.68, SH * 0.5, SW * 0.32, SH * 0.5, 'accent', {name: '三角'})]
      : [bg, TRI(SW - 340, SH - 280, 300, 280, 'accent', {opacity: 0.6, name: '角落三角'})];
    default: return dark
      ? [BG(SW, SH, 'text'), R(140, SH * 0.68, 220, 10, 'primary', {name: '線'})]
      : [bg, R(140, 210, 120, 8, 'primary', {name: '線'})];
  }
}

const titleOn = (kind, style) => (kind !== 'content' && style === 'split' ? 'text' : kind !== 'content' ? 'background' : 'text');

/** 投影片版面。d：{kind, ...內容}；s：風格 {style, font}。 */
function slide(s, d) {
  const f = s.font ? {font: s.font} : {};
  const head = (t, extra = {}) => T(140, 110, 1500, t, 64, 'text', {weight: 900, name: '標題', anim: A('fade', 'after', 0.5), ...f, ...extra});
  switch (d.kind) {
    case 'cover': {
      const ink = titleOn('cover', s.style), w = s.style === 'split' || s.style === 'band' ? 1000 : 1400;
      return [...slideDeco(s.style, 'cover'),
        T(140, 300, w, d.kicker, 30, ink, {weight: 700, cs: 200, name: '小標', anim: A('fade', 'after', 0.5)}),
        T(140, 370, w, d.title, 110, ink, {weight: 900, lineHeight: 1.15, name: '主標', anim: A('slide-up', 'after', 0.7), ...f}),
        T(140, 400 + lines(d.title, 110, w) * 127, w, d.sub, 34, ink, {name: '副標', opacity: 0.9, anim: A('fade', 'after', 0.6)}),
        T(140, SH - 140, w, d.by, 24, ink, {name: '講者', opacity: 0.8}),
      ];
    }
    case 'agenda': return [...slideDeco(s.style, 'content'), head(d.title),
      ...d.items.flatMap((t, i) => [
        T(140 + i * 420, 400, 120, String(i + 1).padStart(2, '0'), 90, 'primary', {weight: 900, font: 'space', name: '序號', anim: A('slide-up', i ? 'with' : 'click', 0.5, i * 0.15)}),
        R(140 + i * 420, 530, 340, 6, 'accent', {name: '序號線', anim: A('fade', 'with', 0.5, i * 0.15)}),
        T(140 + i * 420, 560, 360, t, 40, 'text', {weight: 700, name: '議程', anim: A('fade', 'with', 0.5, i * 0.15)}),
      ])];
    case 'bullets': return [...slideDeco(s.style, 'content'), head(d.title),
      ...(d.lead ? [T(140, 230, 1500, d.lead, 32, 'text', {opacity: 0.75, name: '導言'})] : []),
      ...d.items.flatMap((t, i) => [
        C(165, 382 + i * 130, 16, 'primary', {name: '項目點', anim: A('slide-right', 'click', 0.5)}),
        T(210, 355 + i * 130, 1300, t, 44, 'text', {name: '項目', anim: A('slide-right', 'with', 0.5)}),
      ]),
      ...(d.side ? [R(1520, 330, 300, 520, 'secondary', {radius: 24, opacity: 0.6, name: '側欄色塊'}), T(1550, 380, 240, d.side, 34, 'text', {weight: 700, lineHeight: 1.5, name: '側欄重點', anim: A('pop', 'click', 0.5)})] : []),
    ];
    case 'stats': return [...slideDeco(s.style, 'content'), head(d.title),
      ...d.items.flatMap(([n, l], i) => [
        R(140 + i * 560, 340, 500, 460, i === 1 ? 'primary' : 'secondary', {radius: 32, opacity: i === 1 ? 1 : 0.5, name: '數據卡', anim: A('pop', i ? 'after' : 'click', 0.5)}),
        T(170 + i * 560, 440, 440, n, 120, i === 1 ? 'background' : 'text', {weight: 900, align: 'center', font: 'space', name: '數字', anim: A('fade', 'with', 0.5)}),
        T(170 + i * 560, 640, 440, l, 36, i === 1 ? 'background' : 'text', {align: 'center', name: '說明', anim: A('fade', 'with', 0.5)}),
      ]),
      ...(d.note ? [T(140, 880, 1600, d.note, 26, 'text', {opacity: 0.7, name: '附註'})] : []),
    ];
    case 'compare': return [...slideDeco(s.style, 'content'), head(d.title),
      ...[d.left, d.right].flatMap(([h, list], i) => [
        R(140 + i * 840, 300, 780, 620, i ? 'primary' : 'secondary', {radius: 28, opacity: i ? 1 : 0.45, name: i ? '右欄底' : '左欄底', anim: A('slide-up', 'click', 0.6)}),
        T(200 + i * 840, 350, 660, h, 48, i ? 'background' : 'text', {weight: 900, name: '欄標題', anim: A('fade', 'with', 0.5)}),
        T(200 + i * 840, 450, 660, list.map(x => '・' + x).join('\n'), 36, i ? 'background' : 'text', {lineHeight: 1.8, name: '欄內容', anim: A('fade', 'with', 0.5, 0.2)}),
      ])];
    case 'timeline': return [...slideDeco(s.style, 'content'), head(d.title),
      R(140, 560, 1640, 8, 'secondary', {name: '時間軸'}),
      ...d.items.flatMap(([when, what], i) => {
        const x = 140 + i * (1640 / (d.items.length - 1 || 1));
        return [
          C(x, 564, 34, 'primary', {name: '節點', anim: A('pop', i ? 'after' : 'click', 0.4)}),
          T(x - 160, 420, 320, when, 40, 'primary', {weight: 900, align: 'center', font: 'space', name: '時間', anim: A('fade', 'with', 0.4)}),
          T(x - 160, 640, 320, what, 32, 'text', {align: 'center', name: '事項', anim: A('fade', 'with', 0.4)}),
        ];
      })];
    case 'quote': return [...slideDeco(s.style, 'content'),
      T(140, 180, 300, '“', 300, 'primary', {weight: 900, font: 'playfair', name: '引號'}),
      T(300, 380, 1340, d.text, 64, 'text', {weight: 700, lineHeight: 1.4, name: '引言', anim: A('fade', 'click', 1), ...f}),
      T(300, 420 + lines(d.text, 64, 1340) * 90, 1340, '— ' + d.who, 34, 'text', {opacity: 0.7, name: '出處', anim: A('fade', 'after', 0.6)}),
    ];
    case 'image': return [...slideDeco(s.style, 'content'), head(d.title),
      R(140, 300, 980, 620, 'secondary', {radius: 24, name: '圖片區（可換成照片）', anim: A('fade', 'click', 0.8)}),
      C(630, 610, 90, 'background', {opacity: 0.6, name: '圖片圖示'}),
      T(1180, 320, 600, d.caption, 40, 'text', {weight: 700, lineHeight: 1.5, name: '圖說標題', anim: A('slide-left', 'after', 0.6)}),
      T(1180, 470, 600, d.body, 30, 'text', {lineHeight: 1.7, opacity: 0.85, name: '圖說', anim: A('fade', 'after', 0.6)}),
    ];
    case 'closing': {
      const ink = titleOn('closing', s.style);
      return [...slideDeco(s.style, 'closing'),
        T(140, 380, 1100, d.title, 120, ink, {weight: 900, name: '結語', anim: A('pop', 'after', 0.7), ...f}),
        T(140, 560, 1100, d.sub, 36, ink, {name: '聯絡資訊', lineHeight: 1.6, anim: A('fade', 'after', 0.6)}),
      ];
    }
    default: return slideDeco(s.style, 'content');
  }
}

const deck = (o) => () => ({
  spec: {type: 'ppt', template: 'wide'},
  pages: o.slides.map((d, i) => ({
    name: d.name || ({cover: '封面', agenda: '議程', closing: '結語'}[d.kind] || d.title || `投影片 ${i + 1}`),
    transition: o.transition, transitionDuration: o.duration || 0.6, notes: d.notes || '',
    boards: [slide(o, d)],
  })),
});

const PPT = [
  {id: 's-pitch', name: '商業提案簡報', desc: '6 張・提案背景、方案比較、時程', icon: '💼', palette: ['#F7F8FA', '#14213D', '#FCA311', '#E5E5E5', '#3D5A80'],
    build: deck({style: 'band', transition: 'push', slides: [
      {kind: 'cover', kicker: 'PROPOSAL 2026', title: '門市數位化\n合作提案', sub: '用一套系統串起訂位、點餐與會員', by: '提案人：王小明｜晨光數位', notes: '開場：先感謝對方撥空，30 秒說明今天的目的。'},
      {kind: 'agenda', title: '今天要談的四件事', items: ['現況與痛點', '解決方案', '導入時程', '費用與效益']},
      {kind: 'bullets', title: '目前遇到的問題', items: ['尖峰時段電話訂位漏接', '紙本點餐單常出錯', '會員資料分散在三個系統'], side: '每月流失\n約 12% 訂單'},
      {kind: 'compare', title: '導入前後比較', left: ['現在', ['人工接聽訂位', '紙本點餐', 'Excel 會員名單']], right: ['導入後', ['線上自動訂位', '平板點餐直送廚房', '會員點數自動累積']]},
      {kind: 'timeline', title: '導入時程', items: [['第 1 週', '需求訪談'], ['第 3 週', '系統設定'], ['第 5 週', '員工教育'], ['第 6 週', '正式上線']]},
      {kind: 'closing', title: '謝謝聆聽', sub: 'wang@morning.tw\n0912-345-678'},
    ]})},
  {id: 's-launch', name: '產品發表會', desc: '6 張・大圖、亮點、價格公布', icon: '🚀', palette: ['#0F0F14', '#7B61FF', '#00D4FF', '#F5F5FA', '#FF5C93'],
    build: deck({style: 'circle', transition: 'zoom', duration: 0.8, slides: [
      {kind: 'cover', kicker: 'INTRODUCING', title: 'Aura 智慧耳機', sub: '聽見你想聽的，安靜你不想聽的', by: '2026 秋季發表會'},
      {kind: 'image', title: '全新設計', caption: '只有 4.2 克的\n輕盈機身', body: '戴一整天也不會累。人體工學耳翼，跑步、通勤都穩固。'},
      {kind: 'stats', title: '三個數字看懂 Aura', items: [['40h', '總續航'], ['-45dB', '主動降噪'], ['4.2g', '單耳重量']]},
      {kind: 'bullets', title: '你會愛上的功能', items: ['自適應降噪，依環境自動調整', '雙裝置同時連線，無縫切換', '空間音訊，看電影像在戲院'], side: 'IPX5\n防水防汗'},
      {kind: 'quote', text: '這是我用過最舒服、也最安靜的耳機。', who: '科技評論家　林大衛'},
      {kind: 'closing', title: 'NT$ 4,990', sub: '10 月 1 日正式開賣\naura.example.com'},
    ]})},
  {id: 's-annual', name: '年度業績報告', desc: '6 張・數據、成長、明年目標', icon: '📈', palette: ['#FFFFFF', '#1D3557', '#457B9D', '#A8DADC', '#E63946'],
    build: deck({style: 'split', transition: 'fade', slides: [
      {kind: 'cover', kicker: 'ANNUAL REVIEW', title: '2026 年度\n業績報告', sub: '業務部　年終檢討會', by: '報告人：陳經理'},
      {kind: 'stats', title: '年度關鍵數字', items: [['+32%', '營收成長'], ['1,280', '新客戶'], ['96%', '客戶滿意度']], note: '資料統計至 2026 年 11 月 30 日'},
      {kind: 'bullets', title: '今年做對的事', items: ['開發南部經銷通路，業績佔比提升到 25%', '推出會員訂閱方案，回購率提高 18%', '導入 CRM 系統，報價時間縮短一半']},
      {kind: 'compare', title: '挑戰與對策', left: ['遇到的挑戰', ['原物料上漲 12%', '新人流動率偏高']], right: ['明年對策', ['與供應商簽年約鎖價', '建立導師制度與培訓']]},
      {kind: 'timeline', title: '2027 年目標', items: [['Q1', '新品上市'], ['Q2', '海外試點'], ['Q3', '通路擴張'], ['Q4', '營收破億']]},
      {kind: 'closing', title: '一起再創新高', sub: '問題與討論'},
    ]})},
  {id: 's-lesson', name: '教學課程講義', desc: '6 張・學習目標、重點、練習', icon: '🎓', palette: ['#FFFDF7', '#2D3142', '#EF8354', '#BFC0C0', '#4F5D75'],
    build: deck({style: 'minimal', transition: 'wipe', slides: [
      {kind: 'cover', kicker: '第 3 堂', title: '色彩的三屬性', sub: '色相、明度、彩度一次搞懂', by: '設計基礎課｜講師 張老師'},
      {kind: 'agenda', title: '這堂課你會學到', items: ['色相是什麼', '明度與對比', '彩度與情緒', '動手練習']},
      {kind: 'bullets', title: '色相 Hue', lead: '色相就是我們說的「紅、橙、黃、綠、藍、紫」。', items: ['色相環上相鄰的顏色：類似色，和諧', '色相環上相對的顏色：互補色，強烈', '選一個主色，再挑一個點綴色就很好看']},
      {kind: 'compare', title: '明度 vs 彩度', left: ['明度', ['顏色的亮暗', '決定文字好不好讀', '黑白照片看得出來']], right: ['彩度', ['顏色的鮮豔程度', '高彩度：活潑、搶眼', '低彩度：沉穩、高級']]},
      {kind: 'bullets', title: '課堂練習', items: ['挑一張喜歡的海報，找出它的主色', '用 COLORVERSE 換三組色票比較感覺', '寫下哪一組最符合海報的情緒'], side: '時間\n15 分鐘'},
      {kind: 'closing', title: '下課囉！', sub: '作業：完成一張三色海報\n下週上課前上傳'},
    ]})},
  {id: 's-startup', name: '新創募資簡報', desc: '7 張・問題、解法、市場、團隊', icon: '💡', palette: ['#F9FAFB', '#111827', '#10B981', '#D1FAE5', '#F59E0B'],
    build: deck({style: 'diag', transition: 'push', slides: [
      {kind: 'cover', kicker: 'SEED ROUND', title: 'GreenBox', sub: '讓每一份外送都不再產生垃圾', by: '共同創辦人　李安｜2026'},
      {kind: 'bullets', title: '問題', items: ['台灣每年外送產生 3 億個一次性餐盒', '回收率不到 20%', '店家想環保，卻找不到方便的方案'], side: '3 億個\n餐盒／年'},
      {kind: 'bullets', title: '我們的解法', items: ['可重複使用的循環餐盒', '掃碼借、任一合作點歸還', '店家每個餐盒只要 3 元'], side: '比一次性\n便宜 40%'},
      {kind: 'stats', title: '市場與成績', items: [['NT$ 80 億', '外送包材市場'], ['120 家', '合作店家'], ['5 萬次', '累計循環']]},
      {kind: 'timeline', title: '發展藍圖', items: [['2026', '台北 300 店'], ['2027', '六都擴點'], ['2028', '東南亞'], ['2029', '損益兩平']]},
      {kind: 'compare', title: '募資用途', left: ['本輪募資', ['NT$ 3,000 萬', '出讓 15% 股權']], right: ['資金用途', ['50% 擴大餐盒產能', '30% 業務團隊', '20% 系統開發']]},
      {kind: 'closing', title: '一起減少垃圾', sub: 'founders@greenbox.tw'},
    ]})},
  {id: 's-marketing', name: '行銷企劃案', desc: '6 張・目標客群、策略、預算', icon: '📣', palette: ['#FFF7F0', '#3A0CA3', '#F72585', '#4CC9F0', '#FFD166'],
    build: deck({style: 'circle', transition: 'fade', slides: [
      {kind: 'cover', kicker: 'CAMPAIGN PLAN', title: '夏季新品\n行銷企劃', sub: '「一口夏天」氣泡飲上市計畫', by: '品牌行銷部'},
      {kind: 'bullets', title: '目標客群', items: ['18–30 歲上班族與大學生', '重視健康、喜歡嘗鮮', '每天滑 IG 和 TikTok 超過 2 小時'], side: '主打\n低糖 0 卡'},
      {kind: 'agenda', title: '三大策略', items: ['網紅開箱', '超商聯名', '快閃攤位']},
      {kind: 'timeline', title: '執行時程', items: [['6 月', '預熱話題'], ['7 月', '正式上市'], ['8 月', '快閃活動'], ['9 月', '成效檢討']]},
      {kind: 'stats', title: '預算與目標', items: [['300 萬', '總預算'], ['500 萬', '曝光人次'], ['20 萬', '首月銷量']]},
      {kind: 'closing', title: '一起喝出夏天', sub: '行銷部　分機 2301'},
    ]})},
  {id: 's-travel', name: '旅遊分享', desc: '6 張・行程、照片、心得', icon: '✈', palette: ['#FDFBF6', '#264653', '#2A9D8F', '#E9C46A', '#E76F51'],
    build: deck({style: 'frame', transition: 'push', duration: 0.8, slides: [
      {kind: 'cover', kicker: 'TRAVEL NOTES', title: '京都五日\n慢旅行', sub: '寺廟、抹茶與小巷散步', by: '分享人：小雨'},
      {kind: 'timeline', title: '行程總覽', items: [['Day 1', '清水寺'], ['Day 2', '嵐山'], ['Day 3', '伏見稻荷'], ['Day 5', '錦市場']]},
      {kind: 'image', title: '嵐山竹林', caption: '清晨六點\n只有風聲', body: '早起真的值得！七點以後人潮就湧進來了，建議住嵐山附近。'},
      {kind: 'image', title: '伏見稻荷', caption: '一萬座\n朱紅鳥居', body: '走到山頂約兩小時，越往上人越少，風景也越好。'},
      {kind: 'bullets', title: '實用小提醒', items: ['買巴士一日券最划算', '寺廟大多五點關門', '錦市場中午前去比較不擠']},
      {kind: 'closing', title: 'またね！', sub: '下一站：北海道'},
    ]})},
  {id: 's-portfolio', name: '個人作品集', desc: '6 張・自我介紹、作品、經歷', icon: '🎨', palette: ['#FAF9F6', '#1A1A1A', '#FF6B35', '#F7C59F', '#004E89'],
    build: deck({style: 'split', transition: 'wipe', font: 'noto-serif', slides: [
      {kind: 'cover', kicker: 'PORTFOLIO', title: '吳若晴\n視覺設計', sub: '品牌識別｜包裝｜插畫', by: 'ruoqing.design'},
      {kind: 'quote', text: '好的設計，是讓人一眼就記住。', who: '我的設計信念'},
      {kind: 'image', title: '作品 01｜山茶花品牌', caption: '茶飲品牌\n識別設計', body: '從 Logo、菜單到外帶杯，打造溫暖手感的品牌形象。'},
      {kind: 'image', title: '作品 02｜森林繪本', caption: '兒童繪本\n插畫', body: '水彩質感的動物角色，獲 2025 年金鼎獎推薦。'},
      {kind: 'timeline', title: '工作經歷', items: [['2019', '設計系畢業'], ['2020', '廣告公司'], ['2023', '品牌設計師'], ['2026', '獨立接案']]},
      {kind: 'closing', title: '一起合作吧', sub: 'hello@ruoqing.design\nIG @ruoqing.art'},
    ]})},
  {id: 's-company', name: '公司簡介', desc: '6 張・願景、服務、客戶', icon: '🏢', palette: ['#F5F7FA', '#0A2342', '#2CA58D', '#84BC9C', '#F46197'],
    build: deck({style: 'band', transition: 'fade', slides: [
      {kind: 'cover', kicker: 'COMPANY PROFILE', title: '綠野設計\n股份有限公司', sub: '空間設計與品牌整合服務', by: 'Since 2012'},
      {kind: 'quote', text: '讓每一個空間，都說出品牌的故事。', who: '創辦人　黃志偉'},
      {kind: 'agenda', title: '我們的服務', items: ['商業空間', '品牌識別', '展覽規劃', '工程管理']},
      {kind: 'stats', title: '成果', items: [['14 年', '專業經驗'], ['600+', '完成案例'], ['35 位', '設計團隊']]},
      {kind: 'bullets', title: '合作客戶', items: ['連鎖咖啡品牌　全台 80 間門市', '科技公司總部　辦公空間', '國際書展　主題館規劃']},
      {kind: 'closing', title: '期待與您合作', sub: '02-2345-6789\ninfo@greenfield.tw'},
    ]})},
  {id: 's-research', name: '學術研究報告', desc: '6 張・研究動機、方法、結果', icon: '🔬', palette: ['#FFFFFF', '#22223B', '#4A4E69', '#9A8C98', '#C9ADA7'],
    build: deck({style: 'minimal', transition: 'fade', slides: [
      {kind: 'cover', kicker: '期末研究報告', title: '色彩對閱讀\n專注力的影響', sub: '以大學生為對象的實驗研究', by: '心理系　第三組'},
      {kind: 'bullets', title: '研究動機', items: ['讀書時用不同顏色的紙，感覺專注程度不同', '過去研究多以兒童為對象', '想了解大學生是否也有相同現象']},
      {kind: 'bullets', title: '研究方法', items: ['受試者：大學生 60 名，隨機分三組', '材料：白、淡黃、淡藍三種底色文章', '測量：閱讀測驗分數與作答時間'], side: '實驗時間\n30 分鐘'},
      {kind: 'stats', title: '研究結果', items: [['78 分', '白色組'], ['85 分', '淡黃色組'], ['81 分', '淡藍色組']], note: '淡黃色組平均分數最高，且達統計顯著（p < .05）'},
      {kind: 'compare', title: '結論與限制', left: ['結論', ['淡黃底色有助閱讀表現', '可應用於教材設計']], right: ['研究限制', ['樣本數偏少', '只測試一種文章類型']]},
      {kind: 'closing', title: 'Q & A', sub: '謝謝老師與同學聆聽'},
    ]})},
];

// ---------------------------------------------------------------------------
// 網頁：區塊產生器＋各範例內容
// ---------------------------------------------------------------------------

const WW = 1440;
const reveal = (delay = 0, name = 'slide-up') => ({anim: A(name, 'scroll', 0.7, delay)});

/** 區塊：回傳 {name, h, sticky?, els(sectionIndexOf)}；els 收到「區塊名稱 → 索引」的查詢函式。 */
const SEC = {
  nav: (brand, links) => ({name: '導覽列', h: 84, sticky: true, els: idx => [
    R(0, 0, WW, 84, 'background', {name: '導覽列底'}),
    R(0, 83, WW, 1, 'text', {opacity: 0.12, name: '導覽列線'}),
    T(80, 26, 360, brand, 26, 'text', {weight: 900, name: '品牌名'}),
    ...links.slice(0, 4).map(([t, target], i, arr) => {
      const w = 130, x = WW - 80 - (arr.length - i) * (w + 12);
      const link = typeof target === 'number' ? {page: target} : {section: idx(target)};
      return i === arr.length - 1
        ? BTN(x, 20, w, 44, t, {link, size: 16, name: `導覽：${t}`})
        : BTN(x, 20, w, 44, t, {link, role: 'background', textRole: 'text', size: 16, name: `導覽：${t}`});
    }),
  ]}),
  heroSplit: ({kicker, title, sub, cta, ctaTo}) => ({name: '主視覺', h: 720, els: idx => [
    R(0, 0, WW, 720, 'background', {name: '主視覺底'}),
    C(1060, 360, 280, 'primary', {name: '主視覺圓', anim: A('pop', 'load', 0.9)}),
    C(1270, 180, 70, 'accent', {name: '點綴圓', anim: A('pop', 'load', 0.6, 0.4)}),
    R(900, 470, 200, 200, 'secondary', {radius: 40, angle: 12, name: '點綴方塊', anim: A('spin', 'load', 0.9, 0.2)}),
    T(80, 190, 640, kicker, 22, 'primary', {weight: 700, cs: 150, name: '小標', anim: A('fade', 'load', 0.6)}),
    T(80, 240, 700, title, 72, 'text', {weight: 900, lineHeight: 1.2, name: '主標', anim: A('slide-up', 'load', 0.8, 0.1)}),
    T(80, 270 + lines(title, 72, 700) * 86, 600, sub, 22, 'text', {lineHeight: 1.7, opacity: 0.8, name: '副標', anim: A('fade', 'load', 0.8, 0.3)}),
    BTN(80, 400 + lines(title, 72, 700) * 86, 220, 60, cta, {link: {section: idx(ctaTo)}, name: '主要按鈕', anim: A('fade', 'load', 0.6, 0.5)}),
  ]}),
  heroCenter: ({kicker, title, sub, cta, ctaTo, dark = true}) => ({name: '主視覺', h: 760, els: idx => {
    const ink = dark ? 'background' : 'text';
    return [
      R(0, 0, WW, 760, dark ? 'text' : 'background', {name: '主視覺底'}),
      C(200, 250, 170, 'primary', {opacity: 0.5, name: '光暈 1', anim: A('fade', 'load', 1.2)}),
      C(1250, 560, 190, 'secondary', {opacity: 0.45, name: '光暈 2', anim: A('fade', 'load', 1.2, 0.2)}),
      T(220, 200, 1000, kicker, 22, 'accent', {weight: 700, cs: 200, align: 'center', name: '小標', anim: A('fade', 'load', 0.6)}),
      T(170, 250, 1100, title, 80, ink, {weight: 900, align: 'center', lineHeight: 1.15, name: '主標', anim: A('pop', 'load', 0.8, 0.1)}),
      T(320, 280 + lines(title, 80, 1100) * 92, 800, sub, 24, ink, {align: 'center', lineHeight: 1.7, opacity: 0.85, name: '副標', anim: A('fade', 'load', 0.8, 0.3)}),
      BTN(600, 420 + lines(title, 80, 1100) * 92, 240, 64, cta, {link: {section: idx(ctaTo)}, name: '主要按鈕', anim: A('slide-up', 'load', 0.6, 0.5)}),
    ];
  }}),
  features: (title, items, name = '特色') => ({name, h: 600, els: () => [
    R(0, 0, WW, 600, 'background', {name: `${name}底`}),
    T(170, 80, 1100, title, 44, 'text', {weight: 900, align: 'center', name: '區塊標題', ...reveal()}),
    ...items.slice(0, 3).flatMap(([icon, t, d], i) => [
      R(110 + i * 420, 200, 380, 320, 'secondary', {radius: 24, opacity: 0.35, name: '卡片', ...reveal(i * 0.15)}),
      C(190 + i * 420, 280, 40, 'primary', {name: '圖示底', ...reveal(i * 0.15, 'pop')}),
      T(160 + i * 420, 258, 60, icon, 34, 'background', {align: 'center', weight: 900, name: '圖示', ...reveal(i * 0.15, 'pop')}),
      T(150 + i * 420, 350, 300, t, 28, 'text', {weight: 700, name: '卡片標題', ...reveal(i * 0.15)}),
      T(150 + i * 420, 400, 300, d, 17, 'text', {lineHeight: 1.7, opacity: 0.8, name: '卡片說明', ...reveal(i * 0.15)}),
    ]),
  ]}),
  imageText: ({title, body, cta, ctaTo, flip = false, name = '介紹'}) => ({name, h: 620, els: idx => {
    const ix = flip ? 760 : 80, tx = flip ? 100 : 760;
    return [
      R(0, 0, WW, 620, 'background', {name: `${name}底`}),
      R(ix, 80, 600, 460, 'secondary', {radius: 28, name: '圖片區（可換成照片）', ...reveal(0, flip ? 'slide-left' : 'slide-right')}),
      C(ix + 300, 310, 70, 'background', {opacity: 0.5, name: '圖片圖示', ...reveal(0.1, 'pop')}),
      T(tx, 150, 580, title, 44, 'text', {weight: 900, lineHeight: 1.3, name: '區塊標題', ...reveal(0.1)}),
      T(tx, 170 + lines(title, 44, 580) * 57, 560, body, 19, 'text', {lineHeight: 1.8, opacity: 0.85, name: '內文', ...reveal(0.2)}),
      ...(cta ? [BTN(tx, 440, 200, 56, cta, {link: typeof ctaTo === 'object' ? ctaTo : {section: idx(ctaTo)}, name: '按鈕', ...reveal(0.3, 'fade')})] : []),
    ];
  }}),
  stats: (items) => ({name: '數據', h: 300, els: () => [
    R(0, 0, WW, 300, 'primary', {name: '數據底'}),
    ...items.slice(0, 4).flatMap(([n, l], i, arr) => {
      const w = WW / arr.length;
      return [
        T(i * w, 80, w, n, 64, 'background', {weight: 900, align: 'center', font: 'space', name: '數字', ...reveal(i * 0.12, 'pop')}),
        T(i * w, 170, w, l, 20, 'background', {align: 'center', name: '說明', ...reveal(i * 0.12, 'fade')}),
      ];
    }),
  ]}),
  gallery: (title, labels, name = '作品') => ({name, h: 820, els: () => [
    R(0, 0, WW, 820, 'background', {name: `${name}底`}),
    T(170, 70, 1100, title, 44, 'text', {weight: 900, align: 'center', name: '區塊標題', ...reveal()}),
    ...labels.slice(0, 6).flatMap((t, i) => {
      const col = i % 3, row = Math.floor(i / 3), x = 80 + col * 435, y = 170 + row * 310;
      return [
        R(x, y, 410, 280, ['secondary', 'primary', 'accent'][(i + row) % 3], {radius: 18, opacity: 0.8, name: '作品圖（可換成照片）', ...reveal(i * 0.08, 'pop')}),
        T(x + 24, y + 222, 360, t, 22, 'background', {weight: 700, name: '作品名', ...reveal(i * 0.08, 'fade')}),
      ];
    }),
  ]}),
  pricing: (title, plans) => ({name: '方案', h: 760, els: idx => [
    R(0, 0, WW, 760, 'background', {name: '方案底'}),
    T(170, 70, 1100, title, 44, 'text', {weight: 900, align: 'center', name: '區塊標題', ...reveal()}),
    ...plans.slice(0, 3).flatMap(([n, price, list], i) => {
      const hot = i === 1, x = 130 + i * 410;
      return [
        R(x, hot ? 160 : 190, 360, hot ? 540 : 480, hot ? 'primary' : 'secondary', {radius: 28, opacity: hot ? 1 : 0.35, name: '方案卡', ...reveal(i * 0.15)}),
        T(x + 40, (hot ? 200 : 230), 280, n, 26, hot ? 'background' : 'text', {weight: 700, name: '方案名', ...reveal(i * 0.15)}),
        T(x + 40, (hot ? 250 : 280), 280, price, 52, hot ? 'background' : 'text', {weight: 900, font: 'space', name: '價格', ...reveal(i * 0.15)}),
        T(x + 40, (hot ? 350 : 380), 280, list.map(t => '✓ ' + t).join('\n'), 17, hot ? 'background' : 'text', {lineHeight: 2, name: '方案內容', ...reveal(i * 0.15)}),
        BTN(x + 40, hot ? 610 : 590, 280, 54, '選擇方案', {role: hot ? 'background' : 'primary', textRole: hot ? 'text' : 'background', link: {section: idx('聯絡')}, name: '方案按鈕', ...reveal(i * 0.15, 'fade')}),
      ];
    }),
  ]}),
  testimonial: (quote, who) => ({name: '好評', h: 440, els: () => [
    R(0, 0, WW, 440, 'secondary', {opacity: 0.35, name: '好評底'}),
    T(170, 60, 1100, '“', 140, 'primary', {align: 'center', font: 'playfair', weight: 900, name: '引號', ...reveal(0, 'pop')}),
    T(220, 190, 1000, quote, 32, 'text', {weight: 700, align: 'center', lineHeight: 1.6, name: '好評內容', ...reveal(0.1, 'fade')}),
    T(220, 320, 1000, who, 18, 'text', {align: 'center', opacity: 0.7, name: '顧客', ...reveal(0.2, 'fade')}),
  ]}),
  steps: (title, items) => ({name: '流程', h: 520, els: () => [
    R(0, 0, WW, 520, 'background', {name: '流程底'}),
    T(170, 70, 1100, title, 44, 'text', {weight: 900, align: 'center', name: '區塊標題', ...reveal()}),
    R(240, 268, 960, 4, 'secondary', {name: '連接線'}),
    ...items.slice(0, 4).flatMap(([t, d], i, arr) => {
      const cx = 240 + i * (960 / (arr.length - 1));
      return [
        C(cx, 270, 44, 'primary', {name: '步驟圓', ...reveal(i * 0.15, 'pop')}),
        T(cx - 30, 248, 60, String(i + 1), 32, 'background', {weight: 900, align: 'center', font: 'space', name: '步驟數字', ...reveal(i * 0.15, 'pop')}),
        T(cx - 130, 340, 260, t, 24, 'text', {weight: 700, align: 'center', name: '步驟標題', ...reveal(i * 0.15, 'fade')}),
        T(cx - 130, 380, 260, d, 16, 'text', {align: 'center', opacity: 0.75, lineHeight: 1.6, name: '步驟說明', ...reveal(i * 0.15, 'fade')}),
      ];
    }),
  ]}),
  cta: (title, sub, cta, link) => ({name: '行動呼籲', h: 400, els: () => [
    R(0, 0, WW, 400, 'primary', {name: '行動呼籲底'}),
    C(1280, 200, 120, 'accent', {opacity: 0.5, name: '裝飾圓'}),
    T(170, 100, 1100, title, 48, 'background', {weight: 900, align: 'center', name: '標題', ...reveal(0, 'pop')}),
    T(270, 180, 900, sub, 20, 'background', {align: 'center', opacity: 0.9, name: '說明', ...reveal(0.1, 'fade')}),
    BTN(600, 260, 240, 64, cta, {role: 'background', textRole: 'text', link, name: '行動按鈕', ...reveal(0.2, 'fade')}),
  ]}),
  contact: (title, info) => ({name: '聯絡', h: 560, els: () => [
    R(0, 0, WW, 560, 'background', {name: '聯絡底'}),
    T(80, 90, 560, title, 44, 'text', {weight: 900, name: '區塊標題', ...reveal()}),
    T(80, 170, 520, info, 19, 'text', {lineHeight: 2, opacity: 0.85, name: '聯絡資訊', ...reveal(0.1)}),
    R(760, 90, 600, 380, 'secondary', {radius: 24, opacity: 0.35, name: '表單底', ...reveal(0.1)}),
    ...['姓名', 'Email', '想說的話'].map((t, i) => R(800, 130 + i * 80, 520, i === 2 ? 90 : 56, 'background', {radius: 10, name: `欄位：${t}`})),
    ...['姓名', 'Email', '想說的話'].map((t, i) => T(820, 146 + i * 80, 300, t, 16, 'text', {opacity: 0.5, name: '欄位提示'})),
    BTN(800, 400, 200, 52, '送出', {link: {url: 'mailto:hello@example.com'}, name: '送出按鈕'}),
  ]}),
  footer: (brand, note) => ({name: '頁尾', h: 200, els: () => [
    R(0, 0, WW, 200, 'text', {name: '頁尾底'}),
    T(80, 60, 500, brand, 26, 'background', {weight: 900, name: '品牌名'}),
    T(80, 110, 700, note, 15, 'background', {opacity: 0.7, name: '版權說明'}),
    BTN(1100, 70, 120, 44, 'Instagram', {role: 'background', textRole: 'text', size: 14, link: {url: 'https://instagram.com', newTab: true}, name: '社群：Instagram'}),
    BTN(1236, 70, 120, 44, 'Facebook', {role: 'background', textRole: 'text', size: 14, link: {url: 'https://facebook.com', newTab: true}, name: '社群：Facebook'}),
  ]}),
};

/** 組成網站計畫：pages：[{name, sections:[SEC 結果]}]。 */
const site = (pagesDef) => () => ({
  spec: {type: 'web', template: 'desktop'},
  pages: pagesDef.map(p => {
    const idx = name => Math.max(0, p.sections.findIndex(s => s.name === name));
    return {
      name: p.name,
      sections: p.sections.map(s => ({name: s.name, h: s.h, sticky: !!s.sticky})),
      boards: p.sections.map(s => s.els(idx)),
    };
  }),
});

const WEB = [
  {id: 'w-coffee', name: '咖啡品牌形象網站', desc: '一頁式・品牌故事、菜單、門市', icon: '☕', palette: ['#FAF5EF', '#3C2A21', '#C98B5B', '#E8C07D', '#8BA888'],
    build: site([{name: '首頁', sections: [
      SEC.nav('SLOW CUP', [['品牌故事', '介紹'], ['人氣品項', '特色'], ['找門市', '聯絡']]),
      SEC.heroSplit({kicker: 'SPECIALTY COFFEE', title: '每一杯，\n都值得慢慢喝', sub: '嚴選單一產區咖啡豆，每週新鮮烘焙，從產地到杯中都看得見。', cta: '看看菜單', ctaTo: '特色'}),
      SEC.imageText({title: '從一間小小的\n烘豆室開始', body: '2015 年，我們在巷子裡開了第一間店。十年過去，堅持不變：用好豆子，做一杯讓人想再來的咖啡。', cta: '找門市', ctaTo: '聯絡'}),
      SEC.features('人氣品項', [['☕', '手沖單品', '衣索比亞、哥倫比亞每週輪替，NT$ 160 起'], ['🥐', '自家烘焙', '每天早上現烤可頌與磅蛋糕'], ['🫘', '咖啡豆', '新鮮烘焙，宅配到府']]),
      SEC.testimonial('拿鐵很順口，店裡的氣氛讓人不想離開。', '— Google 評論　五顆星'),
      SEC.contact('來店坐坐', '台北市大安區溫州街 18 號\n週一至週日　08:00 – 18:00\n02-2345-6789'),
      SEC.footer('SLOW CUP', '© 2026 Slow Cup Coffee. All rights reserved.'),
    ]}])},
  {id: 'w-app', name: 'App 產品著陸頁', desc: '一頁式・功能介紹、下載按鈕', icon: '📱', palette: ['#F6F7FB', '#151530', '#5B5BF7', '#B4B4FF', '#22D3A6'],
    build: site([{name: '首頁', sections: [
      SEC.nav('Habitly', [['功能', '特色'], ['怎麼用', '流程'], ['免費下載', '行動呼籲']]),
      SEC.heroCenter({kicker: '習慣養成 APP', title: '每天進步 1%，\n一年後強大 37 倍', sub: '用最簡單的打卡方式，養成運動、閱讀、早睡的好習慣。', cta: '免費下載', ctaTo: '行動呼籲'}),
      SEC.features('為什麼選 Habitly', [['✓', '一鍵打卡', '不用填表格，點一下就完成'], ['★', '連續紀錄', '看見自己的成長曲線'], ['♥', '好友互相督促', '一起挑戰更有動力']]),
      SEC.steps('三步驟開始', [['下載 App', 'iOS 與 Android 皆可'], ['選擇習慣', '20 種範本或自訂'], ['每天打卡', '收到提醒不會忘']]),
      SEC.stats([['50 萬+', '使用者'], ['4.8', 'App Store 評分'], ['1,200 萬', '累計打卡']]),
      SEC.cta('今天就開始改變', '免費使用，進階功能每月只要 NT$ 90', '立即下載', {url: 'https://apps.apple.com', newTab: true}),
      SEC.footer('Habitly', '© 2026 Habitly Inc.　隱私權政策　服務條款'),
    ]}])},
  {id: 'w-portfolio', name: '個人作品集網站', desc: '兩個分頁・作品牆、關於我', icon: '🖼', palette: ['#FAFAFA', '#111111', '#FF5A36', '#FFD3C4', '#3A86FF'],
    build: site([
      {name: '作品', sections: [
        SEC.nav('Ruoqing Wu', [['作品', '作品'], ['關於我', 1], ['聯絡我', '聯絡']]),
        SEC.heroCenter({kicker: 'VISUAL DESIGNER', title: '把品牌故事\n畫成看得見的樣子', sub: '品牌識別、包裝與插畫設計', cta: '看作品', ctaTo: '作品', dark: false}),
        SEC.gallery('精選作品', ['山茶花茶飲品牌', '森林繪本插畫', '在地市集海報', '有機米包裝', '咖啡館菜單', 'App 介面插圖']),
        SEC.cta('有專案想聊聊嗎？', '目前開放 2027 年第一季的合作檔期', '寄信給我', {url: 'mailto:hello@ruoqing.design'}),
        SEC.contact('聯絡', 'hello@ruoqing.design\nIG @ruoqing.art\n台北・可遠端合作'),
        SEC.footer('Ruoqing Wu', '© 2026 Ruoqing Wu Design'),
      ]},
      {name: '關於我', sections: [
        SEC.nav('Ruoqing Wu', [['作品', 0], ['關於我', 1], ['聯絡我', 0]]),
        SEC.imageText({title: '嗨，我是若晴', body: '畢業於設計系，做過廣告公司與品牌設計師，現在是獨立接案的視覺設計師。喜歡用溫暖的手感，讓品牌更有人味。', cta: '看作品', ctaTo: {page: 0}, name: '自我介紹'}),
        SEC.steps('合作流程', [['需求訪談', '了解品牌與目標'], ['提案', '2–3 個方向'], ['修改', '兩次免費修改'], ['交付', '完整原始檔']]),
        SEC.footer('Ruoqing Wu', '© 2026 Ruoqing Wu Design'),
      ]},
    ])},
  {id: 'w-restaurant', name: '餐廳訂位網站', desc: '一頁式・招牌菜、環境、訂位', icon: '🍽', palette: ['#FFF9F2', '#2B1D16', '#C0392B', '#E6B36A', '#5D8233'],
    build: site([{name: '首頁', sections: [
      SEC.nav('小義廚房', [['招牌菜', '特色'], ['用餐環境', '介紹'], ['線上訂位', '聯絡']]),
      SEC.heroSplit({kicker: 'ITALIAN TRATTORIA', title: '義大利家常菜\n就在巷子裡', sub: '手工現做義大利麵與窯烤披薩，週末記得先訂位。', cta: '線上訂位', ctaTo: '聯絡'}),
      SEC.features('主廚招牌菜', [['🍝', '青醬蛤蜊麵', '新鮮羅勒與白酒蛤蜊 NT$ 320'], ['🍕', '瑪格麗特披薩', '窯烤 90 秒，餅皮外酥內軟'], ['🍮', '提拉米蘇', '每日限量 20 份']]),
      SEC.imageText({title: '溫暖的用餐空間', body: '40 個座位、開放式廚房，適合朋友聚餐與家庭慶生，也提供 20 人包場。', flip: true}),
      SEC.testimonial('每一道菜都像在義大利吃到的味道！', '— 美食部落客　小吃貨'),
      SEC.contact('線上訂位', '週二至週日　11:30 – 14:30、17:30 – 21:30\n每週一公休\n訂位專線 02-2700-1234'),
      SEC.footer('小義廚房 Trattoria', '© 2026 Trattoria Taipei'),
    ]}])},
  {id: 'w-course', name: '線上課程招生頁', desc: '一頁式・課綱、講師、方案', icon: '🎓', palette: ['#F7FAFF', '#0F172A', '#2563EB', '#BFDBFE', '#F59E0B'],
    build: site([{name: '首頁', sections: [
      SEC.nav('CodeCamp', [['課程內容', '特色'], ['學習流程', '流程'], ['方案', '方案'], ['報名', '聯絡']]),
      SEC.heroCenter({kicker: '8 週線上課程', title: '零基礎學會\nPython 自動化', sub: '每週 2 堂直播＋作業批改，結業做出自己的小工具。', cta: '查看方案', ctaTo: '方案'}),
      SEC.features('你會學到', [['1', '基礎語法', '變數、迴圈、函式，一次打好底'], ['2', '網頁爬蟲', '自動抓取資料存成 Excel'], ['3', '自動化腳本', '寄信、整理檔案全自動']]),
      SEC.steps('學習流程', [['看影片', '每週 2 小時'], ['寫作業', '助教 24 小時內批改'], ['直播答疑', '每週四晚上'], ['結業專題', '做出作品集']]),
      SEC.pricing('選擇適合你的方案', [['自學方案', 'NT$ 3,600', ['完整課程影片', '講義下載']], ['陪跑方案', 'NT$ 8,800', ['自學方案全部內容', '作業批改', '每週直播']], ['一對一', 'NT$ 18,000', ['陪跑方案全部內容', '每週一對一 30 分鐘']]]),
      SEC.contact('聯絡', '有任何問題歡迎來信\nservice@codecamp.tw\nLINE @codecamp'),
      SEC.footer('CodeCamp', '© 2026 CodeCamp 程式學院'),
    ]}])},
  {id: 'w-event', name: '活動報名頁', desc: '一頁式・活動亮點、議程、報名', icon: '🎟', palette: ['#FFF8F0', '#1E1B4B', '#E11D48', '#FDE68A', '#06B6D4'],
    build: site([{name: '首頁', sections: [
      SEC.nav('DESIGN WEEK', [['活動亮點', '特色'], ['議程', '流程'], ['立即報名', '行動呼籲']]),
      SEC.heroCenter({kicker: '2026.11.20 – 11.22　松山文創園區', title: '台北設計週', sub: '30 場講座、50 個品牌展位、3 天設計盛會', cta: '立即報名', ctaTo: '行動呼籲'}),
      SEC.stats([['30', '場講座'], ['50+', '品牌展位'], ['3', '天活動'], ['1 萬', '預計人次']]),
      SEC.features('活動亮點', [['🎤', '國際講者', '來自東京、首爾、倫敦的設計師'], ['🛍', '設計市集', '獨立品牌限定商品'], ['🎨', '工作坊', '親手做出自己的作品']]),
      SEC.steps('三天議程', [['Day 1', '品牌與包裝'], ['Day 2', '數位與介面'], ['Day 3', '永續設計']]),
      SEC.cta('早鳥票 11/1 截止', '三日通行證 NT$ 1,200，學生 NT$ 800', '立即報名', {url: 'https://www.accupass.com', newTab: true}),
      SEC.footer('Taipei Design Week', '© 2026 台北設計週籌備委員會'),
    ]}])},
  {id: 'w-saas', name: 'SaaS 方案價格頁', desc: '一頁式・功能、價格、常見問題', icon: '💻', palette: ['#F8FAFC', '#0B1220', '#7C3AED', '#DDD6FE', '#10B981'],
    build: site([{name: '首頁', sections: [
      SEC.nav('TaskFlow', [['功能', '特色'], ['價格', '方案'], ['免費試用', '行動呼籲']]),
      SEC.heroSplit({kicker: '團隊專案管理', title: '讓團隊不再\n開不完的會', sub: '任務、進度、文件都在同一個地方，一眼看懂誰在做什麼。', cta: '免費試用 14 天', ctaTo: '行動呼籲'}),
      SEC.features('一個工具，取代三個', [['▦', '看板管理', '拖曳卡片更新進度'], ['⏱', '時間追蹤', '自動統計工時'], ['💬', '即時討論', '在任務裡直接留言']]),
      SEC.pricing('簡單透明的價格', [['免費版', 'NT$ 0', ['3 位成員', '5 個專案']], ['團隊版', 'NT$ 290', ['無限成員', '無限專案', '時間追蹤']], ['企業版', '洽詢', ['團隊版全部功能', 'SSO 登入', '專屬客服']]]),
      SEC.testimonial('導入 TaskFlow 後，我們每週少開了 5 小時的會。', '— 新創公司產品經理'),
      SEC.cta('14 天免費試用', '不需要信用卡，隨時可以取消', '開始試用', {url: 'https://example.com/signup', newTab: true}),
      SEC.contact('聯絡', '業務洽詢 sales@taskflow.app\n客服 support@taskflow.app'),
      SEC.footer('TaskFlow', '© 2026 TaskFlow Ltd.'),
    ]}])},
  {id: 'w-photo', name: '攝影工作室網站', desc: '一頁式・作品集、服務、預約', icon: '📷', palette: ['#F5F2EE', '#1C1C1C', '#A47551', '#D6C7B8', '#6B705C'],
    build: site([{name: '首頁', sections: [
      SEC.nav('光影寫真', [['作品', '作品'], ['服務', '特色'], ['預約', '聯絡']]),
      SEC.heroCenter({kicker: 'PHOTOGRAPHY STUDIO', title: '留住此刻的光', sub: '婚紗、全家福、商業攝影', cta: '預約拍攝', ctaTo: '聯絡'}),
      SEC.gallery('作品集', ['婚紗｜海邊日落', '全家福｜公園', '商品｜手工飾品', '人像｜城市街拍', '寵物｜柴犬日常', '餐飲｜咖啡館']),
      SEC.features('拍攝方案', [['💍', '婚紗攝影', '外拍一天＋精修 60 張'], ['👨‍👩‍👧', '全家福', '棚拍 1 小時＋精修 15 張'], ['📦', '商業攝影', '依商品數量報價']]),
      SEC.contact('預約拍攝', '工作室　台中市西區美村路 88 號\n預約電話 04-2301-5678\n週一公休'),
      SEC.footer('光影寫真工作室', '© 2026 Light & Shadow Studio'),
    ]}])},
  {id: 'w-charity', name: '公益募款網站', desc: '一頁式・理念、成果、捐款', icon: '🤝', palette: ['#FFFCF5', '#1F3A2E', '#2E8B57', '#A8D5BA', '#F4A259'],
    build: site([{name: '首頁', sections: [
      SEC.nav('陪讀計畫', [['我們做什麼', '介紹'], ['成果', '數據'], ['我要捐款', '行動呼籲']]),
      SEC.heroSplit({kicker: '偏鄉兒童陪讀計畫', title: '每個孩子\n都值得被陪伴', sub: '每月 500 元，就能讓一個孩子每週有兩次課後陪讀。', cta: '我要捐款', ctaTo: '行動呼籲'}),
      SEC.imageText({title: '放學後，\n他們有地方可以去', body: '我們在 12 個鄉鎮設立陪讀站，由大學生志工陪孩子寫功課、閱讀、玩遊戲，讓放學後不再孤單。', flip: true}),
      SEC.stats([['12', '個陪讀站'], ['860', '位孩子'], ['320', '位志工'], ['9 年', '持續陪伴']]),
      SEC.testimonial('以前回家沒人在，現在我最期待去陪讀站。', '— 小學四年級　小安'),
      SEC.cta('成為孩子的陪伴者', '定期定額每月 NT$ 500 起，可開立捐款收據', '我要捐款', {url: 'https://example.org/donate', newTab: true}),
      SEC.footer('社團法人陪讀協會', '© 2026　立案字號 1234567　捐款專線 02-2222-3333'),
    ]}])},
  {id: 'w-bnb', name: '民宿旅宿網站', desc: '兩個分頁・房型介紹、交通資訊', icon: '🏡', palette: ['#FBF8F2', '#2F3E46', '#52796F', '#CAD2C5', '#E9A178'],
    build: site([
      {name: '首頁', sections: [
        SEC.nav('山嵐民宿', [['房型', '房型'], ['交通', 1], ['訂房', '行動呼籲']]),
        SEC.heroCenter({kicker: '南投清境・海拔 1,750 公尺', title: '在雲海上醒來', sub: '每間房都有大片落地窗，早晨推開窗就是整片山景。', cta: '查看房型', ctaTo: '房型'}),
        SEC.gallery('房型介紹', ['雲海雙人房', '森林四人房', '星空家庭房', '露臺景觀房', '公共交誼廳', '早餐餐廳'], '房型'),
        SEC.features('住宿包含', [['🍳', '手作早餐', '在地食材，每日現做'], ['🚗', '免費停車', '每房一個車位'], ['☕', '下午茶', '入住贈送山景下午茶']]),
        SEC.cta('週末熱門，提早預訂', '雙人房平日 NT$ 3,200 起', '立即訂房', {url: 'https://www.booking.com', newTab: true}),
        SEC.footer('山嵐民宿', '© 2026 山嵐民宿　南投縣仁愛鄉定遠新村 1 號'),
      ]},
      {name: '交通資訊', sections: [
        SEC.nav('山嵐民宿', [['房型', 0], ['交通', 1], ['訂房', 0]]),
        SEC.steps('怎麼到民宿', [['台中高鐵站', '搭南投客運'], ['埔里轉運站', '轉乘往清境'], ['清境農場站', '下車步行 5 分鐘'], ['抵達', '民宿可接駁']]),
        SEC.contact('聯絡我們', '電話 049-280-1234\nLINE @shanlan\n入住 15:00　退房 11:00'),
        SEC.footer('山嵐民宿', '© 2026 山嵐民宿'),
      ]},
    ])},
];

// ---------------------------------------------------------------------------
// 包裝：以「面」為單位設計（座標相對於面的中心、以面的正向排版）
// ---------------------------------------------------------------------------

const mm = v => toPx(v, 'mm');

/**
 * 包裝計畫：faces：{面 id: (fw, fh) => 元素（相對面中心，未旋轉）}；all：(rects) => 絕對座標元素。
 * 元素依面的 up 角度旋轉，摺好後都是正的。
 */
const pack = ({template, params = {}, faces = {}, all = null, bgRole = 'background'}) => () => {
  const p = {...packageDefaults(template), ...params};
  const d = buildDieline(template, p);
  const pad = mm(PACKAGE_MARGIN + (p.bleed ?? 3));
  const bleed = mm(p.bleed ?? 3);
  const els = [R(pad - bleed, pad - bleed, mm(d.bounds.w) + bleed * 2, mm(d.bounds.h) + bleed * 2, bgRole, {name: '包裝底色', back: true})];
  const rects = {};
  for (const f of d.faces) {
    const b = polygonBounds(f.polygon);
    const rotated = Math.abs((((f.up || 0) % 180) + 180) % 180 - 90) < 45;
    const fw = mm(rotated ? b.h : b.w), fh = mm(rotated ? b.w : b.h);
    const c = f.kind === 'panel' ? centroid(f.polygon) : [b.x + b.w / 2, b.y + b.h / 2];
    rects[f.id] = {x: pad + mm(b.x), y: pad + mm(b.y), w: mm(b.w), h: mm(b.h), cx: pad + mm(c[0]), cy: pad + mm(c[1]), fw, fh, up: f.up || 0, kind: f.kind};
  }
  if (all) els.push(...all(rects));
  for (const [id, fn] of Object.entries(faces)) {
    const r = rects[id];
    if (!r) continue;
    const rad = (r.up * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    for (const e of fn(r.fw, r.fh)) {
      // e.x、e.y：相對面中心的左上角 → 旋轉後的實際中心
      const lx = e.x + e.w / 2, ly = e.y + e.h / 2;
      const cx = r.cx + lx * cos - ly * sin, cy = r.cy + lx * sin + ly * cos;
      els.push({...e, x: cx - e.w / 2, y: cy - e.h / 2, angle: ((e.angle || 0) + r.up) % 360, pkgFace: id});
    }
  }
  return {spec: {type: 'package', template, params}, pages: [{boards: [els]}], dieline: d.faces.map(f => f.polygon.map(q => [pad + mm(q[0]), pad + mm(q[1])]))};
};

/** 常用的面設計。 */
const FACE = {
  front: (brand, product, note, o = {}) => (w, h) => [
    R(-w / 2, h * 0.18, w, h * 0.32, 'primary', {name: '正面色帶'}),
    C(0, -h * 0.22, Math.min(w, h) * 0.2, o.markRole || 'accent', {name: '標誌圓'}),
    T(-w * 0.4, -h * 0.22 - Math.min(w, h) * 0.08, w * 0.8, o.mark || brand.slice(0, 1), Math.min(w, h) * 0.14, 'text', {weight: 900, align: 'center', font: o.font, name: '標誌字'}),
    T(-w * 0.45, -h * 0.02, w * 0.9, brand, Math.min(w * 0.11, 30), 'text', {weight: 900, align: 'center', cs: 100, font: o.font, name: '品牌名'}),
    T(-w * 0.45, h * 0.22, w * 0.9, product, Math.min(w * 0.09, 24), 'background', {weight: 700, align: 'center', name: '品名'}),
    T(-w * 0.45, h * 0.36, w * 0.9, note, Math.min(w * 0.06, 13), 'background', {align: 'center', name: '規格'}),
  ],
  back: (title, body) => (w, h) => [
    T(-w * 0.4, -h * 0.4, w * 0.8, title, Math.min(w * 0.08, 18), 'text', {weight: 900, name: '背面標題'}),
    R(-w * 0.4, -h * 0.4 + Math.min(w * 0.08, 18) * 1.6, w * 0.2, 3, 'primary', {name: '分隔線'}),
    T(-w * 0.4, -h * 0.25, w * 0.8, body, Math.min(w * 0.05, 11), 'text', {lineHeight: 1.7, name: '說明文字'}),
    ...barcode(-w * 0.2, h * 0.22, w * 0.4, h * 0.1),
  ],
  side: (text, o = {}) => (w, h) => [
    R(-w / 2, -h / 2, w, h * 0.12, 'primary', {name: '側邊色塊'}),
    T(-w * 0.42, -h * 0.05, w * 0.84, text, Math.min(w * 0.1, 18), 'text', {weight: 700, align: 'center', lineHeight: 1.5, font: o.font, name: '側面文字'}),
    C(0, h * 0.3, Math.min(w, h) * 0.08, 'accent', {name: '側面圓點'}),
  ],
  mark: (text, o = {}) => (w, h) => [
    C(0, 0, Math.min(w, h) * 0.32, o.role || 'primary', {name: '頂蓋圓'}),
    T(-w * 0.4, -Math.min(w, h) * 0.12, w * 0.8, text, Math.min(w, h) * 0.18, 'background', {weight: 900, align: 'center', font: o.font, name: '頂蓋字'}),
  ],
  info: (text) => (w, h) => [
    T(-w * 0.42, -h * 0.2, w * 0.84, text, Math.min(w * 0.06, 10), 'text', {lineHeight: 1.6, align: 'center', name: '產品資訊'}),
  ],
  tri: (text, sub, role = 'primary') => (w, h) => [
    C(0, h * 0.06, Math.min(w, h) * 0.18, role, {name: '圖案圓'}),
    T(-w * 0.3, h * 0.06 - Math.min(w, h) * 0.07, w * 0.6, text, Math.min(w, h) * 0.12, 'background', {weight: 900, align: 'center', name: '面文字'}),
    T(-w * 0.3, h * 0.26, w * 0.6, sub, Math.min(w, h) * 0.05, 'text', {align: 'center', name: '面說明'}),
  ],
};

/** 長方體／正方體共用：四個側面上下色帶。 */
const sideBands = (ids, role = 'secondary') => r => ids.filter(id => r[id]).flatMap(id => [
  R(r[id].x, r[id].y + r[id].h - r[id].h * 0.08, r[id].w, r[id].h * 0.08, role, {name: '底部色帶'}),
]);

const PACKAGE = [
  {id: 'k-coffee', name: '咖啡豆包裝盒', desc: '長方體插舌盒・250g 咖啡豆', icon: '☕', palette: ['#F5EFE6', '#3E2723', '#A0522D', '#D7B377', '#6D8B74'],
    build: pack({template: 'cuboid', params: {l: 90, w: 60, h: 160}, all: sideBands(['left', 'front', 'right', 'back']), faces: {
      front: FACE.front('SLOW CUP', '衣索比亞 耶加雪菲', '淺焙・250g', {mark: '☕'}),
      back: FACE.back('風味描述', '柑橘、茉莉花香，尾韻帶有蜂蜜甜感。\n\n產地：衣索比亞 耶加雪菲\n處理法：水洗\n烘焙度：淺焙\n烘焙日期：見盒底'),
      left: FACE.side('每一杯\n都值得\n慢慢喝'),
      right: FACE.side('沖煮建議\n15g 粉\n240ml 水\n92°C'),
      top: FACE.mark('S'),
      bottom: FACE.info('製造商：慢杯咖啡有限公司\n保存期限：12 個月'),
    }})},
  {id: 'k-tea', name: '茶葉禮盒', desc: '天地盒・高山烏龍禮盒', icon: '🍵', palette: ['#F4F1E8', '#1F3B2C', '#3E7C59', '#C9B37E', '#A3C4A8'],
    build: pack({template: 'traylid', params: {l: 160, w: 110, h: 60, lid: 30}, faces: {
      'lid-base': (w, h) => [
        RING(0, 0, Math.min(w, h) * 0.3, 'secondary', 3, {name: '外圈'}),
        C(0, 0, Math.min(w, h) * 0.24, 'primary', {name: '印章圓'}),
        T(-w * 0.3, -Math.min(w, h) * 0.1, w * 0.6, '山嵐', Math.min(w, h) * 0.14, 'background', {weight: 900, align: 'center', font: 'noto-serif', name: '品牌名'}),
        T(-w * 0.45, h * 0.32, w * 0.9, '阿里山高山烏龍茶　150g × 2', Math.min(w * 0.05, 14), 'text', {align: 'center', font: 'noto-serif', name: '品名'}),
      ],
      'lid-s': (w, h) => [T(-w * 0.45, -h * 0.25, w * 0.9, '一口回甘　山的味道', Math.min(h * 0.4, 16), 'text', {align: 'center', font: 'noto-serif', name: '盒蓋標語'})],
      'lid-n': (w, h) => [R(-w * 0.3, -1, w * 0.6, 2, 'secondary', {name: '盒蓋線'})],
      'tray-s': (w, h) => [T(-w * 0.45, -h * 0.2, w * 0.9, 'ALISHAN OOLONG TEA', Math.min(h * 0.25, 14), 'primary', {align: 'center', cs: 200, font: 'playfair', name: '盒身英文'})],
      'tray-base': FACE.info('品名：高山烏龍茶　產地：嘉義阿里山\n淨重：300 公克　保存期限：兩年\n製造商：山嵐茶業有限公司'),
    }, all: r => ['lid-w', 'lid-e', 'tray-w', 'tray-e'].filter(id => r[id]).map(id => R(r[id].x, r[id].y, r[id].w, r[id].h, 'primary', {opacity: 0.85, name: '側邊色塊'}))})},
  {id: 'k-soap', name: '手工皂盒', desc: '正方體插舌盒・天然手工皂', icon: '🧼', palette: ['#FBFAF7', '#3A4F41', '#B9C6AE', '#F2C6C2', '#E9DFC9'],
    build: pack({template: 'cube', params: {a: 75}, faces: {
      front: FACE.front('Petal', '玫瑰天竺葵手工皂', '100g・冷製', {mark: '✿', font: 'playfair'}),
      back: FACE.back('成分', '橄欖油、椰子油、乳油木果脂、玫瑰天竺葵精油、粉紅石泥'),
      left: FACE.side('NATURAL\nHANDMADE', {font: 'playfair'}),
      right: FACE.side('溫和潔淨\n適合敏感肌'),
      top: FACE.mark('P', {role: 'accent', font: 'playfair'}),
      bottom: FACE.info('製造日期：見盒底\n請存放於乾燥處'),
    }, all: r => ['left', 'front', 'right', 'back'].filter(id => r[id]).flatMap(id => [C(r[id].x + r[id].w * 0.12, r[id].y + r[id].h * 0.12, r[id].w * 0.05, 'accent', {name: '點點'}), C(r[id].x + r[id].w * 0.88, r[id].y + r[id].h * 0.9, r[id].w * 0.05, 'secondary', {name: '點點'})])})},
  {id: 'k-perfume', name: '香水盒', desc: '長方體插舌盒・細長精品款', icon: '🌸', palette: ['#111014', '#E8D5B7', '#C9A96E', '#5E4B56', '#F6F1EB'],
    build: pack({template: 'cuboid', params: {l: 55, w: 55, h: 130}, bgRole: 'text', faces: {
      front: (w, h) => [
        BOX(-w * 0.42, -h * 0.45, w * 0.84, h * 0.9, 'secondary', 1.5, {name: '金框'}),
        T(-w * 0.4, -h * 0.12, w * 0.8, 'NOIR', Math.min(w * 0.2, 34), 'background', {weight: 700, align: 'center', cs: 300, font: 'playfair', name: '品牌名'}),
        R(-w * 0.12, h * 0.02, w * 0.24, 1.5, 'secondary', {name: '分隔'}),
        T(-w * 0.4, h * 0.08, w * 0.8, 'EAU DE PARFUM\n50 ml', Math.min(w * 0.06, 10), 'background', {align: 'center', cs: 200, lineHeight: 1.8, name: '規格'}),
      ],
      back: (w, h) => [T(-w * 0.4, -h * 0.3, w * 0.8, '前調：佛手柑、粉紅胡椒\n中調：玫瑰、鳶尾\n後調：雪松、琥珀\n\n使用方式：輕噴於手腕與耳後', Math.min(w * 0.06, 9), 'background', {lineHeight: 1.8, align: 'center', name: '香調說明'}), ...barcode(-w * 0.2, h * 0.25, w * 0.4, h * 0.08, 'text')],
      left: (w, h) => [T(-w * 0.4, -h * 0.05, w * 0.8, 'N', Math.min(w * 0.5, 40), 'secondary', {align: 'center', font: 'playfair', name: '側標'})],
      right: (w, h) => [T(-w * 0.4, -h * 0.05, w * 0.8, 'PARIS', Math.min(w * 0.14, 14), 'secondary', {align: 'center', cs: 300, font: 'playfair', name: '側標'})],
      top: FACE.mark('N', {role: 'secondary', font: 'playfair'}),
    }})},
  {id: 'k-dessert', name: '甜點禮盒', desc: '天地盒・馬卡龍六入', icon: '🧁', palette: ['#FFF6F8', '#4A2C3A', '#F497B6', '#FFD6A5', '#BDE0FE'],
    build: pack({template: 'traylid', params: {l: 150, w: 100, h: 45, lid: 25}, faces: {
      'lid-base': (w, h) => [
        ...[0, 1, 2, 3, 4, 5].map(i => C(-w * 0.3 + (i % 3) * w * 0.3, -h * 0.12 + Math.floor(i / 3) * h * 0.3, Math.min(w, h) * 0.1, ['primary', 'secondary', 'accent'][i % 3], {name: '馬卡龍'})),
        T(-w * 0.45, -h * 0.42, w * 0.9, 'Maison Douce', Math.min(w * 0.08, 24), 'text', {align: 'center', font: 'playfair', weight: 700, name: '品牌名'}),
        T(-w * 0.45, h * 0.32, w * 0.9, '手工馬卡龍禮盒　6 入', Math.min(w * 0.05, 13), 'text', {align: 'center', name: '品名'}),
      ],
      'lid-s': (w, h) => [T(-w * 0.45, -h * 0.25, w * 0.9, 'Sweet moments', Math.min(h * 0.4, 14), 'primary', {align: 'center', font: 'playfair', name: '標語'})],
      'tray-base': FACE.info('口味：玫瑰荔枝、伯爵茶、開心果、檸檬、巧克力、草莓\n請冷藏保存　賞味期限 5 天'),
    }, all: r => ['lid-n', 'lid-s', 'lid-w', 'lid-e'].filter(id => r[id]).map(id => R(r[id].x, r[id].y, r[id].w, r[id].h, 'secondary', {opacity: 0.6, name: '盒蓋側色'}))})},
  {id: 'k-candle', name: '香氛蠟燭盒', desc: '六角柱紙盒・大豆蠟燭', icon: '🕯', palette: ['#F7F3EE', '#2E2A28', '#D4A373', '#CCD5AE', '#E9EDC9'],
    build: pack({template: 'hexprism', params: {a: 40, h: 110}, faces: {
      s1: FACE.side('FOREST\nCANDLE', {font: 'playfair'}),
      s2: (w, h) => [C(0, -h * 0.1, w * 0.28, 'primary', {name: '火焰圓'}), TRI(-w * 0.12, -h * 0.28, w * 0.24, h * 0.14, 'accent', {name: '火焰'}), T(-w * 0.45, h * 0.12, w * 0.9, '森林晨霧', Math.min(w * 0.14, 16), 'text', {weight: 900, align: 'center', name: '品名'})],
      s3: FACE.side('雪松\n苔蘚\n白茶'),
      s4: (w, h) => [T(-w * 0.42, -h * 0.3, w * 0.84, '天然大豆蠟\n棉芯\n燃燒約 40 小時\n\n200g', Math.min(w * 0.1, 10), 'text', {align: 'center', lineHeight: 1.8, name: '規格'})],
      s5: FACE.side('LIGHT\nUP', {font: 'playfair'}),
      s6: (w, h) => [...barcode(-w * 0.32, -h * 0.05, w * 0.64, h * 0.1)],
      top: FACE.mark('F', {font: 'playfair'}),
      bottom: FACE.info('請勿在無人看管時點燃'),
    }, all: r => ['s1', 's2', 's3', 's4', 's5', 's6'].filter(id => r[id]).map((id, i) => R(r[id].x, r[id].y, r[id].w, r[id].h * 0.1, i % 2 ? 'secondary' : 'accent', {name: '頂部色帶'}))})},
  {id: 'k-choco', name: '巧克力三角盒', desc: '三角柱紙盒・條狀巧克力', icon: '🍫', palette: ['#FBF5EE', '#3B1F17', '#8B4513', '#E07A5F', '#F2CC8F'],
    build: pack({template: 'triprism', params: {a: 55, l: 160}, faces: {
      s1: (w, h) => [R(-w / 2, -h * 0.1, w, h * 0.2, 'primary', {name: '色帶'}), T(-w * 0.45, -h * 0.07, w * 0.9, 'CACAO 72%', Math.min(h * 0.11, 22), 'background', {weight: 900, align: 'center', font: 'space', name: '品名'})],
      s2: (w, h) => [T(-w * 0.45, -h * 0.25, w * 0.9, '黑巧克力', Math.min(h * 0.12, 22), 'text', {weight: 900, align: 'center', name: '中文品名'}), T(-w * 0.45, h * 0.0, w * 0.9, '厄瓜多單一產區可可', Math.min(h * 0.07, 12), 'text', {align: 'center', name: '產地'})],
      s3: (w, h) => [T(-w * 0.42, -h * 0.3, w * 0.84, '成分：可可膏、蔗糖、可可脂\n淨重：80g', Math.min(h * 0.06, 10), 'text', {lineHeight: 1.7, name: '成分'}), ...barcode(-w * 0.2, h * 0.12, w * 0.4, h * 0.12)],
      top: FACE.mark('C', {role: 'secondary'}),
      bottom: FACE.mark('72', {role: 'accent'}),
    }, all: r => ['s1', 's2', 's3'].filter(id => r[id]).flatMap(id => [0.2, 0.5, 0.8].map(k => C(r[id].x + r[id].w * k, r[id].y + r[id].h * 0.88, r[id].w * 0.06, 'accent', {opacity: 0.7, name: '點點'})))})},
  {id: 'k-jewelry', name: '飾品枕頭盒', desc: '枕頭盒・小飾品包裝', icon: '💎', palette: ['#FFF9F5', '#3D2C2E', '#E5989B', '#FFCDB2', '#B5838D'],
    build: pack({template: 'pillow', params: {l: 130, w: 80, t: 30}, faces: {
      front: (w, h) => [
        RING(0, 0, Math.min(w, h) * 0.34, 'primary', 2, {name: '外圈'}),
        C(0, -h * 0.06, Math.min(w, h) * 0.12, 'secondary', {name: '寶石'}),
        T(-w * 0.4, h * 0.08, w * 0.8, 'LUNA', Math.min(w * 0.1, 22), 'text', {weight: 700, align: 'center', cs: 300, font: 'playfair', name: '品牌名'}),
        T(-w * 0.4, h * 0.2, w * 0.8, 'handmade jewelry', Math.min(w * 0.05, 10), 'text', {align: 'center', font: 'playfair', name: '標語'}),
      ],
      back: (w, h) => [T(-w * 0.4, -h * 0.1, w * 0.8, '謝謝你的選擇\n願它陪你閃閃發亮', Math.min(w * 0.06, 12), 'text', {align: 'center', lineHeight: 1.8, name: '感謝語'})],
    }, all: r => ['front', 'back'].filter(id => r[id]).flatMap(id => [C(r[id].x + r[id].w * 0.15, r[id].y + r[id].h * 0.2, r[id].w * 0.03, 'accent', {name: '星點'}), C(r[id].x + r[id].w * 0.85, r[id].y + r[id].h * 0.75, r[id].w * 0.04, 'secondary', {name: '星點'})])})},
  {id: 'k-candy', name: '節慶糖果金字塔盒', desc: '四角錐・聖誕糖果', icon: '🎄', palette: ['#FFF8F0', '#1B4332', '#D62828', '#F77F00', '#FCBF49'],
    build: pack({template: 'pyramid', params: {a: 80, h: 80}, faces: {
      side1: FACE.tri('★', 'Merry Christmas', 'secondary'),
      side2: FACE.tri('❄', '聖誕快樂', 'primary'),
      side3: FACE.tri('🍬', '綜合水果糖 120g', 'secondary'),
      side4: FACE.tri('♥', 'Happy Holidays', 'accent'),
      base: FACE.info('成分：砂糖、麥芽糖、天然果汁\n製造商：甜甜糖果坊'),
    }})},
  {id: 'k-snack', name: '迷你點心三角盒', desc: '三角錐・小點心禮物', icon: '🎁', palette: ['#FFFDF5', '#22333B', '#FF8C42', '#FFF275', '#6CC4A1'],
    build: pack({template: 'tetra', params: {a: 90}, faces: {
      f1: FACE.tri('HI', '送你一點甜', 'primary'),
      f2: FACE.tri('♥', '迷你餅乾', 'accent'),
      f3: FACE.tri('★', 'Have a nice day', 'secondary'),
      base: FACE.info('奶油餅乾 30g\n賞味期限見底部'),
    }})},
];

// ---------------------------------------------------------------------------
// 匯出
// ---------------------------------------------------------------------------

/**
 * 印刷品：貼齊裁切線的色塊往外延伸到出血（預設 3mm），套用後印前檢查不會出現出血警告。
 * 只處理矩形與三角形；回傳新陣列。
 */
export function extendBleed(els, w, h, bleed = toPx(3, 'mm')) {
  const eps = 0.5;
  return els.map(e => {
    if ((e.kind !== 'rect' && e.kind !== 'triangle') || e.stroke || e.angle) return e;
    let {x, y, w: ew, h: eh} = e;
    if (x <= eps) { ew += x + bleed; x = -bleed; }
    if (y <= eps) { eh += y + bleed; y = -bleed; }
    if (x + ew >= w - eps) ew = w + bleed - x;
    if (y + eh >= h - eps) eh = h + bleed - y;
    return x === e.x && y === e.y && ew === e.w && eh === e.h ? e : {...e, x, y, w: ew, h: eh};
  });
}

const PRINT_SIZES = {a4: A4, a5: A5, card: CARD, postcard: POST, ig: [1080, 1080]};
const printReady = s => ({...s, build: () => {
  const plan = s.build();
  const [w, h] = PRINT_SIZES[plan.spec.template] || A4;
  if (plan.spec.template === 'ig') return plan; // 社群圖不需要出血
  return {...plan, pages: plan.pages.map(p => ({...p, boards: p.boards.map(b => extendBleed(b, w, h))}))};
}});

const withType = (list, type) => list.map(s => ({...s, type}));
export const SAMPLES = {
  print: withType(PRINT.map(printReady), 'print'),
  package: withType(PACKAGE, 'package'),
  ppt: withType(PPT, 'ppt'),
  web: withType(WEB, 'web'),
};

/** 依符號連結解析成實際 id。pages：文件的頁面；page：目前頁面。 */
export function resolveSampleLink(link, pages, page) {
  if (!link) return null;
  if (link.url) return {type: 'url', target: link.url, newTab: !!link.newTab};
  if (link.section !== undefined) { const ab = page.artboards[link.section]; return ab ? {type: 'section', target: ab.id} : null; }
  if (link.page !== undefined) { const p = pages[link.page]; return p ? {type: 'page', target: p.id} : null; }
  if (link.slide !== undefined) { const p = pages[link.slide]; return p ? {type: 'slide', target: p.id} : null; }
  return null;
}

// ---------------------------------------------------------------------------
// 縮圖（SVG，純字串）
// ---------------------------------------------------------------------------

const escXML = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

/** 範例縮圖：第一頁（網頁為首頁前段），以範例自己的配色繪製。 */
export function sampleThumb(sample, plan = sample.build()) {
  const roles = assignRoles(sample.palette);
  const color = r => roles[r] || '#ccc';
  const page = plan.pages[0];
  let els, vw, vh;
  if (sample.type === 'web') {
    let y = 0;
    els = page.boards.flatMap((b, i) => { const off = y; y += page.sections[i].h; return b.map(e => ({...e, y: e.y + off})); });
    vw = WW; vh = Math.min(y, 1100);
  } else if (sample.type === 'ppt') {
    els = page.boards[0]; vw = SW; vh = SH;
  } else if (sample.type === 'package') {
    els = page.boards[0];
    const xs = els[0];
    vw = xs.x * 2 + xs.w; vh = xs.y * 2 + xs.h;
  } else {
    els = page.boards[0];
    const [pw, ph] = PRINT_SIZES[plan.spec.template] || A4;
    vw = pw; vh = ph;
  }
  const out = els.map(e => {
    const fill = e.stroke ? 'none' : color(e.role), stroke = e.stroke ? ` stroke="${color(e.role)}" stroke-width="${e.stroke}"` : '';
    const op = e.opacity !== undefined && e.opacity !== 1 ? ` opacity="${e.opacity}"` : '';
    const rot = e.angle ? ` transform="rotate(${e.angle} ${e.x + e.w / 2} ${e.y + e.h / 2})"` : '';
    if (e.kind === 'rect') return `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.radius || 0}" fill="${fill}"${stroke}${op}${rot}/>`;
    if (e.kind === 'ellipse') return `<ellipse cx="${e.x + e.w / 2}" cy="${e.y + e.h / 2}" rx="${e.w / 2}" ry="${e.h / 2}" fill="${fill}"${stroke}${op}${rot}/>`;
    if (e.kind === 'triangle') return `<polygon points="${e.x + e.w / 2},${e.y} ${e.x + e.w},${e.y + e.h} ${e.x},${e.y + e.h}" fill="${fill}"${op}${rot}/>`;
    if (e.kind === 'button') return `<g${op}${rot}><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${Math.min(e.radius ?? 12, e.h / 2)}" fill="${color(e.role)}"/><text x="${e.x + e.w / 2}" y="${e.y + e.h / 2 + e.size * 0.35}" font-size="${e.size}" text-anchor="middle" font-weight="700" fill="${color(e.textRole)}">${escXML(e.text)}</text></g>`;
    if (e.kind === 'textbox') {
      const anchor = e.align === 'center' ? 'middle' : e.align === 'right' ? 'end' : 'start';
      const x = e.align === 'center' ? e.x + e.w / 2 : e.align === 'right' ? e.x + e.w : e.x;
      const lh = e.size * (e.lineHeight || 1.3);
      const max = Math.max(1, Math.floor(e.w / (e.size * 0.95)));
      const rows = String(e.text).split('\n').flatMap(l => { const a = []; const ch = [...l]; for (let i = 0; i < Math.max(1, ch.length); i += max) a.push(ch.slice(i, i + max).join('')); return a; });
      return `<text font-size="${e.size}" font-weight="${e.weight || 400}" text-anchor="${anchor}" fill="${color(e.role)}"${op}${rot}>${rows.map((r, i) => `<tspan x="${x}" y="${e.y + e.size + i * lh}">${escXML(r)}</tspan>`).join('')}</text>`;
    }
    return '';
  }).join('');
  const die = plan.dieline ? `<g fill="none" stroke="#242424" stroke-width="1.2" opacity=".55">${plan.dieline.map(p => `<polygon points="${p.map(q => q.join(',')).join(' ')}"/>`).join('')}</g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(vw)} ${Math.round(vh)}" preserveAspectRatio="${sample.type === 'web' ? 'xMidYMin slice' : 'xMidYMid meet'}" font-family="'Noto Sans TC', sans-serif">${out}${die}</svg>`;
}
