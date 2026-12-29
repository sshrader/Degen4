#!/usr/bin/env python3
"""Draws the letters used on share cards into assets/atlas.json (the server has no font engine).
Needs: pip install pillow fonttools brotli. Run from the project folder."""
import base64, gzip, io, json, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CHARS = "".join(chr(c) for c in range(32, 127)) + "\u2018\u2019\u201C\u201D\u2026\u2013"
def atlas(file, weight, size, CHARS=CHARS):
    f = TTFont(os.path.join(here, "public/fonts", file)); f = instantiateVariableFont(f, {"wght": weight}); f.flavor = None; b = io.BytesIO(); f.save(b); b.seek(0)
    font = ImageFont.truetype(b, size); asc, desc = font.getmetrics(); H = asc + desc; pad = 6
    adv = {c: font.getlength(c) for c in CHARS}; W = int(sum(adv.values()) + pad * 2 * len(CHARS)) + 4
    im = Image.new("L", (W, H), 0); x = 0; g = {}
    for c in CHARS:
        w = int(adv[c] + pad * 2 + .999); cell = Image.new("L", (w, H), 0); ImageDraw.Draw(cell).text((pad, 0), c, font=font, fill=255); im.paste(cell, (x, 0)) # one cell each, so no letter spills into the next
        g[ord(c)] = [x, w, round(adv[c], 2)]; x += w
    return {"W": W, "H": H, "pad": pad, "glyphs": g, "data": base64.b64encode(gzip.compress(im.tobytes(), 9)).decode()}
os.makedirs(os.path.join(here, "assets"), exist_ok=True)
json.dump({"black": atlas("overpass.woff2", 900, 110), "bold": atlas("overpass.woff2", 700, 40), "huge": atlas("overpass.woff2", 800, 300, "0123456789,#%")}, open(os.path.join(here, "assets/atlas.json"), "w"))
print(os.path.getsize(os.path.join(here, "assets/atlas.json")))
