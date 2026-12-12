"""Model and render the coastal settlement. Run with blender -b -P art/models/village.py."""
import math
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import ball, box, line, mesh, rod, studio, render, TAU

# The shore-facing gables share a carved sun compass and brass fittings.
def compass(pos, radius):
    x,y,z=pos
    rod('Compass frame',(x,y,z),(x,y-.08,z),radius,'gold',sides=24)
    rod('Enamel face',(x,y-.082,z),(x,y-.10,z),radius*.81,'deep',sides=24)
    points=[]
    for i in range(8):
        a=TAU*i/8
        r=radius*(.73 if i%2==0 else .24)
        points.append((x+r*math.sin(a),y-.108,z+r*math.cos(a)))
    mesh('Four-point star',points,[list(range(8))],'sun')


def barrel(x,y,z,r=.23):
    for i,(lo,hi,base,top) in enumerate([(0,.18,.85,1),(.18,.72,1,1.03),(.72,1,1.03,.84)]):
        rod('Coopered barrel',(x,y,z+lo*r*2.4),(x,y,z+hi*r*2.4),r*base,'honey',end=r*top)
    for level in (.21,.74):
        rod('Barrel hoop',(x,y,z+level*r*2.4),(x,y,z+level*r*2.4+.045),r*1.045,'deep')
    rod('Lid',(x,y,z+r*2.4),(x,y,z+r*2.4+.025),r*.78,'sand')


def posts(w,d,z0,z1,r=.12):
    for x in (-w/2,w/2):
        for y in (-d/2,d/2):
            rod('Post',(x,y,z0),(x,y,z1),r,'bark')
            rod('Binding',(x,y,z1-.16),(x,y,z1-.065),r*1.12,'sand')


def deck(w,d,z):
    for i in range(8):
        box('Floorboard',(0,d*((i+.5)/8-.5),z),(w,d/8-.012,.12),
            ('honey','wood','honey','sand')[i%4],.029)


def pennant(x,y,z,h,mat):
    rod('Flagstaff',(x,y,z),(x,y,z+h),.043,'honey')
    ball('Finial',(x,y,z+h),(.12,.12,.14),'gold')
    mesh('Swallowtail',[(x,y,z+h-.08),(x+.38,y-.06,z+h-.04),(x+.77,y+.03,z+h-.12),
         (x+.53,y,z+h-.27),(x+.76,y+.02,z+h-.38),(x+.38,y-.06,z+h-.27),(x,y,z+h-.36)],
         [(0,1,5,6),(1,2,3,4,5)],mat)


