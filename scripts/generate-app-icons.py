"""Regenerate app icons from the R8 master (logo-master-r8.png);
never alter favicon/sidebar assets.
Requires Pillow. Run from the repository root after approving deterministic resizing.
"""
from pathlib import Path
from hashlib import sha256
import json
import math
from PIL import Image

MASTER_SHA256 = 'e320d5ba20c47972b8a00cb50abd23b68dafda7d2d1d85b0ab1f00308e405056'
SCALE = 0.95
root = Path(__file__).resolve().parents[1]
master_path = root / 'public/icons/logo-master-r8.png'
assert sha256(master_path.read_bytes()).hexdigest() == MASTER_SHA256, 'Approved master changed'
master = Image.open(master_path).convert('RGBA')
crop = master.crop(master.getchannel('A').getbbox())
metrics = []
for name, size, old_ratio, opaque in [
    ('icon-192-v13.png', 192, .57, False),
    ('icon-512-v13.png', 512, .57, False),
    ('icon-1024-v13.png', 1024, .57, False),
    ('apple-touch-icon-v13.png', 180, .57, False),
    ('maskable-512-v13.png', 512, .62, True),
]:
    width = round(size * old_ratio * SCALE)
    height = round(width * crop.height / crop.width)
    foreground = crop.resize((width, height), Image.Resampling.LANCZOS)
    x, y = (size-width)//2, (size-height)//2
    output = Image.new('RGBA', (size, size), 'white' if opaque else (0, 0, 0, 0))
    output.alpha_composite(foreground, (x, y))
    mask = foreground.getchannel('A').point(lambda a: 255 if a > 128 else 0)
    left, top, right, bottom = mask.getbbox()
    margins = [left+x, top+y, size-right-x, size-bottom-y]
    assert abs(margins[0]-margins[2]) <= 1 and abs(margins[1]-margins[3]) <= 1
    radius = max(math.hypot(px+x-(size-1)/2, py+y-(size-1)/2)
                 for py in range(height) for px in range(width) if mask.getpixel((px, py)))
    if opaque:
        assert radius < size*.4, 'Maskable safe zone exceeded'
        assert output.getchannel('A').getextrema() == (255, 255)
    target = root / 'public/icons' / name
    output.save(target)
    metrics.append(dict(name=name, size=size, foreground_width=width,
                        margins_LTRB=margins, max_radius=radius,
                        sha256=sha256(target.read_bytes()).hexdigest()))
print(json.dumps(dict(master_sha256=MASTER_SHA256, scale=SCALE, icons=metrics), indent=2))
