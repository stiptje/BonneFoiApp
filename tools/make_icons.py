#!/usr/bin/env python3
"""Dessine les icônes (croix dorée sur un livre ouvert) sans aucune bibliothèque."""
import pathlib, struct, zlib

BG, GOLD, PAGE = (110, 31, 46), (238, 190, 160), (250, 245, 238)
# coordonnées sur 100 ; le dessin reste dans la zone sûre des icônes « maskable »
SHAPES = [
    (GOLD, [(46, 19), (54, 19), (54, 60), (46, 60)]),
    (GOLD, [(35, 29), (65, 29), (65, 37), (35, 37)]),
    (PAGE, [(21, 58), (35, 57), (49, 65), (49, 79), (35, 71), (21, 72)]),
    (PAGE, [(79, 58), (65, 57), (51, 65), (51, 79), (65, 71), (79, 72)]),
]

def inside(x, y, poly):
    hit = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            hit = not hit
    return hit

def color(x, y):
    for c, poly in SHAPES:
        if inside(x, y, poly): return c
    return BG

def png(size, path, n=3):
    rows = bytearray()
    for py in range(size):
        rows.append(0)
        for px in range(size):
            s = [color((px + (i + .5) / n) * 100 / size, (py + (j + .5) / n) * 100 / size) for i in range(n) for j in range(n)]
            rows.extend(round(sum(c[k] for c in s) / len(s)) for k in range(3))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b''))

out = pathlib.Path(__file__).parent.parent / 'icons'
for size, name in ((192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png')):
    png(size, out / name)
