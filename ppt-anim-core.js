// PowerPoint 物件動畫（純函式）：把編輯器的動畫時間軸轉成投影片 XML 的 <p:timing>。
// PptxGenJS 不支援動畫，所以匯出 PPTX 後再把這段 XML 寫進每張投影片。
// 效果對應 PowerPoint 內建效果（淡出、飛入、縮放、旋轉、脈衝、搖擺），在 PowerPoint 的「動畫窗格」可以繼續編輯。

import {effectOf} from './vector-core.js?v=7931bd99c2';

const r = n => Math.round(n * 100000) / 100000;

/** 編輯器效果 → PowerPoint 預設效果編號與子類型。 */
export const PPT_PRESETS = {
  fade: {id: 10, cls: 'entr', sub: 0},
  'slide-left': {id: 2, cls: 'entr', sub: 8}, // 飛入：自左
  'slide-right': {id: 2, cls: 'entr', sub: 2}, // 飛入：自右
  'slide-up': {id: 2, cls: 'entr', sub: 4}, // 飛入：自下
  'slide-down': {id: 2, cls: 'entr', sub: 1}, // 飛入：自上
  pop: {id: 53, cls: 'entr', sub: 16}, // 縮放
  spin: {id: 49, cls: 'entr', sub: 0}, // 旋轉進入
  pulse: {id: 26, cls: 'emph', sub: 0}, // 脈衝
  shake: {id: 32, cls: 'emph', sub: 0}, // 搖擺
};

/**
 * entries：[{spid, name, step, start, duration, dx, dy}]
 * ・step 0＝進入投影片自動播放；step ≥ 1＝第幾次點擊
 * ・start：在該步驟內的開始時間（秒）；duration：秒
 * ・dx、dy：滑入距離（佔投影片寬、高的比例）
 * 沒有可轉換的動畫時回傳空字串。
 */
export function pptTimingXML(entries) {
  const list = entries.filter(e => e.spid && PPT_PRESETS[e.name] && effectOf(e.name));
  if (!list.length) return '';
  let id = 2;
  const next = () => ++id;
  const steps = [...new Set(list.map(e => e.step))].sort((a, b) => a - b);
  const groups = steps.map(step => {
    const items = list.filter(e => e.step === step).sort((a, b) => a.start - b.start);
    const auto = step === 0;
    const groupId = next();
    const inner = items.map((e, i) => {
      const nodeType = auto ? (i === 0 ? 'afterEffect' : 'withEffect') : i === 0 ? 'clickEffect' : 'withEffect';
      return effectXML(e, nodeType, next);
    }).join('');
    const cond = auto
      ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>'
      : '<p:cond delay="indefinite"/>';
    return `<p:par><p:cTn id="${groupId}" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par>`;
  }).join('');
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
    + `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${groups}</p:childTnLst></p:cTn>`
    + '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
    + '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
    + '</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>';
}

function effectXML(e, nodeType, next) {
  const p = PPT_PRESETS[e.name];
  const outer = next();
  const dur = Math.max(100, Math.round((e.duration || 0.6) * 1000));
  const delay = Math.max(0, Math.round((e.start || 0) * 1000));
  const tgt = `<p:tgtEl><p:spTgt spid="${e.spid}"/></p:tgtEl>`;
  const bhvr = (attrs, extra = '') => `<p:cBhvr${extra}><p:cTn id="${next()}" dur="${dur}" fill="hold"${attrs}/>${tgt}`;
  const show = `<p:set><p:cBhvr><p:cTn id="${next()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${tgt}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
  const fade = `<p:animEffect transition="in" filter="fade">${bhvr('')}</p:cBhvr></p:animEffect>`;
  const anim = (attr, from, to) => `<p:anim calcmode="lin" valueType="num">${bhvr('', ' additive="base"')}<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;
  let body = '';
  switch (e.name) {
    case 'fade':
      body = show + fade;
      break;
    case 'slide-left':
    case 'slide-right':
    case 'slide-up':
    case 'slide-down': {
      const horizontal = e.name === 'slide-left' || e.name === 'slide-right';
      const sign = e.name === 'slide-left' || e.name === 'slide-down' ? '-' : '+';
      const d = r(horizontal ? e.dx || 0.04 : e.dy || 0.07);
      body = show + fade + (horizontal ? anim('ppt_x', `#ppt_x${sign}${d}`, '#ppt_x') : anim('ppt_y', `#ppt_y${sign}${d}`, '#ppt_y'));
      break;
    }
    case 'pop':
      body = show + fade + anim('ppt_w', '0', '#ppt_w') + anim('ppt_h', '0', '#ppt_h');
      break;
    case 'spin':
      body = show + fade + anim('ppt_w', '#ppt_w*0.3', '#ppt_w') + anim('ppt_h', '#ppt_h*0.3', '#ppt_h')
        + `<p:animRot by="10800000">${bhvr('')}<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>`;
      break;
    case 'pulse':
      body = `<p:animScale><p:cBhvr><p:cTn id="${next()}" dur="${Math.round(dur / 2)}" autoRev="1" fill="hold"/>${tgt}</p:cBhvr><p:by x="112000" y="112000"/></p:animScale>`;
      break;
    case 'shake':
      body = `<p:animRot by="300000"><p:cBhvr><p:cTn id="${next()}" dur="${Math.max(50, Math.round(dur / 6))}" autoRev="1" repeatCount="3000" fill="hold"/>${tgt}<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>`;
      break;
    default:
      return '';
  }
  return `<p:par><p:cTn id="${outer}" presetID="${p.id}" presetClass="${p.cls}" presetSubtype="${p.sub}" fill="hold" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${body}</p:childTnLst></p:cTn></p:par>`;
}

/** 把 <p:timing> 放進投影片 XML（必須在 <p:transition> 之後、</p:sld> 之前）。 */
export function insertTiming(slideXML, timing) {
  if (!timing) return slideXML;
  const clean = slideXML.replace(/<p:timing>[\s\S]*?<\/p:timing>/, '');
  return clean.replace('</p:sld>', `${timing}</p:sld>`);
}
