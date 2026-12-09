// Stroke engine: stabiliser → centripetal Catmull-Rom → spaced dabs → stroke buffer.
import { Brush, getTip, getGrain } from './brushes';
import { Doc, Layer, History, pixelCmd } from './doc';
import { RGB, rgbStr, clamp, lerp, makeCanvas, ctx2d, Rect, emptyRect, rectUnionPt, clipRect, rectUnion, rgbToHsv, hsvToRgb, rng } from './util';

export type Tool = 'brush' | 'eraser' | 'smudge';

export interface InPt { x: number; y: number; p: number; tilt: number; az: number; t: number }
interface Pt { x: number; y: number; p: number; tilt: number; az: number }

// ---------------------------------------------------------------- stabiliser
/**
 * Three stages, all driven by one 0..1 level:
 *  1. lazy-brush rope: the brush only follows once the pointer pulls the rope taut;
 *  2. time-based exponential smoothing (independent of the device's event rate);
 *  3. short moving average of the results.
 */
export class Stabilizer {
  private b: InPt | null = null;
  private s: Pt | null = null;
  private lastT = 0;
  private win: Pt[] = [];
  private last: Pt | null = null;
  constructor(private level: number, private ropeScale: number, private out: (p: Pt) => void) {}

  push(q: InPt) {
    const L = this.level;
    if (!this.b) {
      this.b = { ...q }; this.s = { ...q }; this.lastT = q.t;
      this.emit(this.s);
      return;
    }
    const b = this.b, s = this.s!;
    const R = Math.pow(L, 1.6) * 34 * this.ropeScale;
    const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy);
    if (d > R) { const k = (d - R) / d; b.x += dx * k; b.y += dy * k; }
    b.p = q.p; b.tilt = q.tilt; b.az = q.az;
    const dt = clamp(q.t - this.lastT, 1, 40); this.lastT = q.t;
    const tau = L * L * 55;
    const a = tau > 0 ? 1 - Math.exp(-dt / tau) : 1;
    s.x += (b.x - s.x) * a; s.y += (b.y - s.y) * a;
    s.p += (b.p - s.p) * Math.max(a, 0.35);
    s.tilt += (b.tilt - s.tilt) * 0.3; s.az = b.az;
    this.emit({ ...s });
  }
  private emit(p: Pt) {
    const n = 1 + Math.round(this.level * 5);
    this.win.push(p); if (this.win.length > n) this.win.shift();
    const m = { x: 0, y: 0, p: 0, tilt: 0, az: p.az };
    for (const w of this.win) { m.x += w.x; m.y += w.y; m.p += w.p; m.tilt += w.tilt; }
    const k = this.win.length; m.x /= k; m.y /= k; m.p /= k; m.tilt /= k;
    if (this.last && Math.hypot(m.x - this.last.x, m.y - this.last.y) < 0.25) return;
    this.last = m; this.out(m);
  }
  /** Ease the smoothed point onto the rope's end so the line finishes cleanly. */
  finish() {
    if (!this.b || !this.s) return;
    for (let i = 0; i < 10; i++) {
      this.s.x += (this.b.x - this.s.x) * 0.45; this.s.y += (this.b.y - this.s.y) * 0.45;
      this.emit({ ...this.s });
    }
    const n = this.win.length;
    for (let i = 0; i < n; i++) this.emit({ ...this.s });
  }
}

