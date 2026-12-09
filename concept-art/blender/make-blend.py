# Builds tanks.blend from the exported .obj files:
# flatpak run org.blender.Blender -b --factory-startup --python make-blend.py
import bpy,os
here=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
for i,name in enumerate(['kestrel-medium-tank','directorate-medium-tank','directorate-medium-tank-lance']):
    bpy.ops.wm.obj_import(filepath=os.path.join(here,name+'.obj'))
    o=bpy.context.selected_objects[0]
    o.location=(0,(i-1)*24,0)   # side by side, 24 units apart
    print('OBJ',o.name,[round(d,1) for d in o.dimensions],tuple(round(v,2) for v in o.rotation_euler))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here,'tanks.blend'))
