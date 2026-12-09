# Realistic render test of the Kestrel concept light tank with the secondary gun.
# flatpak run org.blender.Blender -b --factory-startup --python render.py
# Same camera as the game (heading 0.58, elevation asin(.48)) and the same sun direction as our pixel renderer, but
# Cycles: painted-metal materials with grime in the creases, worn edges, dust low on the hull, bevelled edges, soft
# sky light and a soft ground shadow (shadow catcher). Writes PNGs with transparency into previews/.
import bpy,os,math
from mathutils import Vector
here=os.path.dirname(os.path.abspath(__file__));out=lambda f:os.path.join(here,'previews',f)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=int(os.environ.get('SAMPLES','96'));sc.cycles.use_denoising=True
sc.render.film_transparent=True;sc.view_settings.view_transform='Standard'  # this Flatpak's OpenColorIO cannot load the AgX config
MODEL=os.environ.get('MODEL','tank');PRE=os.environ.get('PREFIX','real')
bpy.ops.wm.obj_import(filepath=os.path.join(here,MODEL+'.obj'),up_axis='Z',forward_axis='Y')
tank=bpy.context.selected_objects[0];bpy.context.view_layer.objects.active=tank
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=.002);bpy.ops.object.mode_set(mode='OBJECT')
if os.environ.get('SMOOTH'):   # round shapes (the cast turret, wheels) shade smoothly; hard edges stay sharp
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(float(os.environ['SMOOTH'])))
bev=tank.modifiers.new('bevel','BEVEL');bev.width=.05;bev.segments=2;bev.limit_method='ANGLE';bev.angle_limit=math.radians(35);bev.harden_normals=True
# Materials: every palette colour becomes a physically based material with the same base colour.
def material(m):
    nt=m.node_tree;bsdf=nt.nodes.get('Principled BSDF')
    # The palette is sRGB but the OBJ importer stores Kd as linear: convert, or everything renders pale.
    lin=lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    col=tuple(lin(c) for c in m.diffuse_color[:3])+(1,)
    name=m.name.split('.')[0]
    # The game model's colours (models.js) by role; the concept palette already uses role names.
    name={'c313935':'void','c303934':'recess','c3e453d':'recess','c444940':'seam','c56605e':'metal','c484e45':'metal','c4e5751':'metal','c607576':'glass'}.get(name,name)
    if name.startswith('glow'):
        for n in list(nt.nodes):
            if n.type!='OUTPUT_MATERIAL':nt.nodes.remove(n)
        e=nt.nodes.new('ShaderNodeEmission');e.inputs['Color'].default_value=col;e.inputs['Strength'].default_value=3
        nt.links.new(e.outputs[0],nt.nodes['Material Output'].inputs[0]);return
    L=nt.links;N=nt.nodes
    paint=name not in('metal','void','recess','seam','glass')
    bsdf.inputs['Roughness'].default_value={'metal':.38,'void':.9,'recess':.85,'seam':.9,'glass':.08}.get(name,.62)
    bsdf.inputs['Metallic'].default_value=.85 if name=='metal' else 0
    if 'Emission Strength' in bsdf.inputs:bsdf.inputs['Emission Strength'].default_value=0
    # colour variation: large soft noise
    tc=N.new('ShaderNodeTexCoord');noise=N.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=.35;noise.inputs['Detail'].default_value=6
    L.new(tc.outputs['Object'],noise.inputs['Vector'])
    var=N.new('ShaderNodeMix');var.data_type='RGBA';var.blend_type='MULTIPLY';var.inputs['Factor'].default_value=.18
    var.inputs['A'].default_value=col;L.new(noise.outputs['Color'],var.inputs['B'])
    # grime in creases: ambient occlusion darkens towards a brown-grey
    ao=N.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=1.2;ao.samples=8
    inv=N.new('ShaderNodeMath');inv.operation='SUBTRACT';inv.inputs[0].default_value=1;inv.use_clamp=True;L.new(ao.outputs['AO'],inv.inputs[1])
    g2=N.new('ShaderNodeMath');g2.operation='MULTIPLY';g2.use_clamp=True;g2.inputs[1].default_value=.75;L.new(inv.outputs[0],g2.inputs[0]);inv=g2
    grime=N.new('ShaderNodeMix');grime.data_type='RGBA';L.new(inv.outputs[0],grime.inputs['Factor'])
    L.new(var.outputs['Result'],grime.inputs['A']);grime.inputs['B'].default_value=(.08,.07,.055,1)
    # dust low on the hull: world height gradient mixed toward a dry tan, broken up by noise
    sep=N.new('ShaderNodeSeparateXYZ');geo=N.new('ShaderNodeNewGeometry');L.new(geo.outputs['Position'],sep.inputs[0])
    ramp=N.new('ShaderNodeMapRange');ramp.inputs['From Min'].default_value=3.2;ramp.inputs['From Max'].default_value=.2;L.new(sep.outputs['Z'],ramp.inputs['Value'])
    dn=N.new('ShaderNodeTexNoise');dn.inputs['Scale'].default_value=1.6;L.new(tc.outputs['Object'],dn.inputs['Vector'])
    dm=N.new('ShaderNodeMath');dm.operation='MULTIPLY';L.new(ramp.outputs[0],dm.inputs[0]);L.new(dn.outputs['Fac'],dm.inputs[1])
    dust=N.new('ShaderNodeMix');dust.data_type='RGBA';L.new(dm.outputs[0],dust.inputs['Factor'])
    L.new(grime.outputs['Result'],dust.inputs['A']);dust.inputs['B'].default_value=(.30,.26,.19,1)
    last=dust
    if paint:   # worn edges: convex edges (pointiness) show lighter chipped paint
        pt=N.new('ShaderNodeMapRange');pt.inputs['From Min'].default_value=.53;pt.inputs['From Max'].default_value=.6;L.new(geo.outputs['Pointiness'],pt.inputs['Value'])
        wear=N.new('ShaderNodeMix');wear.data_type='RGBA';L.new(pt.outputs[0],wear.inputs['Factor'])
        L.new(dust.outputs['Result'],wear.inputs['A']);wear.inputs['B'].default_value=tuple(min(1,c*1.6+.03) for c in col[:3])+(1,)
        last=wear
    if os.environ.get('CAMO') and name=='c687461':
        # Three-colour camouflage: large noise blobs split into base green, dark green and earth brown.
        cn=N.new('ShaderNodeTexNoise');cn.inputs['Scale'].default_value=.16;cn.inputs['Detail'].default_value=3;cn.inputs['Roughness'].default_value=.45
        L.new(tc.outputs['Object'],cn.inputs['Vector'])
        cr=N.new('ShaderNodeValToRGB');cr.color_ramp.interpolation='CONSTANT';el=cr.color_ramp.elements
        el[0].position=0;el[0].color=(.045,.058,.04,1);el[1].position=.4;el[1].color=col
        e3=el.new(.62);e3.color=(.115,.088,.058,1)
        L.new(cn.outputs['Fac'],cr.inputs['Fac'])
        cm=N.new('ShaderNodeMix');cm.data_type='RGBA';cm.blend_type='MULTIPLY';cm.inputs['Factor'].default_value=1
        L.new(cr.outputs['Color'],cm.inputs['A']);L.new(last.outputs['Result'],cm.inputs['B'])
        # the chain above was built on the base colour: rescale so the multiply keeps its brightness
        sc_=N.new('ShaderNodeMix');sc_.data_type='RGBA';sc_.blend_type='DIVIDE';sc_.inputs['Factor'].default_value=1
        L.new(cm.outputs['Result'],sc_.inputs['A']);sc_.inputs['B'].default_value=col
        last=sc_
    L.new(last.outputs['Result'],bsdf.inputs['Base Color'])
    # surface: fine bump from noise
    bn=N.new('ShaderNodeTexNoise');bn.inputs['Scale'].default_value=9;bn.inputs['Detail'].default_value=8;L.new(tc.outputs['Object'],bn.inputs['Vector'])
    bump=N.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.08;L.new(bn.outputs['Fac'],bump.inputs['Height']);L.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
