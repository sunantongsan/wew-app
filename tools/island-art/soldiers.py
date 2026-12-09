"""Clash of Clans-style soldiers for the landing battle (patch 135): big heads, stubby bodies.

python3.11 tools/island-art/soldiers.py -- OUTPUT_DIR   (needs the bpy module or Blender)
Then pack with: python3 tools/island-art/pack_soldiers.py OUTPUT_DIR

Attackers (our landing party): trooper, captain, gunner, sniper, grenadier, medic.
Defender (island garrison): guard.
Same fight rows, tile, camera and anchor as the island cast (crew_cast.FIGHT).
"""
from pathlib import Path
import math, sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
exec(compile((here/'waterfront.py').read_text().split('# Close-set')[0],'waterfront.py','exec'))
from crew_cast import FIGHT as BASE, TILE, FOCUS, SCALE
# Patch 136: soldiers drop flat on the sand to fire.
FIGHT=BASE+('prone','prone-back','crawl','crawl-back')

_flat=material
def material(color):
    m=_flat(color)
    if m.node_tree and 'Principled BSDF' in m.node_tree.nodes:
        bsdf=m.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value=m.diffuse_color
        bsdf.inputs['Roughness'].default_value=.82
    return m

SOLDIERS=('trooper','captain','gunner','sniper','grenadier','medic','guard')
LOOK={
  # helmet, uniform, trousers, webbing, skin, accent
  'trooper':  ('5f6f3a','6f7f45','56603a','b79a62','e8b48c','5f6f3a'),
  'captain':  ('4b5a30','6f7f45','56603a','8a5a36','e2ab82','d9463a'),
  'gunner':   ('5a4a34','7a5d3d','4e4636','2f2f2f','c98d63','e0a640'),
  'sniper':   ('3f5a3c','56704a','465a3c','8a7a52','d9a47c','3f5a3c'),
  'grenadier':('6a6a62','6f7f45','56603a','b79a62','b9805a','e07a35'),
  'medic':    ('eeeee6','7f8f56','5f6a44','e8e8de','eab890','d6372f'),
  'guard':    ('3d4652','5b6675','3a414c','2a2a2e','d8a27a','c23b32'),
}

def joint(name,parent,xyz):
    ob=bpy.data.objects.new(name,None);scene.collection.objects.link(ob)
    ob.parent=parent;ob.location=xyz;return ob
def ball(parent,label,xyz,size,col,rot=(0,0,0),seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2)
    ob=bpy.context.object;ob.name=label;ob.parent=parent;ob.location=xyz;ob.scale=size;ob.rotation_euler=rot
    ob.data.materials.append(material(col))
    for f in ob.data.polygons:f.use_smooth=True
    return ob
def rod(parent,label,a,b,r,col,verts=12):
    from mathutils import Vector
    a,b=Vector(a),Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=(b-a).length)
    ob=bpy.context.object;ob.name=label;ob.parent=parent;ob.location=(a+b)/2
    ob.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    ob.data.materials.append(material(col))
    for f in ob.data.polygons:f.use_smooth=True
    return ob
