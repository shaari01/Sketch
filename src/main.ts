import './style.css';
import { Doc } from './doc';
import { App } from './app';
import { UI } from './ui';
import { loadDoc } from './storage';
import { isTouchDevice } from './util';

function defaultSize() {
  // the visible screen area at native resolution, so the paper fills the screen
  const dpr = Math.min(3, devicePixelRatio || 1);
  const w = innerWidth, h = innerHeight;
  const cap = isTouchDevice() ? 4096 : 6000;
  let W = Math.round(w * dpr), H = Math.round(h * dpr);
  const k = Math.min(1, cap / Math.max(W, H));
  return { w: Math.round(W * k), h: Math.round(H * k) };
}

async function start() {
  let doc = await loadDoc();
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
