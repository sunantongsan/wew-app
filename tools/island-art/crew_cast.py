"""Articulated island cast. Run with the island renderer or directly in Blender."""
import math
from pathlib import Path


FIGHT = ('walk','strike','idle','flinch','away','strike-back','guard-back','flinch-back')
LABOUR = ('chop','mine','craft','sow','harvest','gather')
CAST = ('dockhand','tern','bell')
TILE = 144
FOCUS = 1.13
SCALE = 3.34


def joint(name, parent, xyz):
    import bpy
    ob=bpy.data.objects.new(name,None)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent=parent
    ob.location=xyz
    return ob


def build(name, material):
    import bpy
    worker, captain = name=='dockhand', name=='tern'
    diver = name=='bell'
    # Islanders who held the ore isles before the colonists: woven vests, grass skirts, spears.
    chief = name=='chief'
    native = name=='native' or chief
    skin = 'b4764e' if worker else 'c48a60' if captain else '8a5233' if native else '8f593e'
    blush = 'b16b4c' if worker else 'bf7554' if captain else '7c4630' if native else '96593d'
    hair = '443338' if worker else '5a3e37' if captain else '1d1615' if native else '403638'
    coat = '387f79' if worker else '493e6c' if captain else ('a23e2c' if chief else '7c9440') if native else '287388'
    trim = 'e8be70' if not diver else 'ecc16c'
    copper = 'b37b47'
    root=joint(name,None,(0,0,0))
    body=joint('Body',root,(0,0,.67))
    head=joint('Head',body,(0,-.025,.98))
    def oval(parent,label,xyz,size,col,rot=(0,0,0)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12)
        ob=bpy.context.object
        ob.name=label;ob.parent=parent;ob.location=xyz;ob.scale=size;ob.rotation_euler=rot
        ob.data.materials.append(material(col))
        for face in ob.data.polygons:face.use_smooth=True
        return ob
    def skinmesh(parent,label,verts,faces,col,smooth=False):
        data=bpy.data.meshes.new(label);data.from_pydata(verts,[],faces);data.update()
        ob=bpy.data.objects.new(label,data);bpy.context.scene.collection.objects.link(ob);ob.parent=parent
        data.materials.append(material(col))
        for face in data.polygons:face.use_smooth=smooth
        return ob
    def profile(parent,label,rings,col,n=32):
        verts=[];faces=[]
        for z,rx,ry,y in rings:
            for j in range(n):
                a=j*math.tau/n
                verts.append((rx*math.cos(a),y+ry*math.sin(a),z))
        for i in range(len(rings)-1):
            for j in range(n):
                a=i*n+j;b=i*n+(j+1)%n;faces.append((a,b,b+n,a+n))
        faces+=[tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))]
        return skinmesh(parent,label,verts,faces,col,True)
    def stroke(parent,label,pts,r,col):
        curve=bpy.data.curves.new(label,'CURVE');curve.dimensions='3D';curve.resolution_u=8
        curve.bevel_depth=r;curve.bevel_resolution=2;curve.use_fill_caps=True
        line=curve.splines.new('BEZIER');line.bezier_points.add(len(pts)-1)
        for point,co in zip(line.bezier_points,pts):
            point.co=co;point.handle_left_type=point.handle_right_type='AUTO'
        obj=bpy.data.objects.new(label,curve);bpy.context.scene.collection.objects.link(obj);obj.parent=parent
        curve.materials.append(material(col));return obj
    width=.51 if worker else .495 if captain else .55
    # Tailored coat with a continuous rounded belly and a cinched waist.
    profile(body,'Smock', [(-.11,.32,.24,.025),(0,width*.88,.35,0),(.19,width,.43,-.035),
          (.40,width*1.02,.44,-.035),(.61,width*.94,.36,-.01),(.77,width*.9,.28,.015),(.87,.27,.21,.015)],coat)
    profile(body,'Wide sash',[(.06,width*.91,.373,-.018),(.10,width*.96,.395,-.025),(.18,width*1.01,.426,-.034)],
            '794a37' if worker else 'c66143' if captain else 'd8b35e' if native else 'a57b4a')
    oval(body,'Buckle',(.13,-.432,.13),(.089,.025,.063),trim)
    for side in [-1,1]:
        stroke(body,'Collar fold',[(side*.31,-.15,.81),(side*.22,-.31,.73),(side*.035,-.395,.51)],.045,
               'ddd2aa' if worker else 'c09b55' if captain else skin if native else '9ab7ab')
    if worker:
        profile(body,'Apron hem',[(-.14,.40,.29,.004),(.02,.46,.347,-.01),(.10,.47,.37,-.02)],'91603d')
        cloth=[]
        for z,half,front in [(-.105,.33,-.355),(.085,.345,-.463),(.25,.35,-.509),(.42,.33,-.509),(.59,.29,-.453),(.72,.255,-.370)]:
            for col in range(9):
                t=(col-4)/4
                cloth.append((t*half,front+.065*t*t,z))
        skinmesh(body,'Waxed apron',cloth,[(j*9+k,j*9+k+1,j*9+k+10,j*9+k+9) for j in range(5) for k in range(8)],'aa7346',True)
        stroke(body,'Apron pocket',[(-.16,-.502,.42),(-.14,-.509,.31),(.09,-.514,.30),(.13,-.508,.42)],.012,'e1b472')
    if captain:
        for side in [-1,1]:
            oval(body,'Long coat tails',(side*.30,.15,-.065),(.20,.16,.33),'493954',(side*.16,side*-.13,0))
            for z,y in [(.58,-.365),(.42,-.423),(.26,-.433)]:
                oval(body,'Brass toggle',(side*.195,y,z),(.024,.018,.024),trim)
        oval(body,'Silk cravat',(0,-.30,.76),(.12,.075,.12),'de975b')
    if diver:
        for side in [-1,1]:
            stroke(body,'Harness',[(side*.31,-.22,.83),(side*.34,-.34,.58),(side*.25,-.41,.26)],.045,'805738')
        oval(body,'Chest compass',(0,-.455,.51),(.12,.04,.12),trim)
        oval(body,'Enamel compass face',(0,-.487,.51),(.078,.015,.078),'d8ead6')
        stroke(body,'Compass needle',[(-.049,-.51,.48),(.045,-.51,.55)],.012,'bf5a43')
        oval(body,'Diving pack',(0,.36,.43),(.34,.16,.34),'8e6546')
    if worker:
        for side in [-1,1]:
            oval(body,'Apron rivet',(side*.23,-.342,.695),(.025,.019,.025),'f4c878')
        oval(body,'Tied kerchief',(0,-.255,.809),(.19,.095,.087),'d48046')
        skinmesh(body,'Kerchief ends',[(0,-.32,.81),(.10,-.372,.73),(.036,-.402,.62),(-.067,-.365,.73)],[(0,1,2),(0,2,3)],'ce7542')
    elif captain:
        for side in [-1,1]:
            oval(body,'Epaulet',(side*.449,-.01,.75),(.16,.19,.057),'b78c50')
            for j in range(4):
                stroke(body,'Epaulet fringe',[(side*(.46+j*.025),-.101,.748),(side*(.47+j*.025),-.11,.668+j*.007)],.012,'e2b868')
        stroke(body,'Coat embroidery',[(-.35,-.286,.07),(-.29,-.362,.27),(-.258,-.386,.44),(-.24,-.338,.61)],.014,'d0ab67')
    elif native:
        # Shell necklace and a bone pendant over the woven vest.
        for j in range(9):
            a=math.pi*(.18+.64*j/8)
            oval(body,'Shell bead',(math.cos(a)*.27,-.24-math.sin(a)*.12,.80-math.sin(a)*.13),(.04,.028,.04),'f2e6c8' if j%2 else 'e1a35a')
        oval(body,'Bone pendant',(0,-.39,.58),(.05,.022,.085),'efe3c3')
        if chief:
            for side in [-1,1]:
                oval(body,'Feather cape',(side*.30,.20,.40),(.24,.15,.42),'c24c33',(side*.12,side*-.16,0))
    else:
        oval(body,'Silk neckerchief',(0,-.23,.79),(.28,.15,.106),'c56547')
        for side in [-1,1]:
            for z,y in [(.60,-.32),(.45,-.384),(.27,-.392)]:
                oval(body,'Harness rivet',(side*.31,y,z),(.022,.015,.024),'f0be72')
    # Face planes, a broad jaw, soft cheeks, raised brow, upper lids and a catchlight.
    profile(head,'Face',[(-.19,.18,.18,0),(-.13,.30,.25,-.035),(.015,.365,.313,-.04),
          (.19,.376,.318,-.022),(.36,.349,.30,0),(.48,.266,.24,.015),(.51,.13,.13,.02)],skin)
    for side in [-1,1]:
        oval(head,'Ear',(side*.357,.01,.16),(.09,.062,.113),skin)
        oval(head,'Ear well',(side*.393,-.04,.16),(.039,.019,.061),blush)
        oval(head,'Cheek',(side*.21,-.254,.045),(.124,.075,.091),skin)
        eye=(side*(.148 if diver else .131),-.305,.209+(.023*side if captain else 0))
        oval(head,'Eye white',eye,(.089 if not diver else .078,.041,.057 if captain else .064),'fff1d1')
        oval(head,'Iris',(eye[0]+.015,-.342,eye[2]+.003),(.047,.016,.051),'43565a' if captain else '605044')
        oval(head,'Pupil',(eye[0]+.015,-.355,eye[2]+.002),(.023,.009,.035),'263036')
        oval(head,'Catchlight',(eye[0]+.003,-.367,eye[2]+.023),(.009,.005,.012),'fff7db')
        stroke(head,'Upper lid',[(eye[0]-.077,-.315,eye[2]+.003),(eye[0]-.026,-.333,eye[2]+.049),(eye[0]+.04,-.329,eye[2]+.044),(eye[0]+.08,-.311,eye[2]+.011)],.012,'80513e')
        if worker:
            for j in range(3):
                oval(head,'Freckle',(side*(.188+.029*j),-.326+j*.01,.084+(j%2)*.018),(.009,.006,.009),'8d5845')
        stroke(head,'Brow',[(side*.05,-.324,.306),(side*.137,-.327,.343+(side*.028 if captain else 0)),(side*.216,-.284,.322)],.026,hair)
        oval(head,'Sideburn',(side*.309,-.125,.185),(.064,.065,.128),hair,(side*.20,0,0))
    oval(head,'Nose',(0,-.344,.114),(.105,.109,.089),skin)
    stroke(head,'Smile',[(-.13,-.295,-.022),(-.01,-.327,-.056),(.09,-.318,-.042),(.151,-.28,-.005)],.014,'633c35')
    oval(head,'Lower lip',(0,-.322,-.065),(.074,.021,.022),'a7634c')
    if captain:
        oval(head,'Grin',(.058,-.33,-.033),(.083,.018,.028),'764136',(0,-.17,0))
        stroke(head,'Grin highlight',[(.018,-.35,-.029),(.064,-.348,-.025),(.115,-.331,-.009)],.010,'f2d5a8')
        for side in [-1,1]:
            for j in range(3):
                oval(head,'Waves of silver hair',(side*(.286+.017*(j%2)),.04+j*.052,.16-j*.052),(.092,.098,.18),'777269' if j%2 else '928679',(-.26,side*.15,0))
        stroke(head,'Waxed moustache',[(-.189,-.27,.054),(-.12,-.335,.018),(-.042,-.357,.041)],.027,'69564c')
        stroke(head,'Waxed moustache',[(.035,-.359,.044),(.117,-.33,.027),(.182,-.276,.071)],.025,'69564c')
    if worker:
        for side in [-1,1]:
            oval(head,'Swept moustache',(side*.079,-.341,.025),(.099,.045,.040),hair,(0,side*-.18,0))
    elif diver:
        for side in [-1,1]:
            oval(head,'Storm moustache',(side*.091,-.332,.029),(.122,.07,.075),'a09a83',(0,side*-.32,0))
        oval(head,'Rounded beard',(0,-.19,-.093),(.256,.154,.110),hair)
    if native:
        for side in [-1,1]:
            stroke(head,'Face paint',[(side*.13,-.335,.13),(side*.24,-.29,.12)],.013,'f4ead2')
            stroke(head,'Face paint',[(side*.12,-.338,.09),(side*.22,-.30,.08)],.011,'d2523a')
        profile(head,'Hair crown',[(.30,.355,.31,.01),(.40,.37,.32,.02),(.52,.30,.27,.04),(.58,.16,.15,.05)],hair)
        profile(head,'Woven headband',[(.33,.375,.326,.012),(.38,.38,.332,.012)],'d8b35e' if not chief else 'e8be70')
        plumes=7 if chief else 3
        for j in range(plumes):
            a=math.pi*(.25+.5*j/max(1,plumes-1))
            base=(math.cos(a)*.30,-math.sin(a)*.24+.05,.40)
            tip=(math.cos(a)*(.45 if chief else .36),-math.sin(a)*.30+.12,.78 if chief else .66)
            stroke(head,'Feather',[base,tip],.022,('c94a35','e8be70','3f8e6a')[j%3])
    if worker:
        profile(head,'Knitted cap',[(.30,.352,.306,.014),(.37,.37,.32,.025),(.48,.32,.29,.054),(.57,.215,.21,.078),(.60,.06,.08,.095)],'32655e')
        profile(head,'Rolled ribbed brim',[(.295,.355,.309,.01),(.32,.37,.323,.012),(.388,.36,.316,.012)],'549286')
        oval(head,'Canvas cap peak',(0,-.20,.312),(.332,.201,.038),'448277',(.09,0,0))
        for i in range(16):
            a=i*math.tau/16
            stroke(head,'Rib',[(.364*math.cos(a),.317*math.sin(a)+.012,.322),(.358*math.cos(a),.314*math.sin(a)+.012,.371)],.006,'81aa92')
    if captain:
        # An asymmetric indigo two-corner hat, shell cockade and forked ivory plume.
        profile(head,'Crown',[(.325,.37,.32,.01),(.40,.37,.31,.015),(.61,.276,.245,.045),(.63,.18,.18,.05)],'343550')
        verts=[];edge=[];n=48
        for r in [.68,.84,1]:
            for j in range(n):
                a=j*math.tau/n;c=math.cos(a);v=math.sin(a)
                pt=(.59*r*c,.42*r*v,.365+.20*r*r*abs(v)**2+.055*c*r)
                verts.append(pt)
                if r==1:edge.append(pt)
        skinmesh(head,'Lifted hat brim',verts,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(2) for j in range(n)],'534868',True)
        stroke(head,'Braided brim',edge+[edge[0]],.018,trim)
        oval(head,'Shell cockade',(-.31,-.27,.49),(.077,.042,.075),'eab077')
        for i in range(2):
            pts=[(-.31,-.22,.49),(-.46,.00,.70+i*.035),(-.56-i*.07,.16,.77-i*.03)]
            stroke(head,'Quill',pts,.012,trim)
            oval(head,'Quill vane',(-.45-i*.025,.00,.669+i*.02),(.048,.07,.18-i*.02),'dddfb9' if i else 'fff0cc',(-.75,-.55,0))
    if diver:
        profile(head,'Copper hood',[(.32,.365,.317,.018),(.39,.392,.335,.03),(.53,.34,.30,.04),(.62,.22,.20,.045),(.65,.075,.08,.045)],'bb864e')
        profile(head,'Helmet lip',[(.304,.405,.345,.02),(.34,.41,.35,.02)],'efbc6c')
        for side in [-1,1]:
            oval(head,'Earpiece',(side*.362,.025,.21),(.092,.15,.16),'d9a85c')
            oval(head,'Ear enamel',(side*.429,.025,.21),(.033,.093,.101),'338882')
            oval(head,'Lifted goggle',(side*.125,-.298,.415),(.111,.059,.088),trim)
            oval(head,'Sea glass',(side*.125,-.346,.418),(.079,.025,.06),'63a5ae')
    arms=[];legs=[]
    for side in [-1,1]:
        leg=joint('Thigh',root,(side*.205,.015,.69));knee=joint('Knee',leg,(0,0,-.285))
        if native:
            oval(leg,'Grass skirt',(0,0,-.10),(.20,.19,.23),'b99a52')
            for j in range(4):
                stroke(leg,'Grass strand',[(side*.02+(j-1.5)*.07,-.13,-.02),(side*.03+(j-1.5)*.08,-.15,-.27)],.018,'9c8443' if j%2 else 'c9ad62')
            oval(knee,'Shin',(0,0,-.09),(.11,.115,.16),skin)
            oval(knee,'Ankle band',(0,0,-.17),(.12,.12,.03),'d8b35e')
            oval(knee,'Bare foot',(0,-.06,-.264),(.12,.19,.075),skin);legs.append((leg,knee))
        else:
            oval(leg,'Breeches',(0,0,-.10),(.188,.177,.222),'424c5d' if not diver else '425b64')
            oval(knee,'Boot shaft',(0,0,-.09),(.134,.14,.16),'77513c')
            oval(knee,'Cuff',(0,0,.025),(.146,.146,.053),'ab8452')
            oval(knee,'Boot toe',(0,-.071,-.264),(.141,.211,.092),'664334');legs.append((leg,knee))
        arm=joint('Shoulder',body,(side*(width-.025),0,.71));arm.rotation_euler.y=-side*.15
        elbow=joint('Elbow',arm,(side*.07,-.02,-.245));hand=joint('Grip',elbow,(0,-.035,-.24))
        oval(arm,'Puffed sleeve',(side*.035,0,-.10),(.171,.173,.21),skin if native else coat)
        oval(elbow,'Forearm',(0,-.01,-.083),(.117,.117,.19),skin if worker or native else coat)
        oval(elbow,'Rolled cuff',(0,-.024,-.172),(.131,.121,.071),'dfc599' if worker else 'd8b35e' if native else trim)
        oval(hand,'Fist',(0,0,0),(.117,.114,.123),skin if not diver else '8c573b')
        for j in range(3):
            oval(hand,'Knuckle',(side*(.074-j*.045),-.077,-.019),(.035,.034,.069),skin if not diver else '9f6a45')
        oval(hand,'Thumb',(-side*.079,-.071,.01),(.056,.048,.076),skin if not diver else 'a16d48')
        arms.append((arm,elbow,hand))
    grip=arms[1][2];tools={}
    for tool in (('axe','pick','mallet','bag') if worker else ('blade',) if captain else ('spear',) if native else ('maul',)):
        anchor=joint(tool,grip,(0,0,0));tools[tool]=anchor
        if tool=='bag':
            oval(anchor,'Seed pouch',(0,-.02,-.075),(.117,.123,.115),'b08b51');continue
        if tool=='spear':
            stroke(anchor,'Spear shaft',[(0,.32,-.42),(0,-.10,.20),(0,-.46,.74)],.026,'8a5f38')
            stroke(anchor,'Lashing',[(0,-.40,.66),(0,-.44,.71)],.034,'d8b35e')
            skinmesh(anchor,'Stone point',[(0,-.46,.74),(-.06,-.50,.80),(0,-.60,.98),(.06,-.50,.80)],[(0,1,2),(0,2,3)],'5f6a6c')
            continue
        handle=[(0,.09,-.105),(0,-.08,.12)] if tool=='blade' else [(0,.09,-.105),(0,-.20,.25),(0,-.31,.41)]
        stroke(anchor,'Grip',handle,.034,'895c3d')
        if tool=='blade':
            stroke(anchor,'Basket guard',[(-.025,-.085,.11),(.095,-.04,.06),(.091,.076,-.059),(.012,.091,-.09)],.025,trim)
            blade=[(0,-.08,.11,.052),(.016,-.19,.23,.065),(.044,-.36,.38,.084),(.090,-.56,.50,.088),(.14,-.71,.71,.006)]
            faces=[];verts=[]
            for x,y,z,w in blade:
                verts.extend([(x-.72*w,y-.72*w,z-.48*w),(x+.025,y-.022,z+.016),
                              (x+.72*w,y+.72*w,z+.48*w),(x-.023,y+.020,z-.016)])
            for j in range(len(blade)-1):
                for k in range(4):
                    a=j*4+k;b=j*4+(k+1)%4;faces.append((a,b,b+4,a+4))
            ob=skinmesh(anchor,'Pearl cutlass',verts,faces,'c3d6d7')
            ob.data.materials.append(material('f8e9bc'))
            for j,face in enumerate(ob.data.polygons):face.material_index=int(j%4 in (0,3))
            stroke(anchor,'Quillons',[(-.105,-.077,.105),(0,-.091,.112),(.133,-.087,.12)],.026,trim)
        elif tool=='pick':
            stroke(anchor,'Pick head',[(-.02,-.12,.54),(0,-.29,.415),(0,-.51,.31)],.041,'768f92')
        elif tool=='axe':
            skinmesh(anchor,'Axe cheek',[(-.045,-.26,.35),(.045,-.26,.35),(.05,-.29,.45),(-.05,-.29,.45),(-.04,-.50,.46),(.04,-.50,.46),(.038,-.475,.29),(-.038,-.475,.29)],[(0,1,2,3),(3,2,5,4),(4,5,6,7),(0,7,6,1),(0,3,4,7),(1,6,5,2)],'94adb0')
        else:
            barrel=joint('Hammer crosshead',anchor,(0,-.285,.40))
            barrel.rotation_euler.y=math.pi/2
            radius=.137 if diver else .095
            length=.26 if diver else .167
            profile(barrel,'Forged drum',[(-length,radius*.82,radius*.82,0),(-length*.82,radius,radius,0),
                    (length*.82,radius,radius,0),(length,radius*.82,radius*.82,0)],'bb8548' if diver else 'ae8156')
            for sign in [-1,1]:
                low=sign*length*.90
                profile(barrel,'Raised striking face',[(low-.032,radius*1.06,radius*1.06,0),(low+.032,radius*1.06,radius*1.06,0)],
                        '62a5a0' if diver else '795a45')
    return root,body,head,arms,legs,tools


