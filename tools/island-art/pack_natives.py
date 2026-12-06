"""Pack native and chief fight poses into ART entries shaped like the crew cast sheets."""
import base64, io, json, math, sys
from pathlib import Path
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parent))
from crew_cast import FIGHT, TILE, FOCUS, SCALE, NATIVES

folder=Path(sys.argv[1]);art={}
for model in NATIVES:
    poses=Image.new('RGBA',(TILE*8,TILE*len(FIGHT)))
    for row,move in enumerate(FIGHT):
        for frame in range(8):
            with Image.open(folder/f'cast-{model}-{move}-{frame}.png') as im:poses.paste(im,(TILE*frame,TILE*row))
    poses.save(folder/f'{model}-sheet.png')
    buf=io.BytesIO();poses.save(buf,'WEBP',quality=85,method=6)
    art[model]={'src':'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode(),'moves':list(FIGHT),'size':TILE,
                'anchor':.5+FOCUS*math.cos(math.radians(49))/SCALE}
print(json.dumps(art))
