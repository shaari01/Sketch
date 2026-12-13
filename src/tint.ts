// Recolours the painted Studio icons (ink on the nib, paint on the brush and the palette…) with the colour in hand.
// Each icon has a grey mask of the parts that carry paint, and the mean lightness of those parts as painted.
import { RGB, makeCanvas, ctx2d } from './util';

export const TINT_REF: Record<string, number> = {
  pen: 0.325, brush: 0.221, paint: 0.451, knife: 0.398, smudge: 0.388, eraser: 0.984, palette: 0.406,
  airbrush: 0.682, sponge: 0.431,
};

interface Src { base: ImageData; mask: Uint8ClampedArray; w: number; h: number }
const srcs = new Map<string, Promise<Src | null>>();
const out = new Map<string, string>();

function load(url: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}
function source(name: string) {
  let p = srcs.get(name);
  if (!p) {
    p = Promise.all([load(`ui/${name}.webp`), load(`ui/${name}-m.png`)]).then(([b, m]) => {
      const w = b.naturalWidth, h = b.naturalHeight;
      const c = makeCanvas(w, h), g = ctx2d(c, { willReadFrequently: true });
      g.drawImage(b, 0, 0); const base = g.getImageData(0, 0, w, h);
      g.clearRect(0, 0, w, h); g.drawImage(m, 0, 0, w, h);
      const md = g.getImageData(0, 0, w, h).data, mask = new Uint8ClampedArray(w * h);
      for (let i = 0; i < w * h; i++) mask[i] = md[i * 4];
      return { base, mask, w, h };
    }).catch(() => null);
    srcs.set(name, p);
  }
  return p;
}

/** Shade the colour the way the painted paint was shaded: darker in the folds, lighter on the highlights. */
export function shadeLike(c: number, L: number, ref: number) {
  return L < ref ? (c * L) / ref : c + ((255 - c) * (L - ref)) / Math.max(0.02, 1 - ref);
}

export async function tintedUrl(name: string, col: RGB): Promise<string> {
  const key = name + ':' + col.r + ',' + col.g + ',' + col.b;
  const hit = out.get(key);
  if (hit) return hit;
  const s = await source(name);
  if (!s) return `ui/${name}.webp`;
  const ref = TINT_REF[name] ?? 0.5;
  const img = new ImageData(new Uint8ClampedArray(s.base.data), s.w, s.h), d = img.data;
  for (let i = 0, n = s.w * s.h; i < n; i++) {
    const m = s.mask[i] / 255;
    if (m <= 0) continue;
    const j = i * 4, L = (0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) / 255;
    d[j] += (shadeLike(col.r, L, ref) - d[j]) * m;
    d[j + 1] += (shadeLike(col.g, L, ref) - d[j + 1]) * m;
    d[j + 2] += (shadeLike(col.b, L, ref) - d[j + 2]) * m;
  }
  const c = makeCanvas(s.w, s.h); ctx2d(c).putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  if (out.size > 60) out.clear();
  out.set(key, url);
  return url;
}

let token = 0;
/** Recolour every <img data-tint="name"> under root; later calls win over slower earlier ones. */
let timer = 0;
export function tintAll(root: ParentNode, col: RGB, now = false) {
  // a colour dragged across the wheel or the eyedropper changes many times a second: recolour once it rests
  clearTimeout(timer);
  if (!now) { timer = window.setTimeout(() => tintAll(root, col, true), 90); return; }
  const t = ++token;
  root.querySelectorAll<HTMLImageElement>('img[data-tint]').forEach(async (im) => {
    const url = await tintedUrl(im.dataset.tint!, col);
    if (t === token) im.src = url;
  });
}
