"""Regenerate the v16 app icons from the v16 master (logo-master-v16.svg).

The v16 mark (03-C Deep Embrace) is vector, so first render it large with:
    node scripts/render-v16-master.mjs /tmp/logo-master-v16-2048.png
(or with google-chrome --headless --default-background-color=00000000)
then run:
    python3 scripts/generate-v16-icons.py /tmp/logo-master-v16-2048.png

Placement follows the v15 ink-centroid rule: ink is cropped and scaled to a
fixed content-width ratio, then placed so the ink's alpha-weighted centroid
lands on the canvas centre. Requires Pillow. Run from the repository root.
"""
from pathlib import Path
from hashlib import sha256
import json
import math
import sys
from PIL import Image

MASTER_SVG_SHA256 = 'e815579ec6fd6ec6250bcaee0d73aa4af41d6335efc48a5d80775c90dc4b3370'
root = Path(__file__).resolve().parents[1]
svg_path = root / 'public/icons/logo-master-v16.svg'
assert sha256(svg_path.read_bytes()).hexdigest() == MASTER_SVG_SHA256, 'v16 master SVG changed'
render = Image.open(sys.argv[1]).convert('RGBA')
crop = render.crop(render.getchannel('A').point(lambda a: 255 if a > 128 else 0).getbbox())

def ink_centroid(img):
    """Alpha-weighted centroid of the ink, in pixel-centre coordinates."""
    alpha = img.getchannel('A')
    px = alpha.load()
    w, h = alpha.size
    total = sx = sy = 0.0
    for y in range(h):
        for x in range(w):
            a = px[x, y]
            if a:
                total += a
                sx += a * (x + 0.5)
                sy += a * (y + 0.5)
    return sx / total, sy / total

def compose(size, ratio, opaque):
    width = round(size * ratio)
    height = round(width * crop.height / crop.width)
    foreground = crop.resize((width, height), Image.Resampling.LANCZOS)
    fcx, fcy = ink_centroid(foreground)
    x = round(size / 2 - fcx)
    y = round(size / 2 - fcy)
    output = Image.new('RGBA', (size, size), 'white' if opaque else (0, 0, 0, 0))
    output.alpha_composite(foreground, (x, y))
    mask = output.getchannel('A').point(lambda a: 255 if a > 128 else 0)
    left, top, right, bottom = mask.getbbox()
    margins = [left, top, size - right, size - bottom]
    ocx, ocy = ink_centroid(output)
    offset = [ocx - size / 2, ocy - size / 2]
    assert abs(offset[0]) <= max(1.0, size / 256) and abs(offset[1]) <= max(1.0, size / 256), offset
    metric = dict(size=size, content_width=right - left, content_height=bottom - top,
                  margins_LTRB=margins,
                  centroid_offset=[round(v * 256 / size, 3) for v in offset])
    if opaque:
        assert output.getchannel('A').getextrema() == (255, 255)
        px = output.convert('RGB')
        radius = max(math.hypot(px_x - (size - 1) / 2, px_y - (size - 1) / 2)
                     for px_y in range(size) for px_x in range(size)
                     if min(px.getpixel((px_x, px_y))) < 245)
        assert radius < size * .4, f'Maskable safe zone exceeded: {radius}'
        metric['max_radius'] = radius
    return output, metric

metrics = []
targets = [
    ('icon-192-v16.png', 192, .5415, False),
    ('icon-512-v16.png', 512, .5415, False),
    ('icon-1024-v16.png', 1024, .5415, False),
    ('apple-touch-icon-v16.png', 180, .5415, False),
    ('maskable-512-v16.png', 512, .5415, True),
    ('brand-icon-512-v16.png', 512, .609375, False),
    ('brand-icon-128-v16.png', 128, .609375, False),
    ('favicon-32-v16.png', 32, .78125, False),
]
for name, size, ratio, opaque in targets:
    output, metric = compose(size, ratio, opaque)
    target = root / 'public/icons' / name
    output.save(target)
    metrics.append(dict(name=name, sha256=sha256(target.read_bytes()).hexdigest(), **metric))

favicon, metric = compose(32, .78125, False)
favicon_path = root / 'public/favicon.ico'
favicon.save(favicon_path, format='ICO', sizes=[(32, 32)])
metrics.append(dict(name='favicon.ico', sha256=sha256(favicon_path.read_bytes()).hexdigest(), **metric))
print(json.dumps(dict(master_svg_sha256=MASTER_SVG_SHA256, icons=metrics), indent=2))
