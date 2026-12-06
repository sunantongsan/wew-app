"""Bake the cargo airport on reclaimed land and its cargo plane (patch 86).

python3 tools/island-art/airport.py -- OUTPUT_DIR   (needs the bpy module or Blender)
Rendered with the ground origin at the picture centre (focus 0). Blender +X runs along the game's +x
cell axis, Blender +Y points back toward the island (the game's -y axis). One tile is 0.85 units.
"""
from pathlib import Path
import math
here=Path(__file__).resolve().parent
exec(compile((here/'render.py').read_text().split('def coast')[0],'render.py','exec'))

_flat=material
def material(color):
    m=_flat(color)
    if m.node_tree and 'Principled BSDF' in m.node_tree.nodes:
        bsdf=m.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value=m.diffuse_color
        bsdf.inputs['Roughness'].default_value=.86
    return m
def box(x,y,z,w,d,h,col,bevel=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    o=bpy.context.object
    for v in o.data.vertices:
        for a,s in enumerate((w,d,h)):v.co[a]*=s
    o.data.materials.append(material(col))
    if bevel:
        m=o.modifiers.new('b','BEVEL');m.width=bevel;m.segments=2
    return o
def tube(x,y,z,h,r1,r2,col,verts=20):return log((x,y,z),(x,y,z+h),r1,r2,col,verts)

T=.85
L=14*T            # pad length along the runway
D=3.4*T           # pad depth
TOP=.12           # pad surface height

# ---------- Airport on reclaimed land ----------
# Seawall and pad.
box(0,0,TOP/2-.08,L+.16,D+.16,TOP+.12,'8d8a80',.04)
box(0,0,TOP/2,L,D,TOP,'cdbf98',.03)
for k in range(70):
    a=k/70
    for side in (-1,1):
        lump((-L/2+a*L,side*(D/2+.07),.02),(.09,.07,.06),('8d8a80','a39d8c','7d7a72')[k%3])
    if k%5==0:
        for side in (-1,1):lump((side*(L/2+.07),-D/2+(k/70)*D,.02),(.07,.09,.06),'8d8a80')
# Runway on the seaward side, with markings and edge lights.
ry=-.95*T
box(0,ry,TOP+.012,L-.5,.95*T,.024,'3e4247',.0)
for k in range(15):box(-L/2+1.2+k*.68,ry,TOP+.026,.34,.04,.004,'f4f4ee',0)
for end in (-1,1):
    for s in range(6):box(end*(L/2-.55),ry-.33+s*.13,TOP+.026,.36,.06,.004,'f4f4ee',0)
    box(end*(L/2-1.0),ry,TOP+.026,.06,.8*T,.004,'f4f4ee',0)
for k in range(18):
    for side in (-1,1):tube(-L/2+.4+k*(L-.8)/17,ry+side*.5*T,TOP,.04,.018,.018,'f2d27a',6)
# Taxiway and apron toward the island.
box(0,-.05*T,TOP+.008,L-1.6,.42*T,.016,'5a5f66',0)
for k in range(24):box(-L/2+1.0+k*.48,-.05*T,TOP+.018,.22,.02,.003,'f2c23a',0)
for x in (-L/2+1.3,L/2-1.3):box(x,-.5*T,TOP+.008,.42*T,.6*T,.016,'5a5f66',0)
box(.6,.95*T,TOP+.006,L*.62,1.3*T,.012,'b9bcbf',0)
# Cargo terminal with loading doors and a blue roof.
box(-1.4,1.15*T,TOP+.32,2.6,.75*T,.62,'e8ecef')
box(-1.4,1.15*T,TOP+.65,2.66,.8*T,.06,'2f6f9f')
for k in range(5):box(-2.4+k*.5,1.15*T-.33*T-.005,TOP+.22,.34,.01,.36,'8d9399',.004)
box(-1.4,1.15*T-.33*T-.006,TOP+.53,1.1,.008,.1,'2f6f9f',.003)
# Hangar: a long arched roof.
bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.62,depth=1.7,location=(2.9,1.15*T,TOP))
h=bpy.context.object;h.rotation_euler=(math.pi/2,0,math.pi/2);h.data.materials.append(material('aeb7bd'))
box(2.9,1.15*T-.86,TOP+.25,.02,.02,.02,'aeb7bd',0)
box(2.05,1.15*T,TOP+.28,.02,1.0,.5,'5c6f7a',.004)
# Control tower.
tx,ty=5.0,1.25*T
tube(tx,ty,TOP,1.25,.16,.13,'e9edf0',16)
tube(tx,ty,TOP+1.25,.2,.3,.3,'5fb6d6',16)
tube(tx,ty,TOP+1.45,.05,.34,.34,'4a5a62',16)
tube(tx,ty,TOP+1.5,.25,.015,.015,'8d9399',6)
lump((tx,ty,TOP+1.77),(.035,.035,.035),'e2483d')
# Container stacks and fuel tanks on the apron.
cols=('d9532f','2f6f9f','3f8a3c','e3b544','8a5a36')
for r in range(2):
    for c in range(4):
        for z in range(1+(r+c)%3):box(-4.5+c*.42,.7*T+r*.32,TOP+.1+z*.17,.38,.28,.16,cols[(r*4+c+z)%5],.01)
