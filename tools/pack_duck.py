"""Trim the Blender renders in art/duck/raw into art/duck/sprites (webp) with ground anchors in meta.json."""
import json, math, pathlib
from PIL import Image
R=pathlib.Path(__file__).resolve().parent.parent; RAW=R/'art/duck/raw'; OUT=R/'art/duck/sprites'; OUT.mkdir(exist_ok=True)
COS=math.hypot(5,8)/math.hypot(5,8,5.6)
H={'hall':(1.35,4.6),'teapot':(.95,4.4),'sneaker':(.95,4.6),'popcorn':(.95,4.2),'jam':(1.0,3.8),'market':(1.15,4.4),'bulb':(1.75,5.0),'boat':(.6,3.4)}
for k in('corn','berry'):
    for i in range(3): H[f'{k}{i}']=(.5,4.4)
H.update({'mug':(.95,3.7),'carton':(1.6,5.0),'toaster':(.95,4.2),'fountain':(.7,4.2),'books':(1.1,4.4),'telly':(1.2,4.6),'clock':(1.7,5.2),'tin':(1.05,4.2),'wheel':(1.75,5.4),'lamp':(.95,2.7),'planter':(.45,1.8),'bench':(.4,1.9)})
for k in('car_x','car_y','car_x2','car_y2'): H[k]=(.5,2.4)
H.update({'sling':(1.35,4.6),'yarn':(1.2,4.5),'sponge':(.85,4.2),'wave':(1.2,7.2)})
for k in range(4): H[f'gull{k}']=(1.0,4.6)
for k in range(6): H[f'cw{k}']=(1.7,5.6)
H.update({'battery':(1.25,4.4),'fan':(1.7,5.2),'faucet':(1.25,4.4),'bottle':(1.65,5.2),'guard':(1.05,4.0),'assist':(1.15,4.4),'washer':(1.55,5.2),'blender':(1.5,5.0),'harbor':(1.5,5.0),'ship':(1.1,4.8)})
for k in range(6): H[f'tc{k}']=(1.7,5.6)
H.update({'airport':(1.4,4.9),'plane':(1.0,4.0),'golden':(1.8,5.2),'balloon':(2.2,5.6)})
H.update({'cat0':(.8,4.4),'cat1':(1.0,4.4),'tourboat':(1.0,5.2),'gift0':(.95,3.6),'gift1':(1.2,4.2)})
for k in('lantern','pyramid','tower','toucan','liberty','rocket'): H['sv_'+k]=(1.05,2.9)
# only what has been rendered is repacked; everything else keeps its old sprite
meta=json.loads((OUT/'meta.json').read_text()) if (OUT/'meta.json').exists() else {}
for n,(h,span) in H.items():
    if not (RAW/f'{n}.png').exists(): continue
    im=Image.open(RAW/f'{n}.png').convert('RGBA'); s=im.width; box=im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox()
    u=s/span; meta[n]=dict(ax=round(s/2-box[0],1),ay=round(s/2+h*COS*u-box[1],1),u=round(u,3)); im.crop(box).save(OUT/f'{n}.webp',quality=86,method=6)
for p in list(RAW.glob('it_*.png'))+list(RAW.glob('ic_*.png')):
    if p.stem=='ic_jam': continue
    im=Image.open(p).convert('RGBA'); im.crop(im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox()).save(OUT/f'{p.stem}.webp',quality=86,method=6)
for tag in('n','m','muffs','sock','shades','a','g','t1','t2','t3'):
    if not (RAW/f'dk_{tag}_back_7.png').exists(): continue
    a=Image.new('RGBA',(150*8,300))
    for r,v in enumerate(('front','back')):
        for f in range(8): a.paste(Image.open(RAW/f'dk_{tag}_{v}_{f}.png').convert('RGBA'),(f*150,r*150))
    a.save(OUT/f'dk_{tag}.webp',quality=86,method=6)
u=150/2.75; meta['duck']=dict(ax=75,ay=round(75+1.16*COS*u,1),u=round(u,3))
if (RAW/'kitchen.png').exists(): Image.open(RAW/'kitchen.png').convert('RGB').save(OUT/'kitchen.webp',quality=84,method=6)
(OUT/'meta.json').write_text(json.dumps(meta))
