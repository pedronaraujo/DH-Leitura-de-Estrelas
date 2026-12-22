#!/usr/bin/env python3
"""Transforma a constelação (assets/constellation.svg) na nuvem de pontos do weredragon da Batalha Final.

Gera assets/battle/dragon.json: um vetor achatado [x, y, parte, tamanho, ...] em inteiros.
x e y vão de -1000 a 1000 (a largura da constelação); partes na ordem de PARTS.
"""
import json, math, os, random, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PARTS = ["body", "tail", "wings", "hindLegs", "frontLegs", "head", "breath"]
SIZES = {"big": 100, "mid": 70, "small": 48}
STEP = 7.0  # distância entre pontos ao longo de cada linha
random.seed(12)

svg = open(os.path.join(ROOT, "assets/constellation.svg")).read()
raw = []
for part, body in re.findall(r'<g class="ws-part" data-part="(\w+)">(.*?)(?=<g class="ws-part"|</svg>)', svg, re.S):
    p = PARTS.index(part)
    if part == "breath":
        continue  # o sopro da batalha é fogo de verdade, não estrelas
    for d in re.findall(r'<path d="([^"]+)"', body):
        pts = [tuple(map(float, q.split())) for q in re.findall(r"[\d.]+ [\d.]+", d)]
        pts.append(pts[0])
        # as linhas do SVG são contornos finos: andar pelo contorno e puxar de leve para o lado dá a linha
        carry = 0.0
        for a, b in zip(pts, pts[1:]):
            n = math.dist(a, b)
            t = carry
            while t < n:
                k = t / n
                raw.append((a[0] + (b[0] - a[0]) * k + random.uniform(-1.5, 1.5), a[1] + (b[1] - a[1]) * k + random.uniform(-1.5, 1.5), p, random.choice([9, 11, 13, 16])))
                t += STEP
            carry = t - n
    for size, x, y in re.findall(r'ws-star ws-(\w+)" transform="translate\(([\d.]+) ([\d.]+)\)', body):
        raw.append((float(x), float(y), p, SIZES[size]))

xs = [r[0] for r in raw]; ys = [r[1] for r in raw]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
k = 1000 / ((max(xs) - min(xs)) / 2)
flat = []
for x, y, p, s in raw:
    flat += [round((x - cx) * k), round((y - cy) * k), p, s]
os.makedirs(os.path.join(ROOT, "assets/battle"), exist_ok=True)
json.dump({"parts": PARTS, "points": flat}, open(os.path.join(ROOT, "assets/battle/dragon.json"), "w"), separators=(",", ":"))
by = {n: [(flat[i], flat[i + 1]) for i in range(0, len(flat), 4) if PARTS[flat[i + 2]] == n] for n in PARTS}
print(len(flat) // 4, "pontos")
for n, v in by.items():
    if v: print(n, len(v), min(a for a, _ in v), max(a for a, _ in v), min(b for _, b in v), max(b for _, b in v))
