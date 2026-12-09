"""Pack the Clash-style soldiers (soldiers.py) into the game's ART table.

python3 tools/island-art/pack_soldiers.py OUTPUT_DIR
Writes one fight sheet per soldier (rows = crew_cast.FIGHT, 8 frames) plus a small HUD portrait,
replacing the line that follows '// Fight sheets for the soldiers' in index.html.
"""
import base64, io, json, math, sys
from pathlib import Path
from PIL import Image
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from crew_cast import FIGHT as BASE, TILE, FOCUS, SCALE
FIGHT=BASE+('prone','prone-back','crawl','crawl-back')
SOLDIERS=('trooper','captain','gunner','sniper','grenadier','medic','guard')
folder=Path(sys.argv[1]);art={}
def enc(im,q):
    buf=io.BytesIO();im.save(buf,'WEBP',quality=q,method=6);return 'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()
for model in SOLDIERS:
    sheet=Image.new('RGBA',(TILE*8,TILE*len(FIGHT)))
    for row,move in enumerate(FIGHT):
        for frame in range(8):
            with Image.open(folder/f'cast-{model}-{move}-{frame}.png') as im:sheet.paste(im,(TILE*frame,TILE*row))
    art['sold_'+model]={'src':enc(sheet,80),'moves':list(FIGHT),'size':TILE,'anchor':.5+FOCUS*math.cos(math.radians(49))/SCALE}
    with Image.open(folder/f'portrait-{model}.png') as im:art['sold_'+model+'_face']={'src':enc(im.convert('RGBA'),85)}
page=here.parents[1]/'app/src/main/assets/index.html'
lines=page.read_text().split('\n')
k=next(i for i,l in enumerate(lines) if l.startswith('// Fight sheets for the soldiers'))
lines[k+1]='Object.assign(ART,'+json.dumps(art,separators=(',',':'))+');'
page.write_text('\n'.join(lines))
print('packed',len(lines[k+1]))
