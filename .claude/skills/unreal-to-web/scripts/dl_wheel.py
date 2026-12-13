import os
import subprocess

ROOT = os.environ.get('FUNFAIREXPORT_DIR', 'FunfairExport')
BASE = 'Content/Assets/Funfair'
FILES = (
    [f'Meshes/SM_FairyWheel0{i}.uasset' for i in (1, 2, 3)]
    + ['Meshes/SM_FairyCabin01.uasset']
    + [f'Materials/{n}.uasset' for n in ['M_PBRMaster', 'M_MasterBlend', 'M_Glow', 'M_Glass01', 'MI_FairyWheel01', 'MI_Glass02', 'MI_Glow02'] + [f'MI_FairyCabin0{i}' for i in range(1, 6)]]
    + [f'Textures/T_FairyCabin01_{s}.uasset' for s in ('BC', 'E', 'MSK', 'N', 'ORM')]
    + [f'Textures/T_FairyWheelTrim01_{s}.uasset' for s in ('BC', 'E', 'MSK', 'N', 'ORM')]
)

os.makedirs(ROOT, exist_ok=True)
for rel in FILES:
    dest = os.path.join(ROOT, *f'{BASE}/{rel}'.split('/'))
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        continue
    with open(dest, 'wb') as out:
        r = subprocess.run(['gh', 'api', '-H', 'Accept: application/vnd.github.raw', f'repos/PoloBongo/Funfair_UE5/contents/{BASE}/{rel}'], stdout=out)
    print(rel, os.path.getsize(dest), 'ERR' if r.returncode else 'ok')

with open(os.path.join(ROOT, 'FunfairExport.uproject'), 'w', encoding='utf-8') as f:
    f.write('''{
  "FileVersion": 3,
  "EngineAssociation": "5.6",
  "Category": "",
  "Description": "",
  "Plugins": [
    { "Name": "PythonScriptPlugin", "Enabled": true },
    { "Name": "EditorScriptingUtilities", "Enabled": true },
    { "Name": "GLTFExporter", "Enabled": true }
  ]
}
''')
print('done')