for k,x in enumerate((.6,1.05)):tube(x,1.35*T,TOP,.36,.2,.2,'f4f0e6',18);tube(x,1.35*T,TOP+.36,.03,.12,.12,'c9ccd0',14)
# Windsock.
tube(-L/2+.6,-.25*T,TOP,.7,.012,.012,'8d9399',6)
log((-L/2+.6,-.25*T,TOP+.66),(-L/2+.9,-.25*T,TOP+.62),.05,.025,'f07b3c',10)
# Causeway back to the island.
for k in range(5):
    y=D/2+.05+k*.62
    box(0,y+.31,TOP/2-.04,1.0,.64,TOP+.08,'a7a08a',.03)
    box(0,y+.31,TOP+.008,.62,.64,.016,'5a5f66',0)
    box(0,y+.31,TOP+.018,.04,.3,.003,'f2c23a',0)
    for side in (-1,1):lump((side*.55,y+.31,.0),(.08,.12,.06),'8d8a80')
render('airport',1200,1200,15,0)

# ---------- Cargo plane (nose toward +X) ----------
body='f2f4f6';stripe='2f6f9f'
log((-.62,0,.32),(.56,0,.32),.13,.13,body,20)
log((.56,0,.32),(.74,0,.3),.13,.05,body,20)
log((-.62,0,.33),(-.84,0,.42),.12,.04,body,16)
box(.6,0,.39,.1,.17,.05,'3d4a52',.01)
box(-.05,0,.3,.9,.012,.06,stripe,0)
mesh('wing',[(.18,-.06,.36),(-.12,-.06,.36),(-.32,-.95,.33),(-.18,-.95,.33),(.18,.06,.36),(-.12,.06,.36),(-.32,.95,.33),(-.18,.95,.33)],
     [(0,1,2,3),(4,7,6,5)],[body])
for y in (-.36,-.64,.36,.64):log((.06-abs(y)*.18,y,.25),(-.16-abs(y)*.18,y,.25),.055,.05,'c9ccd0',12)
mesh('tailplane',[(-.66,0,.44),(-.82,0,.44),(-.9,-.34,.45),(-.82,-.34,.45),(-.9,.34,.45),(-.82,.34,.45)],[(0,1,2,3),(0,5,4,1)],[body])
mesh('fin',[(-.62,0,.42),(-.86,0,.44),(-.92,0,.78),(-.8,0,.78)],[(0,1,2,3)],[stripe])
for x,y in ((.48,0),(-.12,-.12),(-.12,.12)):tube(x,y,.0,.2,.012,.012,'5b636b',6);lump((x,y,.04),(.04,.025,.04),'2b3238',True)
render('cargoPlane',300,300,3.75,0)