// ---------------------------------------------------------------- spline sampling
function cr(p0: Pt, p1: Pt, p2: Pt, p3: Pt, out: (p: Pt) => void) {
  // centripetal Catmull-Rom (alpha 0.5), Barry–Goldman evaluation
  const d = (a: Pt, b: Pt) => Math.max(1e-4, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const n = Math.max(1, Math.ceil(len / 1.2));
  for (let i = 1; i <= n; i++) {
    const u = i / n, t = t1 + (t2 - t1) * u;
    const ax = ((t1 - t) * p0.x + (t - t0) * p1.x) / (t1 - t0), ay = ((t1 - t) * p0.y + (t - t0) * p1.y) / (t1 - t0);
    const bx = ((t2 - t) * p1.x + (t - t1) * p2.x) / (t2 - t1), by = ((t2 - t) * p1.y + (t - t1) * p2.y) / (t2 - t1);
    const cx = ((t3 - t) * p2.x + (t - t2) * p3.x) / (t3 - t2), cy = ((t3 - t) * p2.y + (t - t2) * p3.y) / (t3 - t2);
    const dx = ((t2 - t) * ax + (t - t0) * bx) / (t2 - t0), dy = ((t2 - t) * ay + (t - t0) * by) / (t2 - t0);
    const ex = ((t3 - t) * bx + (t - t1) * cx) / (t3 - t1), ey = ((t3 - t) * by + (t - t1) * cy) / (t3 - t1);
    out({
      x: ((t2 - t) * dx + (t - t1) * ex) / (t2 - t1),
      y: ((t2 - t) * dy + (t - t1) * ey) / (t2 - t1),
      p: lerp(p1.p, p2.p, u), tilt: lerp(p1.tilt, p2.tilt, u), az: p2.az,
    });
  }
}

// ---------------------------------------------------------------- dab painter (shared with previews)
const scratch = makeCanvas(64, 64);
const sctx = ctx2d(scratch);
const sampler = makeCanvas(4, 4);
const samctx = ctx2d(sampler, { willReadFrequently: true });
const tintCache = new Map<string, HTMLCanvasElement>();

function tinted(tip: HTMLCanvasElement, tipKey: string, color: string) {
  const k = tipKey + color;
  let c = tintCache.get(k);
  if (!c) {
    if (tintCache.size > 160) tintCache.clear();
    c = makeCanvas(tip.width, tip.height);
    const g = ctx2d(c);
    g.drawImage(tip, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    tintCache.set(k, c);
  }
  return c;
}

export interface DabOpts { brush: Brush; color: RGB; size: number; flow: number }

export class Painter {
  dirty: Rect = emptyRect();
  private rand = rng(12345);
  private palette: string[] = [];
  private mixColor: RGB;
  private dabCount = 0;
  constructor(public o: DabOpts, public target: CanvasRenderingContext2D, private sampleFrom: HTMLCanvasElement | null) {
    this.mixColor = { ...o.color };
    const b = o.brush;
    if (b.hueJitter || b.lightJitter) {
      const hsv = rgbToHsv(o.color);
      for (let i = 0; i < 8; i++) {
        const h = hsv.h + (this.rand() - 0.5) * 2 * b.hueJitter;
        const v = clamp(hsv.v + (this.rand() - 0.5) * 2 * b.lightJitter * (hsv.v < 0.15 ? 0 : 1) + (hsv.v < 0.15 ? this.rand() * b.lightJitter : 0));
        this.palette.push(rgbStr(hsvToRgb(h, hsv.s, v)));
      }
    }
  }

  /** Paint one dab group at doc position. p = pressure 0..1, tilt 0..1, dir radians. */
  dab(x: number, y: number, size: number, alpha: number, dir: number, az: number) {
    const b = this.o.brush;
    for (let k = 0; k < b.count; k++) {
      let s = size * (1 - b.sizeJitter * this.rand());
      if (s < 0.3) continue;
      let px = x, py = y;
      if (b.scatter) {
        const a = this.rand() * Math.PI * 2, r = this.rand() * b.scatter * size;
        px += Math.cos(a) * r; py += Math.sin(a) * r;
      }
      let ang = (b.angle * Math.PI) / 180;
      if (b.angleMode === 'dir') ang += dir;
      else if (b.angleMode === 'rand') ang = this.rand() * Math.PI * 2;
      else if (b.angleMode === 'azimuth') ang += az;
      if (b.angleJitter) ang += ((this.rand() - 0.5) * 2 * b.angleJitter * Math.PI) / 180;
      const a = alpha * (1 - b.opacityJitter * this.rand());
      this.stamp(px, py, s, a, ang, b.roundness);
    }
  }

  private stamp(x: number, y: number, size: number, alpha: number, ang: number, round: number) {
    const b = this.o.brush, g = this.target;
    const tip = getTip(b.tip, size);
    let color: string;
    if (this.palette.length) color = this.palette[Math.floor(this.rand() * this.palette.length)];
    else if (b.wet > 0 && this.sampleFrom) color = rgbStr(this.wetColor(x, y, size));
    else color = rgbStr(this.o.color);
    const res = tip.width, sx = size / res, sy = (size * round) / res;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    if (!b.grain && b.wet === 0) {
      g.globalAlpha = clamp(alpha);
      g.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, x, y);
      g.drawImage(tinted(tip, b.tip.seed + ':' + res, color), -res / 2, -res / 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      const S = Math.ceil(size * 1.45) + 4;
      if (scratch.width < S || scratch.height < S) { scratch.width = scratch.height = Math.min(2100, Math.max(S, scratch.width * 2)); }
      const ox = Math.floor(x - S / 2), oy = Math.floor(y - S / 2);
      sctx.globalCompositeOperation = 'source-over';
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, S, S);
      sctx.globalAlpha = 1;
      sctx.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, x - ox, y - oy);
      sctx.drawImage(tip, -res / 2, -res / 2);
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = color; sctx.fillRect(0, 0, S, S);
      if (b.grain) {
        const level = b.grain.depth * (1 - this.lastP * b.grain.pressure * 0.7);
        const pat = sctx.createPattern(getGrain(b.grain.tex, level), 'repeat')!;
        pat.setTransform(new DOMMatrix().translateSelf(-ox, -oy).scaleSelf(b.grain.scale));
        sctx.globalCompositeOperation = 'destination-in';
        sctx.fillStyle = pat; sctx.fillRect(0, 0, S, S);
      }
      g.globalAlpha = clamp(alpha);
      g.drawImage(scratch, 0, 0, S, S, ox, oy, S, S);
    }
    rectUnionPt(this.dirty, x, y, size * 0.75 + 2);
  }
  lastP = 1;

  private wetColor(x: number, y: number, size: number): RGB {
    const b = this.o.brush;
    if (this.dabCount++ % 3 === 0) {
      const r = Math.max(1, size * 0.35);
      samctx.clearRect(0, 0, 4, 4);
      samctx.drawImage(this.sampleFrom!, x - r, y - r, r * 2, r * 2, 0, 0, 4, 4);
      const d = samctx.getImageData(0, 0, 4, 4).data;
      let R = 0, G = 0, B = 0, A = 0;
      for (let i = 0; i < 64; i += 4) { const a = d[i + 3]; R += d[i] * a; G += d[i + 1] * a; B += d[i + 2] * a; A += a; }
      const m = this.mixColor;
      if (A > 0) {
        const cov = A / (16 * 255), k = b.wet * cov * 0.55;
        m.r = lerp(m.r, R / A, k); m.g = lerp(m.g, G / A, k); m.b = lerp(m.b, B / A, k);
      }
      // the brush slowly reloads its own paint
      const re = 0.06 * (1 - b.wet);
      m.r = lerp(m.r, this.o.color.r, re); m.g = lerp(m.g, this.o.color.g, re); m.b = lerp(m.b, this.o.color.b, re);
    }
    const m = this.mixColor;
    return { r: Math.round(m.r), g: Math.round(m.g), b: Math.round(m.b) };
  }
}

