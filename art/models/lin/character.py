"""Loft and articulate Lin from five registered painted views.

Each textured volume has a rounded front and back. Socket overlaps keep the
shoulder, knee and elbow covered through their full arc at map scale.
"""
from math import cos, sin, pi, radians
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector, Quaternion

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
from profiles import VIEWS
from studio import joint, rod, box, mesh, line, studio, render

SCALE = 300
FLOOR = 854
ACTIONS = ['idle','walkDown','walkForward','walkSide','walkBack','walkUp','chop','mine','build','gather']


def texture(img):
    mat=bpy.data.materials.new('Lin painted linen and skin')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=img
    emission=nodes.new('ShaderNodeEmission')
    mix=nodes.new('ShaderNodeMixShader')
    links=mat.node_tree.links
    links.new(tex.outputs['Color'],emission.inputs['Color'])
    links.new(tex.outputs['Alpha'],mix.inputs[0])
    links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[1])
    links.new(emission.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],nodes.get('Material Output').inputs['Surface'])
    return mat


def closed_eyes(image, pixels):
    # Skin from just above each lid folds down to the lash on the blink frame.
    blink=image.copy()
    face=pixels.copy()
    for cx,cy,rx,ry,tilt in [(573,143,17,14,-.16),(625,139,10,14,-.14)]:
        for x in range(cx-rx,cx+rx+1):
            dx=(x-cx)/rx
            extent=ry*(max(0,1-dx*dx)**.5)
            mid=cy+tilt*(x-cx)
            top=round(mid-extent)
            bottom=round(mid+extent)
            skin=pixels[top-3,x,:3]
            for y in range(top,bottom+1):
                t=(y-top)/max(1,bottom-top)
                lid=skin*(1-.10*t)
                dist=abs(y-(mid+.32*extent))
                lash=max(0,1-dist/1.5)*(1-abs(dx)**4)
                weight=min(1,y-top+ .45,bottom-y+.45)
                face[y,x,:3]=(1-weight)*pixels[y,x,:3]+weight*(lid*(1-lash)+np.array((.045,.019,.014))*lash)
    blink.pixels.foreach_set(np.ascontiguousarray(face[::-1]).ravel())
    return blink


def window(profile, y):
    yy,left,right=zip(*profile)
    return np.interp(y,yy,left),np.interp(y,yy,right)


