// 2D 編輯器的工具：工具清單、拖曳繪製基本圖形、文字、鉛筆、手形與縮放。

// group：同組工具在工具列只顯示一個按鈕，長按（或右鍵、點右下角小三角）展開子工具。
export const TOOLS = [
  {id: 'select', group: 'select', name: '選取', key: 'V', icon: '➤', hint: '點選或框選物件；Shift 加選'},
  {id: 'direct', group: 'select', name: '直接選取', key: 'A', icon: '⇱', hint: '點路徑顯示錨點；拖曳錨點與把手修改形狀，Shift 加選錨點，Delete 刪除錨點'},
  {sep: true},
  {id: 'pen', group: 'pen', name: '鋼筆', key: 'P', icon: '✒', hint: '點擊＝直線錨點、拖曳＝曲線；點回起點封閉，Enter／Esc 結束'},
  {id: 'addAnchor', group: 'pen', name: '增加錨點', key: '+', icon: '✒+', hint: '在路徑線段上點一下加入錨點'},
  {id: 'deleteAnchor', group: 'pen', name: '刪除錨點', key: '-', icon: '✒−', hint: '點錨點刪除'},
  {id: 'convert', group: 'pen', name: '錨點轉換', key: 'Shift+C', icon: '⌃', hint: '點錨點切換尖角／平滑；從錨點拖曳拉出把手'},
  {id: 'pencil', group: 'pencil', name: '鉛筆', key: 'N', icon: '✎', hint: '手繪後自動平滑成路徑；平滑度在控制列調整'},
  {id: 'brush', group: 'pencil', name: '筆刷畫筆', key: 'B', icon: '🖌', hint: '粗筆刷手繪，筆刷大小在控制列調整'},
  {sep: true},
  {id: 'line', group: 'line', name: '直線', key: '\\', icon: '╱', hint: '拖曳繪製；Shift 鎖定 45°'},
  {id: 'rect', group: 'shape', name: '矩形', key: 'M', icon: '▭', hint: '拖曳繪製；Shift 正方形、Alt 由中心'},
  {id: 'roundrect', group: 'shape', name: '圓角矩形', key: '', icon: '▢', hint: '拖曳繪製，圓角可在控制列調整'},
  {id: 'ellipse', group: 'shape', name: '橢圓', key: 'L', icon: '◯', hint: '拖曳繪製；Shift 正圓、Alt 由中心'},
  {id: 'polygon', group: 'shape', name: '多邊形', key: '', icon: '⬡', hint: '由中心拖曳；邊數在控制列設定，Shift 保持正向'},
  {id: 'star', group: 'shape', name: '星形', key: '', icon: '☆', hint: '由中心拖曳；角數與內徑比在控制列設定'},
  {id: 'text', group: 'text', name: '文字', key: 'T', icon: 'T', hint: '點一下＝點文字；拖曳框＝區域文字（自動換行）'},
  {sep: true},
  {id: 'eraser', group: 'eraser', name: '橡皮擦', key: 'Shift+E', icon: '⌫', hint: '拖過路徑即擦除經過的線段（路徑在該處斷開）'},
  {id: 'scissors', group: 'eraser', name: '剪刀', key: 'C', icon: '✂', hint: '點路徑線段把路徑剪開'},
  {id: 'eyedropper', group: 'eyedropper', name: '滴管', key: 'I', icon: '💧', hint: '點其他物件，把它的填色／筆畫套到目前選取的物件'},
  {sep: true},
  {id: 'artboard', group: 'artboard', name: '工作區域', key: 'Shift+O', icon: '⬚', hint: '點選或拖曳工作區域；拖曳控制點調整大小（Shift 等比例）；在空白處拖曳新增；Delete 刪除；按 Alt 拖曳只移動工作區域'},
  {id: 'hand', group: 'hand', name: '手形', key: 'H', icon: '✋', hint: '拖曳平移畫面（或按住空白鍵）'},
  {id: 'zoom', group: 'zoom', name: '縮放', key: 'Z', icon: '⌕', hint: '點一下放大；Alt＋點一下縮小；拖曳框放大'},
];

