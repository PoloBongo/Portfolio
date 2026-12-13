// 3D et 4D : D1 la manette traverse le nom, D2 un objet trois ombres, D3 la carte se soulève, D4 quatrième dimension, D5 ruban de texte
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { add, THREE, paint, isolinesBackdrop, clamp, lerp, smooth, easeInOut, hexToVec, getRenderer } from "./core.js";
import { buildController } from "./controller.js";

const ACT_COLORS = ["#d9ff4a", "#63e6be", "#ff5fa8"];

function environment(scene) {
  const renderer = getRenderer();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const rt = pmrem.fromScene(room, 0.04);
  scene.environment = rt.texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
  return rt;
}

function filmic(on) {
  const r = getRenderer();
  r.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  r.toneMappingExposure = 1.05;
}

// ---------- D1 : la manette traverse le nom ----------
add({
  id: "d1",
  group: "3D et 4D",
  name: "La manette traverse le nom",
  where: "Hero de l'accueil. Aujourd'hui l'objet et le titre vivent dans deux couches : l'objet passe derrière le nom et s'y cogne. Ici ils partagent le même espace.",
  how: "Le nom est aussi posé dans la scène 3D, à sa place exacte : une partie de la manette passe devant les lettres, l'autre derrière, et elle y projette son ombre. L'éclatement n'est plus une animation de 1,9 s déclenchée au passage : il suit le défilement, on peut s'arrêter au milieu et tourner autour. Votre manette, votre code.",
  cost: "Le texte reste en HTML pour le SEO, invisible à l'œil ; le rendu est fait dans le canvas existant. Une texture et une carte d'ombres en plus.",
  hint: "Défilez pour éclater la manette, le curseur l'incline.",
  gl: true,
  loop: 12,
  pingpong: true,
  mount({ layer, pointer }) {
    filmic(true);
    const renderer = getRenderer();
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1.7, 0.1, 100);
    cam.position.set(0, 0, 18);
    const env = environment(scene);
    const iso = isolinesBackdrop([1, 0.37, 0.66], 0.8);
    scene.add(iso.mesh);

    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 7, 11);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -11;
    key.shadow.camera.right = 11;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0006;
    key.shadow.radius = 5;
    const rim = new THREE.DirectionalLight(0xb98cff, 3.4);
    rim.position.set(-7, 5, -5);
    const fill = new THREE.PointLight(0xff5fa8, 50, 30, 2);
    fill.position.set(0, -3, 6);
    scene.add(key, rim, fill);

    const type = paint(2400, 560, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = '800 470px "Bricolage Grotesque"';
      const m = g.measureText("ARTHUR BRU");
      const k = (w * 0.985) / m.width;
      g.font = `800 ${470 * k}px "Bricolage Grotesque"`;
      g.fillStyle = "#f3f0ea";
      g.textBaseline = "middle";
      g.textAlign = "center";
      g.fillText("ARTHUR BRU", w / 2, h * 0.53);
    }, { srgb: true });
    const nameMat = new THREE.MeshStandardMaterial({ map: type.tex, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
    const name = new THREE.Mesh(new THREE.PlaneGeometry(1, 560 / 2400), nameMat);
    name.receiveShadow = true;
    scene.add(name);

    const pad = buildController();
    pad.root.traverse((o) => {
      if (o.isMesh && !o.material.transparent) o.castShadow = true;
    });
    const holder = new THREE.Group();
    holder.add(pad.root);
    scene.add(holder);

    layer.innerHTML = `<div class="tag" id="d1-tag">Développeur jeu vidéo</div>`;
    let worldW = 16;
    let tiltX = 0;
    let tiltY = 0;
    return {
      frame({ p, t, dt, pointer: ptr }) {
        iso.uniforms.uTime.value = t;
        const e = smooth(0.12, 0.86, p);
        tiltX += ((ptr.u - 0.5) * 0.5 - tiltX) * 0.06;
        tiltY += ((0.5 - ptr.v) * 0.34 - tiltY) * 0.06;
        holder.rotation.set(-0.26 + e * 0.06 - tiltY, -0.96 + e * 1.08 + tiltX, 0.16 - e * 0.12);
        holder.position.set(worldW * 0.14 - e * worldW * 0.14, -0.3 + Math.sin(t * 0.9) * 0.05, e * 0.7);
        holder.scale.setScalar((worldW * (0.56 - e * 0.14)) / 8.3);
        pad.update(dt, t, { explode: e });
        renderer.render(scene, cam);
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        iso.uniforms.uAsp.value = w / h;
        worldW = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * 18 * cam.aspect;
        name.scale.set(worldW * 0.93, worldW * 0.93, 1);
        name.position.set(0, worldW * 0.93 * 0.075, 0);
      },
      dispose() {
        pad.dispose();
        type.tex.dispose();
        nameMat.dispose();
        name.geometry.dispose();
        env.dispose();
        renderer.shadowMap.enabled = false;
        filmic(false);
      },
    };
  },
});

