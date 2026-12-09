"""Bake the treasure-island bunker line (patch 134).

python3.11 tools/island-art/bunkers.py -- OUTPUT_DIR   (needs the bpy module or Blender)
Then merge with: python3 tools/island-art/pack_tech.py OUTPUT_DIR

Five defenses and one support building, same camera as every island building:
  fortMg      บังเกอร์ปืนกล     concrete pillbox, firing slit, machine gun
  fortGrenade บังเกอร์ระเบิดมือ  sandbag nest with grenade crates
  fortMortar  บังเกอร์ปืนครก    round sandbag pit, mortar tube on a bipod
  fortPit     หลุมเพาะทหาร      log-lined foxhole, helmets of the garrison
  fortQuarters บ้านพัก          corrugated half-round barracks
(The watchtower keeps its existing wooden lookout art.)
"""
from pathlib import Path
import math
here=Path(__file__).resolve().parent
exec(compile((here/'waterfront.py').read_text().split('# Close-set')[0],'waterfront.py','exec'))

_flat=material
def material(color):
    m=_flat(color)
    if m.node_tree and 'Principled BSDF' in m.node_tree.nodes:
        bsdf=m.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value=m.diffuse_color
        bsdf.inputs['Roughness'].default_value=.9
    return m

SAND=['c9b07a','bda36c','d4bd88','b39a62']
def bag(x,y,z,a,col=None):
    o=lump((x,y,z),(.085,.045,.04),col or rng.choice(SAND),True,2)
    o.rotation_euler.z=a
    return o
def bag_ring(cx,cy,r,z,count,layers=2,gap=None):
    for layer in range(layers):
        for j in range(count):
            a=(j+layer*.5)/count*TAU
            if gap and gap[0]<a<gap[1]:continue
            bag(cx+r*math.cos(a),cy+r*math.sin(a),z+layer*.07,a+math.pi/2)
def bag_row(x0,y0,x1,y1,z,count,layers=2):
    a=math.atan2(y1-y0,x1-x0)
    for layer in range(layers):
        for j in range(count):
            t=(j+.5+layer*.5*(j<count-1))/count
            bag(x0+(x1-x0)*t,y0+(y1-y0)*t,z+layer*.07,a)
def ground(r,col='9c8a5c'):
    log((0,0,0),(0,0,.03),r,r*.97,col,24)
def flag(x,y,z,col='2f6f9f'):
    log((x,y,z),(x,y,z+.55),.012,.01,'6b4a2c',8)
    mesh('Flag',[(x,y,z+.53),(x,y+.24,z+.50),(x,y+.24,z+.38),(x,y,z+.41)],[(0,1,2,3)],[col])
    mesh('Flag band',[(x-.001,y,z+.475),(x-.001,y+.24,z+.445),(x-.001,y+.24,z+.425),(x-.001,y,z+.455)],[(0,1,2,3)],['f2d27a'])
def helmet(x,y,z,col='5d6b3a'):
    lump((x+.012,y-.022,z-.02),(.036,.034,.04),'e0b48c',True,2)
    lump((x,y,z+.012),(.058,.058,.03),col,True,2)
    box(x+.01,y-.05,z-.03,.05,.012,.02,'4a3a2a')

# 1 · Machine-gun pillbox: poured concrete, a dark slit facing the beach, gun barrel out front.
ground(.47)
log((0,0,.03),(0,0,.36),.40,.36,'a7a596',8)
log((0,0,.36),(0,0,.42),.38,.30,'bdbaa8',8)
box(0,-.37,.23,.36,.06,.07,'262a2c')
log((0,-.30,.23),(0,-.62,.24),.024,.02,'31373c',10)
log((0,-.62,.24),(0,-.66,.24),.034,.034,'31373c',10)
box(0,-.25,.20,.10,.20,.07,'4a5056')
for x in (-.25,.25):box(x,-.33,.26,.10,.02,.05,'262a2c')
bag_row(-.46,-.30,-.20,-.50,.06,4,2)
bag_row(.20,-.50,.46,-.30,.06,4,2)
for a in (.3,1.4,2.6):lump((.26*math.cos(a),.26*math.sin(a),.42),(.09,.07,.025),'6f7d45',True,1)
flag(.18,.20,.42,'c94f3d')
render('fortMg',240,240,3,.70)

# 2 · Grenade nest: chest-high sandbag ring, plank roof on posts, open crates of grenades.
ground(.47,'a08c5d')
bag_ring(0,0,.36,.07,16,3,(4.35,5.1))
for x in (-.26,.26):
    for y in (-.22,.26):log((x,y,.05),(x,y,.52),.022,.02,'7a5434',8)