class Lin:
    def __init__(self,view,img,alpha,material,side_material):
        self.v=VIEWS[view]
        self.alpha=alpha
        self.material=material
        self.width,self.height=img.size
        self.yaw=radians(self.v['yaw'])
        self.axis=Vector((cos(self.yaw),sin(self.yaw),0))
        self.forward=Vector((sin(self.yaw),-cos(self.yaw),0))
        self.root=self.pivot('Feet',self.v['mid'],FLOOR,0,None)
        self.hips=self.pivot('Hip pivot',self.v['mid'],463,0,self.root)
        self.chest=self.pivot('Spine',self.v['mid'],412,0,self.hips)
        self.surface('Tunic, scarf and tool belt',self.v['body'],self.chest,.015,.15,
                     material=side_material if view==2 else material)
        neck_x=sum(window(self.v['head'],211))/2
        self.head=self.pivot('Neck',neck_x,237,-.01,self.chest)
        self.surface('Face, curls and goggles',self.v['head'],self.head,-.047,.28)
        self.arms=[];self.legs=[]
        # As the view turns, the near hand crosses in front of the shirt.
        front_near=0 if view<3 else 1
        for i in (0,1):
            near=i==front_near
            arm_profile=self.v['arms'][i]
            arm_depth=-.13 if near else .10
            if view==2: arm_depth=-.25 if near else .25
            def pivot_on(name,profile,y,depth,parent):
                return self.pivot(name,sum(window(profile,y))/2,y,depth,parent)
            shoulder=pivot_on('Shoulder',arm_profile,273,arm_depth,self.chest)
            elbow=pivot_on('Elbow',arm_profile,358,arm_depth,shoulder)
            self.surface('Rolled shirt sleeve',arm_profile,shoulder,arm_depth-.014,.087,top=252,bottom=368)
            self.surface('Forearm and hand',arm_profile,elbow,arm_depth,.052,top=348)
            self.arms.append((shoulder,elbow))
            leg_profile=self.v['legs'][i]
            leg_depth=-.032 if near else .045
            if view==2: leg_depth=-.08 if near else .10
            hip=pivot_on('Trouser leg',leg_profile,478,leg_depth,self.hips)
            knee=pivot_on('Knee',leg_profile,644,leg_depth,hip)
            self.surface('Sailor trousers',leg_profile,hip,leg_depth,.11,bottom=663)
            self.surface('Folded hem and laced boot',leg_profile,knee,leg_depth,.087,top=634)
            self.legs.append((hip,knee))
        profile=self.v['arms'][front_near]
        self.grip=pivot_on('Palm',profile,480,-.14,self.arms[front_near][1])
        self.hand_index=front_near
        self.tools=self.make_tools()
        self.view=view

    def world(self,x,y,depth):
        return Vector(((x-self.v['mid'])/SCALE,depth,(FLOOR-y)/SCALE))

    def pivot(self,name,x,y,depth,parent):
        pos=self.world(x,y,depth)
        obj=joint(name,pos if parent is None else pos-Vector(parent['rest']),parent)
        obj['rest']=list(pos)
        return obj

    def surface(self,name,profile,parent,depth,thickness,top=None,bottom=None,material=None):
        top=max(profile[0][0],top or 0)
        bottom=min(profile[-1][0],bottom or self.height)
        verts=[];uvs=[];faces=[]
        segments=48
        ring=0
        for y in sorted(set([top,bottom]+list(range(top,bottom,4)))):
            lo,hi=window(profile,y)
            lo,hi=int(lo),int(hi)
            pixels=np.flatnonzero(self.alpha[y,lo:hi+1]>.5)
            if len(pixels)<2:continue
            lo+=pixels[0]
            hi=lo+pixels[-1]-pixels[0]
            cx=(lo+hi)/2
            radius=(hi-lo)/2
            for j in range(segments):
                a=2*pi*j/segments
                x=cx+radius*cos(a)
                d=depth+sin(a)*min(thickness,radius/SCALE*.92)
                verts.append(tuple(self.world(x,y,d)-Vector(parent['rest'])))
                uvs.append(((x+.5)/self.width,1-(y+.5)/self.height))
            if ring:
                for j in range(segments):
                    k=(j+1)%segments
                    faces.append(((ring-1)*segments+j,ring*segments+j,ring*segments+k,(ring-1)*segments+k))
            ring+=1
        faces.extend([tuple(reversed(range(segments))),tuple(range((ring-1)*segments,ring*segments))])
        data=bpy.data.meshes.new(name)
        data.from_pydata(verts,[],faces)
        data.materials.append(material or self.material)
        obj=bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(obj)
        obj.parent=parent
        uv=data.uv_layers.new()
        for loop in data.loops:
            uv.data[loop.index].uv=uvs[loop.vertex_index]
        return obj

    def make_tools(self):
        props={}
        for name in ('chop','mine','build'):
            handle=joint(name,(0,0,0),self.grip)
            rod('Leather handle',(0,0,-.14),(0,0,.60),.033,'honey',handle,end=.026)
            for h in (-.075,-.015,.045):
                rod('Wrapped grip',(0,0,h),(0,0,h+.025),.036,'bark',handle)
            if name=='build':
                box('Joiner mallet',(0,0,.55),(.36,.18,.18),'honey',.035,handle)
                for x in (-.12,.12):
                    box('Iron strap',(x,0,.55),(.045,.188,.188),'slate',.012,handle)
            elif name=='mine':
                line('Pick head',[(-.28,0,.47),(-.17,0,.57),(0,0,.61),(.18,0,.57),(.34,0,.47)],.032,'silver',handle)
                box('Ferrule',(0,0,.57),(.11,.085,.12),'slate',.015,handle)
            else:
                outline=[(-.067,.59),(.08,.63),(.28,.67),(.31,.53),(.25,.43),(.06,.51),(-.064,.52)]
                points=[(x,y,z) for y in (-.042,.042) for x,z in outline]
                n=len(outline)
                sides=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
                blade=mesh('Forged axe',points,[tuple(range(n)),tuple(range(n,2*n)),*sides],'silver',handle)
                bevel=blade.modifiers.new('Rounded edge','BEVEL');bevel.width=.014;bevel.segments=2
            props[name]=handle
        return props

    def rot(self,obj,swing=0,tilt=0,turn=0):
        obj.rotation_mode='QUATERNION'
        obj.rotation_quaternion=Quaternion((0,0,1),turn) @ Quaternion((0,1,0),tilt) @ Quaternion(self.axis,swing)

    def pose(self,action,fr):
        p=fr/8
        w=sin(2*pi*p)
        passing=cos(2*pi*p)
        walk=action.startswith('walk')
        use=action in self.tools
        gather=action=='gather'
        strike=[-.11,-.16,-.10,.02,.16,-.14,-.06,.015][fr]
        stretch=strike if use else -.07*cos(4*pi*p) if walk else .014*w
        self.root.scale=(1-.52*stretch,1-.45*stretch,1+stretch)
        self.hips.location.z=self.hips['rest'][2]+(.058*abs(w) if walk else 0)
        self.rot(self.chest,.08 if walk else .33+.28*w if gather else strike*.70 if use else 0,
                 .038*w if walk else 0,.06*w if walk else 0)
        self.rot(self.head,-.08 if walk else -.14 if gather else -.05,
                 .048*w if walk else -.042+.034*w,.055*w+.029*passing)
        for i,(leg,knee) in enumerate(self.legs):
            beat=w*(1 if i else -1)
            self.rot(leg,-.52*beat if walk else -.095 if gather else 0)
            flex=max(0,.72*beat+.68*passing*(1 if i else -1))
            self.rot(knee,.57*flex if walk else .19 if gather else 0)
        for i,(sh,el) in enumerate(self.arms):
            beat=w*(1 if i else -1)
            sign=1 if i else -1
            # Gather folds both elbows. Tool actions load the near shoulder first.
            swing=.43*beat if walk else -.10-.03*w
            bend=-.24-.11*sign*passing if walk else -.10
            if use:
                arc=[-.23,-.63,-1.40,-2.05,-1.12,-.62,-.31,-.18][fr]
                swing=arc if i==self.hand_index else -.28+strike*.55
                bend=-.34 if i==self.hand_index else -.45
            if gather:
                swing=-.38-.45*(.5+.5*w)
                bend=-.35-.34*(.5-.5*w)
            self.rot(sh,swing,sign*(.19 if self.view!=2 else .045))
            if use and i==self.hand_index:
                sh.rotation_quaternion=Quaternion((.24,.971,0),swing)
            self.rot(el,bend)
        for key,prop in self.tools.items():
            for child in prop.children: child.hide_render=action!=key
        # Keep the grip in the palm while the wrist changes the cutting angle.
        if use:
            blade_angle=radians([27,8,-40,-58,18,104,83,48][fr])
            bpy.context.view_layer.update()
            self.grip.rotation_mode='QUATERNION'
            self.grip.rotation_quaternion=self.grip.parent.matrix_world.to_quaternion().inverted() @ Quaternion((0,1,0),blade_angle)