// ---------- D2 : un objet, trois ombres ----------
const N = 36;
function raster(ch) {
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d", { willReadFrequently: true });
  let size = N * 1.5;
  for (;;) {
    g.font = `400 ${size}px "Archivo Black"`;
    const m = g.measureText(ch);
    if ((m.actualBoundingBoxLeft + m.actualBoundingBoxRight <= N && m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= N) || size < 8) break;
    size -= 0.5;
  }
  const m = g.measureText(ch);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.fillStyle = "#000";
  g.fillRect(0, 0, N, N);
  g.fillStyle = "#fff";
  g.save();
  g.scale(N / w, N / h);
  g.fillText(ch, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  g.restore();
  const d = g.getImageData(0, 0, N, N).data;
  const out = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i += 1) out[i] = d[i * 4] > 127 ? 1 : 0;
  return out;
}
// Un I à empattements dessiné à la main : sans eux, un I étiré au carré n'est qu'un carré plein et ne se lit plus
const serifI = () => {
  const o = new Uint8Array(N * N);
  const bar = Math.round(N * 0.28);
  const side = Math.round((N * (1 - 0.46)) / 2);
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      if (y < bar || y >= N - bar || (x >= side && x < N - side)) o[y * N + x] = 1;
    }
  }
  return o;
};
// Orientation retenue par la recherche exhaustive : I couché d'un quart de tour (2,9 % de pixels manquants sur la pire lettre)
const transpose = (m) => {
  const o = new Uint8Array(N * N);
  for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) o[y * N + x] = m[x * N + y];
  return o;
};
function buildBlock() {
  const W = raster("W");
  const IUp = serifI();
  const I = transpose(IUp);
  const J = raster("J");
  const set = new Uint8Array(N * N * N);
  const list = [];
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      if (!W[y * N + x]) continue;
      for (let z = 0; z < N; z += 1) {
        if (I[y * N + z] && J[z * N + x]) {
          set[(y * N + x) * N + z] = 1;
          list.push([x - N / 2 + 0.5, N / 2 - y - 0.5, z - N / 2 + 0.5]);
        }
      }
    }
  }
  const at = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N && set[(y * N + x) * N + z];
  const shell = list.filter(([cx, cy, cz]) => {
    const x = cx + N / 2 - 0.5;
    const y = N / 2 - cy - 0.5;
    const z = cz + N / 2 - 0.5;
    return !(at(x + 1, y, z) && at(x - 1, y, z) && at(x, y + 1, z) && at(x, y - 1, z) && at(x, y, z + 1) && at(x, y, z - 1));
  });
  // Les 24 rotations du cube : on garde, pour chaque lettre droite, celle dont l'ombre lui ressemble le plus
  const rotations = [];
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let a = 0; a < 3; a += 1) {
    for (let b = 0; b < 3; b += 1) {
      if (a === b) continue;
      for (const sa of [1, -1]) {
        for (const sb of [1, -1]) {
          const u = new THREE.Vector3(...axes[a]).multiplyScalar(sa);
          const v = new THREE.Vector3(...axes[b]).multiplyScalar(sb);
          rotations.push(new THREE.Matrix4().makeBasis(u, v, u.clone().cross(v)));
        }
      }
    }
  }
  const best = (target) => {
    let top = { score: -1, m: null };
    const v = new THREE.Vector3();
    rotations.forEach((m) => {
      const hit = new Uint8Array(N * N);
      list.forEach(([x, y, z]) => {
        v.set(x, y, z).applyMatrix4(m);
        const px = Math.round(v.x + N / 2 - 0.5);
        const py = Math.round(N / 2 - v.y - 0.5);
        if (px >= 0 && py >= 0 && px < N && py < N) hit[py * N + px] = 1;
      });
      let inter = 0;
      let union = 0;
      for (let i = 0; i < N * N; i += 1) {
        if (hit[i] && target[i]) inter += 1;
        if (hit[i] || target[i]) union += 1;
      }
      const score = inter / union;
      if (score > top.score) top = { score, m };
    });
    return { q: new THREE.Quaternion().setFromRotationMatrix(top.m), score: top.score };
  };
  return { shell, poses: [best(W), best(IUp), best(J)] };
}