def roof(w,d,z,h,colors):
    """Overlapping curved tiles laid from the eaves to the ridge."""
    for side in (-1,1):
        x=side*(w/2)
        mesh('Roof underside',[(0,-d/2,z+h),(0,d/2,z+h),(x,d/2,z),(x,-d/2,z)],[(0,1,2,3)],'bark')
        for row in reversed(range(4)):
            inner=row/4
            outer=(row+1.19)/4
            for j in range(7):
                center=d*((j+.5)/7-.5)
                half=d/14
                verts=[]
                for u,v,lift in [(inner,-1,0),(inner,1,0),(outer-.045,1,.01),(outer,.60,0),
                                 (outer+.014,-.53,-.018),(outer-.045,-1,.007),
                                 ((inner+outer)/2,0,.09)]:
                    verts.append((x*u,center+half*v,z+h*(1-u)+.055*(1-inner)+lift))
                tile=mesh('Scalloped tile',verts,[(a,(a+1)%6,6) for a in range(6)],colors[(row*3+j*5+j//2)%len(colors)])
                mod=tile.modifiers.new('Tile edge','SOLIDIFY'); mod.thickness=.05
        for y in (-d/2-.025,d/2+.025):
            rod('Verge trim',(0,y,z+h+.04),(x*1.075,y,z-.04),.077,'honey')
    for y in (-d*.51,d*.51):
        sign=1 if y>0 else -1
        line('Carved eave',[(0,y,z+h+.06),(0,y+sign*.14,z+h+.12),(0,y+sign*.23,z+h+.23)],.047,'gold')
        for side in (-1,1):
            line('Carved eave',[(side*w*.48,y,z+.05),(side*w*.535,y,z+.06),(side*w*.59,y,z+.22)],.041,'gold')
    rod('Carved ridge',(0,-d*.56,z+h+.06),(0,d*.56,z+h+.06),.10,'gold')


def hut_shell(w,d,base,wallh,roofh,colors):
    top=base+wallh
    box('Plaster',(0,0,base+wallh/2),(w,d,wallh),'cream',.08)
    for y in (-d/2,d/2):
        mesh('Timbered gable',[(-w/2,y,top),(w/2,y,top),(0,y,top+roofh)],[(0,1,2)],'sand')
        box('Cross beam',(0,y,top),(w+.13,.13,.14),'bark')
    posts(w,d,base,top+.06,.113)
    roof(w+.55,d+.58,top,roofh,colors)
    y=-d/2-.05
    box('Door surround',(-.14,y,base+.49),(.79,.13,1.02),'bark',.12)
    box('Lagoon door',(-.14,y-.07,base+.47),(.61,.13,.94),'jade',.105)
    for dx in (-.14,0,.14):
        box('Panel seam',(dx-.14,y-.14,base+.44),(.014,.015,.66),'deep',.004)
    ball('Door latch',(.033,y-.165,base+.49),(.094,.071,.10),'gold')
    for yy in (-.23,.24):
        box('Shutter',(w/2+.025,yy,base+.67),(.11,.40,.54),'deep',.045)
        for off in (-.12,0,.12):
            box('Window louvre',(w/2+.094,yy,base+.67+off),(.07,.34,.046),'mint',.015)
    compass((0,y-.03,top+.22),.20)


def plants(x,y,z):
    for i in range(7):
        a=i*2.4
        tip=(x+.32*math.cos(a),y+.32*math.sin(a),z+.36+(i%3)*.07)
        mid=((x+tip[0])/2,(y+tip[1])/2,z+.24)
        blade=[(x,y,z),(mid[0]-.09*math.sin(a),mid[1]+.09*math.cos(a),mid[2]),tip,
               (mid[0]+.09*math.sin(a),mid[1]-.09*math.cos(a),mid[2]),(mid[0],mid[1],mid[2]+.07)]
        mesh('Coastal leaf',blade,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'leaf' if i%2 else 'lime')


def hut():
    box('Stone plinth',(0,0,.17),(2.22,1.92,.32),'slate',.14)
    deck(2.65,2.25,.35)
    hut_shell(1.77,1.40,.40,1.27,.91,('jade','mint','jade','sea','deep'))
    for i in range(2):
        box('Welcome step',(-.16,-1.24+.16*i,.08+.11*i),(.88,.36,.15),'sand',.055)
    barrel(1.01,-.66,.42,.23)
    plants(-.88,-.92,.39)
    for j in range(5):
        a=j*2.4
        x=-.88+.18*math.sin(a)
        y=-.92+.18*math.cos(a)
        z=.73+.04*(j%3)
        for petal in range(5):
            angle=petal*TAU/5
            ball('Frangipani',(x+.045*math.cos(angle),y+.045*math.sin(angle),z),(.080,.064,.06),'cream')
        ball('Flower center',(x,y,z+.016),(.055,.055,.044),'gold')
    pennant(0,.59,2.61,.53,'scarf')


def flame(x,y,z,s):
    for dx,dy,dz,k,m in [(0,0,.22,.95,'scarf'),(.10,-.06,.29,.70,'gold'),(-.05,-.10,.16,.52,'sun')]:
        obj=ball('Flame',(x+dx*s,y+dy*s,z+dz*s),(.34*s*k,.30*s*k,.61*s*k),m)
        obj.rotation_euler.y=.22


def smith():
    box('Forge foundation',(0,0,.18),(2.93,2.19,.37),'slate',.16)
    hut_shell(1.72,1.46,.37,1.11,.70,('brick','scarf','coral','brick','honey'))
    x,y=1.02,.18
    ball('Kiln',(x,y,.89),(1.18,1.27,1.38),'brick')
    for i in range(5):
        z=1.21+i*.27
        rod('Tapered stack',(x,y,z),(x,y,z+.29),.37-i*.029,'slate' if i%2 else 'stone',end=.35-i*.03,sides=9)
    rod('Chimney crown',(x,y,2.56),(x,y,2.72),.34,'honey',sides=9)
    rod('Soot',(x,y,2.72),(x,y,2.725),.23,'coal',sides=9)
    ball('Kiln arch',(x,-.34,.91),(.86,.33,.84),'sand')
    ball('Kiln mouth',(x,-.48,.87),(.64,.22,.62),'coal')
    flame(x,-.61,.60,.85)
    box('Anvil foot',(-.58,-1.04,.46),(.47,.38,.16),'stone')
    box('Anvil neck',(-.58,-1.04,.61),(.30,.31,.24),'slate')
    box('Anvil face',(-.58,-1.04,.76),(.68,.40,.16),'silver')
    rod('Anvil horn',(-.90,-1.04,.75),(-1.20,-1.04,.78),.14,'silver',end=.018)
    barrel(-1.10,.24,.35,.24)


def pier():
    posts(2.28,2.02,0,.98,.13)
    deck(2.70,2.41,.67)
    mast=(-.42,.25)
    rod('Mast',(*mast,.69),(*mast,2.96),.088,'bark',end=.062)
    rod('Yard',(-.62,.23,2.72),(1.01,.23,2.55),.063,'honey')
    for i in range(5):
        u=i/5; v=(i+1)/5
        def sail(t,h):
            return (-.41+1.32*t+.16*(1-h),.20-.26*math.sin(math.pi*t)-.20*math.sin(math.pi*h),
                    1.34+h*(1.38-.14*t)+.10*math.sin(math.pi*t))
        verts=[sail(t,h) for h in (0,.5,1) for t in (u,v)]
        cloth=mesh('Striped sail',verts,[(0,1,3,2),(2,3,5,4)],'cream' if i%2 else 'sea')
        cloth.modifiers.new('Hem','SOLIDIFY').thickness=.02
    line('Standing rigging',[(-1.08,.89,.84),(-.42,.25,2.87),(1.08,.89,.84)],.025,'sand')
    pennant(*mast,2.76,.52,'scarf')
    for x in (-1.18,1.18):
        for y in (-1.05,1.03):
            rod('Bollard',(x,y,.65),(x,y,1.14),.115,'wood')
            rod('Rope band',(x,y,.97),(x,y,1.056),.126,'cream')
        line('Side rope',[(x,-1.05,1.04),(x,0,.87),(x,1.03,1.04)],.034,'sand')
    barrel(.82,-.58,.745,.24)
    for i in range(3):
        box('Gangplank',(-.44+i*.26,-1.34,.57),(.25,.74,.13),'honey',.025)
    for i in range(5):
        y=-1.17; x=.17
        line('Fishing net',[(x+i*.115,y,.72),(x+i*.10,y-.08,.14+.05*abs(2-i))],.018,'cream')
        line('Net twine',[(x,y-.07,.22+i*.105),(x+.22,y-.10,.17+i*.105),(x+.46,y-.07,.26+i*.105)],.013,'sand')


def fishpond():
    rod('Pool base',(0,0,.06),(0,0,.27),1.13,'deep',sides=16)
    rod('Water',(0,0,.27),(0,0,.32),1.10,'water',sides=40)
    for i in range(14):
        a=i*TAU/14; x,y=math.cos(a),math.sin(a)
        stone=ball('Riverstone',(1.14*x,1.14*y,.30),(.52,.34,.34+(.07 if i%3==1 else 0)),
                   ('stone','silver','slate','stone')[i%4])
        stone.rotation_euler.z=a+math.pi/2
    for x,y,z in [(-.35,-.33,.35),(.33,.12,.36)]:
        ball('Koi body',(x,y,z),(.44,.18,.15),'gold')
        mesh('Tail',[(x-.16,y,z+.02),(x-.33,y-.12,z+.09),(x-.34,y+.10,z+.08)],[(0,1,2)],'coral')
        ball('Koi eye',(x+.13,y-.052,z+.054),(.044,.04,.04),'ink')
        line('Ripple',[(x+.24,y-.17,z),(x+.34,y-.04,z),(x+.33,y+.11,z)],.016,'foam')
    for x,y,h in [(-.64,.77,1.1),(-.85,.66,.88),(-.44,.86,.96)]:
        rod('Reed',(x,y,.29),(x+.08,y,h),.025,'leaf')
        ball('Cattail',(x+.08,y,h),(.102,.104,.29),'honey')
    plants(.66,.68,.33)
    for i in range(3):
        ball('Lily pad',(-.57+i*.22,.40+(i%2)*.13,.34),(.31,.25,.045),'lime')
    ball('Lotus',(-.50,.46,.405),(.13,.13,.13),'coral')


def lookout():
    posts(1.28,1.18,.09,2.02,.145)
    for x in (-.64,.64):
        for y in (-.59,.59):
            box('Stone footing',(x,y,.135),(.45,.42,.28),'stone',.075)
    for side in (-1,1):
        rod('Side brace',(side*.64,-.58,.33),(side*.64,.58,1.77),.077,'honey')
        rod('Front brace',(side*.64,-.59,.36),(-side*.64,-.59,1.77),.074,'honey')
    deck(1.94,1.71,1.85)
    posts(1.50,1.25,1.85,2.80,.082)
    roof(1.98,1.86,2.80,.66,('gold','sand','honey','sun'))
    for x in (-.77,.77):
        rod('Rail',(x,-.68,2.22),(x,.68,2.22),.061,'honey')
    box('Parapet',(0,-.68,2.10),(1.63,.11,.41),'jade',.045)
    compass((0,-.75,2.12),.17)
    for x in (.18,.56):
        rod('Ladder stile',(x,-1.03,.08),(x,-.68,1.86),.046,'bark')
    for i in range(7):
        rod('Ladder rung',(.17,-1.01+i*.045,.20+i*.23),(.57,-1.01+i*.045,.20+i*.23),.037,'cream')
    ball('Signal lamp',(0,.06,2.37),(.36,.37,.50),'sun')
    rod('Beacon cap',(0,.06,2.61),(0,.06,2.72),.23,'deep',end=.09)
    rod('Spyglass',(.36,-.06,2.40),(1.11,-.26,2.60),.10,'deep',end=.16)
    rod('Lens rim',(1.02,-.235,2.58),(1.13,-.27,2.61),.17,'gold')
    pennant(0,.46,3.47,.65,'jade')
    plants(-.64,-.52,.18)


def camp():
    for x in (-.82,.82):
        rod('Tent leg',(x,-.74,.04),(0,-.73,1.62),.071,'honey')
        rod('Guy rope',(x*1.52,-1.0,.08),(x*.55,-.73,1.10),.022,'cream')
    rod('Tent ridge',(0,-.92,1.63),(0,.92,1.63),.071,'honey')
    for side in (-1,1):
        for j in range(5):
            y=-.83+j*.33
            pts=[(side*x,y+dy,z) for x,z in [(0,1.65),(.42,.96),(1.08,.24)] for dy in (0,.34)]
            mesh('Tent canvas',pts,[(0,1,3,2),(2,3,5,4)],'jade' if j%2==0 else 'sea')
        mesh('Tent flap',[(0,-.835,1.62),(side*1.07,-.835,.24),(side*.86,-.86,.25),(side*.31,-.88,.97)],
             [(0,1,2,3)],'mint')
        line('Piping',[(0,-.85,1.66),(side*.43,-.85,.95),(side*1.08,-.85,.24)],.031,'cream')
    # A compass patch stitched onto the seaward slope of the canvas.
    center=(.66,-.23,.69)
    def patch_point(u,v,rise):
        return (center[0]-.66*v+rise,center[1]+u,center[2]+.76*v+rise)
    for radius,mat,rise in [(.245,'sand',.018),(.194,'deep',.023)]:
        mesh('Canvas badge',[patch_point(radius*math.cos(i*TAU/24),radius*math.sin(i*TAU/24),rise) for i in range(24)],
             [list(range(24))],mat)
    mesh('Stitched star',[patch_point((.15 if i%2==0 else .052)*math.cos(i*TAU/8),
         (.15 if i%2==0 else .052)*math.sin(i*TAU/8),.030) for i in range(8)],[list(range(8))],'sun')
    for side in (-1,1):
        rod('Peg',(1.28*side,-1.04,0),(1.24*side,-1,.26),.055,'bark')
    rod('Rolled blanket',(-.82,-.96,.18),(-.16,-.96,.18),.17,'brick')
    for xx in (-.68,-.31):
        rod('Bedroll straps',(xx,-.96,.18),(xx+.06,-.96,.18),.18,'sand')
    box('Bedroll',(-.04,-.31,.16),(.83,1.36,.21),'brick',.08)
    barrel(-1.08,.03,.08,.24)
    x,y=.70,-1.05
    for i in range(8):
        a=i*TAU/8
        ball('Fire ring',(x+.31*math.cos(a),y+.26*math.sin(a),.12),(.25,.20,.19),'stone')
    flame(x,y,.14,.96)
    pennant(0,.58,1.62,.58,'scarf')


def site():
    deck(1.90,1.55,.12)
    posts(1.65,1.31,.14,1.51,.10)
    for y in (-.655,.655):
        rod('Header',(-.94,y,1.44),(.94,y,1.44),.10,'honey')
    rod('Brace',(.825,-.63,.21),(.825,.63,1.40),.073,'sand')
    for i in range(3):
        rod('Spare timber',(-.7+i*.14,-.97,.15),(-.7+i*.14,-.28,.19),.071,'honey')
    box('Tool chest',(.32,-.36,.37),(.66,.40,.35),'jade')
    box('Chest clasp',(.32,-.57,.39),(.09,.04,.16),'gold',.016)


ROOF={'Roof underside','Scalloped tile','Verge trim','Carved eave','Carved ridge','Flagstaff','Finial','Swallowtail'}
ASSEMBLY={
    'hut':({'Stone plinth','Floorboard','Welcome step'}, ROOF),
    'smith':({'Forge foundation','Anvil foot'}, ROOF|{'Chimney crown','Soot'}),
    'pier':({'Post','Binding','Floorboard','Gangplank'}, {'Yard','Striped sail','Standing rigging','Flagstaff','Finial','Swallowtail'}),
    'fishpond':({'Pool base','Riverstone'}, {'Koi body','Tail','Koi eye','Ripple','Reed','Cattail','Coastal leaf','Lily pad','Lotus'}),
    'lookout':({'Stone footing','Post','Side brace','Front brace'}, ROOF|{'Signal lamp','Beacon cap','Spyglass','Lens rim'})
}


if __name__=='__main__':
    for build,height in [(camp,1.0),(hut,1.5),(smith,1.35),(pier,1.47),(fishpond,.5),(lookout,1.95),(site,.8)]:
        studio((0,0,height),(5,-8,5.6),5.6,512)
        build()
        name=build.__name__
        render(name)
        if name in ASSEMBLY:
            base, crown = ASSEMBLY[name]
            objects = [o for o in __import__('bpy').context.scene.objects if o.type in ('MESH','CURVE')]
            for stage in ('base','shell','crown'):
                for obj in objects:
                    label=obj.name.split('.')[0]
                    is_base = label in base and not (name=='lookout' and label in ('Post','Binding') and obj.location.z>1.9)
                    if stage=='base': visible=is_base
                    elif stage=='shell': visible=not is_base and label not in crown
                    else: visible=label in crown
                    obj.hide_render=not visible
                render(f'{name}-{stage}')