// ---------------------------------------------------------------- dab walker
/** Turns a polyline of samples into evenly spaced dabs with pressure, taper and speed. */
export class DabWalker {
  dist = 0;
  private toNext = 0;
  private prev: Pt | null = null;
  private dir = 0;
  private held: (Pt & { d: number })[] = [];
  constructor(
    private painter: Painter,
    private brush: Brush,
    private baseSize: number,
    private flow: number,
    private isPen: boolean,
    private sizeFloor: number,
  ) {}

  private holdLen() {
    if (this.isPen || this.brush.taperEnd <= 0) return 0;
    return Math.min(160, this.brush.taperEnd * this.baseSize * 2.2);
  }

  feed(p: Pt) {
    const H = this.holdLen();
    if (!this.prev && !this.held.length) { this.walkPoint(p, 1); this.prev = p; return; }
    if (H <= 0) { this.walkTo(p, 1); return; }
    const last = this.held.length ? this.held[this.held.length - 1] : { ...this.prev!, d: this.dist };
    const d = last.d + Math.hypot(p.x - last.x, p.y - last.y);
    this.held.push({ ...p, d });
    while (this.held.length && d - this.held[0].d > H) this.walkTo(this.held.shift()!, 1);
  }
  finish() {
    const H = this.holdLen();
    if (!this.held.length) return;
    const end = this.held[this.held.length - 1].d;
    for (const h of this.held) this.walkTo(h, clamp((end - h.d) / H) );
    this.held = [];
  }