add({
  id: "d2",
  group: "3D et 4D",
  name: "Un objet, trois ombres",
  where: "Candidat au rôle d'objet signature : préloader, logo, ouverture du hero. Il dit en un geste ce que le site répète en trois actes : une seule personne, trois métiers.",
  how: "Un seul bloc, une seule lampe, un seul mur. Le bloc est l'intersection de trois lettres extrudées : tourné, il projette W, puis I, puis J (Web, IA, Jeu). La forme a été cherchée par calcul parmi toutes les orientations : au pire 2,9 % de pixels manquants sur une lettre, 2,2 % pour W-A-G en anglais. Sculpture physiquement vraie, voxels ici, lissée dans Blender pour le site.",
  cost: "Géométrie calculée au chargement (moins de 2 Ko) ou modèle Blender de moins de 100 Ko. Une carte d'ombres.",
  hint: "Défilez : le bloc tourne et se cale sur chaque lettre.",
  gl: true,
  loop: 15,
  mount({ layer }) {
    filmic(true);
    const renderer = getRenderer();
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(26, 1.7, 0.1, 100);
    cam.position.set(0, 0.4, 40);
    const env = environment(scene);
    scene.environmentIntensity = 0.28;
    const iso = isolinesBackdrop([0.85, 1, 0.29], 0.7);
    scene.add(iso.mesh);

    const rig = new THREE.Group();
    scene.add(rig);
    const { shell, poses } = buildBlock();
    const size = 8.4 / N;
    const box = new THREE.BoxGeometry(size * 1.002, size * 1.002, size * 1.002);
    const mat = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.42, metalness: 0.15 });
    const mesh = new THREE.InstancedMesh(box, mat, shell.length);
    const m4 = new THREE.Matrix4();
    shell.forEach(([x, y, z], i) => {
      m4.makeTranslation(x * size, y * size, z * size);
      mesh.setMatrixAt(i, m4);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const block = new THREE.Group();
    block.add(mesh);
    rig.add(block);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd9ff4a, roughness: 1, metalness: 0, envMapIntensity: 0 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), wallMat);
    wall.position.z = -13;
    wall.receiveShadow = true;
    rig.add(wall);

    const lamp = new THREE.DirectionalLight(0xffffff, 2.1);
    lamp.position.set(0, 0, 24);
    lamp.target.position.set(0, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.camera.left = -7.5;
    lamp.shadow.camera.right = 7.5;
    lamp.shadow.camera.top = 7.5;
    lamp.shadow.camera.bottom = -7.5;
    lamp.shadow.camera.near = 1;
    lamp.shadow.camera.far = 50;
    lamp.shadow.bias = -0.0015;
    lamp.shadow.normalBias = 0.01;
    rig.add(lamp, lamp.target);
    const side = new THREE.DirectionalLight(0xffffff, 1.4);
    side.position.set(9, 6, 4);
    const under = new THREE.DirectionalLight(0xbc63ff, 2.6);
    under.position.set(-8, -5, 5);
    scene.add(side, under);

    layer.innerHTML = `<div class="d2-word mono"><b id="d2-letter">W</b><span id="d2-role">Web</span></div>`;
    const letterEl = layer.querySelector("#d2-letter");
    const roleEl = layer.querySelector("#d2-role");
    const ROLES = [["W", "Web"], ["I", "IA"], ["J", "Jeu"]];
    const qA = new THREE.Quaternion();
    const col = new THREE.Color();
    let shown = 0;
    return {
      frame({ p, t, pointer: ptr }) {
        iso.uniforms.uTime.value = t;
        const pos = p * 2;
        const i = Math.min(1, Math.floor(pos));
        const f = pos - i;
        const e = easeInOut(clamp((f - 0.22) / 0.56));
        qA.copy(poses[i].q).slerp(poses[i + 1].q, e);
        // Un tour complet entre deux lettres : l'ombre passe par le chaos avant de se recaler
        const spin = Math.sin(e * Math.PI);
        block.quaternion.copy(qA);
        block.rotateOnWorldAxis(new THREE.Vector3(0.3, 1, 0.2).normalize(), spin * 0.55);
        block.position.y = Math.sin(t * 0.8) * 0.04;
        rig.rotation.y = 0.74 + (ptr.u - 0.5) * 0.06;
        rig.rotation.x = 0.05 + (0.5 - ptr.v) * 0.05;
        const c1 = hexToVec(ACT_COLORS[i]);
        const c2 = hexToVec(ACT_COLORS[i + 1]);
        col.setRGB(lerp(c1.x, c2.x, e), lerp(c1.y, c2.y, e), lerp(c1.z, c2.z, e), THREE.SRGBColorSpace);
        wallMat.color.copy(col);
        iso.uniforms.uColor.value.set(lerp(c1.x, c2.x, e), lerp(c1.y, c2.y, e), lerp(c1.z, c2.z, e));
        const n = Math.round(i + e);
        if (n !== shown) {
          shown = n;
          letterEl.textContent = ROLES[n][0];
          roleEl.textContent = ROLES[n][1];
        }
        renderer.render(scene, cam);
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        iso.uniforms.uAsp.value = w / h;
        rig.position.x = Math.min(10, 2.6 * (w / h) + 1.4);
      },
      dispose() {
        box.dispose();
        mat.dispose();
        wallMat.dispose();
        wall.geometry.dispose();
        env.dispose();
        mesh.dispose();
        renderer.shadowMap.enabled = false;
        filmic(false);
      },
    };
  },
});

