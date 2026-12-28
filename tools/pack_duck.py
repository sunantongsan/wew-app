"""Trim the Blender renders in art/duck/raw into art/duck/sprites (webp) with ground anchors in meta.json."""
import json, math, pathlib
from PIL import Image
R=pathlib.Path(__file__).resolve().parent.parent; RAW=R/'art/duck/raw'; OUT=R/'art/duck/sprites'; OUT.mkdir(exist_ok=True)
COS=math.hypot(5,8)/math.hypot(5,8,5.6)
H={'hall':(1.35,4.6),'teapot':(.95,4.4),'sneaker':(.95,4.6),'popcorn':(.95,4.2),'jam':(1.0,3.8),'market':(1.15,4.4),'bulb':(1.75,5.0),'boat':(.6,3.4)}
for k in('corn','berry'):
    for i in range(3): H[f'{k}{i}']=(.5,4.4)
H.update({'cat0':(.8,4.4),'cat1':(1.0,4.4)})
meta={}
for n,(h,span) in H.items():
    im=Image.open(RAW/f'{n}.png').convert('RGBA'); s=im.width; box=im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox()
    u=s/span; meta[n]=dict(ax=round(s/2-box[0],1),ay=round(s/2+h*COS*u-box[1],1),u=round(u,3)); im.crop(box).save(OUT/f'{n}.webp',quality=86,method=6)
for p in list(RAW.glob('it_*.png'))+list(RAW.glob('ic_*.png')):
    if p.stem=='ic_jam': continue
    im=Image.open(p).convert('RGBA'); im.crop(im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox()).save(OUT/f'{p.stem}.webp',quality=86,method=6)
for tag in('n','m','muffs','sock','shades'):
    a=Image.new('RGBA',(150*8,300))
    for r,v in enumerate(('front','back')):
        for f in range(8): a.paste(Image.open(RAW/f'dk_{tag}_{v}_{f}.png').convert('RGBA'),(f*150,r*150))
    a.save(OUT/f'dk_{tag}.webp',quality=86,method=6)
u=150/2.75; meta['duck']=dict(ax=75,ay=round(75+1.16*COS*u,1),u=round(u,3))
Image.open(RAW/'kitchen.png').convert('RGB').save(OUT/'kitchen.webp',quality=84,method=6)
(OUT/'meta.json').write_text(json.dumps(meta))
