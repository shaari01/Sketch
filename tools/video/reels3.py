# YouTube Shorts v6: the background fills the whole 1080x1920 Shorts screen with Sketch's still screen,
# built from the user's screenshot (reels/reels-bg2.jpg): its right column (layers, pencil, blender, eraser, drop)
# against the right edge and its knobs (size ball, opacity square) in the bottom-left corner, all clear of the phone;
# the user's phone frame on top with the guide playing in its screen. No player under it: only the music.
#   python3 reels3.py <guide.mp4> <music.mp3> <out.mp4>
import os, subprocess, sys, array, math
from PIL import Image, ImageDraw, ImageFilter
D = os.path.dirname(os.path.abspath(__file__))
guide, music, out = sys.argv[1:4]
W, H, FPS = 1080, 1920, 30
src = Image.open(os.path.join(D, 'reels/phone-frame.png')).convert('RGB')
SX0, SY0, SX1, SY1 = 65, 108, 606, 1072  # the phone's screen in the mockup (672x1454)
OX0, OY0, OX1, OY1, OR = 30, 74, 642, 1106, 84  # its outer edge and corner radius
# placement: the phone spans x 200..870 (its buttons included), clear of the app's icon column on the right,
# from y 170, above the channel name and title of the Shorts screen
K2 = 670 / (651 - 21)
PX, PY = 200 - 21 * K2, 170 - OY0 * K2
mp = lambda x, y: (PX + x * K2, PY + y * K2)
# ---- background: white paper; the screenshot's left part (knobs) to the left edge, its right part (icons) to the right edge
bgs = Image.open(os.path.join(D, 'reels/reels-bg2.jpg')).convert('RGB')
bgs = bgs.crop((4, 0, bgs.width, bgs.height))   # its thin grey border on the left
k = H / bgs.height
bgi = bgs.resize((round(bgs.width * k), H), Image.LANCZOS)
half = bgi.width // 2
bg = Image.new('RGB', (W, H), (255, 255, 255))
bg.paste(bgi.crop((0, 0, half, H)), (0, 0))
bg.paste(bgi.crop((half, 0, bgi.width, H)), (W - (bgi.width - half), 0))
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
fade = 3.0
fc = (f"[0:v]scale=1080:1920,format=rgba,loop=-1:1:0,trim=duration={T:.3f}[bg];"
      f"[1:v]scale={sw}:{sh_}:flags=lanczos,tpad=stop_mode=clone:stop_duration={T - vdur + 0.1:.3f},format=rgba[v0];"
      f"[2:v]format=gray,loop=-1:1:0[mk];[v0][mk]alphamerge[v];"
      f"[bg][v]overlay={sx}:{sy}:shortest=1[a];[a][3:v]overlay=0:0,trim=duration={T:.3f},format=yuv420p[o];"
      f"[4:a]afade=t=out:st={dur - fade:.3f}:d={fade},apad,atrim=duration={T:.3f}[au]")
subprocess.check_call(['ffmpeg', '-v', 'error', '-y',
    '-loop', '1', '-framerate', str(FPS), '-i', os.path.join(D, 'reels/bg-1080.png'),
    '-i', guide,
    '-loop', '1', '-framerate', str(FPS), '-i', os.path.join(D, 'reels/screen-mask.png'),
    '-loop', '1', '-framerate', str(FPS), '-i', os.path.join(D, 'reels/frame-top.png'),
    '-i', music,
    '-filter_complex', fc, '-map', '[o]', '-map', '[au]', '-t', f'{T:.3f}',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-r', str(FPS), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out])
print('done', out, f'{T:.2f}s')