// ---------- D3 : la carte se soulève ----------
// Bruit de valeur calculé en JS : le relief et le sentier sont ainsi exactement sur le même terrain
const table = new Float32Array(65536);
{
  let s = 1234567;
  for (let i = 0; i < 65536; i += 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    table[i] = s / 4294967296;
  }
}
const lat = (x, y) => table[((x & 255) << 8) | (y & 255)];
const vnoise = (x, y) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(lat(ix, iy), lat(ix + 1, iy), fx), lerp(lat(ix, iy + 1), lat(ix + 1, iy + 1), fx), fy);
};
const relief = (x, y) => {
  let v = 0;
  let a = 0.5;
  let f = 0.14;
  for (let i = 0; i < 5; i += 1) {
    v += a * vnoise(x * f + 11.3, y * f + 4.7);
    f *= 2.03;
    a *= 0.5;
  }
  return Math.pow(clamp(v * 1.25 - 0.08), 1.6) * 4.6;
};

const STEPS = [
  { at: 0.06, name: "Bachelor", sub: "G.Tech, option jeu vidéo", x: -7.4, z: 6.8 },
  { at: 0.3, name: "Depths Of Hue", sub: "Fin de Bachelor, lead tech", x: -2.8, z: 3.2 },
  { at: 0.54, name: "Master", sub: "Gaming Campus", x: 1.6, z: 3.8 },
  { at: 0.76, name: "Au fil des images", sub: "Premier client, en freelance", x: 4.8, z: -1.6 },
  { at: 1, name: "Aujourd'hui", sub: "M2, web, IA et jeu vidéo", x: 1.2, z: -6.6 },
];