  private sizeAt(p: Pt, taper: number) {
    const b = this.brush;
    const pc = Math.pow(clamp(p.p), 1.25);
    let s = this.baseSize * lerp(1, lerp(b.minSize, 1, pc), b.pSize);
    s *= 1 + p.tilt * b.tiltSize;
    if (!this.isPen && b.taperStart > 0) {
      const L = Math.min(160, b.taperStart * this.baseSize * 2.2);
      s *= lerp(0.12, 1, Math.sqrt(clamp(this.dist / L)));
    }
    s *= lerp(0.06, 1, Math.sqrt(taper));
    return Math.max(this.sizeFloor, s);
  }

  private walkPoint(p: Pt, taper: number) {
    const s = this.sizeAt(p, taper);
    this.paint(p, s);
    this.toNext = Math.max(0.35, this.brush.spacing * s);
  }

  private paint(p: Pt, s: number) {
    const b = this.brush;
    const pc = clamp(p.p);
    let a = this.flow * lerp(1, pc, b.pOpacity) * (1 - p.tilt * b.tiltOpacity * 0.8);
    this.painter.lastP = pc;
    this.painter.dab(p.x, p.y, s, a, this.dir, p.az);
  }

  private walkTo(p: Pt, taper: number) {
    const a = this.prev!;
    const dx = p.x - a.x, dy = p.y - a.y, L = Math.hypot(dx, dy);
    if (L < 1e-6) return;
    const nd = Math.atan2(dy, dx);
    // smooth direction changes so 'follow direction' tips do not flicker
    let dd = nd - this.dir; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
    this.dir = this.dist === 0 ? nd : this.dir + dd * clamp(L / 6, 0.15, 1);
    let used = 0;
    while (this.toNext <= L - used) {
      used += this.toNext;
      const t = used / L;
      const q: Pt = { x: a.x + dx * t, y: a.y + dy * t, p: lerp(a.p, p.p, t), tilt: lerp(a.tilt, p.tilt, t), az: p.az };
      this.dist += this.toNext;
      const s = this.sizeAt(q, taper);
      this.paint(q, s);
      this.toNext = Math.max(0.35, this.brush.spacing * s);
    }
    const rest = L - used;
    this.toNext -= rest; this.dist += rest;
    this.prev = p;
  }
}

// ---------------------------------------------------------------- live stroke on a layer
export interface StrokeSettings { size: number; opacity: number }

export class StrokeEngine {
  pre: HTMLCanvasElement;   // layer before the stroke (undo + live recomposite)
  buf: HTMLCanvasElement;   // accumulated dabs of the current stroke
  preCtx: CanvasRenderingContext2D;
  bufCtx: CanvasRenderingContext2D;
  active = false;
  private layer: Layer | null = null;
  private tool: Tool = 'brush';
  private brush!: Brush;
  private opacity = 1;
  private painter!: Painter;
  private walker!: DabWalker;
  private stab!: Stabilizer;
  private pts: Pt[] = [];
  private total: Rect = emptyRect();
  private composited: Rect = emptyRect();
  private bufUsed: Rect = emptyRect();
  // smudge state
  private smBuf: HTMLCanvasElement | null = null;
  private smTmp: HTMLCanvasElement | null = null;
  private smD = 0;
  private speed = 0;
  private lastRaw: InPt | null = null;
  private isPen = false;
  private viewScale = 1;

  constructor(private doc: Doc, private history: History) {
    this.pre = makeCanvas(doc.w, doc.h); this.preCtx = ctx2d(this.pre);
    this.buf = makeCanvas(doc.w, doc.h); this.bufCtx = ctx2d(this.buf);
  }
  resize() {
    this.pre.width = this.buf.width = this.doc.w;
    this.pre.height = this.buf.height = this.doc.h;
  }

