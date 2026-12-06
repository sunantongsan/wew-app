"""Bake 16 more buildings, four per era (patch 67).

python3 tools/island-art/eras_more.py -- OUTPUT_DIR   (needs the bpy module or Blender)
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

# ---------- Farming era ----------
# Beehives among flowers.
ground('8cc26c')
for x,y in ((-.2,-.1),(.08,-.18),(.22,.12),(-.1,.2)):
    box(x,y,.1,.16,.14,.12,'f4ead2');box(x,y,.19,.17,.15,.05,'e3b544');box(x,y,.245,.19,.17,.04,'b98a4c')
    box(x,y-.072,.08,.06,.01,.02,'3a2a1a',.002)
for k in range(14):
    a=k*2.4;r=.18+(k%4)*.06
    lump((r*math.cos(a),r*math.sin(a),.06),(.03,.03,.03),('f28fb3','fff2a8','b48ef0','f6a15a')[k%4])
for k in range(5):lump((-.3+k*.15,.32-k*.08,.32+(k%2)*.05),(.018,.014,.014),'f5c542')
bake('beehive')
# Freshwater fish pond with a little jetty.
ground('86bd66')
tube(0,0,.03,.03,.36,.36,'9c8460',28);tube(0,0,.05,.012,.32,.32,'4fa6c8',28)
for a in range(0,360,40):lump((.34*math.cos(math.radians(a)),.34*math.sin(math.radians(a)),.06),(.05,.04,.03),('8d8a80','a39d8c')[a%80==0])
box(.18,-.27,.07,.22,.09,.02,'b07a45');tube(.28,-.31,.0,.1,.012,.012,'7a5434',6)
for x,y in ((-.1,.05),(.1,.1),(-.02,-.12)):lump((x,y,.065),(.05,.02,.012),'f08a3c',True)
for k in range(6):tube(-.3+k*.03,.18+k*.02,.04,.18,.008,.004,'5f8f3c',5)
bake('fishpond')
# Pig pen: mud wallow, little shelter, three pigs.
ground('92c06a');fence(.35)
tube(.05,-.05,.04,.012,.22,.18,'7a5a3c',20)
box(-.22,.22,.12,.26,.16,.16,'b07a45');roof(-.22,.22,.2,.32,.24,.1,'c8643f')
def pig(x,y,face):
    lump((x,y,.09),(.1,.065,.06),'f0a6b0',True);lump((x+face*.09,y,.11),(.045,.045,.045),'f0a6b0',True)
    lump((x+face*.13,y,.105),(.015,.022,.018),'d97e8c',True)
    for dx in (-.05,.05):
        for dy in (-.03,.03):tube(x+dx,y+dy,.02,.05,.014,.014,'e08e9a',6)
pig(-.05,-.08,1);pig(.15,.05,-1);pig(.12,-.22,1)
bake('pigpen')
# Dairy: white barn with milk churns and a cheese wheel.
ground('93c26b')
house(.02,.06,.5,.36,.3,'f2ece0','c84b3c',.18);door(.02,-.125);window(-.15,-.125,.22);window(.19,-.125,.22)
box(.02,-.125,.4,.12,.015,.06,'f2d27a',.005)
for x in (-.28,-.2):tube(x,-.25,.04,.12,.035,.03,'c8ccd0',12);tube(x,-.25,.16,.02,.02,.02,'8d9399',10)
tube(.25,-.25,.04,.05,.07,.07,'f1c84b',20);box(.25,-.25,.09,.04,.06,.003,'d8a93a',0)
bake('dairy')

# ---------- Industrial era ----------
# Fish cannery: long shed, chimney, fish sign, can stacks.
ground('a3a68f')
box(0,.05,.2,.66,.42,.32,'8fa3ad');roof(0,.05,.36,.7,.48,.12,'5d7380')
tube(.24,.2,.36,.32,.05,.045,'7d5a4a',12);tube(.24,.2,.68,.03,.06,.06,'5b3b30',12)
box(-.05,-.165,.25,.24,.02,.1,'2f6f9f',.005);lump((-.05,-.18,.25),(.07,.012,.03),'f2d27a',True)
door(.2,-.165,'4a5a62')
for k in range(3):
    for j in range(2-k//2):tube(-.3+j*.07,-.27,.04+k*.06,.055,.03,.03,('c9d1d6','e4b54a')[k%2],12)
bake('fishcannery')
# Sausage smokehouse.
ground('a7a58d')
house(-.02,.06,.46,.34,.28,'b8664a','6b3a2c',.16);door(-.1,-.115);window(.12,-.115,.2)
tube(.15,.17,.3,.3,.045,.04,'8a8a86',10)
for k in range(5):lump((.12,.23,.66+k*.06),(.05+k*.012,.05+k*.012,.03),'cfcfca')
log((-.3,-.22,.3),(.1,-.22,.3),.01,.01,'6b4a2c',6)
tube(-.3,-.22,.04,.27,.012,.012,'6b4a2c',6);tube(.1,-.22,.04,.27,.012,.012,'6b4a2c',6)
for k in range(5):log((-.25+k*.08,-.22,.29),(-.25+k*.08,-.22,.2),.022,.02,'a0472f',8)
bake('sausage')
# Bakery with brick oven.
ground('a9ab8f')
house(0,.08,.46,.34,.28,'f3e1c0','d9822b',.17);door(-.08,-.095);window(.12,-.095,.2)
box(0,-.095,.38,.2,.015,.06,'7a4a2a',.005);lump((0,-.11,.38),(.06,.01,.025),'e8b36a',True)
tube(.14,.18,.34,.22,.04,.04,'a85a44',10)
lump((-.26,-.22,.06),(.12,.1,.1),'b8664a',True);box(-.26,-.31,.06,.06,.02,.05,'2a1a14',.004)
for k in range(3):lump((.18+k*.06,-.25,.06),(.04,.025,.02),'d99a52',True)
bake('bakery')
# Brickworks: kiln and brick stacks.
ground('b0a688')
lump((-.08,.08,.14),(.24,.22,.2),'a8563c');tube(-.08,.08,.3,.32,.05,.045,'7a4a3a',12)
box(-.08,-.13,.08,.12,.02,.1,'2a1a14',.004)
for s,(x,y) in enumerate(((.24,-.2),(.26,.14),(-.28,-.26))):
    for k in range(3+s%2):box(x,y,.05+k*.05,.16,.1,.045,('b5583c','c66a48')[k%2],.008)
bake('brickworks')

# ---------- AI era ----------
# Smart greenhouse farm.
ground('9fb7a6')
box(0,0,.04,.7,.6,.04,'d9dfe2')
box(0,0,.2,.66,.54,.28,'bfe8ef').data.materials[0].diffuse_color[3]=1
roof(0,0,.34,.68,.56,.12,'9fdbe6')
for k in range(4):box(-.21+k*.14,-.02,.1,.07,.48,.06,'4f9a46',.01)
for k in range(5):lump((-.21+(k%4)*.14,-.18+k*.08,.14),(.04,.04,.04),'7cc45a')
box(.3,-.25,.12,.08,.06,.16,'5c6f7a');box(.3,-.283,.16,.05,.005,.04,'61e6ff',0)
bake('smartfarm')
# Drone factory with landing pad and drone.
ground('a2aeb5')
box(-.08,.06,.16,.5,.4,.24,'e8ecef');box(-.08,.06,.29,.52,.42,.03,'5c6f7a')
box(-.08,-.145,.14,.22,.015,.18,'3d4a52',.005)
tube(.22,-.18,.04,.02,.16,.16,'3d4a52',24);box(.22,-.18,.065,.02,.14,.002,'f2d27a',0);box(.22,-.18,.065,.1,.02,.002,'f2d27a',0)
box(.22,-.18,.12,.08,.08,.03,'f07b3c',.01)
for dx in (-.07,.07):
    for dy in (-.07,.07):tube(.22+dx,-.18+dy,.13,.01,.04,.04,'2b3238',12)
bake('dronefab')
# Battery plant.
ground('a7b3ad')
box(-.05,.08,.18,.5,.36,.28,'d7dde0');box(-.05,.08,.335,.52,.38,.03,'4a5a62')
box(-.05,-.105,.16,.3,.015,.06,'61e6ff',0)
for x in (-.25,-.12):tube(x,-.24,.04,.22,.055,.055,'4fbf6a',16);tube(x,-.24,.26,.02,.025,.025,'c9d1d6',10);tube(x,-.24,.12,.03,.057,.057,'2b3238',16)
tube(.24,.2,.34,.12,.04,.04,'8d9399',10)
bake('batteryfab')
# Data centre: dark server hall with glowing racks.
ground('9faab0')
box(0,.04,.2,.6,.46,.32,'3b4650');box(0,.04,.37,.62,.48,.03,'2b3238')
for k in range(5):box(-.2+k*.1,-.19,.2,.06,.012,.22,'1f262c',.003);box(-.2+k*.1,-.197,.2,.012,.004,.18,'61e6ff',0)
for x in (.22,.3):tube(x,.25,.4,.08,.05,.05,'c9d1d6',14)
bake('datacenter')

# ---------- Colonial era ----------
# Spice plantation: rows of red-orange bushes and a drying hut.
ground('b3a272')
for r in range(4):
    for c in range(4):lump((-.3+c*.15,-.3+r*.14,.07),(.06,.06,.06),('d9532f','e88a2e','c93b2a','f0b13c')[(r+c)%4])
house(.24,.24,.24,.2,.16,'d8c08a','7a5434',.1)
bake('spicefarm')
# Tea terraces.
ground('a9c07a')
for k in range(4):box(-.06,-.28+k*.14,.04+k*.035,.66-k*.04,.1,.06,'6d5a3a',.01);box(-.06,-.28+k*.14,.09+k*.035,.62-k*.04,.08,.05,'3f8a3c',.02)
box(.28,.26,.24,.14,.12,.12,'c9a46a');hip(.28,.26,.3,.2,.18,.1,'8a6a3c')
lump((.18,.3,.08),(.05,.05,.04),'b8874c')
bake('teafarm')
# Coffee farm with drying racks.
ground('b0a27a')
for k in range(6):
    x,y=-.28+(k%3)*.14,.08+(k//3)*.16
    lump((x,y,.1),(.07,.07,.09),'2f6a34');
    for j in range(3):lump((x+.04*math.cos(j*2),y+.04*math.sin(j*2),.13),(.015,.015,.015),'c22c2c')
for k in range(2):box(.08+k*.18,-.22,.08,.16,.2,.02,'8a623c');box(.08+k*.18,-.22,.095,.14,.18,.01,'6b3a1e',.004)
bake('coffeefarm')
# Trading house: colonial warehouse with crates, barrels and company flag.
ground('b9b29c')
box(0,.08,.22,.6,.4,.36,'eadfc8');hip(0,.08,.4,.66,.46,.2,'b5533c')
box(0,-.125,.16,.16,.015,.24,'6b4a2c',.005)
for x in (-.2,.2):window(x,-.125,.28)
for x,y in ((-.28,-.25),(-.18,-.27),(-.23,-.22)):box(x,y,.08,.09,.09,.09,'b07a45',.008)
for x in (.2,.3):tube(x,-.25,.04,.13,.05,.055,'8a5a36',14);tube(x,-.25,.1,.015,.057,.057,'4a3a2a',14)
tube(.3,.28,.42,.4,.012,.012,'6b4a2c',8)
mesh('flag',[(.3,.28,.8),(.3,.5,.77),(.3,.5,.66),(.3,.28,.69)],[(0,1,2,3)],['2f6f9f'])
bake('tradinghouse')
