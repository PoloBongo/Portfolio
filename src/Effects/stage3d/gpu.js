// Prépare une scène three.js pour la carte graphique SANS figer la page.
//
// À la première visite, le navigateur n'a encore aucun shader en cache : la première image d'une scène les compile, et
// three.js attend la fin de cette compilation sur le fil principal (mesuré : ~1,4 s de page figée pour l'avatar, autant
// sur téléphone, au moment où la couverture s'ouvre). Ici, la compilation est lancée sans attendre, et l'on vient voir
// toutes les 10 ms si elle est finie (extension KHR_parallel_shader_compile : elle se fait dans le processus graphique,
// la page reste fluide). En même temps, les textures sont envoyées à la carte graphique, par petites tranches. Quand la
// promesse se résout, la première image de la scène ne compile et ne téléverse plus rien.
//
// Sans l'extension (vieux navigateurs), three.js compile comme avant : rien ne change pour eux.
import { BufferAttribute, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, Sphere } from "three";

const texturesDe = (materiau, liste) => {
  Object.values(materiau).forEach((v) => {
    if (v && v.isTexture) liste.add(v);
  });
  // Matériaux à uniformes (MToon de l'avatar, ShaderMaterial) : leurs textures sont dans les uniformes
  if (materiau.uniforms) {
    Object.values(materiau.uniforms).forEach((u) => {
      if (u && u.value && u.value.isTexture) liste.add(u.value);
    });
  }
};

/**
 * @param renderer le WebGLRenderer qui dessinera l'objet
 * @param objet la scène ou l'objet à préparer (pas forcément encore dans la scène)
 * @param camera la caméra du rendu
 * @param scene la scène où l'objet sera dessiné (ses lumières font partie de la clé des shaders) ; par défaut l'objet
 */
export function preparerGPU(renderer, objet, camera, scene = null) {
  const compilation = renderer.compileAsync(objet, camera, scene || objet);
  // Pendant que les shaders compilent, les textures partent, par tranches de 8 ms de travail : entre deux tranches, le
  // navigateur reprend la main (images, évènements). Une texture par image d'animation, c'était 25 images d'attente
  // pour l'avatar, plus de 2 s sur un téléphone qui charge encore la page.
  const envoi = new Promise((fini) => {
    const textures = new Set();
    objet.traverse((o) => {
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => texturesDe(m, textures));
    });
    const liste = [...textures];
    let i = 0;
    const tranche = () => {
      const debut = performance.now();
      while (i < liste.length) {
        renderer.initTexture(liste[i]);
        i += 1;
        if (performance.now() - debut > 8) break;
      }
      if (i >= liste.length) fini();
      else setTimeout(tranche, 0);
    };
    tranche();
  });
  return Promise.all([compilation, envoi]);
}

/**
 * Sommets compressés d'un modèle glTF (KHR_mesh_quantization : normales et poids sur 8 bits, coordonnées de texture et
 * indices d'os sur 16 bits…) convertis en nombres flottants, aux mêmes valeurs (getComponent applique la normalisation
 * de WebGL, celle que faisait la carte graphique). À appeler AVANT preparerGPU.
 *
 * Sous Windows, le traducteur WebGL de Chrome (ANGLE, Direct3D 11) compile, pour ces formats, une variante de chaque
 * shader au PREMIER DESSIN, sur le fil qui affiche toute la page : compileAsync ne prépare que la variante
 * « flottants ». Mesuré sur l'avatar : 9 compilations de ~55 ms, une par image, à son apparition (~0,5 s d'affichage
 * figé) ; aucune après conversion. Coût : quelques centaines de Ko de mémoire graphique en plus.
 */
// Normalisation de WebGL, la même que denormalize() de three.js (BufferAttribute.getComponent)
const NORMALISE = new Map([
  [Uint8Array, (v) => v / 255.0],
  [Uint16Array, (v) => v / 65535.0],
  [Uint32Array, (v) => v / 4294967295.0],
  [Int8Array, (v) => Math.max(v / 127.0, -1.0)],
  [Int16Array, (v) => Math.max(v / 32767.0, -1.0)],
  [Int32Array, (v) => Math.max(v / 2147483647.0, -1.0)],
]);

