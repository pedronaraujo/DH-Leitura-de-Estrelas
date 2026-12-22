"""Gera scripts/fx/dragon-data.mjs: estrelas e traços da constelação, na ordem em que se desenham
(da ponta da cauda até a cabeça), para as animações de tela cheia."""
import json, heapq, math
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
g = json.load(open(ROOT / 'tools/data/constellation-geo.json'))
stars, segs = g['stars'], g['segs']
near = lambda s, seg: min((math.hypot(p[0]-s['x'], p[1]-s['y']) for p in seg['pts']))
adj = {i: [] for i in range(len(stars))}
links = []
for si, seg in enumerate(segs):
    c = [i for i, s in enumerate(stars) if near(s, seg) < 9 + s['cut'] * .4]
    links.append(c)
    for a in c:
        for b in c:
            if a != b: adj[a].append((b, math.hypot(stars[a]['x']-stars[b]['x'], stars[a]['y']-stars[b]['y'])))
start = min(range(len(stars)), key=lambda i: math.hypot(stars[i]['x']-373, stars[i]['y']-241))
dist = {start: 0.0}; q = [(0.0, start)]
while q:
    d, a = heapq.heappop(q)
    if d > dist[a]: continue
    for b, w in adj[a]:
        if d + w < dist.get(b, 1e9): dist[b] = d + w; heapq.heappush(q, (d + w, b))
print('alcancadas', len(dist), 'de', len(stars))
def fallback(x, y):
    i = min(dist, key=lambda i: math.hypot(stars[i]['x']-x, stars[i]['y']-y))
    return dist[i] + math.hypot(stars[i]['x']-x, stars[i]['y']-y)
D = [dist.get(i, None) for i in range(len(stars))]
D = [fallback(s['x'], s['y']) if d is None else d for d, s in zip(D, stars)]
mx = max(D)
out_s = [[round(s['x']), round(s['y']), 3 if s['area'] > 250 else 2 if s['area'] > 110 else 1, round(D[i]/mx, 3), s['part']] for i, s in enumerate(stars)]
out_g = []
for seg, c in zip(segs, links):
    if c: a = min(c, key=lambda i: D[i]); ox, oy, d0 = stars[a]['x'], stars[a]['y'], D[a]
    else: ox, oy = seg['pts'][0]; d0 = fallback(ox, oy)
    r = max(math.hypot(p[0]-ox, p[1]-oy) for p in seg['pts'])
    out_g.append([[v for p in seg['pts'] for v in p], round(ox), round(oy), round(r), round(d0/mx, 3), seg['part']])
P = ROOT / 'scripts/fx'; P.mkdir(exist_ok=True)
(P / 'dragon-data.mjs').write_text('// Gerado por tools/build_fx_data.py\n// STARS: x, y, tamanho, ordem (0–1), parte · LINES: contorno, origem x/y, comprimento, ordem, parte\n'
  + 'export const STARS = ' + json.dumps(out_s, separators=(',', ':')) + ';\nexport const LINES = ' + json.dumps(out_g, separators=(',', ':')) + ';\n')
