"""Build app/src/main/assets/index.html from src/game.html.

Inlines every sprite in art/sprites as a data URL and the beach/inland grid of the
island render, so the game stays one file that the in-app patch system can download.

    python tools/build.py
"""
import base64
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from terrain_mask import classify  # noqa: E402

SPRITES = ROOT / 'art' / 'sprites'
SRC = ROOT / 'src' / 'game.html'
OUT = ROOT / 'app' / 'src' / 'main' / 'assets' / 'index.html'


def main():
    art = {}
    for p in sorted(SPRITES.glob('*.webp')):
        art[p.stem] = 'data:image/webp;base64,' + base64.b64encode(p.read_bytes()).decode()
    mask = classify(SPRITES / 'terrain.webp')
    html = SRC.read_text(encoding='utf-8')
    blob = 'const ART=' + json.dumps(art) + ';\nconst MASK=' + json.dumps(mask) + ';'
    if '/*__ASSETS__*/' not in html:
        sys.exit('src/game.html has no /*__ASSETS__*/ marker')
    html = html.replace('/*__ASSETS__*/', blob)
    version = re.search(r'<meta name="game-version" content="(\d+)">', html)
    OUT.write_text(html, encoding='utf-8')
    print(f'wrote {OUT.relative_to(ROOT)} · {len(html) // 1024} KB · {len(art)} sprites · game-version {version.group(1)}')


if __name__ == '__main__':
    main()
