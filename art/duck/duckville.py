"""Models and renders the Duck Village sprites.

    pip install bpy==5.1.2 pillow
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
JOBS['boat']=(boat,.6,3.4,220)
for n,f in(('teapot',teapot),('sneaker',sneaker),('popcorn',popcorn),('jam',jam),('market',market),('bulb',bulb)): JOBS['it_'+n]=((lambda f=f:f(True)),.95,4.0,200)
for k in('corn','popcorn','berry','jam','coin','heart'): JOBS['ic_'+k]=((lambda k=k:icon(k)),.95,2.15,128)
JOBS['cat0']=(lambda:cat(False),.8,4.4,460); JOBS['cat1']=(lambda:cat(True),1.0,4.4,460)
for tag,hat,mayor in(('n',None,False),('m',None,True),('muffs','muffs',False),('sock','sock',False),('shades','shades',False)):
    for v in('front','back'):
        for fr in range(8): JOBS[f'dk_{tag}_{v}_{fr}']=((lambda v=v,fr=fr,hat=hat,mayor=mayor:duck(v,fr,hat,mayor)),1.16,2.75,150)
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