  begin(layer: Layer, tool: Tool, brush: Brush, st: StrokeSettings, color: RGB, stabilize: number, viewScale: number, isPen: boolean) {
    this.active = true;
    this.layer = layer; this.tool = tool; this.brush = brush; this.opacity = st.opacity;
    this.isPen = isPen; this.viewScale = viewScale;
    this.pts = []; this.total = emptyRect(); this.composited = emptyRect();
    this.speed = 0; this.lastRaw = null;
    // snapshot via GPU copy
    this.preCtx.globalCompositeOperation = 'copy';
    this.preCtx.drawImage(layer.canvas, 0, 0);
    this.preCtx.globalCompositeOperation = 'source-over';
    const r = clipRect(this.bufUsed, this.doc.w, this.doc.h);
    if (r) this.bufCtx.clearRect(r.x, r.y, r.w, r.h);
    this.bufUsed = emptyRect();

    const target = tool === 'smudge' ? layer.ctx : this.bufCtx;
    const flow = tool === 'smudge' ? 1 : brush.flow;
    this.painter = new Painter({ brush, color, size: st.size, flow }, target, tool === 'brush' && brush.wet > 0 ? layer.canvas : null);
    this.walker = new DabWalker(this.painter, brush, st.size, flow, isPen, Math.max(0.6, 0.5 / viewScale));
    if (tool === 'smudge') this.setupSmudge(st.size);
    this.stab = new Stabilizer(stabilize, 1 / viewScale, (p) => this.onSmoothed(p));
  }

  add(q: InPt) {
    if (!this.active) return;
    if (!this.isPen && this.brush.speedThin > 0) {
      if (this.lastRaw) {
        const dt = Math.max(1, q.t - this.lastRaw.t);
        const v = (Math.hypot(q.x - this.lastRaw.x, q.y - this.lastRaw.y) * this.viewScale) / dt;
        this.speed += (v - this.speed) * 0.2;
      }
      q = { ...q, p: 1 - this.brush.speedThin * clamp(this.speed / 3.5) };
    }
    this.lastRaw = q;
    this.stab.push(q);
  }

  private onSmoothed(p: Pt) {
    const P = this.pts;
    P.push(p);
    const n = P.length;
    if (n === 1) { this.walker.feed(p); return; }
    if (n >= 3) cr(P[n - 4] ?? P[n - 3], P[n - 3], P[n - 2], P[n - 1], (q) => this.walker.feed(q));
    if (P.length > 8) P.splice(0, P.length - 8);
  }

  end(): boolean {
    if (!this.active) return false;
    this.stab.finish();
    const P = this.pts, n = P.length;
    if (n >= 2) cr(P[n - 3] ?? P[n - 2], P[n - 2], P[n - 1], P[n - 1], (q) => this.walker.feed(q));
    this.walker.finish();
    this.flush();
    this.active = false;
    const r = clipRect(this.total, this.doc.w, this.doc.h);
    const layer = this.layer!;
    if (r) {
      const before = this.preCtx.getImageData(r.x, r.y, r.w, r.h);
      this.history.push(pixelCmd(this.doc, layer, r, before));
      layer.touch();
    }
    this.cleanupSmudge();
    return !!r;
  }

