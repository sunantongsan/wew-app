"""Render Lin and the rescued navigator. Run with blender -b -P art/models/islanders.py."""
import sys
from math import cos, sin, radians
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import ball, box, joint, line, rod, studio, render, TAU


def islander(navigator):
    root=joint('Planted feet')
    hips=joint('Hips', (0,0,.79),root)
    chest=joint('Chest',(0,0,.02),hips)
    head=joint('Head',(0,-.025,.85),chest)
    coat='blue' if navigator else 'jade'
    accent='gold' if navigator else 'scarf'
    belly=1.04 if navigator else .83
    ball('Coat',(0,0,.27),(belly,.64,.89),coat,chest)
    ball('Hem',(0,0,-.004),(belly*.95,.61,.27),'deep',chest)
    ball('Belt',(0,-.025,.035),(belly*.99,.64,.17),'bark',chest)
    box('Buckle',(0,-.345,.05),(.21,.06,.15),'gold',.035,chest)
    for z in (.27,.44):
        ball('Button',(.14,-.303,z),(.07,.035,.07),'sun',chest)
    for side in (-1,1):
        seam=box('Pocket',(side*.245,-.248,.34),(.20,.071,.19),coat,.045,chest)
        seam.rotation_euler.z=side*.31
        ball('Pocket stud',(side*.245,-.293,.389),(.044,.033,.046),'sun',chest)
    ball('Kerchief',(0,-.015,.61),(.72,.60,.27),accent,chest)
    knot=ball('Scarf end',(-.24,-.25,.46),(.18,.14,.44),accent,chest)
    knot.rotation_euler.y=-.46
    ball('Face',(0,-.035,.10),(1.09,.88,1.04),'glow',head)
    for side in (-1,1):
        ball('Ear',(side*.51,-.03,.09),(.23,.23,.32),'skin',head)
        ball('Ear inner',(side*.56,-.117,.09),(.12,.06,.16),'blush',head)
    eyes=[]
    brows=[]
    for side in (-1,1):
        eye=joint('Eyelid',(side*.211,-.424,.165),head)
        eye.rotation_euler.z=side*.25
        eyes.append(eye)
        ball('Eye white',(0,0,0),(.26,.14,.30),'white',eye)
        ball('Amber iris',(.012,-.057,.006),(.183,.077,.232),'wood',eye)
        ball('Pupil',(.014,-.084,.006),(.126,.052,.186),'eye',eye)
        line('Upper lash',[(-.116,-.004,.041),(-.074,-.026,.111),(0,-.018,.145),(.071,-.022,.114),(.119,-.002,.052)],.014,'hair',eye)
        ball('Catchlight',(-.008,-.108,.057),(.059,.029,.062),'white',eye)
        brow=ball('Brow',(side*.229,-.407,.374),(.29,.11,.084),'hair',head)
        brows.append(brow)
        brow.rotation_euler.y=-side*.18
        ball('Cheek',(side*.33,-.374,-.006),(.18,.052,.095),'blush',head)
    ball('Nose',(0,-.49,.025),(.23,.20,.19),'skin',head)
    for side in (-1,1):
        for dx,dz in ((0,0),(.039,.021),(.066,-.006)):
            ball('Freckle',(side*(.285+dx),-.410+dx*.54,.028+dz),(.020,.015,.021),'wood',head)
    mouth=joint('Smile expression',(0,-.423,-.129),head)
    ball('Open smile',(0,0,0),(.315,.069,.14),'eye',mouth)
    ball('Smile teeth',(0,-.030,.030),(.237,.034,.043),'white',mouth)
    ball('Lower lip',(0,-.028,-.044),(.16,.030,.035),'coral',mouth)
    for side in (-1,1):
        line('Smile corner',[(side*.100,-.431,-.139),(side*.149,-.424,-.11),(side*.175,-.410,-.083)],.016,'hair',head)
    if navigator:
        for side in (-1,1):
            whisker=ball('Handlebar moustache',(side*.124,-.462,-.05),(.33,.14,.15),'cream',head)
            whisker.rotation_euler.y=-side*.27
        ball('Cap',(0,.025,.405),(1.22,1.0,.58),'cream',head)
        ball('Cap band',(0,-.01,.38),(1.19,.97,.21),'blue',head)
        ball('Peak',(0,-.41,.395),(.95,.53,.105),'deep',head)
        ball('Cap badge',(0,-.484,.50),(.19,.052,.17),'gold',head)
        ball('Backpack',(0,.31,.26),(.78,.45,.73),'honey',chest)
    else:
        ball('Hair cap',(0,.065,.30),(1.13,.94,.78),'hair',head)
        for j in range(6):
            a=j*.65-1.65
            curl=ball('Swept wave',(.45*sin(a),-.27*cos(a),.48+.085*cos(a)),(.32,.40,.25),'lock' if j%3==1 else 'hair',head)
            curl.rotation_euler.y=-.35+.15*sin(a)
        for side in (-1,1):
            lock=ball('Side curl',(side*.46,-.11,.14),(.22,.30,.49),'lock',head)
            lock.rotation_euler.y=-side*.15
        fringe=ball('Swept fringe',(-.20,-.34,.42),(.69,.25,.24),'lock',head)
        fringe.rotation_euler.y=-.24
        ball('Hair tie',(0,.46,.33),(.38,.24,.35),'gold',head)
        pony=ball('Ponytail',(0,.63,.10),(.54,.50,.69),'hair',head)
        pony.rotation_euler.x=-.43
        for side in (-1,1):
            rim=ball('Goggle brass rim',(side*.214,-.305,.56),(.39,.26,.33),'gold',head)
            lens=ball('Sea glass',(side*.214,-.413,.575),(.295,.115,.222),'sea',head)
            ball('Glass glint',(side*.214-.048,-.462,.605),(.096,.036,.064),'foam',head)
        for j in range(3):
            curl=ball('Ponytail curl',((j-1)*.13,.66,.11+(.04 if j==1 else 0)),(.23,.37,.60),'lock' if j==0 else 'hair',head)
            curl.rotation_euler.x=-.48
        rod('Bridge',(-.12,-.40,.57),(.12,-.40,.57),.044,'honey',head)
    arms=[]; legs=[]
    for side in (-1,1):
        arm=joint('Shoulder',(side*(belly*.46),0,.46),chest)
        arm.rotation_euler.y=-side*.15
        ball('Sleeve',(0,0,-.08),(.36,.36,.40),coat,arm)
        elbow=joint('Elbow',(0,0,-.25),arm)
        ball('Forearm',(0,-.026,-.095),(.26,.27,.33),'glow',elbow)
        ball('Cuff',(0,-.03,-.18),(.29,.29,.115),accent,elbow)
        ball('Mitten',(0,-.045,-.28),(.30,.30,.30),'skin',elbow)
        ball('Thumb',(-side*.106,-.12,-.255),(.14,.16,.16),'glow',elbow)
        arms.append((arm,elbow))
        leg=joint('Hip',(side*.219,0,-.10),hips)
        ball('Breeches',(0,0,-.12),(.37,.41,.45),'blue',leg)
        knee=joint('Knee',(0,0,-.31),leg)
        ball('Boot',(0,-.073,-.18),(.38,.52,.32),'bark',knee)
        ball('Sole',(0,-.10,-.285),(.40,.54,.13),'honey',knee)
        ball('Boot cuff',(0,0,-.09),(.37,.40,.14),'sand',knee)
        legs.append((leg,knee))
    tools={}
    for action in ('chop','mine','build'):
        grip=joint(action,(0,-.06,-.28),arms[0][1])
        rod('Handle',(0,.13,-.10),(0,-.59,.27),.054,'honey',grip)
        if action=='chop':
            blade=box('Axe cheek',(0,-.58,.24),(.16,.23,.36),'slate',.05,grip)
            blade.rotation_euler.x=-.4
            edge=ball('Axe blade',(0,-.68,.15),(.18,.28,.43),'silver',grip)
            edge.rotation_euler.x=-.43
        elif action=='mine':
            line('Pick',[(0,-.41,.60),(0,-.49,.46),(0,-.59,.27),(0,-.71,.10),(0,-.78,-.09)],.055,'silver',grip)
            box('Pick socket',(0,-.57,.27),(.18,.16,.18),'gold',.03,grip)
        else:
            box('Mallet',(0,-.55,.25),(.32,.30,.49),'honey',.07,grip)
            box('Mallet band',(0,-.55,.25),(.335,.315,.13),'gold',.03,grip)
        tools[action]=grip
    return root,hips,chest,head,arms,legs,eyes,tools,brows,mouth


