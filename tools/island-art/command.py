"""Bake the colonial-era command post (ตึกบัญชาการ).

python3 tools/island-art/command.py -- OUTPUT_DIR   (needs the bpy module or Blender)
Then merge with: python3 tools/island-art/pack_tech.py OUTPUT_DIR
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
        bsdf.inputs['Roughness'].default_value=.88
    return m

def roof(x,y,z,w,d,h,col):
    # Hipped roof as a squashed four-sided cone.
    bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=1,radius2=.18,depth=h,location=(x,y,z+h/2))
    o=bpy.context.object;o.rotation_euler.z=math.pi/4
    o.scale=(w*.72,d*.72,1);o.data.materials.append(material(col))

# Stone plinth and steps.
box(0,0,.04,.84,.80,.08,'9c9a8e')
box(0,0,.10,.78,.74,.05,'b7b3a3')
for k in range(3):box(.02,-.40-k*.04,.035+k*.025*0,.30,.05,.07-k*.02,'c9c2ad')
# Main hall: whitewashed walls, timber band, terracotta roof.
box(.05,.06,.34,.62,.50,.44,'efe6d2')
box(.05,.06,.57,.65,.53,.04,'8a5a36')
roof(.05,.06,.59,.66,.56,.30,'c8643f')
# Arched doorway and shuttered windows on the visible faces.
box(.05,-.195,.24,.14,.02,.22,'5b3a24')
log((.05,-.20,.35),(.05,-.205,.35),.07,.07,'5b3a24',12)
for x in (-.16,.26):
    box(x,-.195,.40,.10,.02,.12,'3d5f6b');box(x-.07,-.20,.40,.03,.015,.13,'2f6f63');box(x+.07,-.20,.40,.03,.015,.13,'2f6f63')
for y in (-.06,.18):
    box(.365,y,.40,.02,.10,.12,'3d5f6b')
# Square watchtower with battlements and the kingdom flag.
box(-.24,.22,.55,.26,.26,.90,'cfc6ae')
box(-.24,.22,1.02,.30,.30,.05,'a59f8b')
for dx in (-.11,0,.11):
    for dy in (-.11,.11):box(-.24+dx,.22+dy,1.09,.06,.05,.09,'cfc6ae')
    box(-.24+dy,.22+dx,1.09,.05,.06,.09,'cfc6ae')
box(-.24,.093,.78,.07,.02,.12,'3d5f6b')
log((-.24,.22,1.05),(-.24,.22,1.62),.014,.012,'6b4a2c',8)
mesh('Flag',[(-.24,.22,1.60),(-.24,.53,1.56),(-.24,.53,1.40),(-.24,.22,1.44)],[(0,1,2,3)],['2f6f9f'])
mesh('Flag band',[(-.241,.22,1.535),(-.241,.53,1.495),(-.241,.53,1.465),(-.241,.22,1.505)],[(0,1,2,3)],['f2d27a'])
# Two field guns guarding the steps.
for x in (-.25,.33):
    for s in (-1,1):log((x+s*.06,-.40,.13),(x+s*.075,-.40,.13),.06,.06,'5b3b25',12)
    box(x,-.38,.14,.10,.12,.05,'7a5434')
    log((x,-.34,.18),(x,-.55,.21),.035,.028,'39424c',12)
# Crates of powder and a stacked musket rack.
box(.34,.30,.16,.10,.10,.10,'b07a45');box(.36,.18,.15,.08,.08,.08,'9b6a3c')
render('command',240,240,3,.70)
