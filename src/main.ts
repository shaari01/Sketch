import './style.css';
import { Doc } from './doc';
import { App } from './app';
import { UI } from './ui';
import { loadDoc } from './storage';
import { isTouchDevice, makeCanvas, ctx2d } from './util';
import { STUDIO } from './config';

function defaultSize() {
  // the visible screen area at native resolution, so the paper fills the screen
  const dpr = Math.min(3, devicePixelRatio || 1);
  const w = innerWidth, h = innerHeight;
  const cap = isTouchDevice() ? 4096 : 6000;
  let W = Math.round(w * dpr), H = Math.round(h * dpr);
  const k = Math.min(1, cap / Math.max(W, H));
  return { w: Math.round(W * k), h: Math.round(H * k) };
}

/** True when no layer holds anything (checked on a small copy). */
function isBlank(doc: Doc) {
  const c = makeCanvas(64, 64), g = ctx2d(c, { willReadFrequently: true });
  for (const l of doc.layers) {
    if (l.media) return false;
    g.clearRect(0, 0, 64, 64); g.drawImage(l.canvas, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return false;
  }
  return true;
}

async function start() {
  if (STUDIO) document.documentElement.classList.add('studio');
  let doc = await loadDoc();
  // an untouched sheet from an earlier visit takes the size of this screen
  if (doc && isBlank(doc)) { const s = defaultSize(); if (s.w !== doc.w || s.h !== doc.h) doc = null; }
  if (!doc) {
    const s = defaultSize();
    doc = new Doc(s.w, s.h);
    doc.newLayer(0);
  }
  const app = new App(doc);
  app.ui = new UI(app);
  app.ui.refreshLayers();
  app.requestRender();
  (window as any).__app = app;
}
start();
