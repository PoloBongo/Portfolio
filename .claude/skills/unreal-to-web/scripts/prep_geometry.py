import bpy, os, json, math
from mathutils import Vector

D = os.environ.get('WHEEL_OUT_DIR', 'wheel_out')
bpy.ops.wm.read_factory_settings(use_empty=True)


def imp(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(D, name + '.fbx'))
    return [o for o in bpy.data.objects if o not in before and o.type == 'MESH'][0]


w1 = imp('SM_FairyWheel01')   # structure de la roue (disque dans le plan XZ, axe selon Y)
w2 = imp('SM_FairyWheel02')   # portique en A, base au sol (z = 0)
w3 = imp('SM_FairyWheel03')   # étoile décorative du moyeu
cab = imp('SM_FairyCabin01')  # cabine, pivot en haut

# hauteur du moyeu : le cercle du palier au sommet du portique
vs = [w2.matrix_world @ v.co for v in w2.data.vertices if (w2.matrix_world @ v.co).z > 20.4]
zmax = max(v.z for v in vs)
zmin = min(v.z for v in vs)
hub = (zmax + zmin) / 2
print('HUB top', round(zmax, 3), 'low', round(zmin, 3), 'center', round(hub, 3), 'n', len(vs))

# matériaux : deux planches de textures seulement (platelage « trim » et « cabin »)
trim = bpy.data.materials.new('trim')
cabin = bpy.data.materials.new('cabin')


def assign(o, mapping):
    for i, slot in enumerate(o.material_slots):
        slot.material = mapping[i]


assign(w1, [trim, cabin])
assign(w2, [trim])
assign(w3, [cabin])
assign(cab, [cabin])

# la roue tourne autour du moyeu : on la monte à la hauteur du moyeu, avec l'étoile
for o in (w1, w3):
    o.location.z = hub


def export(objs, path, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_image_format='NONE', export_materials='EXPORT', export_cameras=False, export_lights=False,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_extras=False)
    print('EXPORTED', name, os.path.getsize(path))


# portique + roue + étoile : trois objets (la roue doit pouvoir tourner seule), cabine à part
w1.name = 'wheel'
w2.name = 'frame'
w3.name = 'star'
cab.name = 'cabin'
# le pivot de la roue et de l'étoile est le moyeu : on remet l'origine au centre
export([w2, w1, w3], os.path.join(D, 'geo_wheel.glb'), 'geo_wheel')
export([cab], os.path.join(D, 'geo_cabin.glb'), 'geo_cabin')
json.dump({'hub': hub, 'rim_pivot': 17.6}, open(os.path.join(D, 'hub.json'), 'w'))
