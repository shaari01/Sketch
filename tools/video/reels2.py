# YouTube Shorts v5: the user's screenshot of Sketch's still screen (reels/reels-bg.jpg) as the background,
# the user's phone frame cut out of reels/phone-frame.png on top of it, the guide playing in its screen,
# and under the frame a music player (triangle + the whole track's waveform) that advances with the music.
#   python3 reels2.py <guide.mp4> <music.mp3> <out.mp4>
import os, subprocess, sys, array, math
from PIL import Image, ImageDraw, ImageFilter
D = os.path.dirname(os.path.abspath(__file__))
guide, music, out = sys.argv[1:4]
W, H, FPS = 1080, 1920, 30
src = Image.open(os.path.join(D, 'reels/phone-frame.png')).convert('RGB')
SX0, SY0, SX1, SY1 = 65, 108, 606, 1072  # the phone's screen in the mockup (672x1454)
OX0, OY0, OX1, OY1, OR = 30, 74, 642, 1106, 84  # its outer edge and corner radius
# placement: the phone spans x 200..870 (its buttons included), clear of the app's icon column on the right,
# from y 170, so the player under it stays above the channel name of the Shorts screen
K2 = 670 / (651 - 21)
PX, PY = 200 - 21 * K2, 170 - OY0 * K2
mp = lambda x, y: (PX + x * K2, PY + y * K2)
# ---- background: the user's screenshot of Sketch (1080x2340) at the height of the canvas; the strips beside it
# continue its own edge columns (only seen on screens wider than a phone)
bgs = Image.open(os.path.join(D, 'reels/reels-bg.jpg')).convert('RGB')
bgs = bgs.crop((3, 0, bgs.width - 3, bgs.height))  # its 1px grey border
bw0 = round(bgs.width * H / bgs.height)
bgi = bgs.resize((bw0, H), Image.LANCZOS)
bx = (W - bw0) // 2
bg = Image.new('RGB', (W, H))
bg.paste(bgi.crop((3, 0, 4, H)).resize((bx, H)), (0, 0))
bg.paste(bgi.crop((bw0 - 4, 0, bw0 - 3, H)).resize((W - bx - bw0, H)), (bx + bw0, 0))
bg.paste(bgi, (bx, 0))
bg.save(os.path.join(D, 'reels/bg-1080.png'))
# ---- the frame alone, cut by its shape (the concrete around it never comes along)
S4 = 4
sm = Image.new('L', (src.width * S4, src.height * S4), 0)
dd = ImageDraw.Draw(sm)
dd.rounded_rectangle([OX0 * S4, OY0 * S4, OX1 * S4, OY1 * S4], radius=OR * S4, fill=255)
dd.rounded_rectangle([(SX0 + 1) * S4, (SY0 + 1) * S4, (SX1 - 1) * S4, (SY1 - 1) * S4], radius=44 * S4, fill=0)
sm = sm.resize(src.size, Image.LANCZOS)
L = src.convert('L')
btn = L.point(lambda v: 255 if v <= 70 else 0 if v >= 100 else round(255 * (100 - v) / 30))
strip = Image.new('L', src.size, 0)
ImageDraw.Draw(strip).rectangle([18, 200, OX0 - 1, 700], fill=255)
ImageDraw.Draw(strip).rectangle([OX1 + 1, 200, 655, 700], fill=255)
from PIL import ImageChops
a = ImageChops.lighter(sm, ImageChops.multiply(btn, strip))
fw, fh = round(src.width * K2), round(src.height * K2)
frame = Image.merge('RGBA', (*src.split(), a)).resize((fw, fh), Image.LANCZOS)
top = Image.new('RGBA', (W, H), (0, 0, 0, 0))
shd = Image.new('L', (W, H), 0); shd.paste(frame.getchannel('A'), (round(PX) + 6, round(PY) + 18))
shd = shd.filter(ImageFilter.GaussianBlur(24)).point(lambda v: round(v * 0.32))
top.paste(Image.new('RGBA', (W, H), (0, 0, 0, 255)), (0, 0), shd)
top.alpha_composite(frame, (round(PX), round(PY)))
top.save(os.path.join(D, 'reels/frame-top.png'))
x0, y0 = mp(SX0, SY0); x1, y1 = mp(SX1, SY1)
sx, sy = round(x0) - 1, round(y0) - 1
sw, sh_ = round(x1 - x0) + 2, round(y1 - y0) + 2
sw += sw % 2; sh_ += sh_ % 2
m = Image.new('L', (sw * 4, sh_ * 4), 0)
ImageDraw.Draw(m).rounded_rectangle([0, 0, sw * 4 - 1, sh_ * 4 - 1], radius=round(44 * K2 * 4), fill=255)
m.resize((sw, sh_), Image.LANCZOS).save(os.path.join(D, 'reels/screen-mask.png'))
# ---- music
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', music]))
vdur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', guide]))
T = max(dur, vdur)
pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', music, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'])
s = array.array('h', pcm)
# ---- the player, under the frame, as wide as the frame
fx0, fx1 = round(mp(OX0, 0)[0]), round(mp(OX1, 0)[0])
py = round(mp(0, OY1)[1]) + 72                       # centre line of the player
tri = 34                                        # triangle height
wx0, wx1 = fx0 + 74, fx1
N = 150
bw = (wx1 - wx0) / N
per = len(s) // N
amps = []
for i in range(N):
    seg = s[i * per:(i + 1) * per]
    amps.append(math.sqrt(sum(v * v for v in seg[::4]) / max(1, len(seg[::4]))))
