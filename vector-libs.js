// 2D 頁的外部函式庫：只在進入 2D 頁或按下匯出時，從 CDN 按需載入（每個只載一次）。

export const LIBS = {
  // npm 上沒有 fabric 5.3.1（jsDelivr 會 404），以 cdnjs 5.3.1 為主、jsDelivr 5.3.0 為後備
  fabric: ['https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js', 'https://cdn.jsdelivr.net/npm/fabric@5.3.0/dist/fabric.min.js'],
  jspdf: ['https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js'],
  svg2pdf: ['https://cdn.jsdelivr.net/npm/svg2pdf.js@2.2.4/dist/svg2pdf.umd.min.js'],
  pptx: ['https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'],
  paper: ['https://cdn.jsdelivr.net/npm/paper@0.12.18/dist/paper-core.min.js'],
  jszip: ['https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'],
};

const scriptPromises = new Map();

export function loadScript(urls) {
  const key = urls.join('|');
  if (!scriptPromises.has(key)) {
    scriptPromises.set(key, (async () => {
      for (const src of urls) {
        try {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = resolve;
            s.onerror = () => { s.remove(); reject(new Error(src)); };
            document.head.appendChild(s);
          });
          return;
        } catch { /* 試下一個來源 */ }
      }
      scriptPromises.delete(key);
      throw new Error('無法載入外部函式庫');
    })());
  }
  return scriptPromises.get(key);
}

export async function ensureFabric() {
  if (!globalThis.fabric) await loadScript(LIBS.fabric);
  return globalThis.fabric;
}
export async function ensureJsPDF() {
  if (!globalThis.jspdf?.jsPDF) await loadScript(LIBS.jspdf);
  return globalThis.jspdf?.jsPDF;
}
export async function ensureSvg2pdf() {
  await ensureJsPDF();
  if (!globalThis.svg2pdf) await loadScript(LIBS.svg2pdf);
  return globalThis.svg2pdf;
}
export async function ensurePptx() {
  if (!(globalThis.PptxGenJS || globalThis.pptxgen)) await loadScript(LIBS.pptx);
  return globalThis.PptxGenJS || globalThis.pptxgen;
}
export async function ensurePaper() {
  if (!globalThis.paper) await loadScript(LIBS.paper);
  return globalThis.paper;
}
export async function ensureJSZip() {
  if (!globalThis.JSZip) await loadScript(LIBS.jszip);
  return globalThis.JSZip;
}

/** 載入 vector.css（只在 2D 頁需要）。 */
export function ensureVectorCSS() {
  if (document.querySelector('link[data-vector-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./vector.css?v=7931bd99c2', import.meta.url).href;
  link.dataset.vectorCss = '';
  document.head.appendChild(link);
}
