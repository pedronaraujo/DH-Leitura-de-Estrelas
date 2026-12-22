"""Monta uma página única com as animações da batalha final, a partir dos mesmos arquivos do módulo.
Uso: python3 tools/build_simulation.py saida.html"""
import base64, json, re, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
rd = lambda p: (R / p).read_text()
b64 = lambda p: base64.b64encode((R / p).read_bytes()).decode()
fonts = re.sub(r"url\('\.\./([^']+)'\)", lambda m: f"url('data:font/woff2;base64,{b64(m[1])}')", rd('styles/fonts.css'))
js = '\n'.join(re.sub(r'^import .*$', '', rd(f'scripts/fx/{f}'), flags=re.M).replace('export ', '') for f in ('shader.mjs', 'dragon-data.mjs', 'stage.mjs'))
F = json.loads(rd('lang/pt-BR.json'))['LEITURA']['Final']
texts = json.dumps({'battle': {'title': F['banner']}, 'victory': {'title': F['victoryTitle'], 'sub': F['victorySub']}, 'defeat': {'title': F['defeatTitle'], 'sub': F['defeatSub']}}, ensure_ascii=False)
Path(sys.argv[1]).write_text(f'''<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Batalha Final — simulação</title>
<style>{fonts}
{rd('styles/stage.css')}
:root{{color-scheme:dark}}*{{box-sizing:border-box}}html,body{{margin:0;height:100%;background:#070c22;color:#f0f1ff;font:500 16px/1.4 'Alegreya Sans',sans-serif;overflow:hidden}}
body{{display:flex;flex-direction:column}}
.cena{{position:relative;flex:1;min-height:0;overflow:hidden;background:#5d5645}}
.cena .lbs{{position:absolute}}
.mapa{{position:absolute;inset:0;width:100%;height:100%}}
.barra{{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:12px 14px;background:#070c22}}
.barra button{{flex:0 1 auto;min-height:46px;padding:8px 18px;font:700 17px/1.15 'Alegreya Sans',sans-serif;color:#f0f1ff;background:rgb(150 168 232/.12);border:1px solid rgb(150 168 232/.3);border-radius:5px;cursor:pointer}}
.barra button:focus-visible{{outline:2px solid #f3d596;outline-offset:2px}}
#batalha{{background:#5a27b8;border-color:#a56bff}}#vitoria{{background:#f0c36a;border-color:#ffe2a2;color:#2a1804}}#derrota{{background:#0e5a3c;border-color:#4fe39b}}
[hidden]{{display:none!important}}
@media(max-width:600px){{.barra button{{flex:1 1 44%;font-size:16px;padding:8px 10px}}}}
</style></head><body>
<main class="cena">
<svg class="mapa" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-label="Mapa de batalha de exemplo">
<defs><pattern id="p" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="#6f6857"/><path d="M0 0H98V48H0zM50 50h48v48H50zM0 50h48v48H0z" fill="#7a7361"/><path d="M0 0H98V4H0zM50 50h48v4H50z" fill="#8a836f"/></pattern><radialGradient id="g"><stop offset=".3" stop-color="#1a140c" stop-opacity="0"/><stop offset="1" stop-color="#1a140c" stop-opacity=".75"/></radialGradient></defs>
<rect width="1600" height="900" fill="url(#p)"/><path d="M620 0h360v900H620z" fill="#6b2433"/><path d="M632 0h8v900h-8zM960 0h8v900h-8z" fill="#c39a4e"/>
<g fill="#4a4437"><circle cx="350" cy="200" r="62"/><circle cx="350" cy="700" r="62"/><circle cx="1250" cy="200" r="62"/><circle cx="1250" cy="700" r="62"/></g><g fill="#968e78"><circle cx="344" cy="192" r="50"/><circle cx="344" cy="692" r="50"/><circle cx="1244" cy="192" r="50"/><circle cx="1244" cy="692" r="50"/></g>
<rect width="1600" height="900" fill="url(#g)"/>
<g stroke="#efe0b4" stroke-width="5"><circle cx="650" cy="650" r="42" fill="#2f5a86"/><circle cx="780" cy="720" r="42" fill="#7c4a2a"/><circle cx="900" cy="640" r="42" fill="#3f6b45"/><circle cx="1010" cy="740" r="42" fill="#6c3f73"/></g><circle cx="800" cy="260" r="95" fill="#2a1259" stroke="#a56bff" stroke-width="7"/><path d="M745 262q55-52 110 0-55 42-110 0z" fill="#4fe39b"/><path d="M800 238q14 24 0 45-14-21 0-45z" fill="#0b0518"/></svg>
<div id="palco"></div></main>
<nav class="barra"><button id="batalha">Iniciar a Batalha Final</button><button id="vitoria">A Draconisa foi derrotada</button><button id="derrota">O Reinado da Draconisa continuará</button><button id="fechar" hidden>Fechar</button></nav>
<script type="module">
{js}
const S = new BattleStage(document.getElementById('palco'), {{ texts: {texts} }}), $ = id => document.getElementById(id);
S.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const go = k => {{ S.play(k); $('fechar').hidden = false; }};
$('batalha').onclick = () => go('battle'); $('vitoria').onclick = () => go('victory'); $('derrota').onclick = () => go('defeat');
$('fechar').onclick = () => {{ S.fade(900); $('fechar').hidden = true; }};
await Promise.race([Promise.all([document.fonts.load('700 60px Almendra'), document.fonts.load('italic 20px Alegreya')]), new Promise(r => setTimeout(r, 1500))]);
</script></body></html>''')
