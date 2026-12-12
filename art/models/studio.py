"""Shared geometry and orthographic lighting for the offline island sprite renders."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(__import__('os').environ.get('ISLAND_RENDER_DIR', '/tmp/island-renders'))
OUT.mkdir(parents=True, exist_ok=True)
TAU = math.tau
PALETTE = {
    'ink':'242037', 'eye':'342032', 'white':'fff2c8', 'cream':'f6ce8b',
    'skin':'c9784c', 'glow':'f7ab72', 'blush':'ec8160', 'hair':'44263d',
    'lock':'673447', 'scarf':'ed5945', 'coral':'ff8661', 'brick':'ad4438',
    'blue':'274c69', 'jade':'168985', 'mint':'56d4ad', 'sea':'277d9a',
    'deep':'185767', 'gold':'ffb736', 'sun':'ffe18a', 'wood':'9c603c',
    'bark':'674035', 'honey':'ce8950', 'sand':'e4b876', 'stone':'667485',
    'slate':'485467', 'silver':'bdd6cf', 'leaf':'4e9b59', 'lime':'9bc957',
    'water':'39c3d2', 'foam':'a9efe0', 'coal':'3f3440', 'purple':'765484'
}
materials = {}


def color(key):
    if key not in materials:
        h = PALETTE[key]
        rgb = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
        material = bpy.data.materials.new(key)
        material.diffuse_color = tuple(((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in rgb)+(1,)
        material.use_nodes=True
        shader=material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value=material.diffuse_color
        shader.inputs['Roughness'].default_value=.30 if key in ('eye','sea','gold','water') else .64
        if key in ('wood','bark','honey','sand','jade','brick','cream','scarf','blue','hair','lock'):
            nodes=material.node_tree.nodes
            links=material.node_tree.links
            noise=nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value=12 if key in ('wood','bark','honey') else 26
            noise.inputs['Detail'].default_value=2.3
            ramp=nodes.new('ShaderNodeValToRGB')
            rgba=material.diffuse_color
            ramp.color_ramp.elements[0].color=tuple(v*.73 for v in rgba[:3])+(1,)
            ramp.color_ramp.elements[1].color=tuple(min(1,v*1.14+.009) for v in rgba[:3])+(1,)
            links.new(noise.outputs['Fac'],ramp.inputs['Fac'])
            links.new(ramp.outputs['Color'],shader.inputs['Base Color'])
            bump=nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value=.12
            bump.inputs['Distance'].default_value=.014
            links.new(noise.outputs['Fac'],bump.inputs['Height'])
            links.new(bump.outputs['Normal'],shader.inputs['Normal'])
        materials[key] = material
    return materials[key]


def finish(obj, name, pos, mat, parent=None):
    obj.name = name
    obj.parent = parent
    obj.location = pos
    obj.data.materials.append(color(mat))
    return obj


def joint(name, pos=(0,0,0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = pos
    return obj


def ball(name, pos, dims, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12)
    obj = finish(bpy.context.object, name, pos, mat, parent)
    obj.scale = tuple(d/2 for d in dims)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def box(name, pos, dims, mat, bevel=.065, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = finish(bpy.context.object, name, pos, mat, parent)
    for v in obj.data.vertices:
        for i,d in enumerate(dims):
            v.co[i] *= d
    if bevel:
        mod = obj.modifiers.new('Carved edges','BEVEL')
        mod.width = bevel
        mod.segments = 3
        obj.modifiers.new('Flat faces','WEIGHTED_NORMAL')
    return obj


def rod(name, a, b, r, mat, parent=None, end=None, sides=16):
    a,b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r, radius2=r if end is None else end, depth=(b-a).length)
    obj = finish(bpy.context.object, name, (a+b)/2, mat, parent)
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    for f in obj.data.polygons:
        f.use_smooth = len(f.vertices)==4
    return obj


def mesh(name, verts, faces, mat, parent=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    return finish(obj,name,(0,0,0),mat,parent)


def line(name, points, radius, mat, parent=None):
    data = bpy.data.curves.new(name,'CURVE')
    data.dimensions='3D'
    data.bevel_depth=radius
    data.bevel_resolution=2
    spline=data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):
        p.co=(*co,1)
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    return finish(obj,name,(0,0,0),mat,parent)


def studio(target, offset, span, pixels):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=20
    scene.cycles.use_denoising=False
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.74,.86,1,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.50
    def area(name, position, energy, tint, size):
        bpy.ops.object.light_add(type='AREA',location=position)
        light=bpy.context.object
        light.name=name
        light.rotation_euler=(Vector(target)-light.location).to_track_quat('-Z','Y').to_euler()
        light.data.energy=energy
        light.data.color=tint
        light.data.shape='DISK'
        light.data.size=size
    area('Late sun',(-3.7,-5,7.8),560,(1,.84,.67),5)
    area('Water fill',(4,-4,3.6),250,(.73,.89,1),4)
    area('Warm rim',(1.5,3.5,5.8),650,(1,.74,.48),3.5)
    scene.view_settings.view_transform='AgX'
    scene.render.film_transparent=True
    scene.render.resolution_x=scene.render.resolution_y=pixels
    scene.render.resolution_percentage=100
    scene.render.image_settings.color_mode='RGBA'
    bpy.ops.object.camera_add(location=Vector(target)+Vector(offset))
    cam=bpy.context.object
    cam.rotation_euler=(-Vector(offset)).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'
    cam.data.ortho_scale=span
    scene.camera=cam
    return scene


def render(name):
    bpy.context.scene.render.filepath=str(OUT/(name+'.png'))
    bpy.ops.render.render(write_still=True)