  cancel() {
    if (!this.active) return;
    this.active = false;
    const r = clipRect(this.total, this.doc.w, this.doc.h);
    const L = this.layer!;
    if (r) {
      L.ctx.clearRect(r.x, r.y, r.w, r.h);
      L.ctx.drawImage(this.pre, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    }
    this.cleanupSmudge();
  }

  /** Re-composite the stroke buffer over the snapshot in the region touched since last frame. */
  flush() {
    if (!this.layer) return;
    if (this.tool === 'smudge') {
      rectUnion(this.total, this.painter.dirty); this.painter.dirty = emptyRect();
      return;
    }
    const d = this.painter.dirty;
    if (!isFinite(d.x)) return;
    rectUnion(this.bufUsed, d);
    rectUnion(this.total, d);
    const r = clipRect(d, this.doc.w, this.doc.h);
    this.painter.dirty = emptyRect();
    if (!r) return;
    const g = this.layer.ctx;
    g.save();
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(r.x, r.y, r.w, r.h);
    g.drawImage(this.pre, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    g.globalAlpha = this.opacity;
    g.globalCompositeOperation = this.tool === 'eraser' ? 'destination-out' : this.brush.blend;
    g.drawImage(this.buf, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    g.restore();
  }

  // ---- smudge: a pick-up buffer that is dragged along and slowly refilled
  private setupSmudge(size: number) {
    const D = Math.min(1024, Math.ceil(size * 1.5) + 4);
    this.smD = D;
    this.smBuf = makeCanvas(D, D); this.smTmp = makeCanvas(D, D);
    const brush = this.brush, layer = this.layer!;
    const sb = ctx2d(this.smBuf), st = ctx2d(this.smTmp);
    let first = true;
    const strength = this.opacity;
    const self = this;
    // replace the painter's stamping with a smudge operation
    (this.painter as any).dab = function (x: number, y: number, s: number, alpha: number, dir: number) {
      const ox = Math.round(x - D / 2), oy = Math.round(y - D / 2);
      if (first) { sb.drawImage(layer.canvas, ox, oy, D, D, 0, 0, D, D); first = false; return; }
      const tip = getTip(brush.tip, s);
      const res = tip.width, sc = Math.min(s, D / 1.45) / res;
      st.globalCompositeOperation = 'copy'; st.globalAlpha = 1;
      st.drawImage(self.smBuf!, 0, 0);
      st.globalCompositeOperation = 'destination-in';
      let ang = (brush.angle * Math.PI) / 180 + (brush.angleMode === 'dir' ? dir : 0);
      st.setTransform(Math.cos(ang) * sc, Math.sin(ang) * sc, -Math.sin(ang) * sc * brush.roundness, Math.cos(ang) * sc * brush.roundness, D / 2, D / 2);
      st.drawImage(tip, -res / 2, -res / 2);
      st.setTransform(1, 0, 0, 1, 0, 0);
      layer.ctx.globalAlpha = clamp(strength * (0.35 + 0.65 * alpha));
      layer.ctx.drawImage(self.smTmp!, ox, oy);
      layer.ctx.globalAlpha = 1;
      // decay + pick up what is under the brush now
      const pick = 0.18 + (1 - strength) * 0.5;
      sb.globalCompositeOperation = 'destination-out';
      sb.fillStyle = `rgba(0,0,0,${pick * 0.45})`; sb.fillRect(0, 0, D, D);
      sb.globalCompositeOperation = 'source-over'; sb.globalAlpha = pick;
      sb.drawImage(layer.canvas, ox, oy, D, D, 0, 0, D, D);
      sb.globalAlpha = 1;
      rectUnionPt(this.dirty, x, y, D / 2 + 1);
    };
    // smudge needs dense spacing for smooth drags
    this.brush = { ...brush, spacing: Math.min(brush.spacing, 0.08), count: 1, scatter: 0 };
    this.walker = new DabWalker(this.painter, this.brush, size, 1, this.isPen, 1);
  }
  private cleanupSmudge() {
    if (this.smBuf) { this.smBuf.width = this.smBuf.height = 1; this.smTmp!.width = this.smTmp!.height = 1; this.smBuf = this.smTmp = null; }
  }
}

// ---------------------------------------------------------------- previews
/** Draws an S-shaped sample stroke for the brush library (no stabiliser). */
export function previewStroke(g: CanvasRenderingContext2D, w: number, h: number, brush: Brush, color: RGB, sizeOverride?: number) {
  const size = sizeOverride ?? Math.min(h * 0.42, Math.max(3, brush.size * 0.9));
  const buf = makeCanvas(w, h), bg = ctx2d(buf);
  const painter = new Painter({ brush, color, size, flow: brush.flow }, bg, null);
  const walker = new DabWalker(painter, brush, size, brush.flow, true, 0.5);
  const pad = Math.min(w * 0.12, size * 0.8 + 6);
  const N = 60;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = pad + (w - pad * 2) * t;
    const y = h / 2 + Math.sin(t * Math.PI * 2) * (h / 2 - size * 0.6 - 4) * 0.55;
    const p = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 0.85 + 0.15;
    walker.feed({ x, y, p, tilt: 0, az: 0 });
  }
  walker.finish();
  g.save();
  g.globalAlpha = Math.max(brush.opacity, 0.85);
  g.globalCompositeOperation = brush.blend === 'lighter' ? 'lighter' : 'source-over';
  g.drawImage(buf, 0, 0);
  g.restore();
}
