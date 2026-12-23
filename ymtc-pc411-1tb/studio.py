"""Run under Blender 4.5 or bpy. Surface detail stays in the embedded PBR maps."""
import sys,math,os
from pathlib import Path
import bpy
from mathutils import Vector
root=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=12 if 'test' in sys.argv else 64
scene.cycles.use_denoising=True
scene.cycles.max_bounces=7
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.014
try:
    pref=bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type='OPTIX'
    pref.refresh_devices()
    for dev in pref.devices: dev.use=dev.type=='OPTIX'
    if any(d.use for d in pref.devices):scene.cycles.device='GPU'
except (TypeError,RuntimeError):pass
scene.unit_settings.system='METRIC'
scene.unit_settings.length_unit='MILLIMETERS'
scene.unit_settings.scale_length=.001
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('Soft studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.24,.262,.31,1)

bpy.ops.import_scene.gltf(filepath=str(root/'pc411.glb'),import_shading='NORMALS')
models=list(scene.objects)
bpy.ops.object.empty_add(type='PLAIN_AXES')
pivot=bpy.context.object
pivot.name='PC411 | 80 x 22 mm'
groups={}
for obj in models:
    if obj.type!='MESH':continue
    group=obj.get('group','parts')
    if group not in groups:
        groups[group]=bpy.data.collections.new(group)
        scene.collection.children.link(groups[group])
    for c in list(obj.users_collection): c.objects.unlink(obj)
    groups[group].objects.link(obj)
    obj.parent=pivot

    obj.location=Vector((-40,-11,0))
    # Rounded edge normal treatment for machined substrate edges
    if obj.name.startswith('m2_') and obj.name!='m2_core':
        b=obj.modifiers.new('Perimeter reflection','BEVEL')
        b.width=.004
        b.segments=3
        b.harden_normals=True
for mat in bpy.data.materials:
    if not mat.use_nodes:continue
    bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if not bs:continue
    if mat.name.startswith('mask'):
        bs.inputs['IOR'].default_value=1.53
    if mat.name.startswith('gold'):
        bs.inputs['Anisotropic'].default_value=.23
    if mat.name.startswith('paper'):
        bs.inputs['Sheen Weight'].default_value=.11

bpy.ops.mesh.primitive_plane_add(size=1000,location=(0,0,-.055))
table=bpy.context.object
table.name='Ground | microfinish'
mat=bpy.data.materials.new('Graphite desk')
mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF')
bs.inputs['Base Color'].default_value=(.046,.053,.063,1)
bs.inputs['Roughness'].default_value=.47
noise=mat.node_tree.nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value=3200
noise.inputs['Detail'].default_value=3
bump=mat.node_tree.nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.12
bump.inputs['Distance'].default_value=.052
mat.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
mat.node_tree.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
# Procedural 2/2 twill at a physical thread pitch, deliberately subdued.
import numpy as np
n=1024
v,u=np.mgrid[0:n,0:n]/n*16
warp=((np.floor(v)+np.floor(u))%4)<2
a=np.where(warp,u,v)
t=np.where(warp,(v+np.floor(u))%4,(u+np.floor(v)-2)%4)
height=.35*np.sin((a%1)*np.pi)**.55+.14*np.sin(t*np.pi/2)+.033*np.sin(a*12*np.pi)
pixels=np.empty((n,n,4),np.float32)
pixels[:,:,:3]=height[:,:,None]+.1
pixels[:,:,3]=1
weave=bpy.data.images.new('Twill',width=n,height=n,float_buffer=False)
weave.colorspace_settings.name='Non-Color'
weave.pixels.foreach_set(pixels.ravel())
weave.pack()
nodes,links=mat.node_tree.nodes,mat.node_tree.links
img=nodes.new('ShaderNodeTexImage')
img.image=weave
coord=nodes.new('ShaderNodeTexCoord')
mapping=nodes.new('ShaderNodeMapping')
mapping.inputs['Scale'].default_value=(100,100,100)
mapping.inputs['Rotation'].default_value[2]=.165
links.new(coord.outputs['UV'],mapping.inputs[0])
links.new(mapping.outputs[0],img.inputs[0])
detail=nodes.new('ShaderNodeBump')
detail.inputs['Strength'].default_value=.37
detail.inputs['Distance'].default_value=.047
links.new(img.outputs[0],detail.inputs['Height'])
links.new(bump.outputs['Normal'],detail.inputs['Normal'])
links.new(detail.outputs['Normal'],bs.inputs['Normal'])
table.data.materials.append(mat)
def aim(ob,point):
    ob.rotation_euler=(Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,size,w,color):
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj=bpy.context.object
    obj.name=name
    obj.data.shape='RECTANGLE'
    obj.data.size,obj.data.size_y=size
    obj.data.energy=w
    obj.data.color=color
    aim(obj,(0,0,0))
    return obj
key=light('Softbox',(-32,12,64),(57,38),37000,(1,.963,.91))
rim=light('Strip',(14,50,28),(79,8),25000,(.90,.94,1))
fill=light('Gold reflector',(65,-26,22),(13,34),10400,(1,.89,.72))
front=light('Front edge',(-26,-33,10),(49,13),6400,(.86,.94,1))
strip=light('Edge glints',(37,34,47),(37,6),15400,(1,.98,.96))
bpy.ops.object.camera_add()
cam=bpy.context.object
cam.name='Macro | calibrated in mm'
scene.camera=cam
cam.data.lens=72
cam.data.clip_start=.08
cam.data.clip_end=1800
def shot(name,target,direction,width,ratio):
    back=name=='back'
    pivot.rotation_euler=(math.pi if back else 0,0,math.pi)
    pivot.location.z=2.18 if back else 0
    bpy.data.objects['sticker'].hide_render=name!='label'
    bpy.data.objects['sticker'].hide_set(name!='label')
    cam.location=Vector(target)+Vector(direction).normalized()*(width*cam.data.lens/36)
    aim(cam,target)
    cam.data.dof.use_dof=True
    cam.data.dof.focus_distance=(cam.location-Vector(target)).length
    cam.data.dof.aperture_fstop=.084 if name=='macro' else .125 if name=='detail' else .048
    scene.render.resolution_x=1280 if 'test' in sys.argv or name=='preview' else 3000
    scene.render.resolution_y=int(scene.render.resolution_x/ratio)
    scene.render.filepath=str(root/(('test-' if 'test' in sys.argv else '')+name+'.png'))
    if name=='front' and 'test' not in sys.argv:
        bpy.context.view_layer.update()
        size=bpy.data.objects['m2_core'].dimensions
        assert abs(size.x-80)<.001 and abs(size.y-22)<.001
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(root/'pc411.blend'),compress=True)
    bpy.ops.render.render(write_still=True)

shots={'front':((1,0,1),(-.171,-.8,1.26),93,2.08),'macro':((28,-1,1.32),(.225,-.92,1.04),26,1.41),
       'preview':((1,0,1),(-.171,-.8,1.26),93,2.08),'detail':((24.91,-5,1.13),(-.31,-.97,.53),13,1.63),'back':((0,0,2.18),(-.092,-.7,1.4),93,2.29),'label':((0,0,1.1),(-.041,-.52,1.7),92,2.48)}
for name,params in shots.items():
    if name in sys.argv or 'all' in sys.argv:shot(name,*params)