def render_lin(rows=ACTIONS,test=False):
    img=bpy.data.images.load(str(HERE/'turnaround.webp'),check_existing=True)
    w,h=img.size
    rgba=np.empty(w*h*4,dtype=np.float32)
    img.pixels.foreach_get(rgba)
    alpha=rgba.reshape((h,w,4))[::-1,:,3].copy()
    mat=texture(img)
    blink=closed_eyes(img,rgba.reshape((h,w,4))[::-1])
    painted_view=next(n for n in mat.node_tree.nodes if n.type=='TEX_IMAGE')
    # The profile view's near arm originally covers the shirt and tool pouch.
    # The underlying cloth is sampled from the unobstructed three-quarter view.
    side=img.copy()
    pix=rgba.reshape((h,w,4))[::-1].copy()
    for y in range(249,534):
        left,right=window(VIEWS[2]['body'],y)
        src_l,src_r=window(VIEWS[1]['body'],y)
        for x in range(int(left),int(right)+1):
            u=(x-left)/(right-left)
            orig=int(src_l+u*(src_r-src_l))
            pix[y,x,:3]=pix[y,orig,:3]
    side.pixels.foreach_set(np.ascontiguousarray(pix[::-1]).ravel())
    side_mat=texture(side)
    for view in range(5):
        actions=[a for a in rows if (ACTIONS.index(a)-1 if a.startswith('walk') else 1)==view]
        if not actions:continue
        scene=studio((0,0,1.31),(0,-8,1.65),3.96,336)
        scene.view_settings.view_transform='Standard'
        scene.cycles.samples=6
        lin=Lin(view,img,alpha,mat,side_mat)
        for action in actions:
            for frame in (range(1) if test else range(8)):
                painted_view.image=blink if action=='idle' and frame==6 else img
                lin.pose(action,frame)
                render(f'worker-{ACTIONS.index(action)}-{frame}')


if __name__=='__main__':
    import os
    render_lin(test=bool(os.environ.get('ISLAND_TEST')))