/** 鍵盤事件是否符合工具快捷鍵（不含 Ctrl／⌘）。 */
export function matchToolKey(t, e) {
  if (!t.key || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (t.key.startsWith('Shift+')) return e.shiftKey && e.key.toLowerCase() === t.key.slice(6).toLowerCase();
  if (t.key === '+') return e.key === '+' || e.key === '=';
  if (t.key === '-') return e.key === '-' || e.key === '_';
  if (/^[A-Z]$/.test(t.key)) return !e.shiftKey && e.key.toLowerCase() === t.key.toLowerCase();
  return e.key === t.key;
}
export const toolById = id => (id ? TOOLS.find(t => !t.sep && t.id === id) : undefined);

const DRAW_TOOLS = new Set(['rect', 'roundrect', 'ellipse', 'polygon', 'star', 'line', 'text']);
const OWN_TOOLS = new Set(['direct', 'pen', 'addAnchor', 'deleteAnchor', 'convert', 'eraser', 'scissors', 'eyedropper', 'artboard']);
const CURSORS = {hand: 'grab', zoom: 'zoom-in', pen: 'crosshair', addAnchor: 'copy', deleteAnchor: 'not-allowed', convert: 'alias', eraser: 'cell', scissors: 'crosshair', eyedropper: 'crosshair', artboard: 'default', direct: 'default'};

/** 正多邊形頂點（中心 0,0、半徑 r，第一點朝上）。 */
export function polygonPoints(sides, r) {
  const n = Math.max(3, Math.round(sides));
  return Array.from({length: n}, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return {x: r * Math.cos(a), y: r * Math.sin(a)};
  });
}
/** 星形頂點：points 個尖角、inner 為內徑比（0–1）。 */
export function starPoints(points, r, inner) {
  const n = Math.max(3, Math.round(points));
  const ri = r * Math.min(0.95, Math.max(0.05, inner));
  return Array.from({length: n * 2}, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? ri : r;
    return {x: rr * Math.cos(a), y: rr * Math.sin(a)};
  });
}

