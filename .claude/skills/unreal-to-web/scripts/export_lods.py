import os
import unreal

OUT = os.environ.get('WHEEL_OUT_DIR', 'wheel_out')
BASE = '/Game/Assets/Funfair/Meshes'


def log(*a):
    unreal.log('LODX ' + ' '.join(str(x) for x in a))


for name in ['SM_FairyWheel01', 'SM_FairyWheel02', 'SM_FairyWheel03', 'SM_FairyCabin01']:
    mesh = unreal.load_asset(f'{BASE}/{name}')
    opts = unreal.FbxExportOption()
    opts.export_morph_targets = False
    opts.level_of_detail = True   # tous les LOD dans le FBX
    opts.collision = False
    task = unreal.AssetExportTask()
    task.object = mesh
    task.filename = os.path.join(OUT, name + '_lods.fbx')
    task.automated = True
    task.replace_identical = True
    task.prompt = False
    task.options = opts
    ok = unreal.Exporter.run_asset_export_task(task)
    log('export', name, ok)
log('FINISHED')