def block(parent,label,xyz,dims,col,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob=bpy.context.object;ob.name=label;ob.parent=parent;ob.location=xyz;ob.scale=dims;ob.rotation_euler=rot
    ob.data.materials.append(material(col))
    bev=ob.modifiers.new('Round','BEVEL');bev.width=min(dims)*.3;bev.segments=3
    return ob

def build(name):
    helm,coat,pants,belt,skin,accent=LOOK[name]
    guard=name=='guard'
    root=joint(name,None,(0,0,0))
    body=joint('Body',root,(0,0,.52))
    # Stubby barrel torso with belt and webbing straps (front is -y).
    ball(body,'Torso',(0,0,.26),(.34,.28,.34),coat)
    ball(body,'Belly',(0,-.05,.12),(.33,.27,.2),coat)
    rod(body,'Belt',(0,0,.04),(0,0,.12),.335,belt,24)
    block(body,'Buckle',(0,-.275,.08),(.09,.03,.06),'e3c06a')
    for s in (-1,1):rod(body,'Strap',(s*.2,-.2,.52),(-s*.12,-.27,.08),.03,belt,8)
    if name in ('trooper','captain','grenadier','sniper'):
        for x in (-.16,.16):block(body,'Pouch',(x,-.27,.15),(.09,.05,.08),belt)
    if name=='grenadier':
        for k in range(4):ball(body,'Grenade',(-.18+k*.12,-.29,.28+.04*(k%2)),(.045,.04,.055),'55683a')
    if name=='medic':
        block(body,'Armband',(.33,0,.36),(.03,.12,.07),'ffffff')
        block(body,'Cross',(.345,0,.36),(.01,.06,.025),accent);block(body,'Cross',(.345,0,.36),(.01,.025,.06),accent)
        block(body,'Bag',(.25,.15,.1),(.12,.16,.14),'eeeeee')
    if name=='captain':
        rod(body,'Scarf',(0,-.05,.56),(0,-.05,.6),.2,accent,20)
        ball(body,'Scarf tail',(.1,-.22,.48),(.06,.03,.1),accent)
    if guard:
        for s in (-1,1):block(body,'Epaulette',(s*.27,0,.55),(.1,.14,.03),accent)
        block(body,'Bandolier',(0,-.26,.3),(.04,.03,.36),'8a5a36',(0,.6,0))
    # Huge head: the CoC look.
    head=joint('Head',body,(0,0,.6))
    ball(head,'Neck',(0,0,.02),(.12,.12,.08),skin)
    ball(head,'Face',(0,0,.36),(.4,.38,.38),skin)
    for s in (-1,1):
        ball(head,'Ear',(s*.385,.02,.34),(.06,.04,.08),skin)
        ball(head,'Eye',(s*.135,-.33,.4),(.085,.045,.1),'ffffff')
        ball(head,'Pupil',(s*.13,-.365,.39),(.038,.02,.05),'1d1a18')
        block(head,'Brow',(s*.13,-.35,.5),(.11,.03,.03),'3a2a20',(0,s*.28 if not guard else -s*.32,0))
    ball(head,'Nose',(0,-.39,.31),(.07,.06,.065),skin)
    block(head,'Mouth',(0,-.355,.18),(.11,.02,.025),'7a3326')
    if name=='gunner':
        ball(head,'Beard',(0,-.22,.16),(.3,.2,.16),'4a3020')
    if name=='captain':
        ball(head,'Moustache',(0,-.38,.24),(.13,.04,.035),'5a3a22')
    # Headgear.
    if name=='sniper':
        ball(head,'Beret',(.05,0,.66),(.36,.34,.13),helm,(0,.25,0))
        ball(head,'Beret knob',(.05,0,.79),(.04,.04,.03),helm)
    elif guard:
        rod(head,'Cap band',(0,0,.58),(0,0,.66),.37,accent,28)
        ball(head,'Cap top',(0,.03,.71),(.42,.42,.1),helm)
        block(head,'Visor',(0,-.36,.585),(.22,.1,.025),'1d1f24',(.25,0,0))
        block(head,'Badge',(0,-.375,.635),(.06,.015,.05),'e3c06a')
    else:
        ball(head,'Helmet',(0,.03,.62),(.42,.42,.26),helm)
        rod(head,'Brim',(0,.03,.585),(0,.03,.61),.44,helm,28)
        rod(head,'Strap',(.33,-.12,.5),(.25,-.22,.2),.012,'3a2a20',6)
        if name=='medic':
            block(head,'Helmet cross',(0,-.36,.7),(.13,.02,.045),accent,(.6,0,0))
            block(head,'Helmet cross',(0,-.36,.7),(.045,.02,.13),accent,(.6,0,0))
        else:
            ball(head,'Netting',(0,.06,.84),(.22,.22,.05),'4b5a30' if name!='gunner' else '3a3226')
    # Arms: short and chunky, with mitten hands.
    arms=[]
    for s in (-1,1):
        arm=joint('Arm',body,(s*.33,0,.42))
        ball(arm,'Sleeve',(s*.03,0,-.1),(.12,.12,.16),coat)
        elbow=joint('Elbow',arm,(s*.04,0,-.2))
        ball(elbow,'Forearm',(0,0,-.08),(.1,.1,.13),coat)
        hand=joint('Hand',elbow,(0,0,-.2))
        ball(hand,'Mitt',(0,0,0),(.085,.085,.085),skin)
        arms.append((arm,elbow,hand))
    legs=[]
    for s in (-1,1):
        leg=joint('Leg',body,(s*.15,0,0))
        ball(leg,'Thigh',(0,0,-.13),(.13,.13,.16),pants)
        knee=joint('Knee',leg,(0,0,-.26))
        ball(knee,'Boot',(0,-.05,-.17),(.12,.17,.1),'2e2620')
        ball(knee,'Shin',(0,0,-.07),(.11,.11,.11),pants)
        legs.append((leg,knee))
    # Weapon held across the chest (front is -y). Parented to the body so aiming is stable.
    gun=joint('Gun',body,(.0,-.3,.3))
    flash=None
    if name!='medic':
        long=.95 if name=='sniper' else .7 if name!='gunner' else .62
        wood='7a4e2e'
        block(gun,'Stock',(0,.14,0),(.07,.26,.1),wood)
        block(gun,'Receiver',(0,-.08,.02),(.065,.24,.08),'3a3f44')
        rod(gun,'Barrel',(0,-.18,.03),(0,-.18-long*.55,.03),.022 if name!='gunner' else .035,'2c3034',10)
        if name=='gunner':
            rod(gun,'Drum',(-.05,-.12,-.05),(.05,-.12,-.05),.08,'2c3034',18)
            block(gun,'Grip',(0,-.02,-.08),(.04,.05,.1),wood)
        if name=='sniper':
            rod(gun,'Scope',(0,-.02,.1),(0,-.26,.1),.03,'1d1f22',10)
        flash=ball(gun,'Flash',(0,-.2-long*.55-.08,.03),(.09,.12,.09),'ffd45a')
    if name=='grenadier':
        nade=ball(arms[1][2],'Grenade in hand',(0,0,-.06),(.06,.06,.075),'55683a')
    tools={'gun':gun,'flash':flash}
    return root,body,head,arms,legs,tools

def pose(rig,name,action,i):
    root,body,head,arms,legs,tools=rig
    back=action=='away' or action.endswith('-back')
    move=action.replace('-back','')
    walk=move in ('walk','away');strike=move=='strike';flinch=move=='flinch'
    if move in ('prone','crawl'):
        return pose_prone(rig,name,i,back,move=='crawl')
    p=math.tau*i/8;wave=math.sin(p)
    recoil=(0,1,.6,.3,.1,0,0,0)[i] if strike else 0
    knock=(0,.45,1,.9,.6,.35,.15,0)[i] if flinch else 0
    root.rotation_euler.z=math.radians(165 if back else 78)
    bob=.06*abs(wave) if walk else .015*math.sin(p)
    body.location.z=.52+bob-.06*knock
    body.rotation_euler=(.18*knock+(.12 if walk else 0)-(.08*recoil),-.08*wave if walk else 0,.12*wave if walk else 0)
    head.rotation_euler=(-.1*knock+.05*recoil,0,-.08*wave if walk else 0)
    for j,((arm,elbow,hand),(leg,knee)) in enumerate(zip(arms,legs)):
        sign=2*j-1;step=sign*wave
        leg.rotation_euler=(.7*step if walk else (.25*sign if strike else 0),0,0)
        knee.rotation_euler=(.8*max(0,-step) if walk else 0,0,0)
        # Both hands on the weapon: the arms reach forward to the chest.
        arm.rotation_euler=(-1.0-.15*recoil+(.1*step if walk else 0),0,-sign*.35)
        elbow.rotation_euler=(-.9,0,0)
        hand.rotation_euler=(0,0,0)
    gun=tools['gun']
    if name=='medic':
        # Medic raises the kit hand to patch a mate; otherwise swings arms.
        for j,(arm,elbow,hand) in enumerate(arms):
            sign=2*j-1
            arm.rotation_euler=((.6*sign*wave if walk else -.2),0,-sign*.15)
            elbow.rotation_euler=(-.3,0,0)
        if strike:
            arms[1][0].rotation_euler=(-2.4+.3*math.sin(p*2),0,-.3);arms[1][1].rotation_euler=(-.4,0,0)
    elif name=='grenadier' and strike:
        # Overhand throw: wind up then whip the arm forward.
        t=(-1,-1.6,-2.6,-2.9,-1.4,-.4,-.6,-.9)[i]
        arms[1][0].rotation_euler=(t,0,-.25);arms[1][1].rotation_euler=(-.5,0,0)
        body.rotation_euler.z+= -.3 if i<3 else .25
        gun.location=(.0,.28,.3);gun.rotation_euler=(0,.9,0)
    else:
        if strike:
            gun.location=(.06,-.26+.06*recoil,.42)
            gun.rotation_euler=(-.35+.12*recoil,0,.25)
        elif walk:
            gun.location=(0,-.3,.3);gun.rotation_euler=(.5,.0,.5+.05*wave)
        else:
            gun.location=(0,-.3,.28);gun.rotation_euler=(.6,0,.45)
    if name=='grenadier' and not strike:
        gun.location=(0,-.3,.3);gun.rotation_euler=(.6,0,.45)
    if tools['flash'] is not None:
        tools['flash'].hide_render=not (strike and i in (1,2) and name!='grenadier')

def pose_prone(rig,name,i,back,crawl=False):
    root,body,head,arms,legs,tools=rig
    kick=0 if crawl else (0,1,.5,.2,0,0,0,0)[i]
    wave=math.sin(math.tau*i/8) if crawl else 0
    root.rotation_euler.z=math.radians(165 if back else 78)
    # Lying face down: the body's up axis points forward (-y), legs trail behind.
    body.location=(0,.18+.04*kick,.3)
    body.rotation_euler=(1.5,0,0)
    head.rotation_euler=(-1.35+.05*kick,0,0)
    for j,((arm,elbow,hand),(leg,knee)) in enumerate(zip(arms,legs)):
        sign=2*j-1
        # Crawling: elbows and knees work in turn, the body rolls a little.
        arm.rotation_euler=(-2.85+.35*sign*wave,0,-sign*.45)
        elbow.rotation_euler=(-.35-.3*max(0,sign*wave),0,0)
        hand.rotation_euler=(0,0,0)
        leg.rotation_euler=(.05,0,sign*(.18+.3*max(0,-sign*wave)))
        knee.rotation_euler=((.15 if j else 0)+.6*max(0,-sign*wave),0,0)
    body.rotation_euler=(1.5,.08*wave,.06*wave)
    gun=tools['gun']
    gun.location=(.05,.03,.95-.05*kick)
    gun.rotation_euler=(-1.5,0,.08)
    if tools['flash'] is not None:tools['flash'].hide_render=crawl or not (i in (1,2) and name not in ('grenadier','medic'))

def bake(output):
    from mathutils import Vector
    cam=scene.camera
    import os
    only=os.environ.get('ONLY');moves=os.environ.get('MOVES')
    for name in SOLDIERS:
        if only and name not in only.split(','):continue
        rig=build(name)
        for move in (moves.split(',') if moves else FIGHT):
            for i in range(8):
                pose(rig,name,move,i)
                target=Vector((0,0,FOCUS));cam.location=target+Vector((9,-9,math.hypot(9,9)*math.tan(math.radians(49))))
                cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
                cam.data.ortho_scale=SCALE
                scene.render.resolution_x=scene.render.resolution_y=TILE
                scene.cycles.samples=12
                scene.render.filepath=str(Path(output)/f'cast-{name}-{move}-{i}.png')
                bpy.ops.render.render(write_still=True)
        # Portrait for the HUD.
        pose(rig,name,'idle',0)
        target=Vector((0,0,1.35));cam.location=target+Vector((9,-9,math.hypot(9,9)*math.tan(math.radians(30))))
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale=1.5
        scene.render.resolution_x=scene.render.resolution_y=96
        scene.render.filepath=str(Path(output)/f'portrait-{name}.png');bpy.ops.render.render(write_still=True)
        for ob in [*rig[0].children_recursive,rig[0]]:bpy.data.objects.remove(ob,do_unlink=True)

bake(OUT)