WALKS={'walkDown':0,'walkForward':42,'walkSide':86,'walkBack':136,'walkUp':180}
LIN=['idle',*WALKS,'chop','mine','build','gather']
CREW=['idle',*WALKS,'wave']


def pose(rig, action, frame):
    root,hips,chest,head,arms,legs,eyes,tools,brows,mouth=rig
    p=frame/8
    wave=sin(TAU*p)
    moving=action in WALKS
    working=action in ('chop','mine','build','gather')
    # Gather weight before the swing, stretch through impact, then recover.
    impact=[-.10,-.17,-.20,-.06,.19,-.16,-.075,0][frame] if working else 0
    stretch=impact if working else (-.063*cos(2*TAU*p) if moving else .023*wave)
    root.scale=(1-stretch*.57,1-stretch*.46,1+stretch)
    root.rotation_euler.z=radians(WALKS.get(action,58 if working else 31))
    hips.location.z=.79+(.085*abs(wave) if moving else 0)
    chest.rotation_euler=(.06+(impact*1.7 if working else 0),.075*wave if moving else impact*.3, .115*wave if moving else impact*.7)
    head.rotation_euler=(.06-wave*.048, .075*wave if moving else -.045*wave,-.06*wave)
    mouth.scale.z=(.91+.22*wave if not working else .47+.33*(wave+1))
    for j,brow in enumerate(brows):
        brow.location.z=.375+.026*wave*(1 if j else .5)+(.045 if working and frame==3 else 0)
    for eye in eyes:
        eye.scale.z=.12 if action=='idle' and frame==6 else 1
    for i,(leg,knee) in enumerate(legs):
        gait=wave*(1 if i else -1)
        leg.rotation_euler.x=-.65*gait if moving else -.09
        knee.rotation_euler.x=max(0,gait)*.76 if moving else .12
    for i,(arm,elbow) in enumerate(arms):
        side=1 if i else -1
        arm.rotation_euler=(.58*wave*side if moving else -.10,-side*.16,0)
        elbow.rotation_euler.x=-.34
        if working:
            swing=[-.32,-.74,-1.63,-2.47,-1.62,-.89,-.51,-.26][frame]
            arm.rotation_euler.x=swing*.45 if i else swing
            elbow.rotation_euler.x=-.56 if i else -.29
            if action=='gather':
                arm.rotation_euler.x=swing*.59
                chest.rotation_euler.x=.10+(.5+.5*wave)*.60
        if action=='wave' and i:
            arm.rotation_euler.y=-2.38+.28*wave
            elbow.rotation_euler.x=-.7
    for key,grip in tools.items():
        grip.rotation_euler.x=[.32,.09,-.28,-.39,.63,1.05,.85,.56][frame]
        for child in grip.children:
            child.hide_render=action!=key


if __name__=='__main__':
    import os
    for name,actions in [('worker',LIN),('survivor',CREW)]:
        studio((0,0,1.16),(0,-8,3.4),3.56,192)
        rig=islander(name=='survivor')
        for row,action in enumerate(actions):
            for fr in range(8):
                if os.environ.get('ISLAND_TEST') and (fr or row): continue
                pose(rig,action,fr)
                render(f'{name}-{row}-{fr}')
