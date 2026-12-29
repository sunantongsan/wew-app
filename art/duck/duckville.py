"""Models and renders the Duck Village sprites.

    pip install bpy==5.1.2 (or 5.3.1) pillow
    python art/duck/duckville.py [name ...]      # no names = everything
"""
import math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'models'))
import bpy
import studio as S
from studio import ball, box, line, mesh, rod, render, TAU
S.PALETTE.update({
    'duck':'ffc93a','duckd':'f0a01e','beak':'ff8a1c','feather':'fffaf0','featherd':'e9dfd2','pot':'b9c4cc','potd':'7f8d98','potin':'56616b',
    'pink':'ff9db0','red':'e8433f','redd':'b92c34','berry':'d8295c','jam':'d6124a','grassy':'63b04b','leaf2':'3f8f3e','soil':'7b4b33','soild':'5b3626',
    'corn':'ffd23f','teal':'2fb7ac','teald':'16827d','porc':'fdf6ea','blue2':'4f8fe8','navy':'2b4a8c','rubber':'fff7ea','lit':'ffdc6b','pop':'fff6d6',
    'cat':'f29a45','catd':'c96f28','catw':'fff0dc','tileA':'f3e6d0','tileB':'dcc4a4','cab':'7fc0b4','cabd':'5b9d94','woodl':'d9a066','lav':'b79bf0','sock':'6cc26a','black':'2a2530','eyeg':'9be15a'})
GLOW = {'lit':.35}

def tint(key):
    first = key not in S.materials
    m = S.color(key)
    if first:
        sh = m.node_tree.nodes.get('Principled BSDF')
        if key in GLOW:
            sh.inputs['Emission Color'].default_value = m.diffuse_color; sh.inputs['Emission Strength'].default_value = GLOW[key]
        if key in ('pot','potd'): sh.inputs['Metallic'].default_value=.55; sh.inputs['Roughness'].default_value=.3
        if key in ('porc','teal','red','redd','jam','blue2','berry'): sh.inputs['Roughness'].default_value=.25
    return m

def glass():
    if 'glass' in S.materials: return S.materials['glass']
    m=bpy.data.materials.new('glass'); m.use_nodes=True; nt=m.node_tree; sh=nt.nodes['Principled BSDF']
    sh.inputs['Base Color'].default_value=(.9,1,1,1); sh.inputs['Alpha'].default_value=.10; sh.inputs['Roughness'].default_value=.06
    S.materials['glass']=m; S.PALETTE['glass']='ffffff'; return m

def smooth(o):
    for f in o.data.polygons: f.use_smooth=True
    return o

def lathe(name, prof, mat, pos=(0,0,0), n=36, parent=None):
    tint(mat) if mat!='glass' else glass()
    v=[]; f=[]
    for r,z in prof:
        for i in range(n): v.append((r*math.cos(TAU*i/n), r*math.sin(TAU*i/n), z))
    for j in range(len(prof)-1):
        for i in range(n): f.append((j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i))
    f.append(tuple(reversed(range(n)))); f.append(tuple(range((len(prof)-1)*n, len(prof)*n)))
    o=mesh(name,v,f,mat,parent); smooth(o); o.location=pos
    return o

def torus(name,pos,R,r,mat,rot=(0,0,0),parent=None):
    tint(mat); bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=36,minor_segments=12)
    o=S.finish(bpy.context.object,name,pos,mat,parent); o.rotation_euler=rot; return smooth(o)

def door(x,y,z,s=1,mat='wood',rot=0):
    j=S.joint('d',(x,y,z)); j.rotation_euler.z=rot
    box('frame',(0,0,.33*s),(.52*s,.12*s,.66*s),'honey',.09*s,j); ball('arch',(0,0,.66*s),(.52*s,.12*s,.40*s),'honey',j)
    box('door',(0,-.05*s,.30*s),(.38*s,.1*s,.6*s),mat,.06*s,j); ball('arch2',(0,-.05*s,.6*s),(.38*s,.1*s,.32*s),mat,j)
    ball('knob',(.12*s,-.12*s,.32*s),(.07*s,)*3,'gold',j)

def window(x,y,z,s=1,rot=0,tilt=0):
    j=S.joint('w',(x,y,z)); j.rotation_euler=(tilt,0,rot)
    rod('wf',(0,.03,0),(0,-.05*s,0),.21*s,'honey',j,sides=24); rod('wl',(0,0,0),(0,-.075*s,0),.155*s,'lit',j,sides=24)
    box('b1',(0,-.08*s,0),(.31*s,.02,.035*s),'honey',0,j); box('b2',(0,-.08*s,0),(.035*s,.02,.31*s),'honey',0,j)

def pad(r=1.35, mat='sand'):
    lathe('pad',[(r,0),(r*1.0,.06),(r*.94,.11),(0.01,.11)],mat)
    for i in range(11):
        a=TAU*i/11+.2; ball('stone',(r*math.cos(a),r*math.sin(a),.06),(.3,.26,.2),'stone' if i%2 else 'silver')

def tuft(x,y,z=.08,s=1):
    for i in range(5):
        a=i*1.3; rod('g',(x,y,z),(x+.13*s*math.cos(a),y+.13*s*math.sin(a),z+.28*s),.035*s,'grassy' if i%2 else 'lime',end=.004)

def flower(x,y,z=.1,m='pink',s=1):
    rod('st',(x,y,z),(x,y,z+.26*s),.02*s,'leaf2')
    for i in range(5):
        a=TAU*i/5; ball('p',(x+.075*s*math.cos(a),y+.075*s*math.sin(a),z+.28*s),(.11*s,.11*s,.07*s),m)
    ball('c',(x,y,z+.31*s),(.08*s,)*3,'gold')

def step(y,z=.13,w=.7):
    box('step',(0,y,z),(w,.34,.1),'sand',.04)

# ---------- buildings from household things ----------
def teapot(plain=False):
    if not plain: pad(1.45); step(-1.22)
    z=.1
    lathe('body',[(.55,z),(.62,z+.06),(.95,z+.28),(1.12,z+.62),(1.10,z+.98),(.9,z+1.28),(.62,z+1.44),(.6,z+1.5)],'porc')
    lathe('band',[(1.125,z+.52),(1.15,z+.56),(1.15,z+.72),(1.125,z+.76)],'teal')
    lathe('lid',[(.7,z+1.46),(.72,z+1.53),(.55,z+1.7),(.22,z+1.82),(.01,z+1.84)],'teal')
    ball('knob',(0,0,z+1.95),(.3,.3,.28),'gold')
    pts=[(.95,0,z+.55),(1.28,0,z+.68),(1.45,0,z+.95),(1.55,0,z+1.25),(1.75,0,z+1.42)]
    for i in range(4): rod('spout',pts[i],pts[i+1],.27-.045*i,'porc',end=.225-.045*i); ball('sj',pts[i+1],(.45-.09*i,)*3,'porc')
    rod('lip',(1.69,0,z+1.37),(1.80,0,z+1.47),.13,'teal')
    line('handle',[(-1.0+(-.62*math.sin(t*math.pi/10)),0,z+.35+.85*t/10) for t in range(11)],.105,'teal')
    if not plain:
        door(0,-1.08,.12,1.12,'teald'); window(.66,-.93,.92,1,.62); window(-.66,-.93,.92,1,-.62)
        flower(-1.05,-.95); flower(1.05,-1.0,m='lav'); tuft(1.25,-.6); tuft(-1.3,-.4)

def hall():
    pad(1.6,'cream'); step(-1.3,w=.9); 
    lathe('wall',[(1.12,.1),(1.15,.2),(1.12,1.0),(1.1,1.05)],'cream')
    lathe('potR',[(1.42,.98),(1.46,1.0),(1.46,1.1),(1.34,1.13),(1.32,1.95),(1.22,2.08),(.01,2.1)],'pot')
    lathe('ring',[(1.34,1.72),(1.36,1.74),(1.36,1.80),(1.34,1.82)],'potd')
    for s in(-1,1):
        line('ph',[(s*1.33,-.24,1.5),(s*1.66,-.22,1.52),(s*1.74,0,1.53),(s*1.66,.22,1.52),(s*1.33,.24,1.5)],.085,'black')
    door(0,-1.12,.12,1.25,'red'); window(.74,-.86,.68,1,.7); window(-.74,-.86,.68,1,-.7)
    rod('pole',(0,0,2.1),(0,0,3.0),.045,'honey'); ball('fin',(0,0,3.02),(.15,)*3,'gold')
    mesh('flag',[(0,0,2.95),(.42,-.05,2.99),(.85,.03,2.9),(.85,.03,2.45),(.42,-.05,2.52),(0,0,2.5)],[(0,1,4,5),(1,2,3,4)],'duck')
    for x in(-1.15,1.15): flower(x,-1.0,m='red'); tuft(x*1.12,-.7)

def shoeprofile(y,inset=0):
    p=[(-1.35,.32),(-1.42,.9),(-1.38,1.55),(-1.22,1.72),(-.45,1.66),(-.2,1.38),(.35,1.12),(.85,.92),(1.3,.72),(1.5,.5),(1.5,.32)]
    return [(x*(1-inset*.06),y,z-(inset*.10 if z>.4 else 0)) for x,z in p]
def sneaker(plain=False):
    if not plain: pad(1.72); 
    b=.1
    rows=[(-.6,1),(-.52,.25),(0,0),(.52,.25),(.6,1)]; v=[];f=[];n=11
    for y,i in rows: v+= [(x,yy,z+b) for x,yy,z in shoeprofile(y,i)]
    for r in range(4):
        for i in range(n): f.append((r*n+i,(r+1)*n+i,(r+1)*n+(i+1)%n,r*n+(i+1)%n))
    f.append(tuple(range(n))); f.append(tuple(reversed(range(4*n,5*n))))
    o=mesh('upper',v,f,'red'); m=o.modifiers.new('b','BEVEL'); m.width=.09; m.segments=3; smooth(o)
    box('sole',(.05,0,.24+b),(3.05,1.36,.34),'rubber',.15); box('stripe',(.05,0,.22+b),(3.08,1.39,.07),'blue2',.02)
    ball('toe',(1.17,0,.52+b),(.95,1.24,.72),'rubber')
    ball('mouth',(-.83,0,1.63+b),(.98,.72,.24),'black'); torus('collar',(-.83,0,1.67+b),.46,.1,'rubber').scale=(1.1,.82,1)
    ball('tongue',(-.25,0,1.58+b),(.32,.66,.62),'pink')
    for i in range(4):
        x=.02+i*.24; z=1.44-i*.135+b
        line('lace',[(x,-.5,z-.12),(x+.05,-.2,z+.07),(x+.05,.2,z+.07),(x,.5,z-.12)],.05,'rubber')
    if plain:
        line('swoosh',[(-1.0,-.63,.75),(-.5,-.64,.72),(.2,-.62,1.0)],.07,'rubber'); return
    door(-.98,-.66,.36,1.0,'navy')
    window(-.38,-.62,1.22,.85); window(-.98,-.62,1.47,.72); window(.14,-.62,.86,.85); window(-.4,-.62,.7,.85)
    rod('chim',(-1.1,.3,1.5),(-1.1,.3,2.15),.13,'brick'); rod('cc',(-1.1,.3,2.1),(-1.1,.3,2.2),.17,'honey')
    rod('cl1',(.7,-1.0,.1),(.7,-1.0,.85),.04,'honey'); rod('cl2',(1.5,-1.0,.1),(1.5,-1.0,.85),.04,'honey')
    line('cl',[(.7,-1,.82),(1.1,-1,.76),(1.5,-1,.82)],.015,'white')
    for i,m in enumerate(('teal','duck','pink')): box('cloth',(.86+i*.24,-1,.64),(.18,.03,.26),m,.02)
    flower(-1.5,-.95); tuft(-.3,-1.15); tuft(.3,-1.2)

