# Builds gunships.blend from the exported gunship .obj files:
# flatpak run org.blender.Blender -b --factory-startup --python make-blend.py
import bpy,os
here=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
for i,name in enumerate(['kestrel-gunship','veyran-gunship']):
    bpy.ops.wm.obj_import(filepath=os.path.join(here,name+'.obj'))
    o=bpy.context.selected_objects[0]
    o.location=(0,(i-.5)*40,0)   # side by side, 40 units apart: Kestrel first
    print('OBJ',o.name,[round(d,1) for d in o.dimensions],len(o.data.materials))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here,'gunships.blend'))