export function sommetsEnFlottants(objet) {
  const flottant = (attr) => {
    if (!attr || (!attr.isInterleavedBufferAttribute && attr.array instanceof Float32Array)) return attr;
    const n = attr.itemSize;
    const valeurs = new Float32Array(attr.count * n);
    const source = attr.isInterleavedBufferAttribute ? null : attr.array;
    const norme = attr.normalized && source ? NORMALISE.get(source.constructor) : null;
    if (source && source.length === valeurs.length && (norme || !attr.normalized)) {
      // tableau contigu : parcouru directement (~200 000 valeurs pour l'avatar)
      if (norme) for (let j = 0; j < valeurs.length; j += 1) valeurs[j] = norme(source[j]);
      else valeurs.set(source);
    } else {
      for (let i = 0; i < attr.count; i += 1) for (let k = 0; k < n; k += 1) valeurs[i * n + k] = attr.getComponent(i, k);
    }
    const copie = new BufferAttribute(valeurs, n, false);
    copie.name = attr.name;
    return copie;
  };
  objet.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    Object.keys(g.attributes).forEach((nom) => g.setAttribute(nom, flottant(g.attributes[nom])));
    Object.keys(g.morphAttributes).forEach((nom) => {
      g.morphAttributes[nom] = g.morphAttributes[nom].map(flottant);
    });
  });
}

/**
 * Prépare le calcul d'un environnement de reflets (PMREMGenerator.fromScene) pour qu'il ne fige pas la page : ses
 * shaders (scène éclairée de la pièce, filtres GGX et flou) se compilent d'ordinaire à leur premier usage, de façon
 * synchrone (mesuré sur la page Funfair : ~0,6 s de fil principal bloqué et ~0,45 s d'affichage figé). Ils sont ici
 * compilés à l'avance par compileAsync, dans l'état exact de leur rendu (cible flottante 16 bits, espace linéaire, sans
 * tonalité) : fromScene, appelé ensuite avec la même taille, les trouve prêts (mêmes matériaux, mêmes programmes).
 * S'appuie sur des champs internes du générateur (three.js r186) : s'ils changent, rien n'est préparé et fromScene
 * fait son calcul d'origine.
 */
export async function preparerPMREM(renderer, pmrem, scene, { size = 256, near = 0.1, far = 100 } = {}) {
  if (typeof pmrem._setSize !== "function" || typeof pmrem._allocateTargets !== "function") return;
  const avant = renderer.getRenderTarget();
  let cible = null;
  try {
    pmrem._setSize(size);
    cible = pmrem._allocateTargets();
    const filtres = [pmrem._blurMaterial, pmrem._ggxMaterial].filter(Boolean);
    const plan = pmrem._lodMeshes && pmrem._lodMeshes[0] ? pmrem._lodMeshes[0].geometry : null;
    if (!plan) return;
    // compileAsync lance les compilations tout de suite, avec la cible de rendu en place, puis attend sans bloquer
    renderer.setRenderTarget(cible);
    const attentes = [
      ...filtres.map((m) => renderer.compileAsync(new Mesh(plan, m), new OrthographicCamera())),
      renderer.compileAsync(scene, new PerspectiveCamera(90, 1, near, far)),
    ];
    renderer.setRenderTarget(avant);
    await Promise.all(attentes);
  } catch (e) {
    renderer.setRenderTarget(avant);
  } finally {
    if (cible) cible.dispose();
  }
}

// Les messages d'erreur de compilation (getProgramInfoLog, getShaderInfoLog : des allers-retours synchrones avec le
// processus graphique à la première image de chaque shader) ne servent qu'en développement
export const verifierShaders = process.env.NODE_ENV !== "production";

/**
 * Rend au navigateur le contexte WebGL d'une scène qu'on ferme, après renderer.dispose() (qui libère shaders, textures
 * et géométries, mais pas le contexte lui-même). Sans cela, le contexte reste compté parmi les contextes actifs jusqu'au
 * passage du ramasse-miettes ; Chrome n'en garde que 16 et, au-delà, tue le plus ancien : celui du fond animé (aurore,
 * isolignes), qui disparaissait au 8e monde 3D visité d'affilée.
 *
 * Seulement si la toile a quitté la page : une toile encore en place est réutilisée (React relance un effet sur la même
 * toile en développement). Vérifié juste après le nettoyage : React retire la toile de la page avant d'appeler les
 * nettoyages des effets d'un composant démonté.
 */
export function rendreContexte(renderer) {
  const toile = renderer.domElement;
  setTimeout(() => {
    if (!toile.isConnected) renderer.forceContextLoss();
  }, 0);
}

/**
 * Sphère englobante d'un maillage à squelette (SkinnedMesh), calculée comme SkinnedMesh.computeBoundingSphere de
 * three.js r186, opération par opération et dans le même ordre (résultat identique au bit près), mais ~3 à 4 fois plus vite.
 *
 * three.js la calcule une seule fois, à la première image où le maillage est dessiné, pour trier les objets avant de
 * les dessiner : pour chaque sommet, il recalcule la position déformée par les os, et refait pour CHAQUE sommet le
 * produit des deux matrices de chaque os. Pour l'avatar (des dizaines de milliers de sommets), mesuré : ~0,5 s d'image
 * figée sur téléphone au moment où l'avatar apparaît. Ici ce produit est fait une fois par os.
 *
 * À appeler juste avant le rendu où three.js l'aurait calculée, après scene.updateMatrixWorld() (ce que fait le rendu) :
 * mêmes matrices, donc même sphère, même tri, même image.
 */