def popcorn(plain=False):
    z=.1
    if not plain: pad(1.42); step(-1.24)
    lathe('pot',[(.92,z),(1.0,z+.06),(1.06,z+.6),(1.08,z+1.12),(1.17,z+1.17),(1.17,z+1.26),(1.08,z+1.28)],'red')
    for s in(-1,1): line('h',[(s*1.05,-.22,z+.9),(s*1.36,-.2,z+.93),(s*1.42,0,z+.93),(s*1.36,.2,z+.93),(s*1.05,.22,z+.9)],.08,'black')
    if plain: lathe('in',[(1.0,z+1.27),(.01,z+1.275)],'potin'); return
    lathe('trim',[(1.09,z+.98),(1.105,z+1.0),(1.105,z+1.06),(1.09,z+1.08)],'cream')
    import random; R=random.Random(4)
    for i in range(70):
        a=R.random()*TAU; r=math.sqrt(R.random())*1.0; h=z+1.28+(1-r*r)*.55
        for k in range(3): ball('k',(r*math.cos(a)+R.uniform(-.08,.08),r*math.sin(a)+R.uniform(-.08,.08),h+R.uniform(-.05,.09)),(R.uniform(.2,.3),)*3,'pop' if R.random()<.8 else 'corn')
    door(0,-1.02,.12,1.1,'redd'); window(.62,-.86,.72,.9,.63); window(-.62,-.86,.72,.9,-.63)
    for x,y in((-1.1,-1.05),(1.12,-1.0),(.9,-1.22)): ball('fall',(x,y,.2),(.22,)*3,'pop'); ball('fall',(x+.1,y,.23),(.17,)*3,'pop')
    tuft(-1.3,-.5)

def jam(plain=False):
    z=.1
    if not plain: pad(1.35); step(-1.12)
    lathe('jam',[(.78,z+.06),(.86,z+.14),(.88,z+1.18),(.5,z+1.22),(.01,z+1.22)],'jam')
    lathe('jar',[(.82,z),(.95,z+.1),(.96,z+1.25),(.84,z+1.45),(.78,z+1.55)],'glass')
    lathe('lid',[(.98,z+1.38),(1.02,z+1.36),(.88,z+1.6),(.85,z+1.72),(.01,z+1.76)],'porc')
    for i in range(12):
        a=TAU*i/12
        rod('ging',(.86*math.cos(a),.86*math.sin(a),z+1.71),(1.03*math.cos(a),1.03*math.sin(a),z+1.38),.06,'red')
    torus('ribbon',(0,0,z+1.58),.89,.05,'teal')
    for i in range(3): ball('top',(.22*math.cos(i*2.1),.22*math.sin(i*2.1),z+1.86),(.34,)*3,'berry')
    rod('stem',(0,0,z+1.95),(.1,0,z+2.2),.03,'leaf2')
    if plain: return
    door(0,-.93,.12,1.05,'wood'); window(.56,-.79,.88,.85,.62); window(-.56,-.79,.88,.85,-.62)
    rod('b',(1.0,-1.0,.1),(1.0,-1.0,.42),.23,'honey',end=.27)
    for i in range(5): ball('bb',(1.0+.12*math.cos(i*1.3),-1.0+.12*math.sin(i*1.3),.46),(.19,)*3,'berry')
    flower(-1.0,-.95); tuft(-1.2,-.5)

def umbrella(z,R=1.5,plain=False):
    n=8; rows=5
    for i in range(n):
        v=[];f=[]
        for j in range(rows+1):
            t=j/rows; r=R*math.sin(t*1.35)/math.sin(1.35); zz=z+.62*math.cos(t*1.45)
            for k in range(5):
                a=TAU*(i+k/4)/n; dip=.05*(1-abs(k-2)/2)*t; v.append((r*(1-.02*(abs(k-2)<2))*math.cos(a),r*math.sin(a),zz+dip))
        for j in range(rows):
            for k in range(4): f.append((j*5+k,(j+1)*5+k,(j+1)*5+k+1,j*5+k+1))
        o=smooth(mesh('u',v,f,'red' if i%2 else 'rubber')); m=o.modifiers.new('s','SOLIDIFY'); m.thickness=.04
    ball('ut',(0,0,z+.68),(.14,.14,.24),'gold')
