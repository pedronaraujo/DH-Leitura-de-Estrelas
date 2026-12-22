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

# ordem de desenho (0 = ponta da cauda, 1 = fim), vinda de build_fx_data.py
src = (ROOT / 'scripts/fx/dragon-data.mjs').read_text()
STARS = json.loads(src.split('STARS = ')[1].split(';\n')[0]); LINES = json.loads(src.split('LINES = ')[1].split(';\n')[0])
rnd = random.Random(3)
out = ['<svg xmlns="http://www.w3.org/2000/svg" class="ws-constellation" viewBox="130 40 2220 1220" preserveAspectRatio="xMidYMid meet">']
for part in ORDER:
    segs = [(s, l) for s, l in zip(geo['segs'], LINES) if s['part'] == part]
    stars = [(s, l) for s, l in zip(geo['stars'], STARS) if s['part'] == part]
    out.append(f'<g class="ws-part" data-part="{part}">')
    if part not in ('body', 'breath'):
        out.append('<path class="ws-hit" d="' + ''.join(seg_path(s['pts']) for s, _ in segs) + '"/>')
    out.append('<g class="ws-lines">' + ''.join(f'<path style="--o:{l[4]}" d="{seg_path(s["pts"])}"/>' for s, l in segs) + '</g><g class="ws-stars">')
    for s, l in stars:
        a = s['area']
        r, core = (26, 5) if a > 250 else (15, 3.6) if a > 110 else (9, 2.8)
        out.append(f'<g transform="translate({s["x"]:.0f} {s["y"]:.0f})"><g class="ws-star" style="--o:{l[3]};--tw:{rnd.uniform(0, 5):.1f}s"><circle class="ws-halo" r="{r * 1.1:.0f}"/><path d="{sparkle_path(r)}"/><circle r="{core}"/></g></g>')
    out.append('</g>')
    if part == 'breath':
        pts = [(1838, 733)] + sorted((s['x'], s['y']) for s, _ in stars)
        em = []
        for k in range(22):
            u = rnd.random() * (len(pts) - 1); i = int(u); f = u - i
            x = pts[i][0] + (pts[i+1][0] - pts[i][0]) * f + rnd.uniform(-14, 14); y = pts[i][1] + (pts[i+1][1] - pts[i][1]) * f + rnd.uniform(-14, 14)
            em.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(2, 5):.1f}" style="--e:{rnd.uniform(0, 2.4):.1f}s;--dx:{rnd.uniform(-30, 40):.0f}px;--dy:{rnd.uniform(-80, -25):.0f}px"/>')
        out.append('<g class="ws-embers">' + ''.join(em) + '</g>')
    out.append('</g>')
out.append('</svg>')
(ROOT / 'assets' / 'constellation.svg').write_text('\n'.join(out))
print('ok')
