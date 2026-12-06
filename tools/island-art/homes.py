"""Bake the islanders' homes, one per era (patch 68).

python3 tools/island-art/homes.py -- OUTPUT_DIR   (needs the bpy module or Blender)
Then merge with: python3 tools/island-art/pack_tech.py OUTPUT_DIR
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
def roof(x,y,z,w,d,h,col):
    # Gable roof running along x.
    mesh('roof',[(x-w/2,y-d/2,z),(x+w/2,y-d/2,z),(x+w/2,y,z+h),(x-w/2,y,z+h),(x-w/2,y+d/2,z),(x+w/2,y+d/2,z)],
         [(0,1,2,3),(3,2,5,4),(0,3,4),(1,5,2)],[col])
def hip(x,y,z,w,d,h,col):
    bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=1,radius2=.12,depth=h,location=(x,y,z+h/2))
    o=bpy.context.object;o.rotation_euler.z=math.pi/4;o.scale=(w*.72,d*.72,1);o.data.materials.append(material(col))
def ground(col='8fbf6a',w=.84,d=.84):box(0,0,.02,w,d,.04,col,.01)['ground']=1
def fence(r=.4,col='a8794a'):
    for k in range(9):
        t=-r+k*2*r/8
        for x,y in ((t,-r),(t,r),(-r,t),(r,t)):tube(x,y,.03,.16,.018,.016,col,6)
    for z in (.1,.16):
        for a,b in (((-r,-r),(r,-r)),((-r,r),(r,r)),((-r,-r),(-r,r)),((r,-r),(r,r))):log((a[0],a[1],z),(b[0],b[1],z),.012,.012,col,6)
def house(x,y,w,d,h,wall,rf,rh=.2):
    box(x,y,.04+h/2,w,d,h,wall);roof(x,y,.04+h,w+.08,d+.1,rh,rf)
def door(x,y,col='5b3a24'):box(x,y,.13,.1,.015,.18,col,.005)
def window(x,y,z,col='3d6f86'):box(x,y,z,.09,.015,.08,col,.004)
# Patch 82: everything standing on the plate is grown (wider and much taller) so these buildings
# hold their own next to the original ones; the plate itself keeps its size.
GROW=(1.15,1.15,1.5)
def grow():
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH' or o.get('ground'):continue
        o.location=(o.location.x*GROW[0],o.location.y*GROW[1],.04+(o.location.z-.04)*GROW[2])
        o.scale=(o.scale.x*GROW[0],o.scale.y*GROW[1],o.scale.z*GROW[2])
def bake(name):grow();render(name,240,240,3,.70)


# ---------- Homes for the islanders (patch 68) ----------
# Cottage: thatched roof, flower garden, washing line.
ground('8cc26c')
box(-.02,.06,.15,.36,.3,.22,'efe0c2');roof(-.02,.06,.26,.42,.38,.16,'d9b45c')
door(-.08,-.095,'7a4a2a');window(.08,-.095,.17,'6aa0b8')
for k in range(6):lump((-.3+k*.1,-.3,.05),(.035,.035,.03),('f28fb3','fff2a8','b48ef0')[k%3])
tube(.28,-.05,.04,.22,.01,.01,'6b4a2c',6);tube(.28,.25,.04,.22,.01,.01,'6b4a2c',6)
for k in range(3):box(.28,.0+k*.09,.2,.01,.06,.07,('f4f0e6','8fc1e3','f2a65a')[k],0)
bake('cottage')
# Brick townhouses: two joined two-storey homes.
ground('a9ab8f')
for x,col,rf in ((-.15,'b8664a','5d4037'),(.15,'c9835e','6b3a2c')):
    box(x,.05,.24,.28,.36,.4,col);roof(x,.05,.44,.3,.42,.14,rf)
    door(x,-.135,'4a2e1e');window(x,-.135,.34,'3d6f86')
    box(x,-.15,.27,.2,.04,.015,'4a3a2a',.003)
tube(.24,.18,.5,.1,.025,.025,'7a4a3a',8)
bake('townhouse')
# Condominium tower with balconies and a rooftop garden.
ground('a2aeb5')
box(0,.02,.5,.4,.36,.92,'e9edf0',.015)
for f in range(6):
    z=.14+f*.15
    box(0,-.165,z,.34,.04,.012,'9aa7ae',.003)
    for x in (-.1,.1):box(x,-.163,z+.06,.12,.008,.08,'5fa8c8',.003)
box(0,.02,.97,.42,.38,.03,'8d9399')
for k in range(4):lump((-.12+k*.08,.08,1.0),(.035,.035,.03),'5fa24a')
box(.18,-.17,.07,.1,.02,.1,'3d4a52',.004)
bake('condo')
# Colonial villa: white columns, veranda, tiled hip roof.
ground('b3c07e')
box(0,.06,.22,.56,.38,.34,'f4efe4');hip(0,.06,.39,.64,.46,.2,'b5533c')
box(0,-.18,.05,.6,.12,.03,'d9cfbd')
for x in (-.24,-.12,0,.12,.24):tube(x,-.22,.06,.3,.02,.02,'faf7f0',10)
box(0,-.2,.37,.62,.1,.03,'e8e0cf')
door(0,-.135,'6b4a2c')
for x in (-.18,.18):window(x,-.135,.24,'3d6f86')
for k in range(5):lump((-.3+k*.15,-.33,.05),(.04,.04,.035),'5c9a46')
bake('villa')
