"""Build app/src/main/assets/index.html from src/game.html and art/duck/sprites (one file, for the in-app patch system).

    python tools/build.py
"""
import base64, json, pathlib, re, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent
SPR, SRC = ROOT/'art/duck/sprites', ROOT/'src/game.html'
OUT = ROOT/'app/src/main/assets/index.html'

def grass(path, cell=16):
    """Rows of 1/0: where the island is flat ground a building can stand on."""
    im = Image.open(path).convert('RGBA'); w, h = im.width//cell, im.height//cell
    sm = im.resize((w, h), Image.BOX); g = [[0]*w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            r, gg, b, a = sm.getpixel((x, y))
            g[y][x] = int(a > 240 and gg > r+12 and gg > b+55 and gg > 150)
    keep, todo, seen = [[0]*w for _ in range(h)], [(w//2, h//2)], set()
    while todo:                                   # only the meadow, not the bushes on the rocks
        x, y = todo.pop()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h) or not g[y][x]: continue
        seen.add((x, y)); keep[y][x] = 1; todo += [(x+1, y), (x-1, y), (x, y+1), (x, y-1)]
    return {'c': cell, 'rows': [''.join(map(str, r)) for r in keep]}

def main():
    art = {p.stem: 'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in sorted(SPR.glob('*.webp'))}
    html = SRC.read_text(encoding='utf-8')
    if '/*__ASSETS__*/' not in html: sys.exit('src/game.html has no /*__ASSETS__*/ marker')
    html = html.replace('/*__ASSETS__*/', 'const ART='+json.dumps(art)+';\nconst META='+(SPR/'meta.json').read_text()+';\nconst MASK='+json.dumps(grass(SPR/'terrain.webp'))+';')
    html = html.replace('/*__ACCOUNT__*/', (ROOT/'src/account.js').read_text(encoding='utf-8'))
    OUT.write_text(html, encoding='utf-8')
    if '--web' in sys.argv:
        web = ROOT/'release/web/index.html'
        web.parent.mkdir(parents=True, exist_ok=True)
        web_icon = base64.b64encode((ROOT/'app/src/main/res/mipmap-xxxhdpi/island_icon.png').read_bytes()).decode()
        web_html = html.replace('<head>', '<head><meta name="browser-release" content="1"><link rel="icon" type="image/png" href="data:image/png;base64,'+web_icon+'">', 1).replace('<title>Duck Village หมู่บ้านเป็ด</title>', '<title>Duck Village: City Builder</title>')
        web_html = re.sub(r"const NET='[^']+',NKEY='[^']+';", "const NET='',NKEY='';", web_html, count=1)
        web.write_text(web_html, encoding='utf-8')
    print(OUT.name, len(html)//1024, 'KB', 'version', re.search(r'game-version" content="(\d+)"', html).group(1))
if __name__ == '__main__': main()
