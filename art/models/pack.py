"""Pack Blender output into the game's transparent WebPs, then run tools/build.py."""
import os
from pathlib import Path
from PIL import Image

source = Path(os.environ.get('ISLAND_RENDER_DIR', '/tmp/island-renders'))
sprites = Path(__file__).resolve().parents[1] / 'sprites'
bounds = {'camp':(156,149),'hut':(155,166),'smith':(165,166),'pier':(160,171),
          'fishpond':(108,85),'lookout':(110,183),'site':(108,102)}


def save(image, name):
    image.save(sprites / (name+'.webp'),quality=88,method=6)


for name,(width,height) in bounds.items():
    full=Image.open(source/(name+'.png')).convert('RGBA')
    crop=full.getchannel('A').getbbox()
    full=full.crop(crop)
    ratio=min(2*width/full.width,2*height/full.height)
    size=tuple(round(v*ratio) for v in full.size)
    save(full.resize(size, Image.Resampling.LANCZOS),name)
    if name not in ('site','camp'):
        strip=Image.new('RGBA',(size[0]*3,size[1]))
        for i,stage in enumerate(('base','shell','crown')):
            layer=Image.open(source/f'{name}-{stage}.png').convert('RGBA')
            strip.paste(layer.crop(crop).resize(size,Image.Resampling.LANCZOS),(i*size[0],0))
        save(strip,name+'Parts')

for name,rows in [('worker',10),('survivor',7)]:
    tile=208 if name=='worker' else 160
    sheet=Image.new('RGBA',(tile*8,tile*rows))
    for row in range(rows):
        for col in range(8):
            frame=Image.open(source/f'{name}-{row}-{col}.png').convert('RGBA')
            sheet.paste(frame.resize((tile,tile),Image.Resampling.LANCZOS),(col*tile,row*tile))
    save(sheet,name)
