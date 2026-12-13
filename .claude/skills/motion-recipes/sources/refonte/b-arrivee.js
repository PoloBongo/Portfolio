// L'arrivée sur le site : la carte se soulève, Arthur sort du terrain, le défilement fait suivre le sentier jusqu'aux projets.
// Le buste : photos agrandies projetées sur un volume sculpté, coupe modelée et peinte mèche par mèche.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { add, THREE, isolinesBackdrop, clamp, lerp, smooth, getRenderer } from "./core.js";


let modelPromise = null;
const loadModel = () => {
  if (!modelPromise) {
    // L'hébergement des artefacts ne sert pas les .glb : les modèles voyagent en base 64
    const parse = (b64) => new GLTFLoader().parseAsync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, "");
    const collect = (gltf, list, opts) => {
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const tex = o.material.map;
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = 16;
        tex.needsUpdate = true;
        if (!opts.first) o.geometry.computeVertexNormals();
        const body = !!opts.body && o.name.includes("body");
        list.push({ geometry: o.geometry, map: tex, body, first: !body, rimK: opts.first ? 0.6 : 0.12 });
      });
    };
    modelPromise = Promise.all([import("./model-data.js"), import("./model-rest.js"), import("./model-first.js")]).then((mods) => Promise.all(mods.map((m) => parse(m.default)))).then(([a, b, c]) => {
      const latest = [];
      const firstV = [];
      collect(a, latest, {});
      collect(b, latest, { body: true });
      collect(c, firstV, { first: true });
      return { latest, first: firstV };
    });
  }
  return modelPromise;
};

// Deux versions dans la même scène : la toute première peinture et la dernière. La tête tourne, le sweat reste en place
function makeBust(model, group, pick) {
  const shared = { uLook: { value: new THREE.Vector2() }, uGround: { value: -0.5 }, uRoll: { value: 0 } };
  const mats = [];
  const build = (list) => {
    const g = new THREE.Group();
    list.forEach((part) => {
      const mat = bustMaterial(part, shared);
      const mesh = new THREE.Mesh(part.geometry, mat);
      mesh.frustumCulled = false;
      g.add(mesh);
      mats.push(mat);
    });
    group.add(g);
    return g;
  };
  const a = build(model.first);
  const b = build(model.latest);
  const show = (which) => {
    a.visible = which === "first";
    b.visible = !a.visible;
  };
  show(pick);
  return { show, material: { uniforms: shared, dispose: () => mats.forEach((m) => m.dispose()) } };
}