mx = max(amps) or 1
mn = min(amps)
amps = [0.12 + 0.88 * ((v - mn) / (mx - mn or 1)) ** 1.3 for v in amps]
AMP = 40
def player(t):
    S = 2
    im = Image.new('RGBA', (W * S, 200 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = 100 * S
    # triangle: soft grey, transparent ground
    x = fx0 * S
    d.polygon([(x, c - tri * S // 2), (x, c + tri * S // 2), (x + round(tri * 0.9) * S, c)], fill=(150, 150, 156, 255))
    p = t / dur
    for i, v in enumerate(amps):
        X = (wx0 + i * bw) * S
        h = max(2, v * AMP) * S
        col = (110, 110, 118, 255) if (i + 0.5) / N <= p else (200, 200, 206, 255)
        d.rounded_rectangle([X, c - h, X + bw * S * 0.55, c + h], radius=bw * S * 0.27, fill=col)
    if 0 < p < 1:
        X = (wx0 + p * (wx1 - wx0)) * S
        d.rectangle([X - S, c - (AMP + 10) * S, X + S, c + (AMP + 10) * S], fill=(60, 60, 66, 255))
    return im.resize((W, 200), Image.LANCZOS)
PD = os.path.join(D, 'reels/player'); os.makedirs(PD, exist_ok=True)
for f in os.listdir(PD): os.remove(os.path.join(PD, f))
NF = math.ceil(T * FPS)
for n in range(NF):
    player(min(n / FPS, dur)).save(os.path.join(PD, f'{n:05d}.png'))
fade = 3.0
fc = (f"[0:v]scale=1080:1920,format=rgba,loop=-1:1:0,trim=duration={T:.3f}[bg];"
      f"[1:v]scale={sw}:{sh_}:flags=lanczos,tpad=stop_mode=clone:stop_duration={T - vdur + 0.1:.3f},format=rgba[v0];"
      f"[2:v]format=gray,loop=-1:1:0[mk];[v0][mk]alphamerge[v];"
      f"[bg][v]overlay={sx}:{sy}:shortest=1[a];[a][3:v]overlay=0:0[b];"
      f"[b][4:v]overlay=0:{py - 100}:shortest=1,trim=duration={T:.3f},format=yuv420p[o];"
      f"[5:a]afade=t=out:st={dur - fade:.3f}:d={fade},apad,atrim=duration={T:.3f}[au]")
subprocess.check_call(['ffmpeg', '-v', 'error', '-y',
    '-loop', '1', '-framerate', str(FPS), '-i', os.path.join(D, 'reels/bg-1080.png'),
    '-i', guide,
    '-loop', '1', '-framerate', str(FPS), '-i', os.path.join(D, 'reels/screen-mask.png'),
    '-loop', '1', '-framerate', str(FPS), '-i', os.path.join(D, 'reels/frame-top.png'),
    '-framerate', str(FPS), '-i', os.path.join(PD, '%05d.png'),
    '-i', music,
    '-filter_complex', fc, '-map', '[o]', '-map', '[au]', '-t', f'{T:.3f}',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-r', str(FPS), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out])
print('done', out, f'{T:.2f}s')
