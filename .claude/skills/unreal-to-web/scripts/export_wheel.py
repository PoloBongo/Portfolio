import os
import unreal

OUT = os.environ.get('WHEEL_OUT_DIR', 'wheel_out')
os.makedirs(OUT, exist_ok=True)
BASE = '/Game/Assets/Funfair'


def log(*a):
    unreal.log('WHEEL ' + ' '.join(str(x) for x in a))


def export(obj, filename, options=None):
    task = unreal.AssetExportTask()
    task.object = obj
    task.filename = filename
    task.automated = True
    task.replace_identical = True
    task.prompt = False
    task.exporter = None
    if options is not None:
        task.options = options
    ok = unreal.Exporter.run_asset_export_task(task)
    log('export', os.path.basename(filename), ok)
    return ok


# ---- maillages
meshes = ['SM_FairyWheel01', 'SM_FairyWheel02', 'SM_FairyWheel03', 'SM_FairyCabin01']
for name in meshes:
    mesh = unreal.load_asset(f'{BASE}/Meshes/{name}')
    if not mesh:
        log('missing', name)
        continue
    lods = unreal.EditorStaticMeshLibrary.get_lod_count(mesh)
    info = []
    for lod in range(lods):
        try:
            info.append((lod, unreal.EditorStaticMeshLibrary.get_number_verts(mesh, lod)))
        except Exception as e:
            info.append((lod, 'verts?', str(e)[:40]))
    bounds = mesh.get_bounds()
    log('MESH', name, 'lods(lod,verts,tris)=', info, 'origin=', bounds.origin, 'extent=', bounds.box_extent)
    for i, m in enumerate(mesh.static_materials):
        log('  slot', i, m.material_slot_name, m.material_interface.get_path_name() if m.material_interface else None)
    opts = unreal.FbxExportOption()
    opts.export_morph_targets = False
    opts.level_of_detail = False
    opts.collision = False
    export(mesh, os.path.join(OUT, name + '.fbx'), opts)

# ---- matériaux : paramètres de texture et de couleur des instances
mats = ['MI_FairyWheel01'] + [f'MI_FairyCabin0{i}' for i in range(1, 6)]
for name in mats:
    mi = unreal.load_asset(f'{BASE}/Materials/{name}')
    if not mi:
        log('missing', name)
        continue
    log('MAT', name, 'parent=', mi.get_editor_property('parent').get_path_name() if mi.get_editor_property('parent') else None)
    for p in mi.get_editor_property('texture_parameter_values'):
        info = p.get_editor_property('parameter_info')
        tex = p.get_editor_property('parameter_value')
        log('  tex', info.get_editor_property('name'), tex.get_path_name() if tex else None)
    for p in mi.get_editor_property('scalar_parameter_values'):
        log('  scalar', p.get_editor_property('parameter_info').get_editor_property('name'), p.get_editor_property('parameter_value'))
    for p in mi.get_editor_property('vector_parameter_values'):
        log('  vector', p.get_editor_property('parameter_info').get_editor_property('name'), p.get_editor_property('parameter_value'))

# ---- textures en PNG
for tname in ['T_FairyWheelTrim01', 'T_FairyCabin01']:
    for suffix in ['BC', 'E', 'MSK', 'N', 'ORM']:
        tex = unreal.load_asset(f'{BASE}/Textures/{tname}_{suffix}')
        if not tex:
            log('missing', tname, suffix)
            continue
        log('TEX', tname, suffix, tex.blueprint_get_size_x(), 'x', tex.blueprint_get_size_y(), 'srgb=', tex.get_editor_property('srgb'))
        export(tex, os.path.join(OUT, f'{tname}_{suffix}.png'))

log('FINISHED')