const bustVert = /* glsl */ `
  uniform vec2 uLook;
  uniform float uRoll;
  uniform float uBody;
  varying vec3 vO;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying float vY;
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
  mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
  void main() {
    vUv = uv;
    vY = position.y;
    // La tête tourne seule, le cou fait la transition avec le buste
    float w = (1.0 - uBody) * smoothstep(-0.075, 0.0, position.y);
    vO = vec3(position.x, normal.y, position.z) * 0.0 + position;
    mat3 R = rotY(uLook.x * w) * rotX(uLook.y * w) * rotZ(uRoll * w);
    vec3 pivot = vec3(0., -0.02, 0.);
    vec3 p = R * (position - pivot) + pivot;
    vec3 n = R * normal;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    vN = normalize(normalMatrix * n);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;

const bustFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uGround, uBody, uFirst, uRimK;
  varying vec3 vO;
  uniform vec3 uRimA, uRimB;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying float vY;
  const vec3 LUMA = vec3(0.3, 0.59, 0.11);
  const vec3 NIGHT = vec3(0.039, 0.039, 0.059);
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(vV);
    if (dot(N, V) < 0.0) N = -N;
    vec3 tex = texture2D(uMap, vUv).rgb;
    float ndl = clamp(dot(N, normalize(vec3(-0.4, 0.55, 0.72))) * 0.5 + 0.5, 0.0, 1.0);
    float facing = clamp(dot(N, V), 0.0, 1.0);
    vec3 col = tex * (0.7 + ndl * ndl * 0.42) * mix(0.84, 1.02, smoothstep(0.1, 0.92, facing));
    // Sweat : matière mate, l'intérieur de la capuche reste dans l'ombre
    if (uBody > 0.5) {
      vec2 r = normalize(vO.xz - vec2(0.0, -0.013));
      col = tex * (0.82 + ndl * ndl * 0.34);
      float depth = smoothstep(0.03, 0.0, length(vO.xz - vec2(0.0, -0.01)) - 0.078) * smoothstep(-0.06, 0.0, vO.y + 0.03);
      col *= 1.0 - 0.7 * depth;
    }
    col = mix(vec3(dot(col, LUMA)), col, 1.08);
    vec3 H = normalize(normalize(vec3(-0.4, 0.55, 0.72)) + V);
    col += vec3(1.0, 0.96, 0.9) * pow(clamp(dot(N, H), 0.0, 1.0), 40.0) * 0.05;
    // Contours lumineux : le sweat noir doit se détacher de la nuit
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    col += mix(uRimA, uRimB, smoothstep(-0.2, 0.2, N.x)) * rim * mix(0.12, 0.16, uBody);
    // Le bas du buste redevient terrain : il ne « repose » pas sur la carte, il en sort
    float g = smoothstep(uGround, uGround + 0.2, vY);
    float t = vY * 160.0;
    float iso = 1.0 - smoothstep(0.0, fwidth(t) * 1.3, abs(fract(t) - 0.5));
    col = mix(NIGHT + vec3(0.74, 0.39, 1.0) * iso * 0.42, col, g);
    if (uFirst > 0.5) {
      vec3 c = tex * (0.78 + ndl * 0.5);
      c = mix(vec3(dot(c, LUMA)), c, 1.12);
      float rimF = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);
      c += mix(uRimA, uRimB, smoothstep(-0.2, 0.2, N.x)) * rimF * uRimK;
      col = mix(NIGHT + vec3(0.74, 0.39, 1.0) * iso * 0.42, c, g);
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

function bustMaterial({ map, body, first, rimK }, shared) {
  return new THREE.ShaderMaterial({
    vertexShader: bustVert,
    fragmentShader: bustFrag,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uLook: shared.uLook,
      uRoll: shared.uRoll,
      uGround: shared.uGround,
      uBody: { value: body ? 1 : 0 },
      uFirst: { value: first ? 1 : 0 },
      uRimK: { value: rimK },
      uRimA: { value: new THREE.Vector3(0.74, 0.39, 1.0) },
      uRimB: { value: new THREE.Vector3(0.85, 1.0, 0.29) },
    },
  });
}

// ---------- Terrain, repris de D3 ----------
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
const BUST = { x: 0, z: -2.4 };
const relief = (x, y) => {
  let v = 0;
  let a = 0.5;
  let f = 0.14;
  for (let i = 0; i < 5; i += 1) {
    v += a * vnoise(x * f + 11.3, y * f + 4.7);
    f *= 2.03;
    a *= 0.5;
  }
  const h = Math.pow(clamp(v * 1.25 - 0.08), 1.6) * 4.6;
  const d2 = (x - BUST.x) ** 2 + (y - BUST.z) ** 2;
  const front = smooth(BUST.z - 1, BUST.z + 3, y) * Math.exp(-(x * x) / 26);
  const g = Math.max(Math.exp(-d2 / 13), front);
  return h * (1 - g) + 0.75 * g;
};

const STEPS = [
  { at: 0.1, name: "Lycée Paul-Louis Courier", sub: "Le point de départ", x: -7.8, z: 6.2 },
  { at: 0.5, name: "Bachelor", sub: "Développement informatique, option jeu vidéo · G.Tech, La Défense", x: -7.2, z: -4.6 },
  { at: 0.88, name: "Master", sub: "En cours · M2, pas encore obtenu", x: 2.2, z: -9.4 },
];

add({
  id: "i1",
  group: "L'arrivée",
  name: "La carte se soulève, Arthur en sort",
  where: "Accueil, à la place du hero actuel. Le nom s'installe seul à l'arrivée, puis tout suit le défilement, dans les deux sens, jusqu'aux projets.",
  how: "Le fond du site est la carte vue de dessus. Au défilement, elle se lève, le buste sort du sol et suit la souris du regard. Le sentier relie le lycée, le Bachelor et le Master, puis tout s'aplatit.",
  cost: "Tête, oreilles et sweat séparés, environ 280 000 triangles, texture de tête 4K. Terrain de 90 000 sommets. Texte en HTML, chargé après le premier affichage.",
  hint: "Défilez à la molette. Cliquez pour passer de la première version peinture à la dernière. La souris dirige le regard quand il est de face.",
  gl: true,
  noAuto: true,
  mount({ layer }) {
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(34, 1.7, 0.1, 120);
    const SEG = 300;
    const SIZE = 26;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const heights = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i += 1) heights[i] = relief(pos.getX(i), pos.getZ(i));
    geo.setAttribute("aH", new THREE.BufferAttribute(heights, 1));
    const u = {
      uLift: { value: 0 },
      uColor: { value: new THREE.Vector3(0.74, 0.39, 1) },
      uCam: { value: new THREE.Vector3() },
      uFlat: { value: 1 },
      uRing: { value: 0 },
      uRingA: { value: 0 },
      uCenter: { value: new THREE.Vector2(BUST.x, BUST.z) },
    };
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
        uniform vec2 uCenter;
        uniform float uLift, uFlat, uRing, uRingA;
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
          float r = length(vP.xz - uCenter);
          float ring = exp(-pow((r - uRing) / 0.32, 2.0)) * uRingA;
          col += vec3(0.85, 1.0, 0.29) * ring * (0.35 + minor + major);
          float d = length(vP - uCam);
          float fog = smoothstep(28.0, 12.0, d);
          col = mix(vec3(0.039, 0.039, 0.059), col, mix(fog, 1.0, uFlat));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    scene.add(new THREE.Mesh(geo, mat));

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
      return { pin, y };
    });

    const SCALE = 6.2;
    const group = new THREE.Group();
    group.scale.setScalar(SCALE);
    scene.add(group);
    let bust = null;
    let clock = 0;
    let showFirst = false;
    let alive = true;
    loadModel().then((model) => {
      if (!alive) return;
      bust = makeBust(model, group, showFirst ? "first" : "latest");
    });

    layer.innerHTML = `<div class="arr">
      <div class="arr-name"><span class="mono">Portfolio</span><strong>Arthur BRU</strong><em class="mono">Défilez pour soulever la carte</em></div>
      <div class="arr-hello"><strong>Salut, moi c'est Arthur.</strong><span>Je construis des sites, des IA et des jeux.</span><em class="mono">Continuez : le parcours commence ici</em></div>
      <div class="arr-next"><span class="mono">Le terrain est prêt</span><strong>Mes projets</strong></div>
      ${STEPS.map((s) => `<div class="d3-pin"><b>${s.name}</b><span class="mono">${s.sub}</span></div>`).join("")}
    </div>`;
    const labels = [...layer.querySelectorAll(".d3-pin")];
    const nameEl = layer.querySelector(".arr-name");
    const helloEl = layer.querySelector(".arr-hello");
    const nextEl = layer.querySelector(".arr-next");

    const look = new THREE.Vector3(0, 0, 0);
    const target = new THREE.Vector3();
    const camPos = new THREE.Vector3(0, 15, 0.01);
    const v = new THREE.Vector3();
    const top = new THREE.Vector3(0, 15, 0.01);
    const hero = new THREE.Vector3();
    const heroAt = new THREE.Vector3();
    const follow = new THREE.Vector3();
    const followAt = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const count = tube.index.count;
    let W = 1;
    let H = 1;
    let lookX = 0;
    let lookY = 0;
    const lookAtFace = { x: 0, y: 0 };

    return {
      frame({ p, t, dt, pointer }) {
        // 0 → 0,42 : la carte se lève, Arthur sort du sol · 0,42 → 0,9 : le sentier · 0,9 → 1 : retour à plat, vers les projets
        // À l'arrivée seulement : le nom se pose et la carte frémit, le reste attend le défilement
        clock += dt;
        const entry = smooth(0.2, 1.4, clock);
        const lift = Math.max(smooth(0.03, 0.22, p), 0.05 * entry) * (1 - smooth(0.9, 0.985, p));
        const flat = (1 - smooth(0.08, 0.26, p)) + smooth(0.9, 0.97, p);
        const rise = smooth(0.14, 0.32, p) * (1 - smooth(0.89, 0.96, p));
        const walk = clamp((p - 0.44) / 0.42);
        u.uLift.value = lift;
        u.uFlat.value = clamp(flat);
        u.uRing.value = lerp(0.6, 11, smooth(0.14, 0.42, p));
        u.uRingA.value = smooth(0.14, 0.2, p) * (1 - smooth(0.3, 0.42, p));

        const pt = path.getPointAt(clamp(walk, 0.001, 0.999));
        const ahead = path.getPointAt(clamp(walk + 0.1, 0, 1));
        tube.setDrawRange(0, Math.floor((count / 6) * walk) * 6);
        line.visible = walk > 0.002;
        line.position.y = (lift - 1) * pt.y;
        pen.visible = walk > 0.002 && lift > 0.5;
        pen.position.set(pt.x, pt.y * lift + 0.1, pt.z);

        const base = 0.75 * lift;
        const faceY = base + 0.06 + 2.15;
        group.position.set(BUST.x, base + 1.2 - (1 - rise) * 7, BUST.z);
        group.visible = rise > 0.001;

        const portrait = W / H < 1;
        const far = portrait ? 12 : 6.8;
        hero.set(0.5, faceY + 0.5, BUST.z + far);
        heroAt.set(portrait ? 0 : -1.5, faceY - (portrait ? 0.9 : 0.72), BUST.z);
        dir.copy(ahead).sub(pt).setY(0).normalize();
        follow.set(pt.x, pt.y, pt.z).addScaledVector(dir, -6.2);
        follow.y += 3.5;
        followAt.copy(ahead).lerp(v.set(BUST.x, faceY, BUST.z), 0.42);

        const toHero = smooth(0.1, 0.34, p);
        const toWalk = smooth(0.42, 0.52, p);
        const toTop = smooth(0.9, 0.975, p);
        camPos.copy(top).lerp(hero, toHero).lerp(follow, toWalk).lerp(top, toTop);
        target.set(0, 0, 0).lerp(heroAt, toHero).lerp(followAt, toWalk).lerp(v.set(0, 0, 0), toTop);
        const k = 1 - Math.exp(-dt * 6);
        cam.position.lerp(camPos, k);
        look.lerp(target, k);
        cam.lookAt(look);
        u.uCam.value.copy(cam.position);
        cam.updateMatrixWorld();

        if (bust) {
          // Pendant le sentier, Arthur suit des yeux le point qui avance
          const facing = smooth(0.28, 0.36, p) * (1 - smooth(0.42, 0.5, p));
          const a = Math.atan2(pt.x - BUST.x, pt.z - BUST.z);
          const wantX = lerp(clamp(a, -0.8, 0.8) * smooth(0.42, 0.56, p), (pointer.u - 0.5) * 0.95, facing);
          const wantY = facing * (0.5 - pointer.v) * 0.42 - 0.05;
          const kk = 1 - Math.exp(-dt * 4.5);
          lookX += (wantX - lookX) * kk;
          lookY += (wantY - lookY) * kk;
          lookAtFace.x = lookX + Math.sin(t * 0.7) * 0.025;
          lookAtFace.y = lookY + Math.sin(t * 1.1) * 0.012;
          const m = bust.material.uniforms;
          m.uLook.value.set(lookAtFace.x, lookAtFace.y);
          m.uGround.value = -0.3;
        }

        const nameIn = entry * (1 - smooth(0.05, 0.13, p));
        nameEl.style.opacity = nameIn;
        nameEl.style.transform = `translate(-50%, ${(-50 - (1 - nameIn) * 20).toFixed(1)}%)`;
        const hi = smooth(0.3, 0.34, p) * (1 - smooth(0.43, 0.47, p));
        helloEl.style.opacity = hi;
        helloEl.style.transform = `translateY(${((1 - hi) * 18).toFixed(1)}px)`;
        const nx = smooth(0.95, 0.99, p);
        nextEl.style.opacity = nx;
        nextEl.style.transform = `translate(-50%, ${(-50 + (1 - nx) * 24).toFixed(1)}%)`;

        STEPS.forEach((s, i) => {
          const { pin, y } = pins[i];
          const reached = lift > 0.7 && walk > 0.001 && walk >= s.at - 0.07 && p < 0.9;
          pin.visible = reached;
          pin.position.y = y * lift + 0.6;
          v.set(s.x, y * lift + 1.25, s.z).project(cam);
          const onScreen = reached && v.z < 1 && Math.abs(v.x) < 0.96 && Math.abs(v.y) < 0.96;
          labels[i].style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
          labels[i].classList.toggle("on", onScreen);
        });
        renderer.render(scene, cam);
      },
      click() {
        if (!bust) return;
        showFirst = !showFirst;
        bust.show(showFirst ? "first" : "latest");
      },
      resize(w, h) {
        W = w;
        H = h;
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        alive = false;
        geo.dispose();
        mat.dispose();
        tube.dispose();
        tubeMat.dispose();
        if (bust) bust.material.dispose();
      },
    };
  },
});

// ---------- Le portrait de près ----------
const portrait = (id, pick, name, how, cost) => add({
  id,
  group: "L'avatar",
  name,
  where: "Le buste de l'arrivée, puis le petit portrait de la section présentation.",
  how,
  cost,
  hint: "Le défilement le fait tourner. Déplacez la souris : il vous suit du regard.",
  gl: true,
  loop: 14,
  pingpong: true,
  mount() {
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1.7, 0.1, 100);
    const iso = isolinesBackdrop([0.74, 0.39, 1], 0.5);
    scene.add(iso.mesh);
    const group = new THREE.Group();
    group.scale.setScalar(4.6);
    group.position.y = -0.5;
    scene.add(group);
    let bust = null;
    let alive = true;
    let lookX = 0;
    let lookY = 0;
    loadModel().then((model) => {
      if (!alive) return;
      bust = makeBust(model, group, pick);
    });
    let tall = false;
    return {
      frame({ p, t, dt, pointer }) {
        iso.uniforms.uTime.value = t;
        cam.position.set(0, 0.32, tall ? 7.4 : 4.4);
        cam.lookAt(0, 0.22, 0);
        group.rotation.y = lerp(-0.62, 0.62, p);
        if (bust) {
          const k = 1 - Math.exp(-dt * 5);
          lookX += ((pointer.u - 0.5) * 0.7 - lookX) * k;
          lookY += ((0.5 - pointer.v) * 0.3 - lookY) * k;
          bust.material.uniforms.uLook.value.set(lookX, lookY);
        }
        renderer.render(scene, cam);
      },
      resize(w, h) {
        cam.aspect = w / h;
        tall = w / h < 1;
        cam.updateProjectionMatrix();
        iso.uniforms.uAsp.value = w / h;
      },
      dispose() {
        alive = false;
        if (bust) bust.material.dispose();
      },
    };
  },
});

portrait("a0", "first", "Peinture, première version", "La toute première version, à l'identique : photos projetées sur la sculpture d'origine, avec les cheveux bouclés de ces photos.", "63 000 triangles, 1,7 Mo.");
portrait("a3", "latest", "Peinture, dernière version", "Coupe courte sur les côtés, nez et oreilles remodelés, sweat séparé. Le bas du visage vient directement de la première version : même relief, mêmes couleurs, même rendu.", "Environ 280 000 triangles et trois textures. À alléger et compresser à l'intégration.");

export { loadModel, makeBust };
