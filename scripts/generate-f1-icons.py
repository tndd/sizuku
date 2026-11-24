"""Regenerate the F1 app icons from the F1 master (logo-master-f1.svg).

The F1 mark is vector, so first render it large with:
    node scripts/render-f1-master.mjs /tmp/logo-master-f1-2048.png
then run:
    python3 scripts/generate-f1-icons.py /tmp/logo-master-f1-2048.png

Placement follows the same rules as the v13 set (generate-app-icons.py):
the ink is cropped, scaled to a fixed content-width ratio and centred.
Ratios measured from the current set: PWA/apple 0.5415 (0.57 x 0.95),
in-app brand 0.609375, favicon 0.78125. The maskable mark is narrower
(0.50) because the F1 ink is tall and must stay inside the safe zone
(max radius < 40% of the canvas, as asserted by e2e/pwa.spec.ts).
Requires Pillow. Run from the repository root.
"""
from pathlib import Path
from hashlib import sha256
import json
import math
import sys
from PIL import Image

MASTER_SVG_SHA256 = '4db214bf6c44f199a383385e3182d2c497e805ce136979b8014a6a62b52bdb94'
root = Path(__file__).resolve().parents[1]
svg_path = root / 'public/icons/logo-master-f1.svg'
assert sha256(svg_path.read_bytes()).hexdigest() == MASTER_SVG_SHA256, 'F1 master SVG changed'
render = Image.open(sys.argv[1]).convert('RGBA')
crop = render.crop(render.getchannel('A').point(lambda a: 255 if a > 128 else 0).getbbox())

def compose(size, ratio, opaque):
    width = round(size * ratio)
    height = round(width * crop.height / crop.width)
    foreground = crop.resize((width, height), Image.Resampling.LANCZOS)
    x, y = (size - width) // 2, (size - height) // 2
    output = Image.new('RGBA', (size, size), 'white' if opaque else (0, 0, 0, 0))
    output.alpha_composite(foreground, (x, y))
    mask = output.getchannel('A').point(lambda a: 255 if a > 128 else 0)
    left, top, right, bottom = mask.getbbox()
    margins = [left, top, size - right, size - bottom]
    assert abs(margins[0] - margins[2]) <= 1 and abs(margins[1] - margins[3]) <= 1, margins
    metric = dict(size=size, content_width=right - left, content_height=bottom - top,
                  margins_LTRB=margins)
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
    ('icon-192-v14.png', 192, .5415, False),
    ('icon-512-v14.png', 512, .5415, False),
    ('icon-1024-v14.png', 1024, .5415, False),
    ('apple-touch-icon-v14.png', 180, .5415, False),
    ('maskable-512-v14.png', 512, .50, True),
    ('brand-icon-512-v14.png', 512, .609375, False),
    ('brand-icon-128-v14.png', 128, .609375, False),
    ('favicon-32-v14.png', 32, .78125, False),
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
