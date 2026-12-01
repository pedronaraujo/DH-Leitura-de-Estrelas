"""Gera assets/constellation.svg a partir de tools/data/constellation-geo.json.
O geo.json vem de extract_stars.py + segment_constellation.py rodados sobre a imagem da constelação.
Cada parte do weredragon vira um <g data-part="..."> com linhas (contornos preenchidos) e estrelas."""
import json, random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
geo = json.load(open(ROOT / 'tools' / 'data' / 'constellation-geo.json'))
OVERRIDES = {  # (x, y) aproximado -> parte, para estrelas de junção
    (739, 829): 'body',
}
ORDER = ['body', 'tail', 'wings', 'hindLegs', 'frontLegs', 'head', 'breath']
VB = (300, 105, 1840, 1070)

for s in geo['stars']:
    for (x, y), p in OVERRIDES.items():
        if abs(s['x'] - x) < 8 and abs(s['y'] - y) < 8:
            s['part'] = p

def sparkle_path(r):
    w = r * 0.2
    pts = [(0, -r), (w, -w), (r, 0), (w, w), (0, r), (-w, w), (-r, 0), (-w, -w)]
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + ' Z'

def seg_path(pts):
    return 'M' + ' L'.join(f'{x} {y}' for x, y in pts) + ' Z'

rnd = random.Random(3)
out = [f'<svg xmlns="http://www.w3.org/2000/svg" class="ws-constellation" viewBox="{VB[0]} {VB[1]} {VB[2]} {VB[3]}" preserveAspectRatio="xMidYMid meet">']
out.append('<defs><filter id="ws-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>')
for part in ORDER:
    segs = [s for s in geo['segs'] if s['part'] == part]
    stars = [s for s in geo['stars'] if s['part'] == part]
    if not segs and not stars:
        continue
    out.append(f'<g class="ws-part" data-part="{part}">')
    out.append('<g class="ws-lines">' + ''.join(f'<path d="{seg_path(s["pts"])}"/>' for s in segs) + '</g>')
    out.append('<g class="ws-stars">')
    for s in sorted(stars, key=lambda s: s['x']):
        a = s['area']
        r, core, tier = (24, 5, 'big') if a > 250 else (13, 3.4, 'mid') if a > 110 else (7.5, 2.6, 'small')
        delay = rnd.uniform(0, 4)
        out.append(f'<g class="ws-star ws-{tier}" transform="translate({s["x"]:.1f} {s["y"]:.1f})" style="--tw:{delay:.2f}s">'
                   f'<path class="ws-ray" d="{sparkle_path(r)}"/><circle r="{core}"/></g>')
    if part == 'breath':
        # brasas que sobem do sopro durante a batalha final
        bs = sorted(stars, key=lambda s: s['x'])
        pts = [(1838, 733)] + [(s['x'], s['y']) for s in bs]
        embers = []
        for k in range(26):
            u = rnd.random() * (len(pts) - 1)
            i = int(u); f = u - i
            x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f + rnd.uniform(-14, 14)
            y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f + rnd.uniform(-14, 14)
            embers.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(1.8, 4.2):.1f}" style="--e:{rnd.uniform(0, 2.4):.2f}s;--dx:{rnd.uniform(-30, 40):.0f}px;--dy:{rnd.uniform(-70, -20):.0f}px"/>')
        out.append('</g><g class="ws-embers">' + ''.join(embers) + '</g></g>')
    else:
        out.append('</g></g>')
out.append('</svg>')
(ROOT / 'assets' / 'constellation.svg').write_text('\n'.join(out))
print('stars', len(geo['stars']), 'segs', len(geo['segs']))
