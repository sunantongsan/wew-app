"""Bake trench pieces for the wall-like garrison trench (patch 139).

python3.11 tools/island-art/trench.py -- OUTPUT_DIR   then   python3 tools/island-art/pack_tech.py OUTPUT_DIR
trenchX runs along the map's gx axis (world +x), trenchY along gy (world -y). Each spans a whole tile
so neighbouring sections join into one long groove, like walls in Clash of Clans. trenchPost is a lone pit.
"""
from pathlib import Path
import math
here=Path(__file__).resolve().parent
exec(compile((here/'waterfront.py').read_text().split('# Close-set')[0],'waterfront.py','exec'))
_flat=material
def material(color):
    m=_flat(color)
    if m.node_tree and 'Principled BSDF' in m.node_tree.nodes:
        b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=m.diffuse_color;b.inputs['Roughness'].default_value=.9
    return m
SAND=['c9b07a','bda36c','d4bd88','b39a62']
L=.93
def bag(x,y,z,a):
    o=lump((x,y,z),(.075,.042,.038),rng.choice(SAND),True,2);o.rotation_euler.z=a
def helmet(x,y,z,col='5d6b3a'):
    lump((x,y,z+.012),(.05,.05,.026),col,True,2)
def groove(axis):
    # axis 'x' or 'y': long direction. Floor, plank revetments, two rows of sandbags along the lips.
    def P(a,c):return (a,c) if axis=='x' else (c,a)
    def D(a,c):return (a,c) if axis=='x' else (c,a)
    x,y=P(0,0);w,d=D(L,.30)
    box(x,y,.012,w,d,.024,'3e3124')
    for s in (-1,1):
        x,y=P(0,s*.16);w,d=D(L,.025);box(x,y,.05,w,d,.07,'7a4e2e')
        for layer in range(2):
            for j in range(6):
                t=-L/2+(j+.5+(.5 if layer else 0))*L/6
                if t>L/2-.03:continue
                bx,by=P(t,s*.235);bag(bx,by,.045+layer*.06,0 if axis=='x' else math.pi/2)
    for t in (-.2,.2):
        hx,hy=P(t,0);helmet(hx,hy,.08)
def post():
    box(0,0,.012,.34,.34,.024,'3e3124')
    for j in range(12):
        a=j/12*math.tau;bag(.24*math.cos(a),.24*math.sin(a),.045,a+math.pi/2)
        bag(.24*math.cos(a+.26),.24*math.sin(a+.26),.105,a+math.pi/2+.26)
    helmet(0,0,.08)
groove('x');render('trenchX',240,240,3,.70)
groove('y');render('trenchY',240,240,3,.70)
post();render('trenchPost',240,240,3,.70)