for j in range(6):box(-.27+j*.108,.02,.54,.10,.58,.03,('8f6a40','a07a4a')[j%2])
lump((0,.02,.58),(.30,.32,.03),'6f7d45',True,1)
for x,y in ((-.12,-.06),(.12,.08)):
    box(x,y,.11,.20,.13,.12,'9b6a3c')
    box(x,y,.175,.21,.14,.012,'7a5434')
    for k in range(3):lump((x-.06+k*.06,y,.20),(.028,.028,.036),'556b34',True,2)
lump((.24,-.24,.08),(.026,.026,.033),'556b34',True,2)
render('fortGrenade',240,240,3,.70)

# 3 · Mortar pit: round sandbag wall, tube angled to the sky on a bipod, shells stacked by the wall.
ground(.47,'9a865a')
log((0,0,.02),(0,0,.05),.30,.30,'6e5a3c',24)
bag_ring(0,0,.36,.07,18,2)
box(0,0,.07,.22,.22,.03,'7c7a70')
a,b=(0,.04,.09),(0,-.20,.50)
log(a,b,.045,.04,'3f4a3a',14)
log(b,(0,-.215,.525),.05,.05,'2c332a',14)
for s in (-1,1):log((s*.05,-.12,.30),(s*.12,-.16,.07),.012,.012,'4a5240',8)
for k in range(4):
    lump((.20,.12+k*.045,.10),(.025,.025,.06),'b8923e',True,2)
    lump((.20,.12+k*.045,.165),(.018,.018,.022),'4f5a40',True,1)
box(-.20,.15,.11,.14,.10,.09,'7a5434')
render('fortMortar',240,240,3,.70)

# 4 · Garrison foxhole: log-lined dugout sunk into the sand; helmets of the posted soldiers.
ground(.47,'a38f5f')
log((0,0,.03),(0,0,.034),.34,.30,'3a2e22',20)
for j in range(14):
    a=j/14*TAU
    log((.33*math.cos(a)-.05*math.sin(a),.30*math.sin(a)+.05*math.cos(a),.06),
        (.33*math.cos(a)+.05*math.sin(a),.30*math.sin(a)-.05*math.cos(a),.06),.035,.035,('8a5a36','7a4e2e')[j%2],8)
bag_ring(0,0,.40,.09,18,2,(4.4,5.0))
for x,y,c in ((-.14,-.06,'5d6b3a'),(.0,-.12,'667444'),(.15,-.04,'5d6b3a'),(-.05,.10,'55633a'),(.12,.13,'667444')):helmet(x,y,.13,c)
log((-.22,-.10,.13),(-.42,-.24,.15),.012,.012,'2c332a',8)
log((.20,-.14,.13),(.38,-.33,.15),.012,.012,'2c332a',8)
flag(-.26,.24,.10,'2f6f9f')
render('fortPit',240,240,3,.70)

# 5 · Quarters: corrugated half-round barracks on a timber deck, door and windows facing the camera.
ground(.47,'a5946a')
box(0,0,.045,.86,.60,.05,'8a6a44')
L=.80
for k in range(12):
    a0,a1=k/12*math.pi,(k+1)/12*math.pi
    r=.27
    mesh('Roof',[(-L/2,r*math.cos(a0),.07+r*math.sin(a0)),(L/2,r*math.cos(a0),.07+r*math.sin(a0)),
                (L/2,r*math.cos(a1),.07+r*math.sin(a1)),(-L/2,r*math.cos(a1),.07+r*math.sin(a1))],[(0,1,2,3)],[('8f9a8e','7d887c')[k%2]])
for x in (-L/2,L/2):
    pts=[(x,.27*math.cos(k/12*math.pi),.07+.27*math.sin(k/12*math.pi)) for k in range(13)]
    mesh('End wall',pts,[tuple(range(13))],['b5b9a8'])
box(-L/2-.005,0,.17,.02,.12,.20,'5b3a24')
box(-L/2-.006,-.17,.17,.02,.07,.07,'3d5f6b');box(-L/2-.006,.17,.17,.02,.07,.07,'3d5f6b')
for x in (-.2,.05,.28):box(x,-.235,.20,.10,.03,.06,'3d5f6b')
bag_row(-.42,-.36,-.12,-.40,.06,3,1)
bag_row(.12,-.40,.42,-.36,.06,3,1)
log((.30,.18,.34),(.30,.18,.78),.008,.006,'4b4f52',6)
lump((.30,.18,.78),(.02,.02,.02),'d14a3a',True,1)
flag(-.44,.30,.05,'2f6f9f')
render('fortQuarters',240,240,3,.70)