def market(plain=False):
    if plain:
        umbrella(1.2); rod('p',(0,0,.1),(0,0,1.8),.05,'honey'); line('hk',[(0,0,.2),(0,-.03,.05),(.14,0,-.05),(.28,0,.06)],.07,'wood'); return
    pad(1.62); rod('p',(0,0,.1),(0,0,2.5),.07,'honey'); umbrella(1.75,1.6)
    box('counter',(0,-.62,.42),(2.0,.6,.62),'wood',.05)
    for i in range(5): box('pl',(-.8+i*.4,-.93,.42),(.34,.05,.52),'honey' if i%2 else 'woodl',.03)
    box('top',(0,-.64,.76),(2.16,.76,.09),'woodl',.03)
    for i in range(4): ball('c',(-.8+.13*i,-.7,.9),(.13,.13,.34),'corn'); 
    for i in range(6): ball('b',(-.1+.13*(i%3),-.75+.14*(i//3),.88),(.17,)*3,'berry')
    for i in range(3): rod('j',(.5+i*.2,-.7,.8),(.5+i*.2,-.7,1.0),.085,'jam'); rod('jl',(.5+i*.2,-.7,1.0),(.5+i*.2,-.7,1.06),.095,'porc')
    box('cr',(1.12,-.95,.28),(.42,.42,.34),'honey',.03); tuft(-1.35,-.7); flower(-1.2,-1.0,m='lav')

def bulb(plain=False):
    z=.1
    if not plain:
        pad(1.25); step(-1.02,w=.6)
        for i,(m,w) in enumerate((('teal',.82),('pink',.70))):
            b=z+i*.86
            rod('sp',(0,0,b),(0,0,b+.13),w+.1,'woodl',sides=32); rod('sp2',(0,0,b+.73),(0,0,b+.86),w+.1,'woodl',sides=32)
            for k in range(6): torus('th',(0,0,b+.18+k*.1),w-.13,.065,m)
            rod('core',(0,0,b+.1),(0,0,b+.75),w-.14,m,sides=32)
        z=1.86; door(0,-.75,.12,.98,'navy')
    lathe('cap',[(.24,z),(.36,z+.1),(.4,z+.16),(.4,z+.44)],'potd')
    for k in range(3): torus('scr',(0,0,z+.18+k*.1),.4,.045,'pot')
    lathe('bulb',[(.4,z+.44),(.46,z+.55),(.66,z+.85),(.72,z+1.12),(.62,z+1.4),(.36,z+1.6),(.01,z+1.67)],'lit' if not plain else 'pop')
    if not plain:
        torus('rail',(0,0,1.98),.72,.035,'gold')
        for k in range(8): a=TAU*k/8; rod('rp',(.72*math.cos(a),.72*math.sin(a),1.8),(.72*math.cos(a),.72*math.sin(a),1.98),.025,'gold')
        flower(.95,-.85); tuft(-1.0,-.75)

def field(kind,st):
    box('bed',(0,0,.1),(2.7,2.0,.22),'soil',.1)
    for i in range(4): box('row',(0,-.72+i*.48,.22),(2.45,.26,.12),'soild',.06)
    for s in(-1,1):
        rod('fr',(-1.4,s*1.06,.2),(1.4,s*1.06,.2),.07,'woodl'); rod('fr',(s*1.4,-1.06,.2),(s*1.4,1.06,.2),.07,'woodl')
        for t in(-1,1): rod('pk',(s*1.4,t*1.06,0),(s*1.4,t*1.06,.46),.09,'honey')
    for i in range(4):
        for j in range(5):
            x=-1.0+j*.5+(.08 if i%2 else -.04); y=-.72+i*.48
            if kind=='corn':
                if st==0:
                    for a in(.5,2.6): rod('s',(x,y,.24),(x+.13*math.cos(a),y,.44),.035,'lime',end=.01)
                    continue
                h=.65 if st==1 else 1.12
                rod('stk',(x,y,.22),(x,y,.22+h),.045,'grassy')
                for k in range(3 if st==1 else 5):
                    a=k*2.4+j; b=.3+h*(k+.6)/6; line('lf',[(x,y,b),(x+.17*math.cos(a),y+.17*math.sin(a),b+.2),(x+.34*math.cos(a),y+.34*math.sin(a),b+.07)],.035,'grassy' if k%2 else 'lime')
                if st==2:
                    c=ball('cob',(x+.1,y-.1,.95),(.24,.24,.5),'corn'); c.rotation_euler.y=.25; ball('husk',(x+.06,y-.08,.78),(.27,.27,.3),'lime')
                    for a in(0,2,4): rod('ts',(x,y,1.3),(x+.12*math.cos(a),y+.12*math.sin(a),1.52),.022,'sand')
            else:
                if j==4: continue
                x+=.25; r=(.17,.34,.42)[st]
                for k in range(5): a=k*1.26; ball('bs',(x+r*.4*math.cos(a),y+r*.35*math.sin(a),.28+r*.55+(k%2)*.05),(r*1.1,)*3,'grassy' if k%2 else 'leaf2')
                if st==2:
                    for k in range(4): a=k*1.6+i-1.4; ball('br',(x+.27*math.cos(a),y-.12+.2*math.sin(a),.66+.1*(k%2)),(.23,)*3,'berry')

def boat():
    A,B=(-1.7,0,.95),(1.7,0,.95); K,L=(-.85,0,0),(.85,0,0)
    f1,f2=(-.55,-.62,.72),(.55,-.62,.72); g1,g2=(-.55,.62,.72),(.55,.62,.72)
    mesh('front',[A,K,L,B,f2,f1],[(0,1,5),(1,2,4,5),(2,3,4)],'porc'); mesh('back',[A,K,L,B,g2,g1],[(0,5,1),(1,5,4,2),(2,4,3)],'featherd')
    mesh('sail',[(-.78,0,.55),(.78,0,.55),(0,0,1.75),(0,-.5,.6),(0,.5,.6)],[(0,3,2),(3,1,2),(0,2,4),(4,2,1)],'rubber')
    mesh('st',[(-.36,-.30,.86),(0,-.46,.86),(.36,-.30,.86),(.29,-.27,1.06),(0,-.40,1.06),(-.29,-.27,1.06)],[(0,1,4,5),(1,2,3,4)],'red')

def tourboat():
    """a bathtub ferry with a striped awning"""
    o=lathe('hull',[(.55,0),(.8,.1),(1.0,.45),(1.06,.8),(1.0,.8),(.9,.46),(.01,.42)],'porc'); o.scale=(1.75,.95,1)
    o=torus('rim',(0,0,.8),1.03,.07,'teal'); o.scale=(1.75,.95,1)
    o=lathe('wl',[(.86,.17),(.93,.3),(.965,.34),(.89,.16)],'red'); o.scale=(1.76,.96,1)
    for x in(-.95,.95):
        for y in(-.55,.55): rod('po',(x,y,.7),(x,y,1.85),.05,'wood')
    for i in range(6): box('aw',(-1.0+i*.4,0,1.92),(.4,1.45,.12),'red' if i%2 else 'rubber',.03); box('fr',(-1.0+i*.4,-.73,1.8),(.36,.05,.22),'red' if i%2 else 'rubber',.03)
    torus('ring',(-.35,-1.02,.5),.2,.075,'beak',(math.pi/2,0,0)); torus('ring2',(.45,-1.0,.5),.2,.075,'rubber',(math.pi/2,0,0))
    rod('fp',(1.6,0,.8),(1.6,0,2.1),.035,'wood'); mesh('fl',[(1.6,0,2.1),(1.6,0,1.65),(2.2,0,1.88)],[(0,1,2)],'gold')
    for x in(-.6,.1): box('se',(x,.1,.62),(.3,1.1,.1),'woodl',.03)
def giftbox(opened=False):
    box('b',(0,0,.62),(1.7,1.7,1.2),'red',.12); box('r1',(0,0,.62),(.34,1.74,1.22),'gold',.04); box('r2',(0,0,.62),(1.74,.34,1.22),'gold',.04)
    j=S.joint('lid',(0,0,1.32) if not opened else (.55,.75,1.75))
    if opened: j.rotation_euler=(-.75,.5,0); ball('gl',(0,0,1.22),(1.45,1.45,.3),'lit'); [ball('st',(.45*math.cos(i*1.26),.45*math.sin(i*1.26),1.4+.12*(i%3)),(.3,)*3,('gold','teal','pink','lav','lit')[i]) for i in range(5)]
    box('l',(0,0,0),(1.9,1.9,.34),'redd',.09,j); box('l1',(0,0,.01),(.36,1.94,.35),'gold',.04,j); box('l2',(0,0,.01),(1.94,.36,.35),'gold',.04,j)
    for q in(-1,1): o=torus('bw',(q*.3,0,.36),.25,.1,'gold',(math.pi/2,q*.5,0),j); o.scale=(1.15,.8,1)
    ball('k',(0,0,.28),(.3,)*3,'sun',j)
def plinth(m='silver'):
    lathe('pl',[(.5,0),(.52,.06),(.46,.12),(.44,.2),(.01,.2)],m)
def sv_lantern():
    plinth('stone'); rod('p',(-.34,.1,.2),(-.34,.1,1.9),.055,'redd'); rod('a',(-.42,.1,1.8),(.3,.1,1.8),.05,'redd')
    lathe('la',[(.16,.72),(.34,.84),(.42,1.12),(.34,1.4),(.16,1.52)],'red',(.12,.1,0)); torus('t',(.12,.1,1.53),.17,.045,'black'); torus('b',(.12,.1,.71),.17,.045,'black')
    for z,R in((.9,.385),(1.12,.425),(1.34,.385)): torus('q',(.12,.1,z),R,.018,'gold')
    rod('ts',(.12,.1,.7),(.12,.1,.45),.05,'gold',end=.02)
def sv_pyramid():
    lathe('sd',[(.62,0),(.64,.06),(.55,.1),(.01,.1)],'sand'); mesh('py',[(-.52,-.52,.1),(.52,-.52,.1),(.52,.52,.1),(-.52,.52,.1),(0,0,1.0)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'gold').rotation_euler.z=.25
    mesh('tp',[(-.17,-.17,.74),(.17,-.17,.74),(.17,.17,.74),(-.17,.17,.74),(0,0,1.08)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'sun').rotation_euler.z=.25
    box('d',(.1,-.45,.24),(.2,.2,.28),'bark',.02).rotation_euler.z=.25
def sv_tower():
    plinth('stone')
    for x in(-1,1):
        for y in(-1,1): line('lg',[(x*.4,y*.4,.2),(x*.24,y*.24,.7),(x*.12,y*.12,1.25),(x*.03,y*.03,1.95)],.055,'pink')
    for z,w in((.7,.66),(1.25,.4),(1.8,.2)): box('dk',(0,0,z),(w,w,.09),'red',.03)
    for q in(-1,1): line('ar',[(-.36,q*.36,.32),(-.2,q*.33,.52),(0,q*.32,.6),(.2,q*.33,.52),(.36,q*.36,.32)],.035,'pink')
    rod('sp',(0,0,1.9),(0,0,2.2),.03,'pink'); ball('ht',(0,0,2.25),(.17,)*3,'gold')
def sv_toucan():
    plinth('stone'); rod('p',(0,0,.2),(0,0,.8),.08,'wood'); rod('br',(-.45,0,.8),(.45,0,.8),.07,'wood'); ball('lf',(.46,-.02,.86),(.3,.16,.1),'grassy'); ball('lf2',(-.46,-.02,.86),(.3,.16,.1),'grassy')
    ball('b',(0,.06,1.2),(.56,.6,.8),'black'); ball('bb',(0,-.14,1.32),(.42,.34,.46),'rubber'); ball('h',(0,-.05,1.66),(.5,.5,.46),'black'); ball('tl',(0,.3,.82),(.2,.16,.5),'red')
    k=ball('bk',(0,-.46,1.6),(.24,.74,.28),'beak'); k.rotation_euler.x=.22; ball('bt',(0,-.8,1.53),(.16,.18,.18),'red')
    for q in(-1,1): ball('er',(q*.17,-.22,1.72),(.2,.12,.2),'teal'); ball('e',(q*.18,-.275,1.72),(.1,.07,.11),'black'); ball('ft',(q*.12,-.06,.86),(.14,.2,.08),'gold'); ball('w',(q*.27,.1,1.2),(.12,.42,.56),'coal')
def sv_liberty():
    plinth('stone'); lathe('dr',[(.36,.2),(.34,.4),(.27,.95),(.01,1.0)],'teal'); ball('w',(0,0,.85),(.62,.56,.56),'teal'); ball('h',(0,-.05,1.34),(.56,.52,.52),'teal'); ball('bk',(0,-.36,1.28),(.26,.28,.1),'gold')
    for q in(-1,1): ball('e',(q*.12,-.29,1.4),(.09,.06,.12),'black')
    for i in range(7): a=math.pi*i/6; rod('r',(.24*math.cos(a),0,1.48+.1*math.sin(a)),(.44*math.cos(a),0,1.52+.38*math.sin(a)),.05,'gold',end=.01)
    rod('ar',(.24,0,.95),(.46,0,1.62),.09,'teal'); rod('to',(.46,0,1.56),(.48,0,1.82),.06,'gold',end=.12); ball('fl',(.48,0,1.96),(.2,.2,.32),'lit')
def sv_rocket():
    lathe('mo',[(.6,0),(.62,.08),(.5,.18),(.01,.2)],'silver'); [ball('cr',(.42*math.cos(a),.42*math.sin(a),.15),(.2,.2,.08),'stone') for a in(.4,2.2,4.1,5.2)]
    lathe('bd',[(.2,.42),(.34,.62),(.38,1.05),(.3,1.45)],'rubber'); lathe('ns',[(.305,1.44),(.18,1.78),(.01,2.0)],'red'); torus('rg',(0,0,1.44),.3,.035,'gold')
    for i in range(3): a=TAU*i/3-.9; rod('fn',(.3*math.cos(a),.3*math.sin(a),.8),(.52*math.cos(a),.52*math.sin(a),.2),.1,'red',end=.05)
    rod('w1',(.17,-.27,1.08),(.21,-.35,1.08),.17,'gold'); rod('w2',(.18,-.29,1.08),(.225,-.375,1.08),.12,'blue2'); rod('fi',(0,0,.44),(0,0,.16),.16,'lit',end=.03)

# ---------- characters ----------
def duck(view='front',frame=0,hat=None,mayor=False,carry=False,sit=False):
    """frame 0-7 walk cycle; geometry built around the origin facing -Y and turned by view."""
    root=S.joint('root'); root.rotation_euler.z={'front':math.radians(38),'back':math.radians(142),'face':math.radians(28)}[view]
    F,D=('feather','featherd') if mayor else ('duck','duckd')
    p=TAU*frame/8; sw=math.sin(p); bob=0 if sit else abs(math.cos(p))*.09; roll=.13*sw
    b=S.joint('b',(0,0,bob),root); b.rotation_euler=(0,roll,0)
    if frame%4==2: b.scale=(1.05,1.05,.95)
    if not sit:
        for s in(-1,1):
            lift=max(0,s*math.cos(p))*.2; fy=-s*sw*.24
            ball('foot',(s*.27,fy-.14,.05+lift),(.36,.54,.12),'beak',root); rod('leg',(s*.27,fy,.06+lift),(s*.24,0,.42+bob),.055,'beak',root)
    ball('body',(0,.05,.74),(1.12,1.26,1.0),F,b); ball('belly',(0,-.16,.68),(.94,.95,.84),F,b)
    t=ball('tail',(0,.68,.98),(.42,.58,.32),F,b); t.rotation_euler.x=.7
    for s in(-1,1):
        w=ball('wing',(s*.56,.06,.80),(.24,.80,.56),D,b); w.rotation_euler=(.25+(.2*sw if not carry else -1.0),s*(.18+(.0 if not carry else .3)),0)
    h=S.joint('h',(0,-.13,1.52),b); h.rotation_euler=(0,-roll*.8,0)
    ball('head',(0,0,0),(1.04,.98,.94),F,h)
    if not mayor and hat is None:
        for a in(-.35,0,.35): rod('tuft',(0,0,.42),(a*.4,.1,.72-abs(a)*.2),.06,F,h,end=.01)
    u=ball('beak',(0,-.56,-.10),(.52,.52,.17),'beak',h); u.rotation_euler.x=.12; ball('beak2',(0,-.50,-.2),(.38,.38,.12),'duckd' if not mayor else 'beak',h)
    for s in(-1,1):
        ball('eye',(s*.23,-.42,.12),(.2,.13,.27),'black',h); ball('sh',(s*.20,-.485,.19),(.07,.05,.09),'rubber',h)
        ball('blush',(s*.36,-.36,-.08),(.2,.1,.12),'pink',h)
    if mayor:
        j=S.joint('pj',(0,.03,.2),h); j.rotation_euler=(-.06,.08,0)
        lathe('pot',[(.55,0),(.57,.02),(.56,.42),(.60,.46),(.58,.5),(.53,.49),(.52,.1),(.01,.09)],'pot',parent=j)
        for s in(-1,1): line('h',[(s*.55,-.12,.3),(s*.74,-.1,.31),(s*.78,0,.31),(s*.74,.1,.31),(s*.55,.12,.3)],.05,'black',j)
        torus('scarf',(0,-.06,1.12),.40,.085,'red',(.12,0,0),b)
        ball('medal',(0,-.56,.98),(.2,.1,.2),'gold',b)
    if hat=='muffs':
        line('band',[(-.52,0,.05),(-.42,0,.38),(0,0,.55),(.42,0,.38),(.52,0,.05)],.05,'red',h)
        for s in(-1,1): ball('m',(s*.54,-.02,-.02),(.24,.38,.4),'pink',h)
    if hat=='sock':
        lathe('s1',[(.52,.12),(.55,.14),(.55,.27),(.5,.3)],'rubber',parent=h); lathe('s2',[(.5,.28),(.46,.48),(.3,.68)],'sock',parent=h)
        rod('s3',(0,0,.62),(.3,.15,.9),.3,'sock',h,end=.2); rod('s4',(.3,.15,.9),(.62,.25,.68),.22,'sock',h,end=.16); ball('s5',(.64,.25,.66),(.36,)*3,'rubber',h); ball('s6',(.3,.15,.9),(.42,)*3,'sock',h)
    if hat=='assist':
        lathe('cp',[(.5,.24),(.54,.3),(.5,.52),(.25,.68),(.01,.7)],'honey',parent=h); ball('vz',(0,-.5,.27),(.62,.5,.08),'wood',h)
        for q in(-1,1): torus('gl',(q*.23,-.47,.12),.18,.035,'black',(math.pi/2,0,0),h)
        rod('br',(-.06,-.5,.14),(.06,-.5,.14),.03,'black',h); box('cl',(.5,-.42,.72),(.5,.07,.62),'wood',.04,b); box('pa',(.5,-.47,.7),(.4,.03,.5),'rubber',.01,b); box('cc',(.5,-.48,.98),(.2,.05,.1),'pot',.02,b)
    if hat=='guard':
        lathe('cp',[(.5,.24),(.52,.3),(.6,.46),(.56,.56),(.01,.62)],'navy',parent=h); ball('vz',(0,-.5,.27),(.6,.42,.08),'black',h); ball('bd',(0,-.52,.42),(.2,.08,.2),'gold',h)
        ball('vs',(0,.02,.78),(1.16,1.2,.72),'navy',b); ball('vb',(-.22,-.58,.86),(.16,.08,.18),'gold',b)
    if hat in('t1','t2','t3'):
        t=S.joint('tilt',(0,.1,.1),h); t.rotation_euler.x=-.34
    if hat=='t1':
        lathe('st',[(.74,.26),(.76,.3),(.5,.36),(.47,.62),(.36,.72),(.01,.74)],'sun',parent=t); torus('rb',(0,0,.42),.49,.06,'red',(0,0,0),t)
        for i in range(9): a=TAU*i/9; ball('lei',(.43*math.cos(a),-.06+.43*math.sin(a),1.12),(.24,)*3,('pink','rubber','lav')[i%3],b)
    if hat=='t2':
        lathe('cp',[(.53,.2),(.55,.28),(.47,.52),(.25,.66),(.01,.69)],'blue2',parent=t); ball('vz',(0,-.58,.27),(.66,.6,.09),'rubber',t); ball('bt',(0,0,.7),(.13,)*3,'rubber',t)
        box('cam',(0,-.72,.78),(.46,.2,.32),'black',.05,b); rod('ln',(0,-.8,.78),(0,-.92,.78),.12,'silver',b); box('pk',(0,.62,.98),(.72,.42,.72),'red',.12,b)
    if hat=='t3':
        lathe('sh',[(.8,.2),(.82,.25),(.54,.36),(.5,.58),(.34,.68),(.01,.7)],'pink',parent=t); torus('rb',(0,0,.42),.52,.06,'rubber',(0,0,0),t)
        for i in range(5): a=TAU*i/5; ball('fl',(.42+.09*math.cos(a),-.38,.44+.09*math.sin(a)),(.13,.1,.13),'red',t)
        ball('fc',(.42,-.44,.44),(.1,)*3,'gold',t)
        for q in(-1,1): ball('g',(q*.23,-.48,.12),(.4,.12,.32),'redd',h); ball('gg',(q*.17,-.545,.2),(.1,.03,.06),'rubber',h)
        rod('br',(-.1,-.5,.16),(.1,-.5,.16),.03,'redd',h)
    if hat=='shades':
        for s in(-1,1): ball('g',(s*.23,-.47,.12),(.4,.14,.3),'black',h); ball('gg',(s*.17,-.545,.18),(.1,.03,.05),'rubber',h)
        rod('br',(-.1,-.5,.16),(.1,-.5,.16),.03,'black',h); 

def cat(awake=False):
    lathe('cush',[(1.5,0),(1.72,.12),(1.7,.3),(1.45,.42),(.01,.36)],'lav')
    ball('body',(.12,.15,.78),(2.35,1.9,1.15),'cat')
    for i in range(3): t=torus('st',(.35+i*.34,.15,.78),.60-.05*i,.06,'catd',(0,math.pi/2,0)); t.scale=(1.0,1.42,1)
    line('tail',[(1.15,.5,.5),(1.5,-.1,.5),(1.2,-.75,.5),(.5,-1.02,.52),(.05,-1.0,.6)],.19,'cat'); ball('tt',(.02,-1.0,.61),(.44,.4,.4),'catw')
    hz=1.45 if awake else .84; hx=-.72; hy=-.42
    if awake: ball('neck',(hx+.15,hy+.2,1.0),(.95,.95,1.1),'cat')
    ball('head',(hx,hy,hz),(1.25,1.1,1.05),'cat'); ball('muz',(hx-.02,hy-.45,hz-.16),(.62,.4,.4),'catw'); ball('nose',(hx-.02,hy-.65,hz-.06),(.14,.1,.1),'pink')
    for s in(-1,1):
        rod('ear',(hx+s*.36,hy,hz+.33),(hx+s*.47,hy+.03,hz+.8),.27,'cat',end=.02); rod('ear2',(hx+s*.36,hy-.12,hz+.36),(hx+s*.46,hy-.06,hz+.7),.16,'pink',end=.01)
        for d in(-.05,.06): line('wh',[(hx+s*.25,hy-.55,hz-.15),(hx+s*.75,hy-.55,hz-.12+d*2)],.014,'rubber')
        if awake:
            ball('eye',(hx+s*.27,hy-.46,hz+.13),(.38,.22,.42),'eyeg'); ball('pu',(hx+s*.26,hy-.56,hz+.13),(.11,.09,.34),'black'); ball('gl',(hx+s*.22,hy-.6,hz+.22),(.07,.05,.08),'rubber')
        else: line('eye',[(hx+s*.42,hy-.47,hz+.1),(hx+s*.28,hy-.54,hz+.03),(hx+s*.13,hy-.54,hz+.1)],.03,'black')
        ball('paw',(hx+s*.3+.1,hy-.62,.46),(.42,.5,.28),'catw')
    for i in range(3): line('fs',[(hx-.16+i*.16,hy-.3,hz+.42),(hx-.12+i*.12,hy-.06,hz+.55)],.045,'catd')

def icon(k):
    if k=='corn':
        o=ball('c',(0,0,1),(.8,.8,1.7),'corn')
        for i in range(9):
            for j in range(9): a=TAU*i/9+j*.35; z=.35+j*.155; r=.4*math.sqrt(max(0,1-((z-1)/.85)**2)); ball('k',(r*math.cos(a),r*math.sin(a),z),(.21,.21,.17),'corn' if (i+j)%4 else 'sun')
        for a in(.4,2.4,4.2,5.6): line('h',[(0,0,.05),(.36*math.cos(a),.36*math.sin(a),.35),(.6*math.cos(a),.6*math.sin(a),.95)],.11,'grassy')
    if k=='popcorn':
        lathe('b',[(.5,.1),(.75,1.1)],'rubber')
        for i in range(8): a=TAU*i/8; rod('s',(.52*math.cos(a),.52*math.sin(a),.1),(.765*math.cos(a),.765*math.sin(a),1.1),.10,'red',end=.14)
        import random; R=random.Random(2)
        for i in range(50): a=R.random()*TAU; r=math.sqrt(R.random())*.7; ball('p',(r*math.cos(a),r*math.sin(a),1.15+(.5-r*r)*.9),(R.uniform(.25,.36),)*3,'pop')
    if k=='berry':
        for x,y,z in((-.38,0,.5),(.42,.05,.52),(0,-.3,.95)): ball('b',(x,y,z),(.86,)*3,'berry')
        for a in(0,2.1,4.2): ball('l',(.25*math.cos(a),-.2+.25*math.sin(a),1.42),(.5,.28,.12),'grassy')
    if k=='jam':
        jam(True)
    if k=='coin':
        rod('c',(0,.12,1),(0,-.12,1),.85,'gold',sides=40); rod('c2',(0,-.1,1),(0,-.15,1),.66,'corn',sides=40)
        ball('d',(-.02,-.2,.85),(.62,.1,.42),'gold'); ball('d2',(-.2,-.2,1.16),(.36,.1,.34),'gold'); ball('d3',(-.45,-.2,1.12),(.24,.1,.1),'beak')
    if k=='heart':
        n=40; p=[(16*math.sin(t)**3/17,(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))/17) for t in(TAU*i/n for i in range(n))]
        v=[(x*.7,-.2,1+z*.7) for x,z in p]+[(x*.95,0,1+z*.95) for x,z in p]+[(x*.7,.2,1+z*.7) for x,z in p]
        f=[(r*n+i,r*n+(i+1)%n,(r+1)*n+(i+1)%n,(r+1)*n+i) for r in(0,1) for i in range(n)]+[tuple(range(n)),tuple(reversed(range(2*n,3*n)))]
        smooth(mesh('h',v,f,'red'))

def kitchen():
    for i in range(-5,6):
        for j in range(-11,12): box('t',(i*1.5,j*1.5,-.05),(1.44,1.44,.1),'tileA' if (i+j)%2 else 'tileB',.03)
    y=11.2
    for i in range(-4,5):
        box('cab',(i*1.9,y,1.6),(1.84,1.4,3.2),'cab',.08); box('cp',(i*1.9,y-.72,1.6),(1.4,.1,2.6),'cabd',.06); ball('kn',(i*1.9+.5,y-.84,2.2),(.2,)*3,'gold')
    box('kick',(0,y-.6,.12),(18,.4,.25),'soild',0)
    lathe('rug',[(2.5,0),(2.5,.07),(2.2,.1),(.01,.1)],'teal',(1.6,.6,0)); lathe('rug2',[(1.9,.1),(1.9,.13),(.01,.13)],'cream',(1.6,.6,0))
    for x,yy in((-5.6,3.5),(-5.6,7.5)): rod('leg',(x,yy,0),(x,yy,6),.42,'woodl')
    box('bowl',(4.9,-4,.05),(2.4,1.6,.1),'pink',.05); lathe('bw',[(.62,.1),(.8,.55),(.72,.55),(.55,.3),(.01,.3)],'blue2',(4.7,-4,0)); ball('kb',(4.7,-4,.4),(1.1,1.1,.3),'wood')
    ball('yarn',(-4.3,-3.4,.7),(1.4,)*3,'red')
    for i in range(5): t=torus('y',(-4.3,-3.4,.7),.7,.045,'redd',(i*.7,i*.5,0))
    line('yl',[(-3.7,-3.8,.06),(-3,-4.6,.06),(-2.2,-4.2,.06),(-1.6,-5,.06)],.05,'red')
    for x,yy in((3.2,5.4),(3.5,5.9),(2.9,5.8)): ball('crumb',(x,yy,.1),(.25,.2,.18),'honey')

# ---------- the town: homes, shops and public places ----------
def slab(w=2.9,d=2.9,m='silver'):
    box('slab',(0,0,.05),(w,d,.12),m,.05)

def mug():
    pad(1.25); step(-1.02,w=.6); z=.1
    lathe('mug',[(.78,z),(.86,z+.08),(.9,z+1.35),(.92,z+1.42),(.84,z+1.42),(.80,z+1.25),(.01,z+1.25)],'blue2')
    lathe('cof',[(.81,z+1.3),(.01,z+1.31)],'soil'); lathe('foam',[(.55,z+1.3),(.45,z+1.36),(.01,z+1.38)],'cream')
    torus('han',(.98,.1,z+.72),.36,.1,'blue2',(math.pi/2,0,.1))
    lathe('band',[(.875,z+.95),(.905,z+.97),(.91,z+1.1),(.88,z+1.12)],'rubber')
    door(0,-.87,.12,1.0,'wood'); window(.52,-.73,.72,.75,.62); window(-.52,-.73,.72,.75,-.62)
    rod('sp',(-.25,.15,1.3),(-.62,.3,2.35),.05,'pot'); ball('spb',(-.66,.32,2.45),(.3,.16,.42),'pot'); flower(-.95,-.75); tuft(.95,-.8)

def carton():
    pad(1.4,'silver'); step(-1.12,w=.8); z=.1; w=1.7; h=2.5
    box('body',(0,0,z+h/2),(w,w,h),'rubber',.05); box('band',(0,0,z+.28),(w+.03,w+.03,.5),'teal',.04); box('band2',(0,0,z+h-.2),(w+.03,w+.03,.32),'teal',.03)
    a=w/2; t=z+h
    mesh('roof',[(-a,-a,t),(a,-a,t),(a,a,t),(-a,a,t),(-a,0,t+.62),(a,0,t+.62)],[(0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4)],'teal')
    box('crest',(0,0,t+.72),(w+.02,.1,.3),'rubber',.02)
    door(0,-.87,.12,1.1,'navy')
    for i in range(3):
        for x in(-.52,.52): window(x,-.87,.88+i*.62,.68)
        window(0,-.87,1.5+i*.55,.6) if i<2 else None
        for y in(-.42,.42): window(.87,y,.88+i*.62,.68,math.pi/2)
    ball('spot',(.35,-.88,2.42),(.3,.05,.22),'black'); flower(-1.1,-1.0,m='lav'); tuft(1.1,-1.0)

def toaster():
    pad(1.5); step(-1.12,w=.7); z=.12
    box('t',(0,0,z+.72),(2.3,1.45,1.35),'red',.36); box('base',(0,0,z+.07),(2.2,1.4,.18),'black',.06); box('chr',(0,0,z+1.36),(1.75,.9,.1),'pot',.04)
    for y in(-.2,.2):
        box('sl',(0,y,z+1.42),(1.45,.2,.04),'potin',.01)
        for x in(-.38,.38): 
            box('br',(x,y,z+1.68),(.6,.14,.6),'woodl',.05); ball('bt',(x,y,z+1.98),(.66,.15,.34),'woodl'); box('bi',(x,y-.075,z+1.7),(.44,.02,.44),'cream',.04)
    box('lev',(1.2,0,z+.95),(.14,.42,.14),'black',.04)
    door(-.35,-.72,.14,1.0,'wood'); window(.45,-.74,.78,1.05); 
    for i in range(5): box('aw',(-.0+.22*i,-.93,1.18),(.21,.42,.07),'rubber' if i%2 else 'redd',.02)
    flower(-1.25,-.85); rod('sgn',(1.25,-1.0,.1),(1.25,-1.0,.7),.04,'honey'); box('sg',(1.25,-1.05,.75),(.5,.07,.34),'wood',.04); ball('sb',(1.25,-1.1,.76),(.3,.05,.18),'corn')

def fountain():
    pad(1.6,'silver')
    lathe('saucer',[(1.1,.1),(1.35,.3),(1.38,.36),(1.28,.36),(1.0,.24),(.01,.24)],'porc'); lathe('w1',[(1.24,.3),(.01,.31)],'water')
    lathe('cup',[(.26,.28),(.3,.34),(.55,.55),(.72,.95),(.76,1.12),(.7,1.12),(.64,.98),(.01,.98)],'porc'); lathe('cb',[(.7,.86),(.725,.88),(.745,.99),(.73,1.0)],'pink'); lathe('w2',[(.69,1.04),(.01,1.06)],'water')
    torus('h',(.78,0,.78),.22,.06,'porc',(math.pi/2,0,0))
    for i in range(8):
        a=TAU*i/8; line('j',[(0,0,1.05),(.18*math.cos(a),.18*math.sin(a),1.62),(.42*math.cos(a),.42*math.sin(a),1.66),(.72*math.cos(a),.72*math.sin(a),1.15),(.95*math.cos(a),.95*math.sin(a),.4)],.035,'foam')
    ball('dk',(0,-.98,.42),(.32,.4,.24),'duck'); ball('dh',(0,-1.12,.6),(.22,.22,.22),'duck'); ball('db',(0,-1.25,.57),(.13,.12,.05),'beak')
    for i in range(4): a=TAU*i/4+.78; flower(1.45*math.cos(a),1.45*math.sin(a),m=('pink','lav','red','duck')[i])

def books():
    pad(1.6,'cream'); step(-1.25,w=.9); z=.1
    for i,(m,w,d,h,r) in enumerate((('navy',2.5,1.8,.46,0),('red',2.35,1.7,.42,.07),('grassy',2.45,1.75,.46,-.05))):
        j=S.joint('b',(0,.05,z)); j.rotation_euler.z=r; box('pg',(0.03,0,h/2),(w-.08,d-.12,h-.12),'cream',.02,j)
        box('c1',(0,0,.04),(w,d,.08),m,.03,j); box('c2',(0,0,h-.04),(w,d,.08),m,.03,j); box('sp',(-w/2+.03,0,h/2),(.1,d,h),m,.04,j); z+=h
    a,t=1.25,z
    mesh('open',[(-a,-.95,t),(0,-.95,t+.75),(a,-.95,t),(-a,1.0,t),(0,1.0,t+.75),(a,1.0,t)],[(0,1,4,3),(1,2,5,4)],'gold').modifiers.new('s','SOLIDIFY').thickness=.09
    mesh('gab',[(-1.1,-.82,t),(1.1,-.82,t),(0,-.82,t+.64)],[(0,1,2)],'cream'); window(0,-.84,t+.26,.9)
    door(0,-.9,.12,1.25,'wood'); window(.72,-.9,.62,.9); window(-.72,-.9,.62,.9)
    rod('pen',(1.45,-.9,.1),(1.45,-.9,1.7),.09,'corn'); rod('pt',(1.45,-.9,1.7),(1.45,-.9,1.95),.09,'woodl',end=.01); flower(-1.4,-.95,m='red')

def telly():
    pad(1.6,'silver'); step(-1.15,w=.9); z=.32
    for x in(-.85,.85): rod('lg',(x,-.4,z),(x*1.15,-.55,.08),.07,'wood'); rod('lg',(x,.4,z),(x*1.15,.55,.08),.07,'wood')
    box('b',(0,0,z+.85),(2.5,1.25,1.65),'woodl',.18); box('fr',(-.28,-.62,z+.9),(1.62,.1,1.28),'black',.14); box('sc',(-.28,-.66,z+.9),(1.42,.08,1.08),'foam',.16)
    ball('d1',(-.28,-.71,z+.72),(.62,.04,.42),'duck'); ball('d2',(-.44,-.72,z+1.02),(.36,.04,.34),'duck'); ball('d3',(-.66,-.73,z+1.0),(.22,.04,.1),'beak')
    for i in range(3): ball('k',(.9,-.65,z+1.3-i*.3),(.2,.12,.2),'gold' if i else 'red')
    for i in range(4): box('gr',(.9,-.64,z+.42-i*.09),(.4,.05,.04),'soild',0)
    for s in(-1,1): rod('an',(0,.1,z+1.65),(s*.6,.1,z+2.4),.03,'pot'); ball('ab',(s*.6,.1,z+2.42),(.12,)*3,'red')
    door(-1.05,-.72,.12,.8,'red'); 
    for i in range(3): box('st',(.25+i*.5,-1.2,.17),(.3,.24,.16),'red',.05)

def clock():
    pad(1.5,'silver'); step(-1.15,w=.8); z=.1
    box('b',(0,0,z+.55),(1.7,1.5,1.1),'cream',.08); box('bt',(0,0,z+1.12),(1.9,1.7,.14),'honey',.05); door(0,-.78,.12,1.15,'teald'); window(.55,-.78,.7,.8); window(-.55,-.78,.7,.8)
    c=z+2.15
    rod('case',(0,.42,c),(0,-.42,c),.98,'red',sides=48); rod('rim',(0,-.38,c),(0,-.5,c),1.0,'gold',sides=48); rod('face',(0,-.42,c),(0,-.53,c),.86,'porc',sides=48)
    for i in range(12): a=TAU*i/12; ball('m',(.7*math.sin(a),-.54,c+.7*math.cos(a)),(.1,.04,.1) if i%3 else (.16,.05,.16),'black')
    rod('h1',(0,-.56,c),(-.3,-.56,c+.28),.05,'black'); rod('h2',(0,-.57,c),(.28,-.57,c+.48),.04,'black'); ball('hc',(0,-.58,c),(.14,.08,.14),'red')
    for s in(-1,1):
        rod('ft',(s*.5,0,c-.8),(s*.68,0,z+1.18),.09,'gold'); b=ball('bell',(s*.52,0,c+1.02),(.74,.74,.6),'gold'); b.rotation_euler.y=s*.5
    line('hd',[(-.3,0,c+1.25),(-.2,0,c+1.55),(.2,0,c+1.55),(.3,0,c+1.25)],.05,'black'); flower(-1.15,-.9); flower(1.15,-.9,m='lav')

def tin():
    pad(1.45,'cream'); step(-1.12,w=.8); z=.1
    box('t',(0,0,z+.68),(2.1,1.45,1.3),'porc',.2); box('l',(0,0,z+1.42),(2.2,1.55,.3),'teal',.14); box('hd',(0,0,z+1.72),(.8,.14,.12),'potd',.04)
    for x in(-.36,.36): box('hs',(x,0,z+1.62),(.1,.14,.2),'potd',.03)
    door(0,-.75,.12,1.05,'teald'); window(.66,-.76,.72,.85); window(-.66,-.76,.72,.85)
    for s in(-1,1): 
        p=box('pl',(0,-.02,z+2.12),(.98,.12,.3),'skin',.14); p.rotation_euler.y=s*.785
    box('pc',(0,-.1,z+2.12),(.24,.05,.24),'cream',.03); flower(-1.15,-.9,m='red'); tuft(1.15,-.85)

def wheel():
    pad(1.7,'silver'); c=2.05
    for y in(-.3,.3):
        for s in(-1,1): rod('a',(s*.95,y*1.6,.1),(0,y,c),.08,'red')
        torus('r',(0,y*.7,c),1.45,.07,'pot',(math.pi/2,0,0))
        for i in range(12): a=TAU*i/12; rod('s',(0,y*.7,c),(1.45*math.cos(a),y*.7,c+1.45*math.sin(a)),.018,'silver')
    rod('ax',(0,-.42,c),(0,.42,c),.16,'gold')
    for i in range(8):
        a=TAU*i/8; x,zz=1.45*math.cos(a),c+1.45*math.sin(a); m=('red','duck','teal','pink')[i%4]
        lathe('cup',[(.17,-.36),(.25,-.12),(.25,-.08),(.2,-.08),(.01,-.1)],m,(x,0,zz)); 
        if i%2: ball('dk',(x,0,zz-.02),(.2,.2,.22),'duck'); ball('bk',(x-.02,-.11,zz-.03),(.1,.1,.04),'beak')
    box('bo',(-1.05,-1.0,.42),(.6,.5,.7),'rubber',.05); box('br',(-1.05,-1.0,.82),(.74,.64,.12),'red',.04)

def lamp():
    lathe('cap',[(.34,0),(.36,.1),(.3,.14),(.01,.14)],'gold'); rod('st',(0,0,.1),(0,0,1.35),.07,'wood'); lathe('dish',[(.12,1.3),(.24,1.36),(.24,1.4),(.01,1.4)],'gold')
    rod('can',(0,0,1.4),(0,0,1.72),.13,'rubber'); f=ball('f',(0,0,1.88),(.18,.18,.34),'lit'); ball('f2',(0,0,1.84),(.1,.1,.2),'beak')
def planter():
    lathe('th',[(.3,0),(.34,.05),(.42,.5),(.46,.52),(.46,.58),(.38,.58),(.36,.5),(.01,.5)],'pot')
    for i in range(6): a=i*1.05; flower(.2*math.cos(a),.2*math.sin(a),.5,('pink','red','lav')[i%3],1.15)
    for i in range(6): a=i*1.05+.5; ball('l',(.26*math.cos(a),.26*math.sin(a),.6),(.24,.24,.14),'grassy')
def bench():
    for y,z in((-.1,.3),(.1,.3),(.24,.52),(.27,.7)): box('p',(0,y,z),(1.2,.17 if z<.4 else .06,.06 if z<.4 else .15),'woodl',.03)
    for x in(-.42,.42): box('l',(x,.05,.15),(.1,.4,.3),'red',.03)
def car():
    box('b',(0,0,.32),(1.5,.8,.4),'red',.16); box('c',(.1,0,.66),(.8,.68,.4),'red',.16); box('w',(.1,-.33,.68),(.62,.05,.24),'foam',.05); box('w2',(-.29,0,.68),(.05,.5,.24),'foam',.05)
    for x in(-.45,.48):
        for y in(-.4,.4): rod('wh',(x,y-.07,.18),(x,y+.07,.18),.2,'black'); rod('hb',(x,y-.09,.18),(x,y+.09,.18),.1,'gold')
    ball('l',(-.75,-.24,.36),(.1,.16,.16),'lit'); ball('l',(-.75,.24,.36),(.1,.16,.16),'lit'); ball('d',(.1,0,.95),(.34,.34,.34),'duck'); ball('dbk',(-.08,0,.92),(.16,.16,.06),'beak')

# ---------- trouble from outside, and what keeps it out ----------
def babyduck(x,y,z,s=.5,helmet=True):
    j=S.joint('bd',(x,y,z)); j.scale=(s,s,s)
    ball('b',(0,0,.5),(1.0,1.1,.9),'duck',j); ball('h',(0,-.1,1.2),(.95,.9,.85),'duck',j); ball('k',(0,-.6,1.12),(.45,.42,.15),'beak',j)
    for q in(-1,1): ball('e',(q*.22,-.5,1.3),(.17,.1,.23),'black',j)
    if helmet: lathe('hm',[(.5,1.42),(.52,1.45),(.44,1.75),(.2,1.92),(.01,1.95)],'pot',parent=j)

def sling():
    pad(1.35,'silver'); step(-1.05,w=.6)
    for i,m in enumerate(('red','duck')):
        b=.1+i*.62; rod('sp',(0,0,b),(0,0,b+.1),.82-i*.08,'woodl',sides=32); rod('sp2',(0,0,b+.52),(0,0,b+.62),.82-i*.08,'woodl',sides=32)
        for k in range(4): torus('th',(0,0,b+.16+k*.1),.66-i*.08,.06,m)
    door(0,-.76,.12,.85,'navy'); z=1.34; rod('dk',(0,0,z),(0,0,z+.08),.95,'honey',sides=32)
    rod('st',(.1,.25,z),(.1,.25,z+.7),.13,'wood')
    for q in(-1,1): rod('arm',(.1,.25,z+.65),(.1+q*.55,.2,z+1.55),.12,'wood',end=.1); rod('tie',(.1+q*.5,.21,z+1.4),(.1+q*.55,.2,z+1.52),.14,'red')
    for q in(-1,1): line('rb',[(.1+q*.53,.2,z+1.46),(.1+q*.3,-.2,z+1.1),(.1,-.5,z+.95)],.045,'redd')
    ball('am',(.1,-.52,z+.97),(.32,.32,.38),'corn'); babyduck(-.45,-.42,z+.06,.42); flower(-1.0,-.85); tuft(1.05,-.8)

def yarn():
    pad(1.4,'silver'); step(-1.1,w=.6); z=.1
    lathe('bk',[(.85,z),(1.0,z+.1),(1.08,z+1.05),(1.14,z+1.1),(1.1,z+1.18),(.98,z+1.16),(.01,z+1.1)],'woodl')
    for i in range(4): torus('wv',(0,0,z+.25+i*.24),1.0+.02*i,.055,'honey')
    door(0,-.98,.12,.9,'teald'); 
    for x,y,r,m in((-.42,.1,.46,'red'),(.42,.2,.42,'lav'),(.05,-.35,.36,'teal')):
        ball('y',(x,y,z+1.35),(r*2,)*3,m)
        for i in range(4): torus('yy',(x,y,z+1.35),r,.03,{'red':'redd','lav':'white','teal':'teald'}[m],(i*.8,i*.55,0))
    rod('sp',(.2,.5,z+.9),(-.2,-.1,z+2.3),.07,'pot'); ball('sb',(-.26,-.2,z+2.5),(.5,.36,.5),'pot'); ball('am',(-.26,-.28,z+2.62),(.42,)*3,'pink')
    babyduck(.72,-.55,z+1.12,.38); flower(1.1,-.9,m='red'); tuft(-1.1,-.8)

def sponge():
    box('bs',(0,0,.06),(3.1,1.9,.14),'silver',.05)
    import random; R=random.Random(3)
    for x,m,h in((-1.0,'duck',1.15),(0,'lime',1.35),(1.0,'pink',1.15)):
        box('sg',(x,.1,.1+h/2),(.96,.85,h),m,.1); box('sc',(x,.1,.1+h),(.97,.86,.2),'grassy' if m!='lime' else 'teal',.05)
        for i in range(9): ball('ho',(x+R.uniform(-.38,.38),-.33,R.uniform(.25,h-.05)),(R.uniform(.08,.17),.05,R.uniform(.08,.15)),'corn' if m=='duck' else 'grassy' if m=='lime' else 'red')
    babyduck(0,.05,1.5,.42); rod('fl',(.95,.1,1.3),(.95,.1,2.2),.035,'honey'); mesh('fg',[(.95,.08,2.18),(1.5,.05,2.0),(.95,.08,1.82)],[(0,1,2)],'blue2')
    for x in(-1.2,-.5,.6,1.3): ball('bub',(x,-.62,.2),(.3,.3,.26),'foam')

def gull(fr):
    r=S.joint('r',(0,0,1.0)); r.rotation_euler.z=math.radians(-32); a=(.75,.15,-.55,.15)[fr]
    ball('b',(0,0,0),(.85,1.5,.75),'rubber',r); ball('h',(0,-.85,.3),(.62,.62,.58),'rubber',r); rod('k',(0,-1.1,.26),(0,-1.55,.16),.13,'beak',r,end=.03); ball('t',(0,.85,.05),(.5,.6,.14),'silver',r)
    for q in(-1,1):
        ball('e',(q*.2,-1.08,.42),(.13,.09,.17),'black',r); bw=box('br',(q*.2,-1.12,.55),(.24,.06,.05),'black',.01,r); bw.rotation_euler.y=q*.45
        w=S.joint('w',(q*.3,-.05,.12),r); w.rotation_euler.y=-q*a; ball('w1',(q*.62,0,0),(1.3,.72,.14),'silver',w); w2=S.joint('w2',(q*1.15,0,0),w); w2.rotation_euler.y=q*a*.7; ball('w3',(q*.5,.08,0),(1.15,.5,.1),'stone',w2)
        ball('ft',(q*.16,.35,-.4),(.2,.3,.08),'beak',r)

def catwalk(fr):
    r=S.joint('r',(0,0,0)); r.rotation_euler.z=math.radians(-34); p=TAU*fr/6; b=abs(math.sin(p))*.08
    ball('b',(0,.5,1.35+b),(1.5,2.3,1.3),'cat',r)
    for i in range(3): t=torus('s',(0,.35+i*.45,1.38+b),.66-.03*i,.06,'catd',(math.pi/2,0,0),r); t.scale=(1.08,.95,1)
    for i,(x,y) in enumerate(((-.45,-.35),(.45,-.35),(-.45,1.25),(.45,1.25))):
        w=math.sin(p+(0 if i in(0,3) else math.pi)); rod('l',(x,y,1.1+b),(x,y-w*.42,.2+max(0,w)*.18),.24,'cat',r,end=.2); ball('pw',(x,y-w*.42-.08,.16+max(0,w)*.18),(.48,.58,.3),'catw',r)
    line('t',[(0,1.55,1.6),(0,2.0,2.0),(.15*math.sin(p),2.15,2.6),(.35*math.sin(p),2.0,3.1)],.16,'cat',r); ball('tt',(.35*math.sin(p),2.0,3.15),(.4,.4,.44),'catw',r)
    h=S.joint('h',(0,-.75,2.15+b),r); ball('hd',(0,0,0),(1.7,1.45,1.4),'cat',h); ball('mz',(0,-.6,-.22),(.82,.5,.5),'catw',h); ball('ns',(0,-.86,-.08),(.19,.13,.13),'pink',h)
    for q in(-1,1):
        rod('er',(q*.5,0,.45),(q*.66,.04,1.05),.36,'cat',h,end=.02); rod('e2',(q*.5,-.15,.48),(q*.64,-.08,.92),.21,'pink',h,end=.01)
        ball('ey',(q*.36,-.6,.18),(.46,.26,.5),'eyeg',h); ball('pu',(q*.35,-.72,.18),(.16,.1,.42),'black',h); ball('gl',(q*.29,-.77,.3),(.09,.05,.1),'rubber',h)
        for d in(-.08,.08): line('wh',[(q*.34,-.72,-.2),(q*1.0,-.72,-.17+d*2)],.018,'rubber',h)
    for i in range(3): line('fs',[(-.2+i*.2,-.42,.56),(-.15+i*.15,-.08,.74)],.06,'catd',h)

def wave():
    n=16; prof=[(2.0,0),(1.5,.45),(1.05,1.2),(.6,2.1),(.0,2.75),(-.7,2.9),(-1.2,2.55),(-1.3,2.1),(-1.0,2.25),(-.55,2.2),(-.2,1.75),(-.15,1.1),(-.45,.45),(-1.1,.12),(-1.5,0)]
    v=[];f=[]; m=len(prof)
    for i in range(n+1):
        t=i/n*2-1; k=(1-t*t)**.5*.75+.25*(1-abs(t)**4); 
        for y,z in prof: v.append((t*3.1,y*(.6+.4*k)+t*t*.7,z*k))
    for i in range(n):
        for j in range(m-1): f.append((i*m+j,(i+1)*m+j,(i+1)*m+j+1,i*m+j+1))
    o=smooth(mesh('wv',v,f,'water')); md=o.modifiers.new('s','SOLIDIFY'); md.thickness=.12; sb=o.modifiers.new('ss','SUBSURF'); sb.levels=sb.render_levels=1
    import random; R=random.Random(5)
    for i in range(46):
        t=i/45*2-1; k=(1-t*t)**.5*.75+.25*(1-abs(t)**4)
        ball('fm',(t*3.05,-1.15*(.6+.4*k)+t*t*.7+R.uniform(-.12,.2),2.5*k+R.uniform(-.1,.25)),(R.uniform(.3,.6),)*3,'rubber' if i%3 else 'foam')
    for i in range(24): x=R.uniform(-2.7,2.7); ball('ff',(x,-1.5+R.uniform(-.2,.4)+(x/3.1)**2*.7,.12),(R.uniform(.3,.6),R.uniform(.3,.6),.24),'rubber')
    for q in(-1,1): ball('ey',(q*.55,-.32,1.55),(.5,.25,.62),'rubber'); ball('pu',(q*.5,-.44,1.5),(.22,.12,.32),'black'); bw=box('bw',(q*.6,-.45,1.98),(.62,.1,.12),'navy',.03); bw.rotation_euler.y=q*.4

# ---------- utilities, factories, harbour ----------
def battery():
    pad(1.5,'silver'); step(-1.15,w=.7)
    for x,y,h,m in((-.5,.2,1.75,'gold'),(.5,.2,1.75,'gold')):
        rod('b',(x,y,.1),(x,y,h*.66),.46,'black',sides=36); rod('b2',(x,y,h*.66),(x,y,h),.462,m,sides=36); rod('r',(x,y,.1),(x,y,.18),.48,'pot',sides=36); rod('c',(x,y,h),(x,y,h+.06),.42,'pot',sides=36); rod('n',(x,y,h+.05),(x,y,h+.2),.16,'pot',sides=24)
    line('w',[(-.5,.2,1.96),(-.4,.2,2.25),(0,.2,2.36),(.4,.2,2.25),(.5,.2,1.96)],.05,'red'); ball('lb',(0,.2,2.6),(.46,.46,.56),'lit'); rod('lc',(0,.2,2.3),(0,.2,2.42),.13,'potd')
    box('hs',(0,-.55,.5),(1.3,.7,.8),'red',.08); box('rf',(0,-.55,.94),(1.45,.85,.12),'redd',.04); door(-.25,-.9,.12,.8,'navy'); window(.35,-.9,.5,.65)
    mesh('bolt',[(.05,-.17,1.5),(-.2,-.29,1.05),(-.02,-.29,1.1),(-.1,-.33,.98),(.2,-.29,1.3),(.03,-.29,1.27)],[(0,1,2),(2,3,4),(2,4,5),(0,2,5)],'lit')

def fan():
    pad(1.5,'silver'); lathe('bs',[(.9,.1),(.92,.22),(.5,.36),(.2,.42),(.01,.42)],'teal'); rod('st',(0,0,.35),(0,0,2.3),.13,'rubber'); door(0,-.93,.1,.7,'navy')
    c=(0,-.1,2.55); rod('mt',(0,.35,2.55),(0,-.15,2.55),.32,'teal',sides=28)
    for i in range(4): 
        a=TAU*i/4+.4; b=ball('bl',(.5*math.cos(a),-.3,2.55+.5*math.sin(a)),(1.05,.09,.56),'mint'); b.rotation_euler=(.35,-a,0)
    ball('hb',(0,-.36,2.55),(.3,.2,.3),'gold')
    for y,r in((-.12,1.12),(-.46,1.12)): torus('cg',(0,y,2.55),r,.045,'pot',(math.pi/2,0,0))
    for i in range(16): a=TAU*i/16; line('cw',[(.15*math.cos(a),-.56,2.55+.15*math.sin(a)),(.8*math.cos(a),-.56,2.55+.8*math.sin(a)),(1.12*math.cos(a),-.46,2.55+1.12*math.sin(a)),(1.12*math.cos(a),-.12,2.55+1.12*math.sin(a))],.016,'pot')
    for i in range(3): ball('bt',(-.25+i*.25,-.62,.4),(.16,.12,.12),('red','gold','grassy')[i])
    flower(1.1,-.9); tuft(-1.1,-.85)

def faucet():
    pad(1.5,'silver'); lathe('bas',[(1.12,.1),(1.2,.2),(1.2,.62),(1.1,.62),(1.02,.3),(.01,.3)],'porc'); lathe('wt',[(1.1,.5),(.01,.51)],'water')
    rod('p',(.55,.45,.3),(.55,.45,1.9),.24,'pot'); ball('j',(.55,.45,1.95),(.62,.62,.62),'pot'); line('ar',[(.55,.45,2.0),(.25,.2,2.15),(-.1,-.1,2.1),(-.3,-.25,1.85)],.2,'pot'); rod('sp',(-.3,-.25,1.9),(-.32,-.27,1.6),.25,'potd')
    rod('hs',(.55,.45,2.2),(.55,.45,2.55),.09,'potd')
    for i in range(4): a=TAU*i/4+.4; ball('hk',(.55+.32*math.cos(a),.45+.32*math.sin(a),2.6),(.42,.42,.2),'blue2')
    ball('hc',(.55,.45,2.66),(.24,.24,.14),'rubber'); rod('fl',(-.32,-.27,1.6),(-.32,-.27,.5),.12,'water',end=.16); ball('spl',(-.32,-.27,.54),(.6,.6,.12),'foam')
    babyduck(-.55,.45,.45,.34,False); door(.75,-1.02,.1,.72,'blue2'); flower(-1.15,-.8,m='lav')

def bottle():
    pad(1.5,'silver')
    for x in(-.7,.7):
        for y in(-.55,.55): rod('lg',(x,y,.1),(x*.85,y*.85,1.15),.09,'honey')
    rod('dk',(0,0,1.1),(0,0,1.22),.98,'woodl',sides=32); lathe('wt',[(.72,1.24),(.8,1.32),(.8,2.35),(.01,2.35)],'water')
    lathe('bt',[(.8,1.22),(.88,1.3),(.88,2.6),(.74,2.95),(.34,3.15),(.3,3.3)],'glass'); rod('cp',(0,0,3.25),(0,0,3.5),.36,'blue2',sides=28); lathe('lb',[(.89,1.7),(.905,1.71),(.905,2.1),(.89,2.11)],'rubber'); ball('dr',(0,-.9,1.9),(.26,.06,.32),'blue2')
    box('hs',(0,-.3,.5),(.9,.8,.8),'blue2',.08); door(0,-.72,.12,.8,'navy'); line('pp',[(.8,-.2,1.2),(1.15,-.4,.9),(1.15,-.6,.15)],.07,'pot'); flower(-1.1,-.85); tuft(1.2,-.9)

def guard():
    pad(1.3,'silver'); step(-1.0,w=.6)
    box('bx',(0,0,.85),(1.5,1.1,1.5),'cream',.05); box('sl',(0,0,.95),(1.54,1.14,.9),'blue2',.04); box('st',(0,-.58,1.15),(1.3,.02,.3),'rubber',.01); ball('dkl',(0,-.6,1.15),(.34,.04,.2),'duck')
    door(-.3,-.58,.12,.85,'navy'); window(.38,-.6,.6,.7); box('rf',(0,0,1.66),(1.75,1.35,.14),'navy',.05)
    for i in range(5): x=-.5+i*.25; rod('mt',(x,-.1,1.7),(x,-.1,2.15),.05,'woodl'); ball('mh',(x,-.1,2.2),(.17,.17,.22),'red')
    lathe('sr',[(.2,1.72),(.2,1.95),(.12,2.05),(.01,2.06)],'red',(.45,.35,0)); 
    line('ga',[(.95,-.95,.6),(1.6,-1.15,.66)],.05,'red'); rod('gp',(.95,-.95,.1),(.95,-.95,.7),.07,'rubber'); flower(-1.0,-.85)

def assist():
    pad(1.45,'cream'); step(-1.1,w=.7)
    box('bd',(0,0,1.15),(1.9,.75,2.1),'teald',.14); box('sc',(0,-.39,1.85),(1.5,.06,.46),'lime',.05)
    for i in range(3): box('dg',(-.35+i*.35,-.43,1.85),(.2,.02,.3),'black',.03)
    for r in range(2):
        for c in range(4): 
            if r==1 and c in(1,2): continue
            box('k',(-.57+c*.38,-.41,1.38-r*.36),(.28,.1,.25),('rubber','rubber','rubber','gold')[c] if r==0 else 'red' if c==3 else 'rubber',.05)
    door(0,-.42,.12,1.0,'wood'); rod('pn',(1.2,-.3,.1),(1.2,-.3,2.0),.11,'red'); rod('pt',(1.2,-.3,2.0),(1.2,-.3,2.3),.11,'woodl',end=.01); box('pp',(-1.2,-.5,.35),(.5,.4,.5),'porc',.02); flower(-1.0,-1.0,m='lav')

def washer():
    pad(1.65,'silver'); step(-1.15,w=.8)
    box('b',(0,0,1.12),(2.1,1.7,2.0),'porc',.14); box('tp',(0,-.86,1.88),(2.0,.06,.34),'silver',.03); rod('kn',(.65,-.88,1.88),(.65,-.98,1.88),.14,'blue2'); box('dr',(-.55,-.9,1.88),(.6,.05,.2),'rubber',.02)
    for i in range(2): ball('bt',(.12+i*.2,-.92,1.88),(.12,.08,.12),('grassy','red')[i])
    torus('rg',(0,-.88,1.12),.55,.11,'pot',(math.pi/2,0,0)); rod('gl',(0,-.82,1.12),(0,-.9,1.12),.5,'water',sides=36)
    for x,z in((-.2,.95),(.15,1.2),(.25,.92),(-.1,1.3)): ball('fe',(x,-.92,z),(.26,.06,.2),'rubber')
    for x,h in((-.7,.95),(-.25,1.25)): rod('ch',(x,.4,2.1),(x,.4,2.1+h),.15,'red'); rod('cr',(x,.4,2.05+h),(x,.4,2.2+h),.19,'rubber')
    door(.72,-.88,.12,.8,'blue2'); 
    for x,y,z in((-1.25,-.8,.28),(-1.2,-.75,.55),(-.85,-1.1,.26)): ball('pl',(x,y,z),(.62,.45,.3),'pink' if z>.5 else 'rubber')

def blender():
    pad(1.6,'silver'); step(-1.2,w=.7)
    lathe('bs',[(1.05,.1),(1.1,.2),(.95,.95),(.75,1.15),(.01,1.15)],'red'); lathe('rn',[(.72,1.12),(.74,1.25),(.01,1.25)],'pot'); lathe('mx',[(.6,1.27),(.86,2.3),(.01,2.35)],'jam')
    import random; R=random.Random(6)
    for i in range(26): a=R.random()*TAU; r=.75*math.sqrt(R.random()); ball('pc',(r*math.cos(a),r*math.sin(a),2.36+R.uniform(0,.14)),(R.uniform(.18,.27),)*3,'pop' if i%4 else 'berry')
    lathe('jr',[(.68,1.24),(.98,2.75),(1.0,2.8)],'glass'); lathe('ld',[(1.02,2.76),(1.02,2.9),(.5,2.98),(.01,2.98)],'black'); ball('lk',(0,0,3.05),(.3,.3,.2),'red'); line('hd',[(.86,.1,2.6),(1.4,.1,2.5),(1.35,.1,1.7),(.75,.1,1.5)],.09,'black')
    door(-.3,-.98,.12,.95,'navy')
    for i in range(3): ball('bt',(.2+i*.25,-.98+i*.06,.75),(.17,.12,.17),('gold','grassy','rubber')[i])
    for x,y,m in((-1.25,-.85,'gold'),(-.95,-1.15,'teal'),(1.15,-.95,'gold')): box('bx',(x,y,.32),(.42,.36,.4),m,.04); box('rb',(x,y,.32),(.1,.38,.42),'red',.01)

def harbor():
    pad(1.65,'silver'); step(-1.2,w=.7)
    box('sd',(-.35,.1,.62),(1.5,1.2,1.05),'blue2',.07); box('rf',(-.35,.1,1.2),(1.7,1.4,.14),'rubber',.05); door(-.6,-.52,.12,.95,'wood'); window(.05,-.52,.65,.75); box('sg',(-.35,-.62,1.4),(1.1,.07,.34),'wood',.04); ball('an',(-.35,-.67,1.4),(.3,.05,.2),'gold')
    rod('ms',(.85,.3,.1),(.85,.3,2.9),.11,'red'); rod('bm',(.85,.3,2.75),(-.55,-.35,3.05),.08,'red'); rod('bk',(.85,.3,2.75),(1.4,.55,2.6),.09,'red'); box('cw',(1.45,.57,2.45),(.36,.3,.36),'black',.04)
    rod('cb',(-.5,-.33,3.02),(-.5,-.33,2.2),.02,'black')
    for q in(-.1,.1): box('pg',(-.5+q,-.33,2.02),(.1,.2,.42),'woodl',.02)
    box('cr',(-.5,-.33,1.72),(.5,.42,.36),'gold',.03)
    for x,y,z,m in((1.0,-.7,.3,'red'),(1.0,-.7,.72,'teal'),(1.35,-.35,.3,'gold')): box('ct',(x,y,z),(.7,.42,.4),m,.03)

def ship():
    v=[(-1.9,0,.95),(-1.4,-.62,.85),(1.4,-.7,.85),(1.75,-.45,.9),(1.75,.45,.9),(1.4,.7,.85),(-1.4,.62,.85),(-1.4,0,0),(-1.1,-.4,0),(1.3,-.5,0),(1.3,.5,0),(-1.1,.4,0)]
    mesh('hull',v,[(0,7,8,1),(1,8,9,2),(2,9,3),(3,9,10,4),(4,10,5),(5,10,11,6),(6,11,7,0),(0,1,2,3,4,5,6)],'red'); 
    for q in(-1,1): line('rl',[(-1.9,0,.98),(-1.4,q*.62,.88),(1.4,q*.7,.88),(1.75,q*.45,.93)],.06,'rubber')
    for i,(x,y,z,m) in enumerate(((-.7,-.25,1.05,'gold'),(-.7,.25,1.05,'teal'),(0,-.25,1.05,'blue2'),(0,.25,1.05,'pink'),(-.35,-.25,1.42,'pink'),(-.35,.25,1.42,'gold'))): box('ct',(x,y,z),(.64,.44,.34),m,.03)
    box('cb',(1.0,0,1.3),(.7,.95,.9),'rubber',.08); box('cr',(1.0,0,1.8),(.8,1.05,.1),'navy',.03); rod('fn',(1.15,0,1.8),(1.15,0,2.3),.17,'gold'); rod('fb',(1.15,0,2.12),(1.15,0,2.22),.175,'red')
    for y in(-.25,.25): box('wn',(.64,y,1.45),(.03,.32,.26),'lit',.02)
    window(.8,-.5,1.35,.6); window(1.2,-.5,1.35,.6); babyduck(-1.25,0,.9,.36)

def thief(fr):
    catwalk(fr); r=next(o for o in bpy.data.objects if o.name.startswith('r') and o.type=='EMPTY' and o.parent is None and o.name.split('.')[0]=='r')
    h=next(o for o in bpy.data.objects if o.name.split('.')[0]=='h' and o.type=='EMPTY')
    for o in list(bpy.data.objects):
        if o.name.split('.')[0] in('fs',): o.hide_render=True
        if o.type in('MESH','CURVE') and o.data.materials and o.data.materials[0].name in('cat','catd'): o.data.materials[0]=S.color('slate' if o.data.materials[0].name=='cat' else 'coal')
    ball('mask',(0,-.42,.2),(1.62,.72,.5),'black',h)
    lathe('bn',[(.76,.42),(.78,.5),(.6,.82),(.25,.98),(.01,1.0)],'black',parent=h); ball('sk',(.15,.75,2.45),(1.25,1.2,1.25),'sand',r); rod('sn',(.05,.35,2.9),(0,.05,3.05),.2,'sand',r); torus('sr',(.05,.3,2.92),.2,.05,'red',(.9,0,0),r); rod('co',(.15,.14,2.45),(.15,.10,2.45),.32,'gold',r,sides=24)

def icon2(k):
    if k=='pillow':
        for z,m in((.62,'pink'),(1.25,'rubber')):
            p=ball('p',(0,0,z),(1.75,1.3,.62),m)
            for x in(-.8,.8):
                for y in(-.5,.5): ball('c',(x,y,z),(.3,.3,.3),m)
        ball('f',(0,-.55,1.35),(.5,.12,.3),'duck')
    else:
        box('b',(0,0,.85),(1.4,1.1,1.3),'gold',.06); box('r',(0,0,.85),(.26,1.13,1.33),'red',.02); box('r2',(0,0,1.0),(1.43,1.13,.2),'red',.02)
        for q in(-1,1): ball('bw',(q*.24,0,1.68),(.5,.26,.34),'red')
        ball('p',(.35,-.57,.6),(.3,.1,.3),'pop'); ball('b1',(-.38,-.57,.6),(.26,.1,.26),'berry')

# ---------- big-ticket things ----------
S.PALETTE.update({'gem':'4fd6f2','gemd':'2aa5d8'})
def airport():
    pad(1.7,'silver'); step(-1.25,w=.8)
    box('hs',(-.45,.15,.55),(1.7,1.2,.95),'rubber',.08); box('gl',(-.45,-.46,.68),(1.4,.04,.42),'foam',.04); box('rf',(-.45,.15,1.08),(1.9,1.4,.14),'blue2',.05); door(-.45,-.48,.12,.85,'navy')
    lathe('mill',[(.42,.1),(.46,.2),(.3,.7),(.36,1.2),(.28,1.7),(.5,2.0),(.56,2.1)],'wood',(.95,.1,0)); lathe('gls',[(.56,2.1),(.66,2.5),(.01,2.5)],'foam',(.95,.1,0)); lathe('cap',[(.72,2.5),(.7,2.6),(.4,2.85),(.01,2.9)],'red',(.95,.1,0)); ball('tp',(.95,.1,2.98),(.24,.24,.24),'gold')
    for i in range(6): a=TAU*i/6; rod('fr',(.95+.56*math.cos(a),.1+.56*math.sin(a),2.1),(.95+.66*math.cos(a),.1+.66*math.sin(a),2.5),.03,'red')
    rod('ws',(-1.25,-.75,.1),(-1.25,-.75,1.3),.04,'pot'); 
    for i in range(3): rod('wk',(-1.25-.2*i,-.75,1.25-.03*i),(-1.45-.2*i,-.75,1.22-.03*i),.15-.025*i,'red' if i%2==0 else 'rubber',end=.13-.025*i)
    flower(1.3,-.95)
def plane():
    b=ball('b',(0,0,1),(.8,2.6,.8),'rubber'); box('st',(0,-.05,1),(.82,1.5,.12),'red',.05); ball('ns',(0,-1.15,1),(.5,.4,.5),'red')
    for q in(-1,1):
        w=box('w',(q*1.05,.05,.95),(1.7,.6,.1),'red',.05); w.rotation_euler.z=q*.12; ball('en',(q*.85,-.28,.85),(.26,.5,.26),'gold')
        box('tw',(q*.42,1.1,1.1),(.7,.34,.07),'red',.03)
    box('fn',(0,1.12,1.42),(.09,.42,.6),'red',.03)
    for q in(-.06,.06): ball('pp',(q*9*0,-1.4,1),(.1 if q<0 else 1.1,.05,1.1 if q<0 else .1),'silver')
    box('cb',(0,-.3,1.42),(.5,.5,.1),'woodl',.05); babyduck(0,-.35,1.3,.42); box('cg',(0,.4,1.45),(.4,.36,.32),'gold',.03)
def golden():
    pad(1.6,'cream')
    for i,(r,h) in enumerate(((1.25,.3),(1.0,.3),(.78,.3))): rod('pl',(0,0,.1+i*.3),(0,0,.4+i*.3),r,'porc' if i%2==0 else 'lav',sides=40); torus('rg',(0,0,.4+i*.3),r,.05,'gold')
    z=1.0; ball('b',(0,.1,z+.7),(1.5,1.7,1.3),'gold'); ball('tl',(0,.95,z+1.05),(.5,.7,.4),'gold').rotation_euler.x=.7; ball('h',(0,-.35,z+1.75),(1.15,1.1,1.08),'gold'); ball('bk',(0,-.98,z+1.62),(.55,.55,.2),'beak')
    for q in(-1,1): ball('w',(q*.74,.1,z+.75),(.3,1.1,.75),'honey'); ball('e',(q*.27,-.83,z+1.9),(.2,.12,.26),'black')
    for i in range(5): a=TAU*i/5+.3; rod('cr',(.3*math.cos(a),-.32+.3*math.sin(a),z+2.2),(.36*math.cos(a),-.32+.36*math.sin(a),z+2.6),.09,'sun',end=.02); ball('jw',(.36*math.cos(a),-.32+.36*math.sin(a),z+2.62),(.12,)*3,'red')
    torus('cb',(0,-.32,z+2.22),.32,.07,'sun')
    for i in range(4): a=TAU*i/4+.78; flower(1.42*math.cos(a),1.42*math.sin(a),m='red')
def balloon():
    pad(1.55,'silver'); n=12
    for i in range(n):
        v=[];f=[];rows=12
        for j in range(rows+1):
            t=j/rows; ph=math.pi*t; r=1.35*math.sin(ph)**.9*(1 if t<.5 else 1-.18*(t-.5)*2)+.16*(t>.9); z=3.0+1.5*math.cos(ph)*(1 if t<.5 else 1.12)
            for k in range(4): a=TAU*(i+k/3)/n; b=1+.03*math.sin(math.pi*k/3); v.append((r*b*math.cos(a),r*b*math.sin(a),z))
        for j in range(rows):
            for k in range(3): f.append((j*4+k,(j+1)*4+k,(j+1)*4+k+1,j*4+k+1))
        smooth(mesh('g',v,f,('red','duck','teal','rubber')[i%4]))
    for i in range(4): a=TAU*i/4+.78; rod('rp',(.42*math.cos(a),.42*math.sin(a),.85),(.55*math.cos(a),.55*math.sin(a),1.6),.025,'wood')
    lathe('bk',[(.42,.22),(.52,.3),(.56,.85),(.48,.85),(.4,.5),(.01,.5)],'honey'); torus('br',(0,0,.86),.53,.06,'wood'); babyduck(-.12,-.1,.55,.42,False); babyduck(.24,.12,.55,.36,False)
    line('rp2',[(.5,-.1,.6),(1.0,-.5,.2)],.03,'wood'); rod('pg',(1.0,-.5,.08),(1.0,-.5,.36),.05,'red'); flower(-1.15,-.8); flower(1.2,-.95,m='lav')
def gem():
    n=8; v=[(0,0,.1)]+[(.95*math.cos(TAU*i/n),.95*math.sin(TAU*i/n),1.15) for i in range(n)]+[(.58*math.cos(TAU*(i+.5)/n),.58*math.sin(TAU*(i+.5)/n),1.6) for i in range(n)]
    f=[(0,1+(i+1)%n,1+i) for i in range(n)]+[(1+i,1+(i+1)%n,1+n+i) for i in range(n)]+[(1+(i+1)%n,1+n+(i+1)%n,1+n+i) for i in range(n)]+[tuple(1+n+i for i in range(n))]
    o=mesh('gm',v,f,'gem'); o.data.materials.append(S.color('gemd')); o.data.materials.append(S.color('foam'))
    for i,p in enumerate(o.data.polygons): p.material_index=(1 if i%2 else 0) if i<n else (2 if i%2 else 0)

OUTDIR=Path(__file__).resolve().parent/'raw'; OUTDIR.mkdir(exist_ok=True); S.OUT=OUTDIR
def shot(name,fn,h,span,px,samples=28,offset=(5,-8,5.6)):
    S.materials.clear(); bpy.ops.outliner.orphans_purge(do_recursive=True)
    sc=S.studio((0,0,h),offset,span,px); sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=4; sc.view_settings.view_transform='Standard'
    for l in bpy.data.lights: l.energy*=.62
    for k in S.PALETTE:
        if k!='glass': tint(k) if k in('lit','pot','potd','porc','teal','red','redd','jam','blue2','berry') else None
    glass(); fn(); render(name); print('done',name,flush=True)

JOBS={}
for n,f,h,sp in [('hall',hall,1.35,4.6),('teapot',teapot,.95,4.4),('sneaker',sneaker,.95,4.6),('popcorn',popcorn,.95,4.2),('jam',jam,1.0,3.8),('market',market,1.15,4.4),('bulb',bulb,1.75,5.0)]:
    JOBS[n]=(f,h,sp,400)
for k in('corn','berry'):
    for st in range(3): JOBS[f'{k}{st}']=((lambda k=k,st=st:field(k,st)),.5,4.4,360)
for n,f,h,sp in [('mug',mug,.95,3.7),('carton',carton,1.6,5.0),('toaster',toaster,.95,4.2),('fountain',fountain,.7,4.2),('books',books,1.1,4.4),('telly',telly,1.2,4.6),('clock',clock,1.7,5.2),('tin',tin,1.05,4.2),('wheel',wheel,1.75,5.4)]:
    JOBS[n]=(f,h,sp,400)
JOBS['sling']=(sling,1.35,4.6,400); JOBS['yarn']=(yarn,1.2,4.5,400); JOBS['sponge']=(sponge,.85,4.2,400); JOBS['wave']=(wave,1.2,7.2,420)
for i in range(4): JOBS[f'gull{i}']=((lambda i=i:gull(i)),1.0,4.6,200)
for i in range(6): JOBS[f'cw{i}']=((lambda i=i:catwalk(i)),1.7,5.6,300)
for n,f,h,sp in [('battery',battery,1.25,4.4),('fan',fan,1.7,5.2),('faucet',faucet,1.25,4.4),('bottle',bottle,1.65,5.2),('guard',guard,1.05,4.0),('assist',assist,1.15,4.4),('washer',washer,1.55,5.2),('blender',blender,1.5,5.0),('harbor',harbor,1.5,5.0),('ship',ship,1.1,4.8)]:
    JOBS[n]=(f,h,sp,400)
for i in range(6): JOBS[f'tc{i}']=((lambda i=i:thief(i)),1.7,5.6,300)
for k in('pillow','snack'): JOBS['ic_'+k]=((lambda k=k:icon2(k)),.95,2.6,128)
JOBS['airport']=(airport,1.4,4.9,400); JOBS['plane']=(plane,1.0,4.0,260); JOBS['golden']=(golden,1.8,5.2,400); JOBS['balloon']=(balloon,2.2,5.6,420); JOBS['ic_gem']=(gem,.9,2.2,128)
JOBS['lamp']=(lamp,.95,2.7,170); JOBS['planter']=(planter,.45,1.8,120); JOBS['bench']=(bench,.4,1.9,120)
JOBS['car_x']=(car,.5,2.4,130)
def turned(f,r):
    def g():
        f(); j=S.joint('turn')
        for o in list(bpy.context.scene.objects):
            if o.parent is None and o is not j and o.type in('MESH','CURVE','EMPTY'): o.parent=j
        j.rotation_euler.z=r
    return g
JOBS['car_y']=(turned(car,-math.pi/2),.5,2.4,130); JOBS['car_x2']=(turned(car,math.pi),.5,2.4,130); JOBS['car_y2']=(turned(car,math.pi/2),.5,2.4,130)
JOBS['boat']=(boat,.6,3.4,220)
for n,f in(('teapot',teapot),('sneaker',sneaker),('popcorn',popcorn),('jam',jam),('market',market),('bulb',bulb)): JOBS['it_'+n]=((lambda f=f:f(True)),.95,4.0,200)
for k in('corn','popcorn','berry','jam','coin','heart'): JOBS['ic_'+k]=((lambda k=k:icon(k)),.95,2.15,128)
JOBS['cat0']=(lambda:cat(False),.8,4.4,460); JOBS['cat1']=(lambda:cat(True),1.0,4.4,460)
for tag,hat,mayor in(('n',None,False),('m',None,True),('muffs','muffs',False),('sock','sock',False),('shades','shades',False),('a','assist',False),('g','guard',False),('t1','t1',False),('t2','t2',False),('t3','t3',False)):
    for v in('front','back'):
        for fr in range(8): JOBS[f'dk_{tag}_{v}_{fr}']=((lambda v=v,fr=fr,hat=hat,mayor=mayor:duck(v,fr,hat,mayor)),1.16,2.75,150)
for n,f,h,sp in[('tourboat',tourboat,1.0,5.2)]: JOBS[n]=(f,h,sp,340)
JOBS['gift0']=(lambda:giftbox(False),.95,3.6,260); JOBS['gift1']=(lambda:giftbox(True),1.2,4.2,300)
for n in('lantern','pyramid','tower','toucan','liberty','rocket'): JOBS['sv_'+n]=(globals()['sv_'+n],1.05,2.9,190)
def kshot():
    S.materials.clear(); sc=S.studio((0,2,0),(0,-7,11),15,512); sc.cycles.samples=32; sc.cycles.use_denoising=True; sc.view_settings.view_transform='Standard'
    for o in [o for o in bpy.data.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
    bpy.ops.object.light_add(type='SUN'); o=bpy.context.object; o.data.energy=2.6; o.data.angle=.12; o.rotation_euler=(.6,.35,.3); o.data.color=(1,.9,.76)
    sc.render.resolution_x=720; sc.render.resolution_y=1280; sc.render.film_transparent=False; bpy.context.scene.camera.data.ortho_scale=20
    kitchen(); render('kitchen'); print('done kitchen')
if __name__=='__main__':
    want=sys.argv[1:] or list(JOBS)+['kitchen']
    for w in want:
        if w=='kitchen': kshot()
        else: shot(w,*JOBS[w])