add({
  id: "d3",
  group: "3D et 4D",
  name: "La carte se soulève",
  where: "Nouvelle section « Parcours » de l'accueil, celle qui manque depuis le début (timeline). Elle offre aussi à l'accueil sa grande rupture : on quitte le plat pour entrer dans la 3D.",
  how: "Les isolignes du fond sont une vraie carte : vue de dessus, le plan est identique au fond du site ; au défilement, le terrain se lève, la caméra bascule et suit un sentier. Chaque étape du parcours est un point du chemin. Étapes reprises du site, dates à compléter.",
  cost: "Un plan de 100 000 sommets calculé une fois, un shader de courbes. Mobile : 40 000 sommets.",
  hint: "Défilez : d'abord la carte plate, puis le relief et le sentier.",
  gl: true,
  loop: 20,
  pingpong: true,
  mount({ layer }) {
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(36, 1.7, 0.1, 120);
    const SEG = 300;
    const SIZE = 26;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const heights = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i += 1) heights[i] = relief(pos.getX(i), pos.getZ(i));
    geo.setAttribute("aH", new THREE.BufferAttribute(heights, 1));
    const u = { uLift: { value: 0 }, uColor: { value: new THREE.Vector3(0.74, 0.39, 1) }, uCam: { value: new THREE.Vector3() }, uFlat: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: /* glsl */ `
        attribute float aH;
        uniform float uLift;
        varying float vH;
        varying vec3 vP;
        void main() {
          vH = aH;
          vec3 p = position;
          p.y = aH * uLift;
          vP = p;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uCam;
        uniform float uLift, uFlat;
        varying float vH;
        varying vec3 vP;
        void main() {
          float l = vH * 7.0;
          float fw = fwidth(l);
          float minor = 1.0 - smoothstep(0.0, fw * 1.4, abs(fract(l) - 0.5));
          float major = 1.0 - smoothstep(0.0, fwidth(l * 0.25) * 2.2, abs(fract(l * 0.25) - 0.5));
          vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
          float lit = clamp(dot(n, normalize(vec3(-0.5, 0.7, 0.4))), 0.0, 1.0);
          vec3 ground = mix(vec3(0.039, 0.039, 0.059), vec3(0.11, 0.1, 0.17), lit * uLift);
          vec3 tint = mix(uColor, vec3(0.39, 0.9, 0.75), smoothstep(0.6, 3.2, vH));
          vec3 col = ground + tint * (minor * 0.26 + major * 0.62);
          float d = length(vP - uCam);
          float fog = smoothstep(26.0, 11.0, d);
          col = mix(vec3(0.039, 0.039, 0.059), col, mix(fog, 1.0, uFlat));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const land = new THREE.Mesh(geo, mat);
    scene.add(land);
    const trail = new THREE.CatmullRomCurve3(STEPS.map((s) => new THREE.Vector3(s.x, relief(s.x, s.z) + 0.06, s.z)), false, "catmullrom", 0.45);
    const dense = trail.getSpacedPoints(600).map((v) => new THREE.Vector3(v.x, relief(v.x, v.z) + 0.07, v.z));
    const path = new THREE.CatmullRomCurve3(dense);
    const tube = new THREE.TubeGeometry(path, 900, 0.045, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xd9ff4a, toneMapped: false });
    const line = new THREE.Mesh(tube, tubeMat);
    scene.add(line);
    const pen = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    scene.add(pen);
    const pins = STEPS.map((s) => {
      const y = relief(s.x, s.z);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 6), new THREE.MeshBasicMaterial({ color: 0xf3f0ea, toneMapped: false }));
      pin.position.set(s.x, y + 0.6, s.z);
      scene.add(pin);
      return { pin, top: new THREE.Vector3(s.x, y + 1.25, s.z), y };
    });
    layer.innerHTML = `<div class="d3">${STEPS.map((s) => `<div class="d3-pin"><b>${s.name}</b><span class="mono">${s.sub}</span></div>`).join("")}</div>`;
    const labels = [...layer.querySelectorAll(".d3-pin")];
    const look = new THREE.Vector3();
    const target = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    const v = new THREE.Vector3();
    const top = new THREE.Vector3(0, 15, 0.01);
    let W = 1;
    let H = 1;
    const count = tube.index.count;
    return {
      frame({ p, dt }) {
        const lift = smooth(0.06, 0.34, p);
        const walk = clamp((p - 0.26) / 0.72);
        u.uLift.value = lift;
        u.uFlat.value = 1 - smooth(0.1, 0.4, p);
        line.scale.y = 1;
        const e = walk;
        const pt = path.getPointAt(clamp(e, 0.001, 0.999));
        const ahead = path.getPointAt(clamp(e + 0.1, 0, 1));
        tube.setDrawRange(0, Math.floor((count / 6) * e) * 6);
        line.visible = e > 0.002;
        line.position.y = (lift - 1) * pt.y;
        pen.visible = lift > 0.6;
        pen.position.set(pt.x, pt.y * lift + 0.1, pt.z);
        const dir = ahead.clone().sub(pt).setY(0).normalize();
        const follow = new THREE.Vector3(pt.x, pt.y, pt.z).addScaledVector(dir, -6.6).add(new THREE.Vector3(1.4, 4.4, 0));
        camPos.copy(top).lerp(follow, smooth(0.08, 0.42, p));
        target.set(0, 0, 0).lerp(ahead, smooth(0.08, 0.42, p));
        const k = 1 - Math.exp(-dt * 5);
        cam.position.lerp(camPos, k);
        look.lerp(target, k);
        cam.lookAt(look);
        u.uCam.value.copy(cam.position);
        cam.updateMatrixWorld();
        STEPS.forEach((s, i) => {
          const { pin, top: anchor, y } = pins[i];
          const reached = lift > 0.7 && e >= s.at - 0.07;
          pin.visible = reached;
          pin.position.y = y * lift + 0.6;
          v.copy(anchor).setY(y * lift + 1.25).project(cam);
          const onScreen = reached && v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98;
          labels[i].style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
          labels[i].classList.toggle("on", onScreen);
        });
        renderer.render(scene, cam);
      },
      resize(w, h) {
        W = w;
        H = h;
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        geo.dispose();
        mat.dispose();
        tube.dispose();
        tubeMat.dispose();
      },
    };
  },
});

// ---------- D4 : quatrième dimension ----------
function rotate4(v, a, i, j) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = v[i];
  const y = v[j];
  v[i] = x * c - y * s;
  v[j] = x * s + y * c;
}

add({
  id: "d4",
  group: "3D et 4D",
  name: "Quatrième dimension",
  where: "Acte IA du hero, section Compétences ou page Cerebro. L'« espace latent » du site est réellement un espace à plusieurs dimensions : ceci en montre une ombre.",
  how: "Vraie géométrie en 4D, pas un trucage : un hypercube, ou une fibration de Hopf (des cercles enlacés sur une sphère à quatre dimensions). Chaque image tourne l'objet dans un plan qui fait intervenir l'axe W, puis le projette en 3D. Le défilement devient littéralement la quatrième dimension.",
  cost: "Moins de 2 Ko, tout est calculé. Sa ligne fine parle la même langue que les isolignes.",
  hint: "Cliquez pour passer de l'hypercube à la fibration. La molette pilote la rotation dans W.",
  gl: true,
  loop: 16,
  pingpong: true,
  mount({ layer }) {
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1.7, 0.1, 100);
    cam.position.set(0, 0, 11);
    const iso = isolinesBackdrop([0.74, 0.39, 1], 0.45);
    scene.add(iso.mesh);

    // Hypercube : 16 sommets, 32 arêtes en tubes instanciés
    const verts = [];
    for (let i = 0; i < 16; i += 1) verts.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
    const edges = [];
    for (let i = 0; i < 16; i += 1) for (let b = 0; b < 4; b += 1) if (i < (i ^ (1 << b))) edges.push([i, i ^ (1 << b)]);
    const tube = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const rods = new THREE.InstancedMesh(tube, tubeMat, edges.length);
    rods.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(edges.length * 3), 3);
    rods.frustumCulled = false;
    const ball = new THREE.SphereGeometry(1, 14, 10);
    const balls = new THREE.InstancedMesh(ball, tubeMat, 16);
    balls.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3);
    balls.frustumCulled = false;
    const cube = new THREE.Group();
    cube.add(rods, balls);
    scene.add(cube);

    // Fibration de Hopf : chaque point de la sphère S² est un cercle de S³
    const RINGS = [{ lat: 0.34, n: 16 }, { lat: 0.62, n: 26 }, { lat: 0.86, n: 30 }, { lat: 1.12, n: 30 }, { lat: 1.36, n: 22 }];
    const fibers = [];
    RINGS.forEach((r, k) => {
      for (let i = 0; i < r.n; i += 1) fibers.push({ eta: r.lat, phi: (i / r.n) * Math.PI * 2 + k * 0.3, k });
    });
    const SEG = 120;
    const posArr = new Float32Array(fibers.length * SEG * 6);
    const colArr = new Float32Array(fibers.length * SEG * 6);
    const palette = ["#d9ff4a", "#63e6be", "#6fb7ff", "#bc63ff", "#ff5fa8"].map(hexToVec);
    fibers.forEach((f, a) => {
      const c = palette[f.k];
      for (let i = 0; i < SEG * 2; i += 1) colArr.set([c.x, c.y, c.z], (a * SEG * 2 + i) * 3);
    });
    const hopfGeo = new THREE.BufferGeometry();
    hopfGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage));
    hopfGeo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
    const hopfMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const hopf = new THREE.LineSegments(hopfGeo, hopfMat);
    hopf.frustumCulled = false;
    scene.add(hopf);

    layer.innerHTML = `<div class="tag" id="d4-tag"></div>`;
    const tag = layer.querySelector("#d4-tag");
    let mode = 0;
    const setMode = (m) => {
      mode = m;
      cube.visible = m === 0;
      hopf.visible = m === 1;
      tag.textContent = m === 0 ? "Hypercube : 16 sommets, 32 arêtes, 8 cubes" : "Fibration de Hopf : 124 cercles enlacés sur S³";
    };
    setMode(0);
    const m4 = new THREE.Matrix4();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const dir = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const c1 = hexToVec("#d9ff4a");
    const c2 = hexToVec("#ff5fa8");
    const col = new THREE.Color();
    const pr = verts.map(() => [0, 0, 0, 0]);

    return {
      frame({ p, t, pointer: ptr }) {
        iso.uniforms.uTime.value = t;
        const w = p * Math.PI * 2 + t * 0.14;
        const yaw = (ptr.u - 0.5) * 0.9 + t * 0.09;
        const pitch = (0.5 - ptr.v) * 0.6 + 0.35;
        if (mode === 0) {
          verts.forEach((v0, i) => {
            const v = v0.slice();
            rotate4(v, w, 0, 3);
            rotate4(v, w * 0.62, 1, 3);
            rotate4(v, w * 0.3, 2, 3);
            const k = 1.9 / (3.1 - v[3]);
            pr[i] = [v[0] * k, v[1] * k, v[2] * k, v[3]];
          });
          edges.forEach(([i, j], e) => {
            a.set(...pr[i].slice(0, 3)).multiplyScalar(2.1);
            b.set(...pr[j].slice(0, 3)).multiplyScalar(2.1);
            mid.copy(a).add(b).multiplyScalar(0.5);
            dir.copy(b).sub(a);
            const len = dir.length();
            q.setFromUnitVectors(up, dir.normalize());
            const depth = (pr[i][3] + pr[j][3]) * 0.25 + 0.5;
            const r = 0.008 + depth * 0.028;
            sc.set(r, len, r);
            m4.compose(mid, q, sc);
            rods.setMatrixAt(e, m4);
            col.setRGB(lerp(c2.x, c1.x, depth), lerp(c2.y, c1.y, depth), lerp(c2.z, c1.z, depth));
            rods.setColorAt(e, col);
          });
          pr.forEach((v, i) => {
            const depth = v[3] * 0.5 + 0.5;
            const r = 0.03 + depth * 0.06;
            sc.set(r, r, r);
            mid.set(v[0], v[1], v[2]).multiplyScalar(2.1);
            q.identity();
            m4.compose(mid, q, sc);
            balls.setMatrixAt(i, m4);
            col.setRGB(lerp(c2.x, c1.x, depth), lerp(c2.y, c1.y, depth), lerp(c2.z, c1.z, depth));
            balls.setColorAt(i, col);
          });
          rods.instanceMatrix.needsUpdate = true;
          rods.instanceColor.needsUpdate = true;
          balls.instanceMatrix.needsUpdate = true;
          balls.instanceColor.needsUpdate = true;
          cube.rotation.set(pitch, yaw, 0);
        } else {
          let n = 0;
          const v = [0, 0, 0, 0];
          const point = (f, psi, out) => {
            const se = Math.sin(f.eta);
            const ce = Math.cos(f.eta);
            v[0] = se * Math.cos(psi + f.phi / 2);
            v[1] = se * Math.sin(psi + f.phi / 2);
            v[2] = ce * Math.cos(psi - f.phi / 2);
            v[3] = ce * Math.sin(psi - f.phi / 2);
            rotate4(v, w * 0.5, 0, 3);
            rotate4(v, w * 0.33, 1, 2);
            const k = 1.5 / Math.max(0.12, 1 - v[3]);
            out[0] = v[0] * k;
            out[1] = v[1] * k;
            out[2] = v[2] * k;
          };
          const pa = [0, 0, 0];
          const pb = [0, 0, 0];
          fibers.forEach((f) => {
            for (let i = 0; i < SEG; i += 1) {
              point(f, (i / SEG) * Math.PI * 2, pa);
              point(f, ((i + 1) / SEG) * Math.PI * 2, pb);
              const far = Math.hypot(pa[0], pa[1], pa[2]) > 9 || Math.hypot(pb[0], pb[1], pb[2]) > 9;
              posArr[n] = pa[0];
              posArr[n + 1] = pa[1];
              posArr[n + 2] = pa[2];
              posArr[n + 3] = far ? pa[0] : pb[0];
              posArr[n + 4] = far ? pa[1] : pb[1];
              posArr[n + 5] = far ? pa[2] : pb[2];
              n += 6;
            }
          });
          hopfGeo.attributes.position.needsUpdate = true;
          hopf.rotation.set(pitch, yaw, 0);
        }
        renderer.render(scene, cam);
      },
      click() {
        setMode(mode ? 0 : 1);
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        iso.uniforms.uAsp.value = w / h;
      },
      dispose() {
        tube.dispose();
        ball.dispose();
        tubeMat.dispose();
        rods.dispose();
        balls.dispose();
        hopfGeo.dispose();
        hopfMat.dispose();
      },
    };
  },
});

// ---------- D5 : ruban de texte ----------
add({
  id: "d5",
  group: "3D et 4D",
  name: "Ruban de compétences",
  where: "Remplace le bandeau défilant sous le hero et ouvre la section Compétences. Le bandeau plat devient deux rubans qui tournent autour de la manette, devant et derrière elle.",
  how: "Le texte est peint sur un ruban 3D qui ondule et accélère avec la vitesse de défilement, dans la même scène que l'objet : la profondeur est réelle. À l'arrêt il respire, en défilant il se tend et s'incline.",
  cost: "Une texture de texte, moins de 2 Ko de code.",
  hint: "Défilez vite : les rubans accélèrent et se tendent.",
  gl: true,
  loop: 10,
  pingpong: true,
  mount() {
    filmic(true);
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1.7, 0.1, 100);
    cam.position.set(0, 1.2, 19);
    cam.lookAt(0, 0, 0);
    const env = environment(scene);
    const iso = isolinesBackdrop([0.74, 0.39, 1], 0.5);
    scene.add(iso.mesh);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(5, 7, 9);
    const rim = new THREE.DirectionalLight(0xb98cff, 4);
    rim.position.set(-7, 5, -5);
    scene.add(key, rim);
    const pad = buildController();
    pad.root.scale.setScalar(0.92);
    pad.root.rotation.set(-0.36, -0.3, 0.08);
    scene.add(pad.root);

    const SKILLS = ["REACT", "NEXT.JS", "TYPESCRIPT", "VUE", "RAG", "LANGCHAIN", "QDRANT", "N8N", "PYTHON", "UNITY", "UNREAL", "C++", "C#"];
    const ribbon = (text, bg, ink, radius, tilt, speed) => {
      const t = paint(4096, 256, (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.font = '800 168px "Bricolage Grotesque"';
        g.fillStyle = ink;
        g.textBaseline = "middle";
        let x = 30;
        while (x < w) {
          text.forEach((word) => {
            g.fillText(word, x, h * 0.54);
            x += g.measureText(word).width + 40;
            g.beginPath();
            g.arc(x, h * 0.52, 16, 0, Math.PI * 2);
            g.fill();
            x += 64;
          });
        }
      });
      t.tex.wrapS = THREE.RepeatWrapping;
      const u = { uMap: { value: t.tex }, uT: { value: 0 }, uAmp: { value: 0.3 }, uOff: { value: 0 } };
      const SEG = 260;
      const geo = new THREE.PlaneGeometry(1, 1, SEG, 1);
      const mat = new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          uniform float uT, uAmp;
          varying vec2 vUv;
          varying float vZ;
          void main() {
            vUv = uv;
            float a = uv.x * 6.28318;
            float wave = sin(a * 3.0 + uT * 1.2) * uAmp + sin(a * 2.0 - uT * 0.7) * uAmp * 0.6;
            float width = ${(1.5).toFixed(2)};
            float r = ${radius.toFixed(2)};
            vec3 p = vec3(cos(a) * r, (uv.y - 0.5) * width + wave, sin(a) * r);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vZ = sin(a);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform float uOff;
          varying vec2 vUv;
          varying float vZ;
          void main() {
            vec2 uv = vec2((gl_FrontFacing ? vUv.x : 1.0 - vUv.x) * 2.0 + uOff, vUv.y);
            vec3 c = texture2D(uMap, uv).rgb;
            c *= mix(0.42, 1.0, smoothstep(-1.0, 1.0, vZ));
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(tilt[0], 0, tilt[1]);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, u, speed, t, geo, mat, base: tilt };
    };
    const ribbons = [
      ribbon(SKILLS, "#d9ff4a", "#0a0a0f", 6.4, [0.24, -0.2], 0.018),
      ribbon([...SKILLS].reverse(), "#bc63ff", "#0a0a0f", 7.1, [-0.2, 0.24], -0.013),
    ];
    let offset = 0;
    return {
      frame({ p, t, dt, vel, pointer: ptr }) {
        iso.uniforms.uTime.value = t;
        const speed = 1 + Math.abs(vel) * 5 + p * 2;
        offset += dt * speed;
        ribbons.forEach((r) => {
          r.u.uT.value = t;
          r.u.uAmp.value = lerp(0.42, 0.1, clamp(Math.abs(vel) * 0.7 + p * 0.5));
          r.u.uOff.value = offset * r.speed;
          r.mesh.rotation.x = r.base[0] * (1 + p * 0.9);
          r.mesh.rotation.z = r.base[1] * (1 - p * 0.5);
        });
        pad.root.rotation.y = -0.3 + (ptr.u - 0.5) * 0.7 + p * 0.7;
        pad.root.rotation.x = -0.36 + (0.5 - ptr.v) * 0.3;
        pad.update(dt, t, { explode: 0 });
        renderer.render(scene, cam);
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        iso.uniforms.uAsp.value = w / h;
        cam.position.z = Math.max(19, 34 / cam.aspect);
      },
      dispose() {
        pad.dispose();
        ribbons.forEach((r) => {
          r.t.tex.dispose();
          r.geo.dispose();
          r.mat.dispose();
        });
        env.dispose();
        filmic(false);
      },
    };
  },
});
