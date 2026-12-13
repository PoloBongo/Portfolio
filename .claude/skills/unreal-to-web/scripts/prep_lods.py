import bpy, os, sys, json

D = os.environ.get('WHEEL_OUT_DIR', 'wheel_out')
args = sys.argv[sys.argv.index('--') + 1:]
TAG, L_WHEEL, L_FRAME, L_STAR, L_CABIN = args[0], int(args[1]), int(args[2]), int(args[3]), int(args[4])
HUB = 21.691

bpy.ops.wm.read_factory_settings(use_empty=True)


def pick(name, lod):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(D, name + '_lods.fbx'))
    new = [o for o in bpy.data.objects if o not in before]
    keep = [o for o in new if o.type == 'MESH' and o.name.endswith(f'_LOD{lod}')][0]
    # on garde le LOD choisi, on retire les autres et les parents vides en conservant la transformation
    bpy.ops.object.select_all(action='DESELECT')
    keep.select_set(True)
    bpy.context.view_layer.objects.active = keep
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in new:
        if o is not keep:
            bpy.data.objects.remove(o, do_unlink=True)
    return keep


w1 = pick('SM_FairyWheel01', L_WHEEL)
w2 = pick('SM_FairyWheel02', L_FRAME)
w3 = pick('SM_FairyWheel03', L_STAR)
cab = pick('SM_FairyCabin01', L_CABIN)

trim = bpy.data.materials.new('trim')
cabin = bpy.data.materials.new('cabin')


def assign(o, mats):
    for i, slot in enumerate(o.material_slots):
        slot.material = mats[min(i, len(mats) - 1)]


assign(w1, [trim, cabin])
assign(w2, [trim])
assign(w3, [cabin])
assign(cab, [cabin])
for o in (w1, w3):
    o.location.z = HUB
w1.name, w2.name, w3.name, cab.name = 'wheel', 'frame', 'star', 'cabin'
for o in (w1, w2, w3, cab):
    tr = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('LODPICK', o.name, 'tris', tr, 'verts', len(o.data.vertices), 'mats', [s.material.name for s in o.material_slots])


def export(objs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_image_format='NONE', export_materials='EXPORT', export_cameras=False, export_lights=False,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_extras=False)


export([w2, w1, w3], os.path.join(D, f'geo_wheel_{TAG}.glb'))
export([cab], os.path.join(D, f'geo_cabin_{TAG}.glb'))
print('LODDONE', TAG)
