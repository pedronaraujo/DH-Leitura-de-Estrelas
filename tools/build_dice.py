"""Gera as faces, mapas de brilho e a textura dos dados estrelados (Dice So Nice).
Uso: python3 tools/build_dice.py  -> assets/dice/*.png"""
import math, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'dice'
OUT.mkdir(parents=True, exist_ok=True)
FONT = '/usr/share/fonts/truetype/google-fonts/ofl/cardo/Cardo-Bold.ttf'
S = 256

def sparkle(d, x, y, r, fill):
    """Estrela de quatro pontas."""
    w = r * 0.22
    pts = [(x, y - r), (x + w, y - w), (x + r, y), (x + w, y + w), (x, y + r), (x - w, y + w), (x - r, y), (x - w, y - w)]
    d.polygon(pts, fill=fill)

def glow_layer(draw_fn, blur):
    base = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(base))
    return base.filter(ImageFilter.GaussianBlur(blur)), base

def face(n):
    rnd = random.Random(1000 + n)
    font = ImageFont.truetype(FONT, 150)
    stars = []
    # pequenas estrelas nos cantos, longe do número
    for _ in range(5):
        while True:
            x, y = rnd.uniform(28, S - 28), rnd.uniform(28, S - 28)
            far = all((x - a) ** 2 + (y - b) ** 2 > 34 ** 2 for a, b, _ in stars)
            if far and (abs(x - S / 2) > 62 or abs(y - S / 2) > 70):
                break
        stars.append((x, y, rnd.uniform(5, 11)))

    def draw_all(d, num_fill, star_fill):
        d.text((S / 2, S / 2 + 6), str(n), font=font, anchor='mm', fill=num_fill)
        for x, y, r in stars:
            sparkle(d, x, y, r, star_fill)
            d.ellipse((x - 1.6, y - 1.6, x + 1.6, y + 1.6), fill=(255, 255, 255, 255))

    halo, _ = glow_layer(lambda d: draw_all(d, (190, 170, 255, 255), (190, 200, 255, 255)), 9)
    crisp = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    draw_all(ImageDraw.Draw(crisp), (250, 247, 255, 255), (235, 240, 255, 255))
    label = Image.alpha_composite(halo, crisp)
    label.save(OUT / f'face-{n}.png')
    # mapa emissivo: o que brilha fica claro sobre preto
    em = Image.new('RGB', (S, S), (0, 0, 0))
    em.paste(label, mask=label.split()[3])
    em.save(OUT / f'emissive-{n}.png')

def sky_texture():
    rnd = random.Random(7)
    img = Image.new('RGBA', (512, 512), (10, 12, 34, 255))
    neb = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    d = ImageDraw.Draw(neb)
    for _ in range(14):
        x, y, r = rnd.uniform(0, 512), rnd.uniform(0, 512), rnd.uniform(60, 160)
        c = rnd.choice([(90, 50, 160, 60), (40, 70, 160, 55), (120, 60, 170, 45)])
        d.ellipse((x - r, y - r, x + r, y + r), fill=c)
    img = Image.alpha_composite(img, neb.filter(ImageFilter.GaussianBlur(40)))
    d = ImageDraw.Draw(img)
    for _ in range(420):
        x, y = rnd.uniform(0, 512), rnd.uniform(0, 512)
        a = rnd.randint(70, 255); r = rnd.choice([0.6, 0.8, 1.0, 1.3])
        d.ellipse((x - r, y - r, x + r, y + r), fill=(235, 235, 255, a))
    img.save(OUT / 'sky-texture.png')
    # bump: estrelas levemente em relevo
    img.convert('L').save(OUT / 'sky-bump.png')

for n in range(1, 7):
    face(n)
sky_texture()
print('ok')
