"""python tools/island-art/pack_airport.py <airport render output>
Merge airport.png and cargoPlane.png into ART. They were rendered with focus 0, so the ground
origin sits at the picture centre; offsets are from that point in game pixels."""
import base64,io,json,re,sys
from pathlib import Path
from PIL import Image
folder=Path(sys.argv[1])
page=Path(__file__).resolve().parents[2]/'app/src/main/assets/index.html'
ORTHO={'airport':15,'cargoPlane':3.75}
text=page.read_text()
m=re.search(r'/\* baked art \*/\nconst ART = (.*?);\n/\* end art \*/',text,re.S)
art=json.loads(m.group(1))
for name,ortho in ORTHO.items():
    im=Image.open(folder/(name+'.png')).convert('RGBA')
    box=im.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox()
    crop=im.crop(box);px=im.width
    scale=64/2**.5*ortho/px*1.18
    s=io.BytesIO();crop.save(s,'WEBP',quality=86,method=6)
    art[name]={'src':'data:image/webp;base64,'+base64.b64encode(s.getvalue()).decode(),
               'x':round((box[0]-px/2)*scale,2),'y':round((box[1]-im.height/2)*scale,2),
               'w':round(crop.width*scale,2),'h':round(crop.height*scale,2)}
    print(name,art[name]['x'],art[name]['y'],art[name]['w'],art[name]['h'],len(s.getvalue()))
page.write_text(text[:m.start(1)]+json.dumps(art,separators=(',',':'),ensure_ascii=False)+text[m.end(1):])
