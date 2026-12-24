// Arabic walkthrough v3: 720x1280, captions = a big word for what happens + (how) in small type, no tool names.
// The frames are framed later inside the user's phone mockup for YouTube Shorts (see reels.py).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const V = __dirname, OUT = path.join(V, 'frames');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
const b64 = (f) => fs.readFileSync(path.join(V, f)).toString('base64');
const ICON = 'data:image/png;base64,' + fs.readFileSync(path.join(V, '../../public/icons/') + 'icon-512.png').toString('base64');
const MASK = 'data:image/png;base64,' + fs.readFileSync(path.join(V, '../../public/icons/') + 'maskable-512.png').toString('base64');
// image, size, fingertip anchor (centroid of the fingertips)
const HANDS = [
  { src: 'hand1.png', w: 378, h: 230, tx: 374, ty: 56 },
  { src: 'hand2.png', w: 384, h: 231, tx: 380, ty: 78 },
  { src: 'hand3.png', w: 392, h: 230, tx: 386, ty: 105 },
  { src: 'hand4.png', w: 392, h: 237, tx: 386, ty: 105 },
].map((h) => ({ ...h, src: 'data:image/png;base64,' + b64(h.src) }));
const HW = 118; // on-screen width of a hand, CSS px

const CSS = `
@font-face { font-family: Plex; font-weight: 400; src: url(data:font/woff2;base64,${b64('ibm-plex-sans-arabic-arabic-400-normal.woff2')}) format('woff2'); }
@font-face { font-family: Plex; font-weight: 700; src: url(data:font/woff2;base64,${b64('ibm-plex-sans-arabic-arabic-700-normal.woff2')}) format('woff2'); }
/* larger icons for the lesson */
:root { --btn: 60px !important; --ico: 48px !important; }
#ui { --cx: 34px !important; --cy: 34px !important; --off: 52px !important; }
.knob2 { width: 56px; height: 56px; margin: 0 0 -28px -28px; }
.knob2.ball::after { width: 32px !important; height: 32px !important; }
.knob2.cube::after { width: 28px !important; height: 28px !important; border-radius: 6px !important; }
#vo { position: fixed; inset: 0; z-index: 99999; pointer-events: none; direction: rtl; font-family: Plex, sans-serif; color: #fff; }
#vo * { box-sizing: border-box; }
#vo-card { position: absolute; inset: 0; opacity: 0; }
.vo-hand { position: absolute; height: auto; filter: drop-shadow(0 10px 14px rgba(0,0,0,.35)); }
#vo-lab { position: absolute; text-align: center; white-space: nowrap; color: #141417;
  text-shadow: 0 0 3px #fff, 0 0 8px #fff, 0 0 14px rgba(255,255,255,.9); }
#vo-lab.light { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.7), 0 0 10px rgba(0,0,0,.55); }
#vo-lab.light .s { color: #e4e5ea; }
#vo-lab .t { font-weight: 700; font-size: 23px; line-height: 1.35; }
#vo-lab .s { font-weight: 700; font-size: 14px; line-height: 1.45; color: #3a3a40; }
#vo-ring { position: absolute; border-radius: 50%; border: 3px solid #f2c14e; box-shadow: 0 0 0 4px rgba(242,193,78,.25), 0 0 24px rgba(242,193,78,.6); opacity: 0; }
.card { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
  background: radial-gradient(120% 80% at 50% 38%, #2b2b31 0%, #151518 55%, #0c0c0e 100%); }
.card h1 { margin: 0; font-size: 46px; font-weight: 700; }
.card h2 { margin: 0; font-size: 28px; font-weight: 700; line-height: 1.4; }
.card p { margin: 6px 0 0; font-size: 16px; color: #bfc0c6; line-height: 1.6; }
.gold { color: #e9c46a; }
.bar { direction: ltr; display: flex; align-items: center; gap: 8px; width: 300px; height: 44px; padding: 0 14px; border-radius: 22px;
  background: #2c2c31; box-shadow: inset 0 1px 0 rgba(255,255,255,.07), 0 8px 20px rgba(0,0,0,.4); font: 500 15px/1 system-ui, sans-serif; color: #e8e8ec; }
.sheet { position: absolute; left: 10px; right: 10px; bottom: 10px; border-radius: 26px; background: #f6f6f8; color: #1b1b1f; padding: 22px 22px 18px; box-shadow: 0 -10px 40px rgba(0,0,0,.35); }
.sheet .row { display: flex; align-items: center; gap: 14px; }
.sheet .row img { width: 58px; height: 58px; border-radius: 16px; }
.sheet .q { font-size: 20px; font-weight: 700; }
.sheet .btns { display: flex; justify-content: flex-start; gap: 10px; margin-top: 22px; }
.sheet .b { padding: 10px 22px; border-radius: 22px; font-size: 16px; font-weight: 700; }
.sheet .ok { background: #1f5fd6; color: #fff; } .sheet .no { color: #1f5fd6; }
.home { position: absolute; inset: 0; background: linear-gradient(160deg, #1d3b4a 0%, #142534 45%, #0d1420 100%); }
.home .g { position: absolute; width: 56px; height: 56px; border-radius: 17px; background: rgba(255,255,255,.10); box-shadow: inset 0 1px 0 rgba(255,255,255,.08); }
.home .me { position: absolute; overflow: hidden; box-shadow: 0 8px 18px rgba(0,0,0,.45); }
.home .me img { width: 100%; height: 100%; display: block; }
`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERR', e.message));
  // the recording is already full screen: the app's own request would resize the headless window
  await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined; Element.prototype.webkitRequestFullscreen = undefined; });
  await page.goto('http://localhost:4173/');
  await page.waitForFunction(() => window.__app);
  await page.addStyleTag({ content: CSS });
  await page.evaluate(({ HANDS, HW }) => {
    const vo = document.createElement('div'); vo.id = 'vo';
    vo.innerHTML = '<div id="vo-card"></div><div id="vo-ring"></div><div id="vo-hands"></div><div id="vo-lab"></div>';
    document.body.append(vo);
    let cardKey = '', labKey = '';
    window.__vo = (s) => {
      const card = document.getElementById('vo-card');
      if (s.card !== cardKey) { cardKey = s.card; card.innerHTML = s.card || ''; }
      card.style.opacity = s.cardOp ?? 0;
      // hands: fingertip anchored at (x, y); flipped hands point left
      const box = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
      const hh = document.getElementById('vo-hands');
      hh.innerHTML = '';
      for (const h of s.hands) {
        const H = HANDS[h.k - 1], sc = HW / H.w, w = H.w * sc, ht = H.h * sc;
        const flip = h.flip ?? (!h.up && h.x < 150);
        const tipX = (flip ? H.w - H.tx : H.tx) * sc, tipY = H.ty * sc;
        const lift = (1 - (h.op ?? 1)) * 46, dx = h.up ? 0 : flip ? lift : -lift;
        const left = h.x - tipX + dx, top = h.y - tipY + (h.up ? lift : lift * 0.4);
        const img = document.createElement('img'); img.className = 'vo-hand'; img.src = H.src;
        Object.assign(img.style, { left: left + 'px', top: top + 'px', width: w + 'px', opacity: h.op ?? 1,
          transformOrigin: `${tipX}px ${tipY}px`, transform: `${h.up ? 'rotate(-90deg) ' : ''}${flip ? 'scaleX(-1) ' : ''}scale(${h.press ? 0.93 : 1})` });
        if (flip) img.style.transformOrigin = `${w - tipX}px ${tipY}px`;
        hh.append(img);
        if (h.up) { box.l = Math.min(box.l, h.x - ht / 2); box.r = Math.max(box.r, h.x + ht / 2); box.t = Math.min(box.t, h.y - 26); box.b = Math.max(box.b, h.y + w); continue; }
        box.l = Math.min(box.l, left); box.t = Math.min(box.t, top); box.r = Math.max(box.r, left + w); box.b = Math.max(box.b, top + ht);
      }
      const lab = document.getElementById('vo-lab');
      const k = s.lab ? s.lab.t + '|' + (s.lab.s || '') : '';
      if (k !== labKey) { labKey = k; lab.innerHTML = s.lab ? `<div class="t">${s.lab.t}</div>${s.lab.s ? `<div class="s">(${s.lab.s})</div>` : ''}` : ''; }
      if (s.lab && s.hands.length) {
        const lw = lab.offsetWidth, lh = lab.offsetHeight;
        lab.className = s.lab.light ? 'light' : '';
        const tip = s.hands[0];
        if (s.lab.at === 'left' || s.lab.at === 'right') {
          const L = s.lab.at === 'left' ? tip.x - 40 - lw : tip.x + 40;
          lab.style.left = Math.max(6, Math.min(354 - lw, L)) + 'px'; lab.style.top = tip.y - 6 - lh / 2 + 'px';
          lab.style.opacity = s.labOp ?? 1;
          return void (r0());
        }
        let cx = s.lab.cx ?? (box.l + box.r) / 2;
        cx = Math.max(8 + lw / 2, Math.min(352 - lw / 2, cx));
        let top = s.lab.y ?? (s.lab.below || box.t - lh - 8 < 6 ? box.b + 8 : box.t - lh - 8);
        if (s.lab.y == null && top + lh > 634) top = box.t - lh - 8;
        lab.style.left = cx - lw / 2 + 'px'; lab.style.top = top + 'px';
        lab.style.opacity = s.labOp ?? 1;
      } else lab.style.opacity = 0;
      r0();
      function r0() {
      const r = document.getElementById('vo-ring');
      if (s.ring) Object.assign(r.style, { left: s.ring.x - s.ring.r + 'px', top: s.ring.y - s.ring.r + 'px', width: 2 * s.ring.r + 'px', height: 2 * s.ring.r + 'px', opacity: s.ring.op ?? 1 });
      else r.style.opacity = 0;
      }
    };
  }, { HANDS, HW });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { window.__app.resize?.(); window.__app.ui.refreshPads(); window.__app.requestRender(); });
  const cdp = await ctx.newCDPSession(page);

  // ---------------------------------------------------------------- frame machinery
  let n = 0;
  const st = { card: '', cardOp: 0, hands: [], lab: null, labOp: 1, ring: null };
  const nextFile = () => path.join(OUT, String(n++).padStart(5, '0') + '.jpg');
  let last = null;
  async function snap() {
    await page.evaluate((s) => window.__vo(s), st);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, clip: { x: 0, y: 0, width: 360, height: 640, scale: 2 } });
    last = nextFile(); fs.writeFileSync(last, Buffer.from(data, 'base64'));
  }
  const hold = (k) => { for (let i = 0; i < k; i++) fs.linkSync(last, nextFile()); };
  const F = async (k = 1) => { await snap(); hold(k - 1); };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  async function tween(frames, fn) { for (let i = 1; i <= frames; i++) { fn(ease(i / frames)); await snap(); } }
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i, force: 0.6, radiusX: 4, radiusY: 4 })) });
  const rect = (sel, i = 0) => page.evaluate(([s, i]) => { const r = document.querySelectorAll(s)[i].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, [sel, i]);
  const app = (fn, arg) => page.evaluate(fn, arg);
  const path_ = (f, N) => Array.from({ length: N + 1 }, (_, i) => f(i / N));

  // hand in, with its label
  async function handIn(hands, lab) {
    st.hands = hands.map((h) => ({ up: true, ...h, op: 0 })); st.lab = lab; st.labOp = 0;
    await tween(9, (e) => { st.hands.forEach((h) => (h.op = e)); st.labOp = e; });
  }
  async function handOut() {
    if (!st.hands.length) return;
    await tween(6, (e) => { st.hands.forEach((h) => (h.op = 1 - e)); st.labOp = 1 - e; });
    st.hands = []; st.lab = null;
  }
  const setHand = (x, y) => { st.hands[0].x = x; st.hands[0].y = y; };
  // fingertip where the hand rests on an icon: on its near edge so the icon stays visible
  const onIcon = (r, side = r.x > 180 ? 'r' : 'l') => side === 'r' ? [r.x - r.w * 0.22, r.y + r.h * 0.12] : [r.x + r.w * 0.22, r.y + r.h * 0.12];
  async function tapIcon(r, lab, k = 1, holdBefore = 14, holdAfter = 16, tx = r.x, ty = r.y) {
    const x = tx, y = ty + Math.min(r.h, 60) * 0.1;
    if (!lab.at && r.x > 290) lab = { ...lab, at: 'left' };
    await handIn([{ k, x, y }], lab);
    await F(holdBefore);
    st.hands[0].press = true; await F(3);
    await touch('touchStart', [[tx, ty]]); await touch('touchEnd', []);
    st.hands[0].press = false; await F(holdAfter);
  }
  async function stroke(pts, every = 2) {
    await touch('touchStart', [pts[0]]);
    for (let i = 1; i < pts.length; i++) {
      await touch('touchMove', [pts[i]]);
      if (i % every === 0) { setHand(...pts[i]); await snap(); }
    }
    await touch('touchEnd', []);
    await page.waitForTimeout(60); setHand(...pts[pts.length - 1]); await F(2);
  }
  async function glide(to, frames = 8) {
    const h = st.hands[0], fx = h.x, fy = h.y;
    await tween(frames, (e) => setHand(fx + (to[0] - fx) * e, fy + (to[1] - fy) * e));
  }
  async function multiTap(k, c, lab) {
    const spread = [[-11, 11], [-20, 0, 20], [-30, -10, 10, 30]][k - 2];
    const pts = spread.map((d) => [c[0] + d, c[1]]);
    await handIn([{ k, x: c[0], y: c[1] }], lab);
    await F(16);
    st.hands[0].press = true; await F(3);
    await touch('touchStart', pts); await touch('touchEnd', []);
    st.hands[0].press = false; await F(26);
  }


  // ---------------------------------------------------------------- 1 · intro
  st.card = `<div class="card"><img src="${ICON}" style="width:170px;height:auto;filter:drop-shadow(0 18px 30px rgba(0,0,0,.55))">
    <h1 style="margin-top:18px">سكتش</h1><p>مرسمك في جيبك… ارسم بأصابعك</p></div>`;
  st.cardOp = 1;
  await F(62);

  // ---------------------------------------------------------------- 2 · open the link
  st.card = `<div class="card" style="justify-content:flex-start;padding-top:120px">
    <div class="bar"><svg width="14" height="16" viewBox="0 0 14 16"><rect x="1" y="7" width="12" height="9" rx="2" fill="#9be29f"/><path d="M4 7V5a3 3 0 0 1 6 0v2" stroke="#9be29f" stroke-width="2" fill="none"/></svg>shaari01.github.io/Sketch</div>
    <h2 style="margin-top:150px">افتح الرابط</h2><p>يعمل فورًا في المتصفح<br>دون تحميل أو تثبيت</p></div>`;
  await F(8);
  await handIn([{ k: 1, x: 200, y: 150, flip: false, up: true }], null);
  st.hands[0].press = true; await F(4); st.hands[0].press = false;
  await F(42);
  await handOut();

  // ---------------------------------------------------------------- 3 · install from inside the page
  await app(() => document.getElementById('install').classList.add('show'));
  await tween(12, (e) => { st.cardOp = 1 - e; });
  st.card = '';
  const ins = await rect('#install');
  st.ring = { x: ins.x, y: ins.y, r: ins.w / 2 + 4 };
  await handIn([{ k: 1, x: ins.x, y: ins.y + 4 }], { t: 'تثبيت', s: 'النقر على الأيقونة', at: 'right' });
  await F(40);
  st.hands[0].press = true; await F(4); st.hands[0].press = false; st.ring = null; await F(6);
  const sheet = (op) => `<div class="sheet" style="transform:translateY(${(1 - op) * 260}px)"><div class="row"><img src="${MASK}"><div><div class="q">تثبيت التطبيق؟</div><div style="font-size:14px;color:#55555c">سكتش</div></div></div>
    <div class="btns"><div class="b ok">تثبيت</div><div class="b no">إلغاء</div></div></div>`;
  st.cardOp = 1;
  await handOut();
  for (let i = 1; i <= 9; i++) { st.card = sheet(ease(i / 9)); await snap(); }
  await F(10);
  const okX = 360 - 10 - 22 - 44, okY = 640 - 10 - 18 - 22;
  await handIn([{ k: 1, x: okX, y: okY + 4 }], { t: 'وافق', s: 'النقر على تثبيت', y: 640 - 10 - 150 - 64 });
  await F(26);
  st.hands[0].press = true; await F(4); st.hands[0].press = false; await F(8);
  await handOut();

  // ---------------------------------------------------------------- 4 · open from the home-screen icon
  const cells = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) cells.push([34 + c * 80, 150 + r * 92]);
  const meCell = cells[9];
  const home = (sc, fill = 0) => {
    const [x, y] = meCell, s = 56 + fill * 700;
    return `<div class="home">${cells.map(([cx, cy], i) => (i === 9 ? '' : `<div class="g" style="left:${cx}px;top:${cy}px;opacity:${0.5 + (i % 3) * 0.15}"></div>`)).join('')}
      <div class="me" style="left:${x + 28 - s / 2}px;top:${y + 28 - s / 2}px;width:${s}px;height:${s}px;border-radius:${17 + fill * 10}px;transform:scale(${sc});opacity:${1 - fill * fill}"><img src="${MASK}"></div></div>`;
  };
  for (let i = 1; i <= 12; i++) { const t = i / 12; st.card = home(t < 0.7 ? (t / 0.7) * 1.15 : 1.15 - ((t - 0.7) / 0.3) * 0.15); await snap(); }
  await F(10);
  await handIn([{ k: 1, x: meCell[0] + 28, y: meCell[1] + 32 }], { t: 'افتح', s: 'النقر على الأيقونة', light: true });
  await F(36);
  st.hands[0].press = true; await F(4); st.hands[0].press = false;
  await handOut();
  for (let i = 1; i <= 14; i++) { st.card = home(1, ease(i / 14)); await snap(); }
  await app(() => document.getElementById('install').classList.remove('show'));
  await tween(8, (e) => { st.cardOp = 1 - e; });
  st.card = '';
  await F(10);

  // ---------------------------------------------------------------- 5 · the tools, one by one
  const T = async (i) => rect('.tools button', i);
  const lb = await T(0), pencil = await T(1), blend = await T(2), eras = await T(3);
  const drop = await rect('#drop');
  await handIn([{ k: 1, x: pencil.x, y: pencil.y + 4 }], { t: 'ارسم', s: 'النقر على الأداة', at: 'left' });
  await F(40);
  // draw with the hand
  await app(() => { const a = window.__app; a.set.size = 20; a.ui.refreshPads(); });
  st.lab = { t: 'ارسم', s: 'بإصبع واحد' };
  const hill1 = path_((u) => [16 + 270 * u, 420 - 58 * Math.sin(Math.PI * u) + 14 * Math.sin(3 * Math.PI * u)], 46);
  await glide(hill1[0], 10);
  await stroke(hill1);
  const hill2 = path_((u) => [16 + 270 * u, 470 - 22 * Math.sin(Math.PI * (1.3 * u + 0.25))], 40);
  await glide(hill2[0], 6);
  await stroke(hill2);
  const gull = (x, y, w) => path_((u) => [x - w / 2 + w * u, y - w * 0.3 * Math.sin(Math.PI * ((2 * u) % 1 || (u > 0 ? 1 : 0)))], 26);
  const stab0 = await app(() => { const a = window.__app, s = a.stabilize; a.stabilize = 0; return s; });
  const g1 = gull(92, 214, 48), g2 = gull(150, 184, 34);
  await glide(g1[0], 6); await stroke(g1, 1);
  await glide(g2[0], 5); await stroke(g2, 1);
  await app((s) => { window.__app.stabilize = s; }, stab0);
  await F(10);
  await handOut();

  // colour
  await tapIcon(drop, { t: 'اللون', s: 'النقر على القطرة' }, 1, 22, 10);
  await handOut();
  const wh = await rect('#colors canvas.wheel');
  const R = wh.w / 2, hr = R * 0.9, ang = (30 * Math.PI) / 180;
  const hx = wh.x + Math.sin(ang) * hr, hy = wh.y - Math.cos(ang) * hr;
  await handIn([{ k: 1, x: hx, y: hy }], { t: 'اختر لونك', s: 'النقر على الدائرة', light: true });
  await F(14); st.hands[0].press = true; await F(2);
  await touch('touchStart', [[hx, hy]]); await touch('touchEnd', []);
  st.hands[0].press = false; await F(14);
  const half = R * 0.8 * Math.SQRT1_2 * 0.96;
  const sx = wh.x - half + 0.92 * 2 * half, sy = wh.y - half + 0.04 * 2 * half;
  st.lab = { t: 'الدرجة', s: 'فاتح أو غامق', light: true };
  await glide([sx, sy], 10);
  st.hands[0].press = true; await F(2);
  await touch('touchStart', [[sx, sy]]); await touch('touchEnd', []);
  st.hands[0].press = false; await F(22);
  await handOut();
  await touch('touchStart', [[drop.x, drop.y]]); await touch('touchEnd', []); await F(6);

  // brush library
  await tapIcon(pencil, { t: 'الفُرش', s: 'نقرة ثانية على الأداة' }, 1, 20, 12);
  await handOut();
  await page.waitForTimeout(500);
  const grp = await rect('#brushes .groups button', 2);
  await tapIcon(grp, { t: '١٢٠ فرشاة', s: 'اختر المجموعة', at: 'right', light: true }, 1, 16, 14);
  await handOut();
  const pick = await rect('#brushes .blist canvas', 1);
  await tapIcon(pick, { t: 'اختر', s: 'النقر على الفرشاة', light: true }, 1, 12, 12, pick.x, pick.y);
  await handOut();
  await touch('touchStart', [[pencil.x, pencil.y]]); await touch('touchEnd', []); await F(4);
  await app(() => { const a = window.__app; a.set.size = 120; a.set.opacity = 0.85; a.ui.refreshPads(); });
  const sun = path_((u) => { const a = u * Math.PI * 2 * 3.4, r = 4 + 40 * u; return [215 + Math.cos(a) * r, 292 + Math.sin(a) * r]; }, 96);
  await handIn([{ k: 1, x: sun[0][0], y: sun[0][1] }], null);
  await stroke(sun, 3);
  await F(8);
  await handOut();

  // blender
  await tapIcon(blend, { t: 'ادمج', s: 'النقر على الأداة' }, 1, 22, 8);
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI * 0.9 + k * 0.42;
    const p = path_((u) => [215 + Math.cos(a) * (34 + 34 * u), 292 + Math.sin(a) * (34 + 34 * u)], 10);
    if (k === 0) { st.lab = { t: 'ادمج', s: 'اسحب فوق الألوان' }; await glide(p[0], 8); } else await glide(p[0], 3);
    await stroke(p, 2);
  }
  await F(8);
  await handOut();

  // eraser
  await tapIcon(eras, { t: 'امسح', s: 'النقر على الأداة' }, 1, 22, 8);
  const er = path_((u) => [128 + 44 * u, 179 + 11 * Math.sin(u * Math.PI * 7)], 30);
  st.lab = { t: 'امسح', s: 'اسحب فوق الرسم' };
  await glide(er[0], 10);
  await stroke(er, 2);
  await F(10);
  await handOut();
  await touch('touchStart', [[pencil.x, pencil.y]]); await touch('touchEnd', []); await F(4);

  // size & opacity, the hand drags the knob itself
  async function dragKnob(sel, dx, dy, lab, back = false) {
    let r = await rect(sel);
    await handIn([{ k: 1, x: r.x, y: r.y + 3 }], { at: 'right', ...lab });
    await F(16);
    st.hands[0].press = true;
    await touch('touchStart', [[r.x, r.y]]);
    const steps = 26, pts = path_((u) => [r.x + dx * Math.sin((u * Math.PI) / 2), r.y + dy * Math.sin((u * Math.PI) / 2)], steps);
    const seq = back ? [...pts.slice(1), ...pts.slice(0, -1).reverse().filter((_, i) => i % 2 === 0)] : pts.slice(1);
    for (const p of seq) {
      await touch('touchMove', [p]);
      const k = await rect(sel); setHand(k.x, k.y + 3); await snap();
    }
    await F(12);
    await touch('touchEnd', []); st.hands[0].press = false; await F(8);
    await handOut();
  }
  await dragKnob('.knob2.ball', 0, -34, { t: 'الحجم', s: 'اسحب الكرة لأعلى', at: 'top', cx: 150, y: 330 });
  await dragKnob('.knob2.cube', 120, 0, { t: 'الشفافية', s: 'اسحب المربع لليمين' }, true);
  await app(() => { const a = window.__app; a.set.size = 20; a.set.opacity = 1; a.ui.refreshPads(); });

  // ---------------------------------------------------------------- 6 · gestures
  await multiTap(2, [190, 330], { t: 'تراجع', s: 'النقر بإصبعين' });
  await handOut();
  await multiTap(3, [190, 330], { t: 'تقدّم', s: 'النقر بثلاثة أصابع' });
  await handOut();

  // pinch: two index fingers
  {
    const c = [180, 300];
    const at = (d, a) => [[c[0] - Math.cos(a) * d, c[1] - Math.sin(a) * d], [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]];
    let p = at(40, 0);
    await handIn([{ k: 1, x: p[0][0], y: p[0][1], flip: false, up: false }, { k: 1, x: p[1][0], y: p[1][1], flip: true, up: false }], { t: 'تكبير وتدوير', s: 'بإصبعين' });
    await F(12);
    await touch('touchStart', p);
    for (let i = 1; i <= 30; i++) {
      const e = ease(i / 30); p = at(40 + 45 * e, 0.22 * e);
      await touch('touchMove', p);
      st.hands[0].x = p[0][0]; st.hands[0].y = p[0][1]; st.hands[1].x = p[1][0]; st.hands[1].y = p[1][1];
      await snap();
    }
    await touch('touchEnd', []); await F(20);
    await handOut();
  }
  // quick pinch → fit
  await app(() => { const a = window.__app; a.__fit = a.fitView; window.__fitReq = false; a.fitView = () => { window.__fitReq = true; }; });
  {
    const pts = [[[120, 300], [240, 300]], [[135, 300], [225, 300]], [[150, 300], [210, 300]], [[160, 300], [200, 300]]];
    await handIn([{ k: 1, x: 120, y: 300, flip: false, up: false }, { k: 1, x: 240, y: 300, flip: true, up: false }], { t: 'ملء الشاشة', s: 'ضمّ سريع بإصبعين' });
    await F(16);
    await touch('touchStart', pts[0]);
    for (const q of pts.slice(1)) await touch('touchMove', q);
    await touch('touchEnd', []);
    await tween(4, (e) => { st.hands[0].x = 120 + 40 * e; st.hands[1].x = 240 - 40 * e; });
    if (!(await app(() => window.__fitReq))) console.log('quick pinch not detected');
    const [from, to] = await app(() => {
      const v = window.__app.view, f = { x: v.x, y: v.y, s: v.s, r: v.r };
      window.__app.__fit(false); const t = { x: v.x, y: v.y, s: v.s, r: v.r };
      Object.assign(v, f); window.__app.requestRender(); return [f, t];
    });
    await app(() => { const a = window.__app; a.fitView = a.__fit; });
    for (let i = 1; i <= 14; i++) {
      const e = 1 - Math.pow(1 - i / 14, 3);
      await app(([f, t, e]) => { const v = window.__app.view; v.x = f.x + (t.x - f.x) * e; v.y = f.y + (t.y - f.y) * e; v.s = f.s + (t.s - f.s) * e; v.r = f.r + (t.r - f.r) * e; window.__app.requestRender(); }, [from, to, e]);
      await snap();
    }
    await F(20);
    await handOut();
  }

  // ---------------------------------------------------------------- 7 · layers
  await tapIcon(lb, { t: 'الطبقات', s: 'النقر على الأيقونة' }, 1, 22, 12);
  await handOut();
  const plus = await rect('#layers .head button');
  await tapIcon(plus, { t: 'طبقة جديدة', s: 'النقر على +', light: true, at: 'left' }, 1, 14, 22);
  await handOut();
  // the background's menu (as after two taps on its row), then the grid
  const bgMenu = () => app(() => { const u = window.__app.ui; window.__app.commitFloat?.(); window.__app.doc.active = -1; u.menuFor = 'bg'; u.refreshLayers(); });
  await bgMenu(); await F(6);
  const gridB = await rect('#layers .lmenu button', 2);
  await tapIcon(gridB, { t: 'شبكة مساعدة', s: 'النقر على الشبكة', cx: gridB.x, y: gridB.y + 112 }, 1, 14, 14);
  await handOut();
  await touch('touchStart', [[lb.x, lb.y]]); await touch('touchEnd', []); await F(36);

  // ---------------------------------------------------------------- 8 · four fingers: save
  await multiTap(4, [200, 330], { t: 'حفظ', s: 'النقر بأربعة أصابع' });
  await handOut();
  const labels = [
    { t: 'PNG', s: 'نقرة · وبضغطة مطوّلة JPG' },
    { t: 'PSD', s: 'بكل الطبقات' },
    { t: 'PDF', s: 'للطباعة' },
  ];
  for (let i = 0; i < 3; i++) {
    const r = await rect('#export button', i);
    st.ring = { x: r.x, y: r.y, r: r.w / 2 + 6 };
    await handIn([{ k: 1, x: r.x, y: r.y + r.h * 0.4, flip: false, up: true }], { ...labels[i], y: r.y - r.h / 2 - 78 });
    await F(32);
    await handOut();
  }
  st.ring = null;
  await app(() => window.__app.ui.closePanels());
  await F(6);

  // the broom: a new page, as at first opening
  await touch('touchStart', [[lb.x, lb.y]]); await touch('touchEnd', []); await F(4);
  await bgMenu(); await F(6);
  const broomB = await rect('#layers .lmenu button', 0);
  await tapIcon(broomB, { t: 'لوحة جديدة', s: 'النقر على المكنسة', cx: broomB.x + 40, y: broomB.y + 112 }, 1, 14, 16);
  await handOut();
  await touch('touchStart', [[lb.x, lb.y]]); await touch('touchEnd', []); await F(24);

  // ---------------------------------------------------------------- 9 · autosave + outro
  st.card = `<div class="card" style="background:rgba(12,12,14,.88)"><h2>يُحفظ عملك تلقائيًا</h2><p>تعود فتجد لوحتك كما تركتها<br>ويعمل حتى دون إنترنت</p></div>`;
  await tween(12, (e) => { st.cardOp = e; });
  await F(54);
  st.card = `<div class="card"><img src="${ICON}" style="width:150px;height:auto;filter:drop-shadow(0 18px 30px rgba(0,0,0,.55))">
    <h1 style="margin-top:16px">سكتش</h1><p class="gold" style="font-size:17px">ارسم… في أي مكان</p>
    <div class="bar" style="margin-top:34px;width:auto;justify-content:center">shaari01.github.io/Sketch</div></div>`;
  await F(84);
  console.log('frames', n);
  await browser.close();
})();
