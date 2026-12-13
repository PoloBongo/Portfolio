---
name: unreal-to-web
description: Convertir un vrai modèle 3D d'un projet Unreal d'Arthur BRU (dépôts GitHub PoloBongo) en .glb léger pour le web (téléchargement des .uasset, export FBX/PNG avec l'éditeur sans fenêtre, choix du LOD, recuit des textures, simplification, compression Meshopt + WebP) puis l'intégrer dans un monde du portfolio avec three.js. À utiliser quand un monde doit montrer un vrai objet d'un jeu (grande roue de Funfair faite ainsi) ou quand un .glb pèse trop.
---

# Du .uasset au .glb web

Résultat de référence (2026-11-09) : la grande roue de Funfair, `public/models/funfair/wheel.glb` 184 Ko + `cabin.glb` 104 Ko (budget du plan : 400 Ko de 3D), 60 i/s, LCP inchangé (le modèle ne se charge qu'après le rendu). Intégration : `src/Worlds/funfair/FerrisWheel.js`.

## Chaîne (les scripts sont dans `scripts/`, leurs chemins du scratchpad sont à adapter)
1. **Trouver** les assets avec l'agent `github-asset-scout` (jamais de modélisation Blender avant). Le dépôt `PoloBongo/Funfair_UE5` est public, 2,4 Go : ne télécharger que les fichiers utiles avec `gh api -H "Accept: application/vnd.github.raw" repos/<dépôt>/contents/<chemin>` (`dl_wheel.py` : maillages `SM_*`, matériaux `M_*`/`MI_*`, textures `T_*` BC/E/MSK/N/ORM). Pas de clone.
2. **Exporter avec l'éditeur Unreal 5.6**, sans fenêtre : projet minimal `FunfairExport.uproject` (plugins PythonScriptPlugin, EditorScriptingUtilities), `UnrealEditor-Cmd.exe <projet> -ExecutePythonScript=<script> -nullrhi -unattended -nosplash -stdout`. `export_wheel.py` : `unreal.AssetExportTask` (FBX pour les maillages, PNG pour les textures), `FbxExportOption.level_of_detail = True` pour garder tous les LOD (`export_lods.py`). Piège : `get_number_polygons` n'existe pas dans l'API Python (try/except sur les sommets).
3. **Identifier** les parties et les LOD dans Blender 5.1 sans fenêtre (`blender -b --python inspect_lods.py`). Les FBX Unreal donnent `<nom>_LOD0…3`. Hauteur du moyeu 21,69 m, rayon des nacelles 17,6 m.
4. **Choisir le LOD** (`prep_lods.py <étiquette> <LOD roue> <LOD portique> <LOD étoile> <LOD cabine>`) : **le LOD3 d'Unreal (3 340 triangles) bat toute simplification du LOD0** (84 000 triangles) : 184 Ko contre 470 à 540 Ko, treillis fin conservé. Simplifier le LOD0 avec meshoptimizer n'a gagné que 5 % de plus : le poids vient surtout de la géométrie fine et des UV flottants hors [0,1].
5. **Recuire les textures** (`bake_textures.py`) : albédo avec la couleur de peinture appliquée par le masque `MSK`, masque conservé dans le canal alpha de l'albédo (teinte par instance), ORM (occlusion, rugosité, métal), émissive ; PNG → WebP 512 à 1024 px.
6. **Optimiser** (`cd scripts && npm i` puis `OUT_DIR=… TAG=_l3 UVQ=0 METHOD=FILTER WHEEL_RATIO=1 WHEEL_ERROR=0.0001 node optimize.mjs`) : weld, dedup, prune, reorder, quantize, `EXT_meshopt_compression`, `EXT_texture_webp`. `sizes.mjs` sépare géométrie et textures. **La quantification des UV en 16 bits (`UVQ=1`, KHR_texture_transform) alourdit** (+120 Ko) : laisser `UVQ=0`.
7. **Vérifier** : Blender ne lit pas `EXT_meshopt_compression` (prévisualiser dans le navigateur, pas dans Blender) ; regarder le rendu avec le serveur de dev et `take_screenshot`.

## Intégration three.js (voir `FerrisWheel.js`)
- Imports dynamiques `three`, `GLTFLoader`, `MeshoptDecoder` (`three/examples/jsm/libs/meshopt_decoder.module.js`), `RoomEnvironment` ; WebP lu par le navigateur.
- Les nœuds du GLB gardent leurs noms (`frame` fixe, `wheel` et `star` à faire tourner autour de leur origine = le moyeu, axe Z).
- Nacelles : un seul maillage en `InstancedMesh` (24 à 15°), **couleur par instance** (`setColorAt`) appliquée seulement sur la zone peinte via le masque en alpha (`onBeforeCompile` qui remplace `map_fragment`), nacelles qui pendent (pas de rotation) : seule la translation tourne.
- Rendu : `ACESFilmicToneMapping`, ombre au sol en `CanvasTexture` radiale, `pixelRatio` plafonné (1,75 bureau, 1,4 mobile), `IntersectionObserver` + `visibilitychange` pour suspendre, `ResizeObserver`, nettoyage complet (géométries, matériaux, textures, `pmrem`, `renderer.dispose()`).
- Si le monde remplace son hero : importer `../shared/videoHero.css` soi-même (sans `VideoHero` la mise en page `.vh` n'est pas chargée et la cover s'écrase à 230 px) et réutiliser `vh-root` / `.vh__pin` / `.vh__title`.
- Sans WebGL 2 : retomber sur la scène décorative (`SceneHero`) ; mouvement réduit : angle fixe.

## Licence
Avant de publier un modèle tiré d'un dépôt, vérifier la licence de ses assets (un pack du commerce n'autorise pas forcément la redistribution) et demander l'accord de l'auteur du portfolio.
