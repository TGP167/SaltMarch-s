# flatpak run org.blender.Blender -b --factory-startup --python make-blend.py
# Builds ground.blend: one model per chassis, Kestrel in the first row, Veyran in the second.
import bpy,os
here=os.path.dirname(os.path.abspath(__file__))
chassis=['standard-infantry','light-tracked-tank-light-turret-standard-gun','medium-tracked-tank-medium-turret-standard-gun',
 'heavy-tracked-tank-heavy-turret-heavy-cannon','wheeled-gun-vehicle-light-turret-standard-gun','lynx-scout-light-roof-gun',
 'marten-carrier-infantry-support-turret','ridge-towed-artillery-medium-range-howitzer','bracken-howitzer','cairn-howitzer']
bpy.ops.wm.read_factory_settings(use_empty=True)
for r,side in enumerate(['kestrel','veyran']):
    for i,c in enumerate(chassis):
        bpy.ops.wm.obj_import(filepath=os.path.join(here,f'{side}-{c}.obj'))
        o=bpy.context.selected_objects[0]
        o.location=(i*55,-r*60,0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here,'ground.blend'))