def pose(rig,name,action,i):
    root,body,head,arms,legs,tools=rig
    back=action=='away' or action.endswith('-back')
    move=action.replace('-back','')
    walk=move in ('walk','away');strike=move in ('strike','chop','mine','craft','harvest')
    p=math.tau*i/8;wave=math.sin(p)
    hit=(0,-.28,-.49,-.30,1,.83,.36,.10)[i] if strike else 0
    recoil=(0,.43,1,.89,.55,.27,.10,0)[i] if move=='flinch' else 0
    bend=(.55+.4*wave) if move in ('sow','gather') else 0
    root.rotation_euler.z=math.radians(165 if back else 78)
    body.location.z=.67+(.054*abs(wave) if walk else .012*math.sin(p))-.072*recoil-.085*bend
    body.rotation_euler=(.11*recoil-.14*hit-.40*bend,-.09*wave if walk else -.1*hit,.16*wave if walk else -.57*hit)
    head.rotation_euler=(.06*hit+.11*bend,-.045*wave,-.12*wave if walk else .25*hit)
    for j,((arm,elbow,hand),(leg,knee)) in enumerate(zip(arms,legs)):
        sign=2*j-1;step=sign*wave
        leg.rotation_euler.x=.72*step if walk else .10*sign-.16*bend
        knee.rotation_euler.x=.72*max(0,-step) if walk else .14+.22*bend
        arm.rotation_euler.x=.63*step if walk else -.38-.045*wave
        arm.rotation_euler.y=-sign*(.14+.08*recoil)
        arm.rotation_euler.z=0
        elbow.rotation_euler.x=-.42 if walk else -.64
        hand.rotation_euler.x=.04*wave
        if strike and j==1:
            arm.rotation_euler.x=-1.48+1.45*hit
            arm.rotation_euler.z=-.51+.70*hit
            elbow.rotation_euler.x=-.80+.73*hit
            hand.rotation_euler.x=.36*hit
        elif strike:
            arm.rotation_euler.x=-.58-.35*hit
        elif bend:
            arm.rotation_euler.x=-.70-.58*bend if j else -.30
            elbow.rotation_euler.x=-.46+.29*bend
        elif recoil:
            arm.rotation_euler.x=-.50-recoil*.64
    if strike and name=='tern':
        # Wide lateral sweep, turned shoulders and an open counterbalancing arm.
        body.rotation_euler.z-=.39*hit
        arms[1][0].rotation_euler.z+=.55*hit
        arms[0][0].rotation_euler.y+=.40*hit
        head.rotation_euler.z+=.16*hit
    if strike and name=='bell':
        # Both knees absorb the downward stroke; the free fist braces the chest.
        body.location.z-=.09*max(0,hit)
        body.rotation_euler.x-=.24*hit
        arms[1][0].rotation_euler.x-=.23*(1-hit)
        arms[0][1].rotation_euler.x-=.52
        for _,knee in legs:knee.rotation_euler.x+=.29*max(0,hit)
    if name!='dockhand':
        arms[1][2].rotation_euler.x+=.83 if not strike else .30+.60*hit
        if not walk and not strike:
            arms[0][0].rotation_euler.x+=.24 if name=='tern' else -.28
            arms[1][0].rotation_euler.y-=.14
    selected={'mine':'pick','chop':'axe','strike':'mallet','craft':'mallet','harvest':'axe','gather':'bag','sow':'bag'}.get(move)
    for key,anchor in tools.items():
        visible=(key==selected if name=='dockhand' else True)
        for ob in anchor.children_recursive:ob.hide_render=not visible


