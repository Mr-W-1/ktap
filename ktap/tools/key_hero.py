"""Chroma-key the generated K-Tap hero art (#00FF00 backgrounds) into trimmed RGBA WebP cut-outs.
Usage: work/venv/bin/python ktap/tools/key_hero.py in.jpg out.webp
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255.0
r, g, b = im[..., 0], im[..., 1], im[..., 2]
dom = g - np.maximum(r, b)                      # green dominance
alpha = 1.0 - np.clip((dom - 0.10) / (0.32 - 0.10), 0.0, 1.0)
# soften/erode 1px to kill the JPEG green fringe
a_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
alpha = np.asarray(a_img).astype(np.float32) / 255.0
# despill: clamp green to the other channels where it leaks
lim = np.maximum(r, b) * 1.02 + 0.02
g2 = np.where(g > lim, lim, g)
rgb = np.stack([r, g2, b], -1)
# premultiply-safe: tint edge pixels slightly magenta (matches neon rim) instead of grey
edge = (alpha > 0.02) & (alpha < 0.9)
rgb[edge] = rgb[edge] * 0.92 + np.array([0.08, 0.02, 0.10]) * 0.6
out = np.dstack([np.clip(rgb, 0, 1), alpha])
ys, xs = np.where(alpha > 0.05)
pad = 8
y0, y1 = max(0, ys.min() - pad), min(alpha.shape[0], ys.max() + pad)
x0, x1 = max(0, xs.min() - pad), min(alpha.shape[1], xs.max() + pad)
img = Image.fromarray((out[y0:y1, x0:x1] * 255).astype(np.uint8), 'RGBA')
if img.height > 1400:
    img = img.resize((round(img.width * 1400 / img.height), 1400), Image.LANCZOS)
img.save(dst, quality=92, method=6)
print(dst, img.size, 'feet_px_from_bottom=%d' % pad)