for m in tank.data.materials:material(m)
# Ground: shadow catcher.
bpy.ops.mesh.primitive_plane_add(size=400);plane=bpy.context.object;plane.is_shadow_catcher=True
# Sky fill and the game's sun direction (pixel renderer's sunDirection, y flipped into Blender).
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs['Color'].default_value=(.62,.68,.75,1);w.node_tree.nodes['Background'].inputs['Strength'].default_value=.6
H=.58;c,s=math.cos(H),math.sin(H);sv=Vector((-.46*c+.24*s,-(.46*s+.24*c),.85*2.2)).normalized()   # same bearing as the game light, sun raised so shadows stay short
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN'));sc.collection.objects.link(sun)
sun.data.energy=4.0;sun.data.angle=math.radians(10);sun.data.color=(1,.94,.84);sun.rotation_euler=sv.to_track_quat('Z','Y').to_euler()
# Camera: orthographic, elevation asin(.48), looking from the game's viewer side.
el=math.asin(.48);ctr=Vector((0,0,4))
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));sc.collection.objects.link(cam);sc.camera=cam;cam.data.type='ORTHO'
d=Vector((math.cos(el)*s,-math.cos(el)*c,math.sin(el)));cam.location=ctr+d*200;cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();cam.data.clip_end=1000
def shot(name,w,h,ppu,yaw=0):
    sc.render.resolution_x,sc.render.resolution_y=w,h;cam.data.ortho_scale=max(w,h)/ppu
    tank.rotation_euler=(0,0,yaw);sc.render.filepath=out(name);bpy.ops.render.render(write_still=True)
shot(PRE+'-showcase.png',1400,900,40)
shot(PRE+'-x8.png',720,480,16)          # downscaled 8x by the composer to the game's 2 px per unit
if os.environ.get('DIRS','1')=='1':
  for i in range(8):shot(f'{PRE}-dir{i}.png',600,480,12,yaw=-i*math.pi/4)