def bake_cast(output,material):
    import bpy
    from mathutils import Vector
    scene=bpy.context.scene;cam=scene.camera
    old_samples=scene.cycles.samples
    for name in CAST:
        rig=build(name,material)
        for move in FIGHT+(LABOUR if name=='dockhand' else ()):
            for i in range(8):
                pose(rig,name,move,i)
                target=Vector((0,0,FOCUS));cam.location=target+Vector((9,-9,math.hypot(9,9)*math.tan(math.radians(49))))
                cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
                cam.data.ortho_scale=SCALE
                scene.render.resolution_x=scene.render.resolution_y=TILE
                scene.cycles.samples=12
                scene.render.filepath=str(Path(output)/f'cast-{name}-{move}-{i}.png')
                bpy.ops.render.render(write_still=True)
        pose(rig,name,'idle',1)
        rig[0].rotation_euler.z=math.radians(60)
        target=Vector((0,0,1.49));cam.location=target+Vector((6,-6,2.6))
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale=2.08
        scene.render.resolution_x=scene.render.resolution_y=320;scene.cycles.samples=32
        scene.render.filepath=str(Path(output)/f'cast-{name}-portrait.png');bpy.ops.render.render(write_still=True)
        for ob in [*rig[0].children_recursive,rig[0]]:bpy.data.objects.remove(ob,do_unlink=True)
    scene.cycles.samples=old_samples


