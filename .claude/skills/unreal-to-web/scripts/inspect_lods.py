import bpy, os

D = os.environ.get('WHEEL_OUT_DIR', 'wheel_out')
for name in ['SM_FairyWheel01', 'SM_FairyWheel02', 'SM_FairyWheel03', 'SM_FairyCabin01']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(D, name + '_lods.fbx'))
    for o in bpy.data.objects:
        if o.type == 'MESH':
            tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
            print('LODINFO', name, o.name, 'parent', o.parent.name if o.parent else None, 'tris', tris, 'verts', len(o.data.vertices),
                  'dims', tuple(round(x, 2) for x in o.dimensions), 'mats', [s.material.name if s.material else None for s in o.material_slots])
        else:
            print('LODINFO', name, 'node', o.name, o.type)