export function createTools(ed) {
  const {canvas, fabric} = ed;
  const opts = ed.toolOptions = {radius: 12, sides: 6, points: 5, inner: 0.5, smooth: 5, brush: 8, eraser: 10};
  ed.groupTool = {};
  let drag = null, pan = null, zoomBox = null;

  const style = () => ({
    fill: ed.style.fill,
    stroke: ed.style.stroke,
    strokeWidth: ed.style.strokeWidth,
    strokeUniform: true,
    paletteRole: 'none',
  });

  function setTool(id) {
    const tool = toolById(id);
    if (!tool) return;
    if (canvas.getActiveObject()?.isEditing) canvas.getActiveObject().exitEditing();
    ed.pathEdit && ed.pathTools?.onTool(id);
    ed.tool = id;
    ed.groupTool[tool.group] = id;
    canvas.isDrawingMode = id === 'pencil' || id === 'brush';
    if (canvas.isDrawingMode) {
      const brush = new fabric.PencilBrush(canvas);
      const stroke = ed.style.stroke && ed.style.stroke !== 'transparent' ? ed.style.stroke : '#242424';
      brush.color = id === 'brush' ? (typeof ed.style.fill === 'string' && ed.style.fill ? ed.style.fill : stroke) : stroke;
      brush.width = id === 'brush' ? opts.brush : Math.max(1, ed.style.strokeWidth || 2);
      brush.decimate = id === 'pencil' ? 1 + opts.smooth : 2;
      brush.strokeLineCap = 'round';
      brush.strokeLineJoin = 'round';
      canvas.freeDrawingBrush = brush;
    }
    const selecting = id === 'select';
    canvas.selection = selecting;
    canvas.skipTargetFind = !selecting;
    canvas.defaultCursor = CURSORS[id] || (DRAW_TOOLS.has(id) ? 'crosshair' : 'default');
    canvas.hoverCursor = selecting ? 'move' : canvas.defaultCursor;
    if (DRAW_TOOLS.has(id) || id === 'pen' || canvas.isDrawingMode || id === 'artboard') canvas.discardActiveObject();
    canvas.requestRenderAll();
    ed.refresh('tools', 'control', 'status');
  }

  // ---- 拖曳繪製 ----
  function shapeFor(tool, a, b, e) {
    let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
    if (tool === 'line') {
      if (e.shiftKey) {
        const ang = Math.round(Math.atan2(y2 - y1, x2 - x1) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(x2 - x1, y2 - y1);
        x2 = x1 + len * Math.cos(ang);
        y2 = y1 + len * Math.sin(ang);
      }
      return new fabric.Line([x1, y1, x2, y2], {...style(), fill: undefined, stroke: ed.style.stroke && ed.style.stroke !== 'transparent' ? ed.style.stroke : '#242424', strokeWidth: Math.max(1, ed.style.strokeWidth), customType: 'line'});
    }
    if (tool === 'polygon' || tool === 'star') {
      const r = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
      const pts = tool === 'star' ? starPoints(opts.points, r, opts.inner) : polygonPoints(opts.sides, r);
      const o = new fabric.Polygon(pts, {...style(), left: x1, top: y1, originX: 'center', originY: 'center', customType: tool,
        shapeParams: tool === 'star' ? {points: opts.points, inner: opts.inner} : {sides: opts.sides}});
      if (!e.shiftKey) o.rotate((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 90);
      return o;
    }
    let w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
    if (e.shiftKey) w = h = Math.max(w, h);
    let left, top;
    if (e.altKey) { left = x1 - w; top = y1 - h; w *= 2; h *= 2; }
    else { left = x2 >= x1 ? x1 : x1 - w; top = y2 >= y1 ? y1 : y1 - h; }
    if (tool === 'ellipse') return new fabric.Ellipse({...style(), left, top, rx: w / 2, ry: h / 2, customType: 'ellipse'});
    if (tool === 'text') return new fabric.Rect({left, top, width: w, height: h, fill: 'rgba(18,108,160,.06)', stroke: '#126CA0', strokeDashArray: [4, 3], strokeWidth: 1, strokeUniform: true, guide: true});
    const r = tool === 'roundrect' ? Math.min(opts.radius, w / 2, h / 2) : 0;
    return new fabric.Rect({...style(), left, top, width: w, height: h, rx: r, ry: r, customType: tool, shapeParams: tool === 'roundrect' ? {radius: opts.radius} : undefined});
  }

  function defaultShape(tool, p) {
    const s = 100;
    return shapeFor(tool, tool === 'polygon' || tool === 'star' ? p : {x: p.x - s / 2, y: p.y - s / 2}, tool === 'polygon' || tool === 'star' ? {x: p.x, y: p.y - s / 2} : {x: p.x + s / 2, y: p.y + s / 2}, {shiftKey: true});
  }

  function addText(p, width) {
    const base = {
      left: p.x, top: p.y,
      fontSize: Math.round(Math.max(16, ed.artboard.w / 24)), fill: ed.style.textFill || '#242424', paletteRole: 'text',
      ...ed.textDefaults,
    };
    const o = width
      ? new fabric.Textbox('在此輸入文字', {...base, width, customType: 'areatext', splitByGrapheme: true})
      : new fabric.IText('輸入文字', {...base, customType: 'pointtext'});
    canvas.add(o);
    ed.setTool('select');
    canvas.setActiveObject(o);
    o.enterEditing();
    o.selectAll();
    ed.remember();
  }

  const onDown = opt => {
    const e = opt.e;
    if (e.button === 1 || ed.spaceDown || ed.tool === 'hand') {
      pan = {x: e.clientX, y: e.clientY};
      canvas.setCursor('grabbing');
      canvas.selection = false;
      return;
    }
    const p = canvas.getPointer(e);
    if (OWN_TOOLS.has(ed.tool)) { ed.pathTools.down(opt); return; }
    if (ed.tool === 'select') {
      if (!opt.target) {
        const i = ed.view.artboardAt(p);
        if (i >= 0 && i !== ed.doc.artboard) ed.setArtboard(i, {frame: false});
      }
      return;
    }
    if (ed.tool === 'zoom') {
      zoomBox = {a: p, start: {x: e.clientX, y: e.clientY}, alt: e.altKey, rect: null};
      return;
    }
    if (!DRAW_TOOLS.has(ed.tool)) return;
    const i = ed.view.artboardAt(p);
    if (i >= 0 && i !== ed.doc.artboard) ed.setArtboard(i, {frame: false});
    drag = {tool: ed.tool, a: p, obj: null, start: {x: e.clientX, y: e.clientY}};
  };

  const onMove = opt => {
    const e = opt.e;
    const p = canvas.getPointer(e);
    ed.view.setCursor(p);
    ed.refresh('status');
    if (pan) {
      ed.view.panBy(e.clientX - pan.x, e.clientY - pan.y);
      pan = {x: e.clientX, y: e.clientY};
      return;
    }
    if (OWN_TOOLS.has(ed.tool) && ed.pathTools.move(opt)) return;
    if (zoomBox) {
      if (zoomBox.rect) canvas.remove(zoomBox.rect);
      const r = zoomBox.a;
      zoomBox.rect = new fabric.Rect({left: Math.min(r.x, p.x), top: Math.min(r.y, p.y), width: Math.abs(p.x - r.x), height: Math.abs(p.y - r.y), fill: 'rgba(243,77,147,.08)', stroke: '#F34D93', strokeWidth: 1, strokeUniform: true, selectable: false, evented: false, guide: true, excludeFromExport: true});
      canvas.add(zoomBox.rect);
      return;
    }
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < 3 && !drag.obj) return;
    if (drag.obj) canvas.remove(drag.obj);
    drag.obj = shapeFor(drag.tool, drag.a, p, e);
    drag.obj.set({selectable: false, evented: false});
    canvas.add(drag.obj);
    canvas.requestRenderAll();
  };

  const onUp = opt => {
    const e = opt.e;
    if (pan) {
      pan = null;
      canvas.setCursor(ed.tool === 'hand' || ed.spaceDown ? 'grab' : 'default');
      canvas.selection = ed.tool === 'select';
      return;
    }
    if (OWN_TOOLS.has(ed.tool) && ed.pathTools.up(opt)) return;
    if (zoomBox) {
      const box = zoomBox;
      zoomBox = null;
      if (box.rect) canvas.remove(box.rect);
      const moved = Math.hypot(e.clientX - box.start.x, e.clientY - box.start.y) > 6;
      if (moved && box.rect && !box.alt) {
        ed.view.frame({x: box.rect.left, y: box.rect.top, w: Math.max(1, box.rect.width), h: Math.max(1, box.rect.height)}, 10, 64);
      } else {
        ed.view.zoomBy(box.alt || e.altKey ? 1 / 1.6 : 1.6, {x: e.offsetX, y: e.offsetY});
      }
      return;
    }
    if (!drag) return;
    const d = drag;
    drag = null;
    const p = canvas.getPointer(e);
    let obj = d.obj;
    if (obj) canvas.remove(obj);
    if (d.tool === 'text') {
      const w = obj ? obj.width : 0;
      addText(obj && w > 20 ? {x: obj.left, y: obj.top} : p, obj && w > 20 ? w : 0);
      return;
    }
    obj = obj ? shapeFor(d.tool, d.a, p, e) : defaultShape(d.tool, p);
    canvas.add(obj);
    obj.setCoords();
    canvas.setActiveObject(obj);
    ed.remember();
    ed.refresh('layers', 'props', 'control');
  };

  const onPath = e => {
    const path = e.path;
    path.set({fill: null, strokeUniform: true, strokeLineCap: 'round', strokeLineJoin: 'round', paletteRole: 'none', customType: ed.tool === 'brush' ? 'brush' : 'pencil'});
    ed.remember();
    ed.refresh('layers');
  };

  const onWheel = opt => {
    const e = opt.e;
    e.preventDefault();
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) {
      ed.view.zoomBy(0.999 ** (e.deltaY * (e.deltaMode === 1 ? 30 : 1)), {x: e.offsetX, y: e.offsetY});
    } else if (e.shiftKey) {
      ed.view.panBy(-(e.deltaY || e.deltaX), 0);
    } else {
      ed.view.panBy(-e.deltaX, -e.deltaY);
    }
  };

  canvas.on('mouse:down', onDown);
  canvas.on('mouse:move', onMove);
  canvas.on('mouse:up', onUp);
  canvas.on('mouse:wheel', onWheel);
  canvas.on('path:created', onPath);

  return {
    setTool,
    destroy() {
      canvas.off('mouse:down', onDown);
      canvas.off('mouse:move', onMove);
      canvas.off('mouse:up', onUp);
      canvas.off('mouse:wheel', onWheel);
      canvas.off('path:created', onPath);
    },
  };
}
