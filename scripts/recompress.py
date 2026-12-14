#!/usr/bin/env python3
# recompress.py <slug> [maxw=1800] [q=85]
import os, re, sys
from PIL import Image
REPO = r"C:\Users\alexl\Desktop\WriteUps Page"
slug = sys.argv[1]
MAXW = int(sys.argv[2]) if len(sys.argv) > 2 else 1800
Q    = int(sys.argv[3]) if len(sys.argv) > 3 else 85
ASSETS = os.path.join(REPO, "assets", "machines", slug)
MD     = os.path.join(REPO, "_machines", slug + ".md")
before = after = n = 0
for f in sorted(os.listdir(ASSETS)):
    if not f.lower().endswith(".png"): continue
    src = os.path.join(ASSETS, f); before += os.path.getsize(src)
    with Image.open(src) as im:
        im = im.convert("RGB") if im.mode in ("P", "RGBA", "LA") else im
        if im.width > MAXW:
            im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
        dst = os.path.splitext(src)[0] + ".webp"
        im.save(dst, "WEBP", quality=Q, method=6)
    after += os.path.getsize(dst); os.remove(src); n += 1
md = open(MD, encoding="utf-8").read()
md = re.sub(r"(/assets/machines/" + re.escape(slug) + r"/[^)\s]+?)\.png", r"\1.webp", md)
open(MD, "w", encoding="utf-8").write(md)
left = len(re.findall(r"/assets/machines/" + re.escape(slug) + r"/[^)\s]+\.png", md))
print(f"[{slug}] {n} imgs: {before/1048576:.1f}MB -> {after/1048576:.1f}MB | .png refs left: {left}")