export function calculerSphereSquelette(mesh) {
  const geo = mesh.geometry;
  const position = geo.attributes.position;
  const skinIndex = geo.attributes.skinIndex;
  const skinWeight = geo.attributes.skinWeight;
  const morphPosition = geo.morphAttributes.position;
  const relatif = geo.morphTargetsRelative;
  const influences = mesh.morphTargetInfluences;
  const os = mesh.skeleton.bones;
  const inverses = mesh.skeleton.boneInverses;
  // produit matrixWorld de l'os × son inverse de liaison : calculé à la demande, une fois par os
  const produits = new Array(os.length);
  const produit = (b) => {
    if (!produits[b]) produits[b] = new Matrix4().multiplyMatrices(os[b].matrixWorld, inverses[b]).elements;
    return produits[b];
  };
  const bm = mesh.bindMatrix.elements;
  const bi = mesh.bindMatrixInverse.elements;
  if (mesh.boundingSphere === null) mesh.boundingSphere = new Sphere();
  const sphere = mesh.boundingSphere;
  sphere.makeEmpty();
  const c = sphere.center;
  let rayon = sphere.radius;
  const n = position.count;
  for (let i = 0; i < n; i += 1) {
    // Mesh.getVertexPosition : position, puis cibles de morphose
    let x = position.getX(i);
    let y = position.getY(i);
    let z = position.getZ(i);
    if (morphPosition && influences) {
      let mx = 0;
      let my = 0;
      let mz = 0;
      for (let k = 0, kl = morphPosition.length; k < kl; k += 1) {
        const influence = influences[k];
        if (influence === 0) continue;
        const m = morphPosition[k];
        let tx = m.getX(i);
        let ty = m.getY(i);
        let tz = m.getZ(i);
        if (!relatif) {
          tx -= x;
          ty -= y;
          tz -= z;
        }
        mx += tx * influence;
        my += ty * influence;
        mz += tz * influence;
      }
      x += mx;
      y += my;
      z += mz;
    }
    // SkinnedMesh.applyBoneTransform (cible Vector3) : _baseVector = (x, y, z, 1) × bindMatrix (Vector4.applyMatrix4)
    const w0 = 1;
    const bx = bm[0] * x + bm[4] * y + bm[8] * z + bm[12] * w0;
    const by = bm[1] * x + bm[5] * y + bm[9] * z + bm[13] * w0;
    const bz = bm[2] * x + bm[6] * y + bm[10] * z + bm[14] * w0;
    const bw = bm[3] * x + bm[7] * y + bm[11] * z + bm[15] * w0;
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let k = 0; k < 4; k += 1) {
      const poids = k === 0 ? skinWeight.getX(i) : k === 1 ? skinWeight.getY(i) : k === 2 ? skinWeight.getZ(i) : skinWeight.getW(i);
      if (poids !== 0) {
        const b = k === 0 ? skinIndex.getX(i) : k === 1 ? skinIndex.getY(i) : k === 2 ? skinIndex.getZ(i) : skinIndex.getW(i);
        const e = produit(b);
        // _vector4.copy(_baseVector).applyMatrix4(_matrix4), puis target.addScaledVector(_vector4, poids)
        px += (e[0] * bx + e[4] * by + e[8] * bz + e[12] * bw) * poids;
        py += (e[1] * bx + e[5] * by + e[9] * bz + e[13] * bw) * poids;
        pz += (e[2] * bx + e[6] * by + e[10] * bz + e[14] * bw) * poids;
      }
    }
    // target.applyMatrix4(bindMatrixInverse) (Vector3.applyMatrix4, avec sa division perspective)
    const w = 1 / (bi[3] * px + bi[7] * py + bi[11] * pz + bi[15]);
    const vx = (bi[0] * px + bi[4] * py + bi[8] * pz + bi[12]) * w;
    const vy = (bi[1] * px + bi[5] * py + bi[9] * pz + bi[13]) * w;
    const vz = (bi[2] * px + bi[6] * py + bi[10] * pz + bi[14]) * w;
    // Sphere.expandByPoint
    if (rayon < 0) {
      c.x = vx;
      c.y = vy;
      c.z = vz;
      rayon = 0;
    } else {
      const dx = vx - c.x;
      const dy = vy - c.y;
      const dz = vz - c.z;
      const l2 = dx * dx + dy * dy + dz * dz;
      if (l2 > rayon * rayon) {
        const l = Math.sqrt(l2);
        const delta = (l - rayon) * 0.5;
        const f = delta / l;
        c.x += dx * f;
        c.y += dy * f;
        c.z += dz * f;
        rayon += delta;
      }
    }
  }
  sphere.radius = rayon;
  return sphere;
}