def save_studio(path,material):
    """Editable cast lineup with a work, walk and combat demonstration on the timeline."""
    import bpy
    from mathutils import Vector
    scene=bpy.context.scene
    clips=[('idle',1),('walk',17),('chop',33),('strike',49),('flinch',65),('idle',81)]
    for move,frame in clips:scene.timeline_markers.new(move,frame=frame)
    for j,name in enumerate(CAST):
        rig=build(name,material);root,body,head,arms,legs,tools=rig
        root.location=Vector((1,1,0)).normalized()*(j-1)*1.8
        joints=[root,body,head]+[part for arm in arms for part in arm]+[part for leg in legs for part in leg]
        for move,frame in clips:
            for i in range(8):
                action='idle' if move=='chop' and name!='dockhand' else move
                pose(rig,name,action,i)
                for part in joints:
                    part.keyframe_insert(data_path='rotation_euler',frame=frame+i*2)
                body.keyframe_insert(data_path='location',frame=frame+i*2)
                for anchor in tools.values():
                    for part in anchor.children_recursive:
                        part.hide_viewport=part.hide_render
                        for prop in ['hide_render','hide_viewport']:part.keyframe_insert(data_path=prop,frame=frame+i*2)
    cam=scene.camera
    target=Vector((0,0,1.19));cam.location=target+Vector((8,-8,3.8))
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=5.9;scene.render.resolution_x=1100;scene.render.resolution_y=600
    scene.render.fps=16;scene.frame_end=96;scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.region_3d.view_perspective='CAMERA'
                area.spaces.active.overlay.show_overlays=False
                area.spaces.active.shading.color_type='MATERIAL'
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(path).resolve()),compress=True)


NATIVES = ('native','chief')


def bake_natives(output,material):
    """Fight poses and a portrait for the islanders of the ore isles."""
    import bpy
    from mathutils import Vector
    scene=bpy.context.scene;cam=scene.camera
    for name in NATIVES:
        rig=build(name,material)
        for move in FIGHT:
            for i in range(8):
                pose(rig,name,move,i)
                target=Vector((0,0,FOCUS));cam.location=target+Vector((9,-9,math.hypot(9,9)*math.tan(math.radians(49))))
                cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
                cam.data.ortho_scale=SCALE
                scene.render.resolution_x=scene.render.resolution_y=TILE
                scene.cycles.samples=12
                scene.render.filepath=str(Path(output)/f'cast-{name}-{move}-{i}.png')
                bpy.ops.render.render(write_still=True)
        for ob in [*rig[0].children_recursive,rig[0]]:bpy.data.objects.remove(ob,do_unlink=True)
