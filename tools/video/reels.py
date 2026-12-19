# YouTube Shorts version: the guide plays inside the user's phone mockup (reels/phone-frame.png, 672x1454,
# drawn to the proportions of the Shorts screen so the phone stays clear of the channel name and buttons).
# Builds reels/overlay.png (1080x1920, the screen cut out); ffmpeg puts the video under it.
from PIL import Image, ImageDraw
import sys, os
D = os.path.dirname(os.path.abspath(__file__))
src = Image.open(os.path.join(D, 'reels/phone-frame.png')).convert('RGB')
W, H = 1080, 1920
k = H / src.height
w = round(src.width * k)
im = src.resize((w, H), Image.LANCZOS)
ox = (W - w) // 2
# sides: plain concrete from below the phone, stretched to the whole canvas; the mockup is blended in with soft edges
tex = im.crop((0, round(1125 * k), w, H)).resize((W, H), Image.BICUBIC)
bg = tex.copy()
fe = round(30 * k)
mk = Image.new('L', (w, H), 255)
d = ImageDraw.Draw(mk)
for i in range(fe):
    v = round(255 * (i + 1) / fe)
    d.line([(i, 0), (i, H)], fill=v); d.line([(w - 1 - i, 0), (w - 1 - i, H)], fill=v)
bg.paste(im, (ox, 0), mk)
# the phone's screen in the mockup: x 65..606, y 108..1072
x0, y0, x1, y1 = ox + 65 * k - 1, 108 * k - 1, ox + 606 * k + 1, 1072 * k + 1
S = 4
m = Image.new('L', (W * S, H * S), 255)
ImageDraw.Draw(m).rounded_rectangle([x0 * S, y0 * S, x1 * S, y1 * S], radius=int(44 * k * S), fill=0)
m = m.resize((W, H), Image.LANCZOS)
ov = bg.convert('RGBA'); ov.putalpha(m)
ov.save(os.path.join(D, 'reels/overlay.png'))
print(f'{int(x0)} {int(y0)} {int(x1 - x0) + 2} {int(y1 - y0) + 2}')
