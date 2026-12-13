// Refonte « La carte », étape 0 : l'arrivée de l'accueil.
// La carte se soulève, Arthur en sort et reste toujours de face. Le défilement pousse la carte sous lui : le fil qu'il
// trace relie les étapes de son « À propos » (plus de section texte + photo à part), puis se divise vers les trois régions.
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { add, BENCHES, THREE, clamp, lerp, smooth, getRenderer } from "./core.js";
import { loadModel, makeBust } from "./b-arrivee.js";
import { assemble, buildAttention, buildWebPage } from "./objects.js";
import { buildController } from "./controller.js";

// ---------- Contenu : celui de la section « À propos » du site ----------
const STEPS = [
  { key: "Lycée", x: -9, z: 9, kick: "Étape 1 · le départ", title: "Lycée Paul-Louis Courier", text: "Là où tout commence." },
  { key: "Bachelor", x: -11.5, z: 1.5, kick: "Étape 2 · diplômé", title: "Bachelor", text: "Développement informatique, option jeu vidéo, chez Quest Education (G.Tech)." },
  { key: "Équipe", x: -5.5, z: -2.5, kick: "Étape 3 · en équipe", title: "Avec les autres filières", text: "Des projets menés avec les filières artistiques et marketing : c'est là que j'ai appris à travailler à plusieurs." },
  {
    key: "Master",
    x: 1,
    z: 1.5,
    kick: "Étape 4 · M2 en cours",
    title: "Master",
    text: "Trois titres Bac+5 à venir :",
    list: ["Titre RNCP niveau 7 · Application Intelligente et Big Data", "Mastère européen · Management de Projet Informatique", "MSc · Développeur de Jeu Vidéo et Rendu 3D Temps Réel"],
  },
  { key: "Basket", x: 6, z: -3, kick: "Hors des cours", title: "Le basket", text: "Ma passion en dehors des études." },
];
const FORK = { x: 3, z: -9 };
const REGIONS = [
  { name: "Web", x: -6.5, z: -13.5, hex: "#d9ff4a", rgb: [0.851, 1, 0.29], text: "Interfaces React, Next.js et Vue, rapides et accessibles", link: "Voir les projets web" },
  { name: "IA", x: 3, z: -14.8, hex: "#63e6be", rgb: [0.39, 0.9, 0.745], text: "RAG, agents et automatisations n8n", link: "Voir les projets IA" },
  { name: "Jeu vidéo", x: 12.5, z: -12.8, hex: "#ff5fa8", rgb: [1, 0.373, 0.659], text: "Unity, Unreal Engine et gameplay", link: "Voir les jeux" },
];

// Partition du défilement
const P = { walkA: 0.33, walkB: 0.8 };
const pOfWalk = (w) => P.walkA + w * (P.walkB - P.walkA);

// ---------- Terrain ----------
const table = new Float32Array(65536);
{
  let s = 7654321;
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
const baseRelief = (x, y) => {
  let v = 0;
  let a = 0.5;
  let f = 0.13;
  for (let i = 0; i < 5; i += 1) {
    v += a * vnoise(x * f + 11.3, y * f + 4.7);
    f *= 2.03;
    a *= 0.5;
  }
  return Math.pow(clamp(v * 1.25 - 0.08), 1.6) * 4.8;
};

const ROAD = 0.75;
const PLATEAU = 1.1;
const flatCurve = new THREE.CatmullRomCurve3([...STEPS, FORK].map((s) => new THREE.Vector3(s.x, 0, s.z)), false, "catmullrom", 0.5);
const roadPts = flatCurve.getSpacedPoints(240);

// Le fil passe dans une vallée : la route est aplanie, les régions sont des plateaux
function reliefAt(x, z) {
  let h = baseRelief(x, z);
  let d2 = Infinity;
  for (let i = 0; i < roadPts.length; i += 1) {
    const dx = x - roadPts[i].x;
    const dz = z - roadPts[i].z;
    const d = dx * dx + dz * dz;
    if (d < d2) d2 = d;
  }
  const road = Math.exp(-d2 / 2.2);
  h = h * (1 - road) + ROAD * road;
  // Vallée en pente douce : aucun relief ne passe entre la caméra et Arthur
  h = Math.min(h, ROAD + Math.max(0, Math.sqrt(d2) - 1.2) * 0.42);
  REGIONS.forEach((r) => {
    const g = Math.exp(-((x - r.x) ** 2 + (z - r.z) ** 2) / 5.5);
    h = h * (1 - g) + PLATEAU * g;
  });
  return h;
}

const SIZE = 42;
const SEG = 330;
let HEIGHTS = null;
const heights = (geo) => {
  if (HEIGHTS) return HEIGHTS;
  const pos = geo.attributes.position;
  HEIGHTS = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) HEIGHTS[i] = reliefAt(pos.getX(i), pos.getZ(i));
  return HEIGHTS;
};

// Le fil en 3D, et où tombe chaque étape le long du fil (0 → 1)
const dense = flatCurve.getSpacedPoints(700).map((v) => new THREE.Vector3(v.x, reliefAt(v.x, v.z) + 0.07, v.z));
const PATH = new THREE.CatmullRomCurve3(dense);
const PATH_LEN = PATH.getLength();
STEPS.forEach((s) => {
  let best = 0;
  let bd = Infinity;
  dense.forEach((d, i) => {
    const dd = (d.x - s.x) ** 2 + (d.z - s.z) ** 2;
    if (dd < bd) {
      bd = dd;
      best = i;
    }
  });
  s.at = best / (dense.length - 1);
  s.y = reliefAt(s.x, s.z);
});
REGIONS.forEach((r) => {
  const a = new THREE.Vector3(FORK.x, 0, FORK.z);
  const b = new THREE.Vector3(r.x, 0, r.z);
  const side = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(1.2);
  const mid = a.clone().lerp(b, 0.5).add(side);
  const flat = new THREE.CatmullRomCurve3([a, mid, b]).getSpacedPoints(160);
  r.curve = new THREE.CatmullRomCurve3(flat.map((v) => new THREE.Vector3(v.x, reliefAt(v.x, v.z) + 0.07, v.z)));
});

// Le fil vu depuis Arthur : direction moyenne des prochains mètres, prolongée au-delà de la fin
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const endTan = PATH.getTangentAt(1);
const pathPoint = (w, out) => {
  if (w <= 1) return PATH.getPointAt(clamp(w), out);
  return PATH.getPointAt(1, out).addScaledVector(endTan, (w - 1) * PATH_LEN);
};
const ang = (x, z) => Math.atan2(x, z);
const angLerp = (a, b, t) => {
  const d = ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
};
const AHEAD = ang(0.55, -1); // le fil part vers la droite et vers le fond de l'écran
const headingAt = (w) => {
  pathPoint(w, tmpA);
  let x = 0;
  let z = 0;
  [0.03, 0.07, 0.12].forEach((k) => {
    pathPoint(w + k, tmpB);
    x += tmpB.x - tmpA.x;
    z += tmpB.z - tmpA.z;
  });
  return AHEAD - ang(x, z);
};
const OVER = Math.PI / 2 - ang(REGIONS[2].x - REGIONS[0].x, REGIONS[2].z - REGIONS[0].z); // Web à gauche, Jeu à droite

const terrainVert = /* glsl */ `
  attribute float aH;
  uniform float uLift;
  varying float vH;
  varying vec3 vP;
  varying vec3 vW;
  void main() {
    vH = aH;
    vec3 p = position;
    p.y = aH * uLift;
    vP = p;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const terrainFrag = /* glsl */ `
  uniform vec3 uColor, uCam;
  uniform vec2 uCenter;
  uniform float uLift, uFlat, uRing, uRingA, uRegA;
  uniform vec2 uReg[3];
  uniform vec3 uRegC[3];
  varying float vH;
  varying vec3 vP;
  varying vec3 vW;
  void main() {
    float l = vH * 7.0;
    float fw = fwidth(l);
    float minor = 1.0 - smoothstep(0.0, fw * 1.4, abs(fract(l) - 0.5));
    float major = 1.0 - smoothstep(0.0, fwidth(l * 0.25) * 2.2, abs(fract(l * 0.25) - 0.5));
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    float lit = clamp(dot(n, normalize(vec3(-0.5, 0.7, 0.4))), 0.0, 1.0);
    vec3 ground = mix(vec3(0.039, 0.039, 0.059), vec3(0.11, 0.1, 0.17), lit * uLift);
    vec3 tint = mix(uColor, vec3(0.39, 0.9, 0.75), smoothstep(0.6, 3.4, vH));
    // Les trois régions prennent leur couleur quand le fil se divise
    for (int i = 0; i < 3; i++) {
      float d = length(vP.xz - uReg[i]);
      tint = mix(tint, uRegC[i], exp(-d * d / 9.0) * uRegA);
    }
    vec3 col = ground + tint * (minor * 0.26 + major * 0.62);
    float r = length(vP.xz - uCenter);
    float ring = exp(-pow((r - uRing) / 0.32, 2.0)) * uRingA;
    col += vec3(0.85, 1.0, 0.29) * ring * (0.35 + minor + major);
    float d = length(vW - uCam);
    float fog = smoothstep(36.0, 14.0, d);
    col = mix(vec3(0.039, 0.039, 0.059), col, mix(fog, 1.0, uFlat));
    gl_FragColor = vec4(col, 1.0);
  }`;

// La carte d'identité : la vraie photo du site, peinte sur une carte avec le nom et les métiers
function paintIdCard(tex, canvas) {
  const g = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const draw = (img) => {
    g.fillStyle = "#12121a";
    g.fillRect(0, 0, W, H);
    g.save();
    g.beginPath();
    g.roundRect(26, 26, W - 52, W - 52, 20);
    g.clip();
    if (img) g.drawImage(img, 26, 26, W - 52, W - 52);
    else {
      g.fillStyle = "#1a1a24";
      g.fillRect(26, 26, W - 52, W - 52);
    }
    g.restore();
    g.fillStyle = "#f3f0ea";
    g.font = '800 70px "Bricolage Grotesque"';
    g.fillText("Arthur BRU", 34, W + 58);
    g.fillStyle = "#a3a1b0";
    g.font = '500 23px "JetBrains Mono"';
    g.fillText("WEB · IA · JEU VIDÉO", 36, W + 104);
    g.fillStyle = "#d9ff4a";
    g.fillRect(36, W + 140, 120, 6);
    g.font = '500 21px "JetBrains Mono"';
    g.fillText("PORTFOLIO · 2026", 36, H - 40);
    tex.needsUpdate = true;
  };
  draw(null);
  const img = new Image();
  img.onload = () => draw(img);
  img.src = "img/arthur.webp";
}

const cardVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const cardFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uTilt, uSize;
  uniform float uTime;
  varying vec2 vUv;
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    float d = box(p, uSize * 0.5, 0.12);
    if (d > 0.0) discard;
    vec3 col = texture2D(uMap, vUv).rgb;
    // Reflet qui suit l'inclinaison : la carte a l'air d'une vraie carte plastifiée
    float band = dot(vUv - 0.5, normalize(vec2(1.0, 1.3))) - uTilt.x * 0.9 + uTilt.y * 0.5;
    float sheen = exp(-pow(band / 0.09, 2.0));
    col += mix(vec3(0.74, 0.39, 1.0), vec3(0.39, 0.9, 0.75), vUv.y) * sheen * 0.16;
    col = mix(col, vec3(0.85, 1.0, 0.29), smoothstep(-0.03, -0.012, d) * 0.85);
    gl_FragColor = vec4(col, 1.0);
  }`;

function arrival({ id, name, objects, guide = "avatar", how, cost }) {
  add({
    id,
    group: "Refonte · l'arrivée",
    name,
    where: "Accueil, de l'ouverture jusqu'aux projets. Remplace le hero en trois actes, le bandeau défilant et la section « À propos » (texte et photo).",
    how,
    cost,
    hint: "Défilez à la molette, dans les deux sens. Les nœuds du fil, en bas, mènent à une étape. La souris dirige un peu son regard.",
    gl: true,
    loop: 44,
    mount({ layer, seek }) {
      const renderer = getRenderer();
      const prevTone = renderer.toneMapping;
      const prevExp = renderer.toneMappingExposure;
      const scene = new THREE.Scene();
      const cam = new THREE.PerspectiveCamera(34, 1.7, 0.1, 160);
      const disposables = [];
      const keep = (x) => {
        disposables.push(x);
        return x;
      };

      // La carte : terrain, fil, nœuds, régions. Tout bouge ensemble quand le défilement la pousse
      const map = new THREE.Group();
      scene.add(map);
      const geo = keep(new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG));
      geo.rotateX(-Math.PI / 2);
      geo.setAttribute("aH", new THREE.BufferAttribute(heights(geo), 1));
      const u = {
        uLift: { value: 0 },
        uColor: { value: new THREE.Vector3(0.74, 0.39, 1) },
        uCam: { value: new THREE.Vector3() },
        uFlat: { value: 1 },
        uRing: { value: 0 },
        uRingA: { value: 0 },
        uRegA: { value: 0 },
        uCenter: { value: new THREE.Vector2(STEPS[0].x, STEPS[0].z) },
        uReg: { value: REGIONS.map((r) => new THREE.Vector2(r.x, r.z)) },
        uRegC: { value: REGIONS.map((r) => new THREE.Vector3(...r.rgb)) },
      };
      const terrainMat = keep(new THREE.ShaderMaterial({ uniforms: u, vertexShader: terrainVert, fragmentShader: terrainFrag }));
      map.add(new THREE.Mesh(geo, terrainMat));

      const tube = keep(new THREE.TubeGeometry(PATH, 1100, 0.05, 6, false));
      const thread = new THREE.Mesh(tube, keep(new THREE.MeshBasicMaterial({ color: 0xd9ff4a, toneMapped: false })));
      map.add(thread);
      const tubeCount = tube.index.count;

      const branches = REGIONS.map((r) => {
        const g = keep(new THREE.TubeGeometry(r.curve, 260, 0.05, 6, false));
        const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(r.hex), toneMapped: false })));
        map.add(m);
        const ringMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(r.hex), transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide }));
        const ring = new THREE.Mesh(keep(new THREE.RingGeometry(1.75, 1.9, 72)), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(r.x, PLATEAU + 0.05, r.z);
        map.add(ring);
        return { m, count: g.index.count, ringMat, ring };
      });

      const knotGeo = keep(new THREE.SphereGeometry(0.17, 20, 14));
      const pinGeo = keep(new THREE.CylinderGeometry(0.012, 0.012, 1.25, 6));
      const knots = STEPS.map((s) => {
        const mat = keep(new THREE.MeshBasicMaterial({ color: 0x6b6880, toneMapped: false }));
        const k = new THREE.Mesh(knotGeo, mat);
        k.position.set(s.x, s.y + 0.08, s.z);
        const pin = new THREE.Mesh(pinGeo, keep(new THREE.MeshBasicMaterial({ color: 0xf3f0ea, toneMapped: false, transparent: true, opacity: 0.7 })));
        pin.position.set(s.x, s.y + 0.7, s.z);
        map.add(k, pin);
        return { mat, k, pin, top: new THREE.Vector3(s.x, s.y + 1.35, s.z) };
      });

      // Variante A : les objets du hero actuel deviennent les repères des régions
      const marks = [];
      const timeU = { value: 0 };
      if (objects) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        keep(envTex);
        scene.environment = envTex;
        const key = new THREE.DirectionalLight(0xffffff, 1.1);
        key.position.set(-4, 8, 6);
        const rim = new THREE.DirectionalLight(0xb98cff, 3);
        rim.position.set(5, 3, -6);
        scene.add(key, rim);
        const web = buildWebPage();
        const ai = buildAttention(timeU);
        const pad = buildController();
        pad.update(0, 0, { explode: 0 });
        [
          { o: web, width: 7.4, parts: web.parts },
          { o: ai, width: 7.4, parts: ai.parts },
          { o: pad, width: 8.3, parts: null },
        ].forEach((m, i) => {
          const holder = new THREE.Group();
          // Légèrement penchés vers le haut : on voit mieux l'objet depuis la vue des régions
          holder.rotation.order = "YXZ";
          holder.rotation.x = -0.38;
          const r = REGIONS[i];
          holder.position.set(r.x, PLATEAU + 1.7, r.z);
          m.o.root.scale.setScalar(3 / m.width);
          holder.add(m.o.root);
          map.add(holder);
          marks.push({ ...m, holder, baseY: holder.position.y });
        });
      }

      // Le guide, toujours de face : l'avatar peint, la carte d'identité (vraie photo) ou un simple repère
      const bustGroup = new THREE.Group();
      bustGroup.rotation.order = "YXZ";
      scene.add(bustGroup);
      let bust = null;
      let alive = true;
      let cardMesh = null;
      let cardU = null;
      let pinRing = null;
      const HEAD = { avatar: 2.21, card: 2.05, pin: 1.5 }[guide];
      const PITCH = { avatar: [0.4, 0.28], card: [0.6, 0.5], pin: [0, 0] }[guide];
      if (guide === "avatar") {
        bustGroup.scale.setScalar(6.2);
        loadModel().then((model) => {
          if (alive) bust = makeBust(model, bustGroup, "latest");
        });
      } else if (guide === "card") {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 900;
        const tex = keep(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = 8;
        paintIdCard(tex, canvas);
        const size = new THREE.Vector2(1.9, 1.9 * (900 / 640));
        cardU = { uMap: { value: tex }, uTilt: { value: new THREE.Vector2() }, uSize: { value: size }, uTime: { value: 0 } };
        cardMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(size.x, size.y)), keep(new THREE.ShaderMaterial({ uniforms: cardU, vertexShader: cardVert, fragmentShader: cardFrag })));
        cardMesh.position.y = size.y / 2 + 0.12;
        bustGroup.add(cardMesh);
      } else {
        const lime = keep(new THREE.MeshBasicMaterial({ color: 0xd9ff4a, toneMapped: false }));
        const head = new THREE.Mesh(keep(new THREE.SphereGeometry(0.42, 32, 20)), lime);
        head.position.y = 1.25;
        const tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.4, 1.05, 32)), lime);
        tip.rotation.x = Math.PI;
        tip.position.y = 0.6;
        const hole = new THREE.Mesh(keep(new THREE.CircleGeometry(0.17, 32)), keep(new THREE.MeshBasicMaterial({ color: 0x0a0a0f, toneMapped: false })));
        hole.position.set(0, 1.27, 0.425);
        bustGroup.add(head, tip, hole);
        bustGroup.scale.setScalar(1.25);
        pinRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.45, 0.6, 48)), keep(new THREE.MeshBasicMaterial({ color: 0xd9ff4a, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide })));
        pinRing.rotation.x = -Math.PI / 2;
        scene.add(pinRing);
      }

      // ---------- Texte : du HTML par-dessus la scène ----------
      const thrK = [{ key: "Bonjour", p: 0.27 }, ...STEPS.map((s) => ({ key: s.key, p: pOfWalk(Math.max(0, s.at - 0.03)) })), { key: "Projets", p: 0.97 }];
      const span = thrK[thrK.length - 1].p - thrK[0].p;
      const at = (pp) => clamp((pp - thrK[0].p) / span) * 100;
      layer.innerHTML = `<div class="rf">
        <svg class="rf-lead" aria-hidden="true"><line x1="0" y1="0" x2="0" y2="0"/><circle r="4"/></svg>
        <div class="rf-name"><span class="mono">Portfolio · 2026</span><strong>Arthur BRU</strong><span class="rf-roles">Développeur web · Ingénieur IA · Développeur jeu vidéo</span><em class="mono">Défilez : la carte se soulève</em></div>
        ${guide === "pin" ? `<div class="rf-here">Arthur est ici</div>` : ""}
        <div class="rf-hello">${guide === "pin" ? `<img class="rf-face" src="img/arthur.webp" alt="Arthur BRU" width="72" height="72">` : ""}<strong>Salut, moi c'est Arthur.</strong><span>Je construis des sites, des IA et des jeux. Suivez le fil : il raconte mon parcours, puis il mène à mes projets.</span></div>
        ${STEPS.map((s, i) => `<div class="rf-card" data-i="${i}"><span class="mono">${s.kick}</span><b>${s.title}</b><span class="rf-text">${s.text}</span>${s.list ? `<ul>${s.list.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}</div>`).join("")}
        ${STEPS.map((s, i) => `<button type="button" class="rf-tag" data-i="${i}">${s.key}</button>`).join("")}
        ${REGIONS.map((r) => `<div class="rf-region" style="--c:${r.hex}"><b>${r.name}</b><span>${r.text}</span><em class="mono">${r.link} →</em></div>`).join("")}
        <div class="rf-head"><span class="mono">Le fil se divise</span><strong>Mes projets</strong></div>
        <nav class="rf-thread" aria-label="Le fil du parcours">
          <span class="rf-rail"><i></i></span>
          ${thrK.map((k, i) => `<button type="button" class="rf-knot${i === thrK.length - 1 ? " rf-end" : ""}" data-k="${i}" style="left:${at(k.p).toFixed(2)}%"><span>${k.key}</span></button>`).join("")}
        </nav>
      </div>`;
      const root = layer.querySelector(".rf");
      const $ = (s) => layer.querySelector(s);
      const nameEl = $(".rf-name");
      const helloEl = $(".rf-hello");
      const hereEl = $(".rf-here");
      const headEl = $(".rf-head");
      const threadEl = $(".rf-thread");
      const fillEl = $(".rf-rail i");
      const cards = [...layer.querySelectorAll(".rf-card")];
      const tags = [...layer.querySelectorAll(".rf-tag")];
      const regionEls = [...layer.querySelectorAll(".rf-region")];
      const knotEls = [...layer.querySelectorAll(".rf-knot")];
      const lead = $(".rf-lead");
      const leadLine = lead.querySelector("line");
      const leadDot = lead.querySelector("circle");
      knotEls.forEach((el) => el.addEventListener("click", () => seek && seek(thrK[+el.dataset.k].p)));
      tags.forEach((el) => el.addEventListener("click", () => seek && seek(thrK[+el.dataset.i + 1].p)));

      const v = new THREE.Vector3();
      const w3 = new THREE.Vector3();
      const look = new THREE.Vector3();
      const target = new THREE.Vector3();
      const camPos = new THREE.Vector3();
      const TOP = new THREE.Vector3(0, 21, 0.01);
      const heroP = new THREE.Vector3();
      const heroAt = new THREE.Vector3();
      const walkP = new THREE.Vector3();
      const walkAt = new THREE.Vector3();
      const overP = new THREE.Vector3();
      const overAt = new THREE.Vector3();
      const pt = new THREE.Vector3();
      const centroid = new THREE.Vector3(
        (REGIONS.reduce((a, r) => a + r.x, 0) * 2 + FORK.x) / 7,
        PLATEAU,
        (REGIONS.reduce((a, r) => a + r.z, 0) * 2 + FORK.z) / 7 - 3
      );
      let W = 1;
      let H = 1;
      let portrait = false;
      let clock = 0;
      let theta = null;
      let lookX = 0;
      let lookY = 0;
      let first = true;
      let springY = null;
      let springV = 0;
      let prevWalk = null;
      let nodT = 9;
      let rollS = 0;
      let velS = 0;
      let prevP = null;

      const project = (local) => {
        w3.copy(local);
        map.localToWorld(w3);
        v.copy(w3).project(cam);
        return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, ok: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
      };

      return {
        frame({ p, t, dt, vel, pointer }) {
          clock += dt;
          timeU.value = t;
          const entry = smooth(0.2, 1.4, clock);
          const lift = Math.max(smooth(0.04, 0.2, p), 0.05 * entry);
          const rise = smooth(0.11, 0.26, p) * (1 - smooth(0.82, 0.9, p));
          const walk = clamp((p - P.walkA) / (P.walkB - P.walkA));
          const toHero = smooth(0.1, 0.3, p);
          const toWalk = smooth(0.29, 0.4, p);
          const toOver = smooth(0.8, 0.9, p);
          const k = first ? 1 : 1 - Math.exp(-dt * 6);

          // La carte est poussée : le point du fil où se trouve Arthur reste sous lui, la carte tourne pour que la suite
          // du fil parte vers la droite de l'écran
          const want = angLerp(headingAt(walk), OVER, toOver);
          theta = theta === null ? want : angLerp(theta, want, k);
          pathPoint(walk, pt);
          map.rotation.y = theta;
          const c = Math.cos(theta);
          const s = Math.sin(theta);
          map.position.set(-(pt.x * c + pt.z * s), 0, -(-pt.x * s + pt.z * c));
          map.updateMatrixWorld();

          u.uLift.value = lift;
          u.uFlat.value = clamp(1 - smooth(0.08, 0.24, p) + toOver * 0.55);
          u.uRing.value = lerp(0.6, 12, smooth(0.12, 0.4, p));
          u.uRingA.value = smooth(0.12, 0.18, p) * (1 - smooth(0.3, 0.4, p));
          const regA = smooth(0.84, 0.93, p);
          u.uRegA.value = regA;

          // Le fil se dessine derrière Arthur : c'est lui qui le trace
          thread.visible = walk > 0.001;
          tube.setDrawRange(0, Math.floor((tubeCount / 6) * walk) * 6);
          branches.forEach((b, i) => {
            const g = smooth(0.84 + i * 0.015, 0.93 + i * 0.015, p);
            b.m.visible = g > 0.001;
            b.m.geometry.setDrawRange(0, Math.floor((b.count / 6) * g) * 6);
            b.ringMat.opacity = smooth(0.9, 0.96, p) * (0.75 + 0.25 * Math.sin(t * 2.4 + i));
            b.ring.scale.setScalar(0.85 + 0.15 * smooth(0.9, 0.97, p));
          });
          STEPS.forEach((st, i) => {
            knots[i].mat.color.setHex(walk >= st.at - 0.005 && p > P.walkA - 0.01 ? 0xd9ff4a : 0x6b6880);
            // Le nœud et son piquet s'effacent quand le guide passe dessus
            const under = Math.abs(walk - st.at) < 0.07 && rise > 0.05;
            knots[i].k.visible = !under;
            knots[i].pin.visible = !under;
          });
          marks.forEach((m, i) => {
            const g = smooth(0.86 + i * 0.025, 0.95 + i * 0.025, p);
            if (m.parts) assemble(m.parts, g);
            else m.holder.scale.setScalar(Math.max(g, 0.0001));
            m.holder.visible = g > 0.001;
            m.holder.position.y = m.baseY + Math.sin(t * 0.9 + i * 2) * 0.12;
            m.holder.rotation.y = -theta + Math.sin(t * 0.4 + i) * 0.35; // face à l'écran, quel que soit le sens de la carte
          });

          // Caméra : vue de dessus → face à Arthur → au-dessus de son épaule → au-dessus des régions
          const faceY = ROAD * lift + HEAD;
          if (portrait) {
            heroP.set(0.2, faceY + 0.5, 11.5);
            heroAt.set(0, faceY - 1.1, 0);
            walkP.set(-0.4, 7, 13);
            walkAt.set(1.2, 1.4, -3.4);
          } else {
            heroP.set(0.4, faceY + 0.4, 6.6);
            heroAt.set(-1.4, faceY - 0.7, 0);
            walkP.set(-1.7, 4.6, 8.8);
            walkAt.set(2.7, 1.5, -3.2);
          }
          overAt.copy(centroid);
          map.localToWorld(overAt);
          overP.copy(overAt).add(v.set(0, portrait ? 36 : 23, portrait ? 12 : 10));
          camPos.copy(TOP).lerp(heroP, toHero).lerp(walkP, toWalk).lerp(overP, toOver);
          target.set(0, 0, 0).lerp(heroAt, toHero).lerp(walkAt, toWalk).lerp(overAt, toOver);
          cam.position.lerp(camPos, k);
          look.lerp(target, k);
          cam.lookAt(look);
          cam.updateMatrixWorld();
          u.uCam.value.copy(cam.position);
          first = false;

          // Toujours de face : tout le buste se tourne vers la caméra, la tête ne fait que de petits mouvements
          const ground = ROAD * lift;
          // L'avatar et la carte sortent du sol, le repère tombe du ciel
          const gy = guide === "avatar" ? ground + 1.2 - (1 - rise) * 7 : guide === "card" ? ground - (1 - rise) * 3.6 : ground + (1 - rise) * (1 - rise) * 8;
          bustGroup.visible = rise > 0.001;
          bustGroup.rotation.y = Math.atan2(cam.position.x, cam.position.z);
          const elev = Math.atan2(cam.position.y - faceY, Math.hypot(cam.position.x, cam.position.z));
          bustGroup.rotation.x = -clamp(elev * PITCH[0], 0, PITCH[1]);
          const kk = 1 - Math.exp(-dt * 4.5);
          let wantX = clamp((pointer.u - 0.5) * 0.7, -0.32, 0.32);
          let wantY = clamp((0.5 - pointer.v) * 0.3, -0.12, 0.12) - 0.04;
          if (guide !== "avatar") bustGroup.position.set(0, gy, 0);
          else {
            // ---------- Un avatar vivant ----------
            // Il sort du sol avec un léger rebond (ressort), puis respire
            if (springY === null) springY = gy;
            springV += (gy - springY) * 70 * dt;
            springV *= Math.exp(-dt * 7.5);
            springY += springV * dt;
            const breath = Math.sin(t * 1.55);
            bustGroup.position.set(0, springY + breath * 0.025, 0);
            bustGroup.scale.set(6.2 * (1 + breath * 0.004), 6.2 * (1 + breath * 0.008), 6.2 * (1 + breath * 0.005));

            // Le regard : la souris par défaut ; pendant le fil, l'étape qui arrive, puis vous quand sa carte s'ouvre
            const walking = p > P.walkA && p < P.walkB;
            const nextI = STEPS.findIndex((st) => st.at > walk + 0.012);
            if (walking && nextI >= 0) {
              w3.copy(knots[nextI].top);
              map.localToWorld(w3);
              bustGroup.worldToLocal(w3);
              const yaw = clamp(Math.atan2(w3.x, w3.z), -0.3, 0.3);
              const pitch = Math.atan2(w3.y - 0.163, Math.hypot(w3.x, w3.z));
              const dist = STEPS[nextI].at - walk;
              const gw = smooth(0.03, 0.07, dist) * (1 - smooth(0.2, 0.28, dist));
              wantX = lerp(wantX * 0.4, yaw, gw);
              wantY = lerp(wantY * 0.4, -clamp(pitch, -0.25, 0.2), gw);
            }
            // En sortant du sol, il lève les yeux vers vous
            wantY -= 0.2 * smooth(0.11, 0.18, p) * (1 - smooth(0.2, 0.26, p));

            // Un hochement de tête à chaque étape franchie, dans un sens comme dans l'autre
            if (prevWalk !== null && walking) STEPS.forEach((st) => {
              if (prevWalk < st.at !== walk < st.at) nodT = 0;
            });
            prevWalk = walk;
            nodT += dt;
            const nod = nodT < 0.75 ? Math.sin((nodT / 0.75) * Math.PI) * 0.16 * (1 - nodT / 1.5) : 0;

            // Au « Salut », la tête se penche sur le côté
            const hello = smooth(0.2, 0.24, p) * (1 - smooth(0.3, 0.335, p));
            rollS += (hello * 0.14 - rollS) * kk;

            // L'élan : quand la carte avance, le buste penche dans le sens de la marche
            const pv = prevP === null || dt <= 0 ? 0 : (p - prevP) / dt;
            prevP = p;
            velS += (clamp(vel + pv * 30, -3, 3) - velS) * (1 - Math.exp(-dt * 3));
            bustGroup.rotation.z = clamp(-velS * 0.035, -0.07, 0.07) + Math.sin(t * 0.45) * 0.012;

            lookX += (wantX - lookX) * kk;
            lookY += (wantY - lookY) * kk;
            if (bust) {
              bust.material.uniforms.uLook.value.set(lookX + Math.sin(t * 0.7) * 0.025, lookY + nod + Math.sin(t * 1.1) * 0.012);
              bust.material.uniforms.uRoll.value = rollS + Math.sin(t * 0.8) * 0.02 - lookX * 0.12;
              bust.material.uniforms.uGround.value = -0.3;
            }
          }
          if (guide !== "avatar") {
            lookX += (wantX - lookX) * kk;
            lookY += (wantY - lookY) * kk;
          }
          if (cardMesh) {
            // La carte s'incline un peu vers la souris, son reflet glisse
            cardMesh.rotation.y = lookX * 0.7 + Math.sin(t * 0.6) * 0.03;
            cardMesh.rotation.x = -lookY * 1.4;
            cardU.uTilt.value.set(lookX, lookY);
            cardU.uTime.value = t;
          }
          if (pinRing) {
            const f = (t * 0.8) % 1;
            pinRing.position.set(0, ground + 0.04, 0);
            pinRing.scale.setScalar(1 + f * 2.2);
            pinRing.material.opacity = (1 - f) * 0.8 * rise;
            bustGroup.rotation.y += Math.sin(t * 1.3) * 0.15;
          }

          renderer.render(scene, cam);

          // ---------- Texte ----------
          const nameIn = entry * (1 - smooth(0.04, 0.11, p));
          nameEl.style.opacity = nameIn;
          nameEl.style.transform = `translate(-50%, ${(-50 - (1 - nameIn) * 20).toFixed(1)}%)`;
          const hi = smooth(0.19, 0.24, p) * (1 - smooth(0.3, 0.335, p));
          helloEl.style.opacity = hi;
          helloEl.style.transform = `translateY(${((1 - hi) * 18).toFixed(1)}px)`;
          const hd = smooth(0.93, 0.98, p);
          headEl.style.opacity = hd;
          if (hereEl) {
            const hp = v.set(0, bustGroup.position.y + 2.3, 0).project(cam);
            hereEl.style.opacity = smooth(0.2, 0.26, p) * (1 - smooth(0.8, 0.84, p));
            hereEl.style.transform = `translate(${((hp.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-hp.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
          }
          headEl.style.transform = `translateY(${((1 - hd) * 16).toFixed(1)}px)`;
          threadEl.style.opacity = smooth(0.22, 0.28, p);
          threadEl.style.pointerEvents = p > 0.24 ? "auto" : "none";
          const prog = clamp((p - thrK[0].p) / span);
          fillEl.style.transform = `scaleX(${prog.toFixed(4)})`;
          let cur = 0;
          thrK.forEach((kn, i) => {
            if (p >= kn.p - 0.012) cur = i;
          });
          knotEls.forEach((el, i) => {
            el.classList.toggle("done", p >= thrK[i].p - 0.012);
            el.classList.toggle("cur", i === cur && p > 0.24);
          });

          // La carte de l'étape en cours, reliée à son nœud par un trait ; les autres étapes restent nommées sur la carte
          let leadOn = false;
          const layerBox = layer.getBoundingClientRect();
          // Une carte toujours ouverte pendant le fil : celle de l'étape la plus proche, un peu en avance sur Arthur
          let near = -1;
          let nd = 0.14;
          STEPS.forEach((st, i) => {
            const d = Math.abs(walk + 0.035 - st.at);
            if (d < nd) {
              nd = d;
              near = i;
            }
          });
          const walking = p > P.walkA - 0.015 && p < P.walkB + 0.005;
          STEPS.forEach((st, i) => cards[i].classList.toggle("big", walking && i === near));
          // Les étiquettes ne se posent ni sur le visage d'Arthur ni sur la carte de l'étape
          const shield = [];
          if (bustGroup.visible) {
            const top = v.set(0, faceY + 1.1, 0).project(cam);
            const tx = (top.x * 0.5 + 0.5) * W;
            const ty = (-top.y * 0.5 + 0.5) * H;
            const bot = v.set(0, faceY - 2.2, 0).project(cam);
            const by = (-bot.y * 0.5 + 0.5) * H;
            const hw = (by - ty) * 0.42;
            shield.push({ l: tx - hw, r: tx + hw, t: ty - 30, b: by });
          }
          cards.forEach((cd) => {
            if (!cd.classList.contains("big")) return;
            const b = cd.getBoundingClientRect();
            shield.push({ l: b.left - layerBox.left - 60, r: b.right - layerBox.left + 60, t: b.top - layerBox.top - 30, b: b.bottom - layerBox.top + 10 });
          });
          const shielded = (x, y) => shield.some((z) => x > z.l && x < z.r && y > z.t && y < z.b);
          STEPS.forEach((st, i) => {
            const active = cards[i].classList.contains("big");
            const pos = project(knots[i].top);
            const tagOn = !active && pos.ok && lift > 0.8 && p > P.walkA && p < 0.86 && !shielded(pos.x, pos.y);
            tags[i].classList.toggle("on", tagOn);
            tags[i].classList.toggle("done", walk >= st.at);
            tags[i].style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
            if (active && pos.ok) {
              const b = cards[i].getBoundingClientRect();
              const ax = portrait ? b.left + b.width / 2 - layerBox.left : b.left - layerBox.left;
              const ay = portrait ? b.top - layerBox.top : b.top + 34 - layerBox.top;
              leadLine.setAttribute("x1", ax.toFixed(1));
              leadLine.setAttribute("y1", ay.toFixed(1));
              leadLine.setAttribute("x2", pos.x.toFixed(1));
              leadLine.setAttribute("y2", pos.y.toFixed(1));
              leadDot.setAttribute("cx", pos.x.toFixed(1));
              leadDot.setAttribute("cy", pos.y.toFixed(1));
              leadOn = true;
            }
          });
          lead.classList.toggle("on", leadOn);

          REGIONS.forEach((r, i) => {
            const pos = project(v.set(r.x, PLATEAU + (objects ? 3.5 : 0.4), r.z).clone());
            const a = smooth(0.9 + i * 0.015, 0.96 + i * 0.015, p);
            regionEls[i].style.opacity = pos.ok ? a : 0;
            regionEls[i].style.transform = `translate(${pos.x.toFixed(1)}px, ${(pos.y + (1 - a) * 14).toFixed(1)}px)`;
          });
        },
        resize(w, h) {
          W = w;
          H = h;
          portrait = w / h < 0.9;
          root.classList.toggle("portrait", portrait);
          cam.aspect = w / h;
          cam.fov = portrait ? 42 : 34;
          cam.updateProjectionMatrix();
          lead.setAttribute("width", w);
          lead.setAttribute("height", h);
        },
        dispose() {
          alive = false;
          renderer.toneMapping = prevTone;
          renderer.toneMappingExposure = prevExp;
          disposables.forEach((d) => d.dispose());
          marks.forEach((m) => m.o.dispose());
          if (bust) bust.material.dispose();
        },
      };
    },
  });
}

arrival({
  id: "r1",
  name: "Avec les objets du hero comme repères",
  objects: true,
  how: "La carte se soulève et Arthur en sort, toujours de face. Le défilement pousse la carte sous lui : le fil qu'il trace relie le lycée, le Bachelor, le travail en équipe, le Master et le basket. Au bout, le fil se divise vers Web, IA et Jeu vidéo, marqués par la page éclatée, l'attention et la manette du hero actuel.",
  cost: "Un seul canvas pour tout. Buste d'environ 280 000 triangles (à alléger), terrain de 110 000 sommets, trois objets déjà écrits pour le site. Tout le texte est du HTML.",
});

arrival({
  id: "r3",
  name: "Sans avatar : votre photo en carte d'identité",
  objects: true,
  guide: "card",
  how: "Même parcours que R1, avec les objets penchés. À la place de l'avatar, la vraie photo du site sort du terrain sur une carte avec votre nom : « la carte se soulève » a alors un double sens. Elle reste de face, s'incline un peu vers la souris et un reflet glisse dessus.",
  cost: "Plus léger que l'avatar : une image de 100 Ko et un plan. Aucun modèle 3D à charger.",
});

arrival({
  id: "r4",
  name: "Sans avatar : un repère « Arthur est ici »",
  objects: true,
  guide: "pin",
  how: "Même parcours que R1, avec les objets penchés. Un repère de carte tombe sur le lycée et trace le fil ; votre photo n'apparaît que dans le texte de bienvenue. L'avatar pourrait alors aller ailleurs, par exemple dans la section contact.",
  cost: "Le plus léger : trois formes simples, la photo en HTML.",
});

arrival({
  id: "r2",
  name: "Sans objets : la carte seule",
  objects: false,
  how: "Même parcours que R1. Au bout, les trois régions ne sont marquées que par leur couleur sur la carte, un anneau et leur nom : le relief et le fil portent seuls l'image.",
  cost: "Comme R1 sans les trois objets : plus léger, moins de choses à charger sur téléphone.",
});

// Les bancs de la refonte passent en tête du rail
const mine = BENCHES.filter((b) => ["r1", "r2", "r3", "r4"].includes(b.id));
mine.reverse().forEach((b) => {
  BENCHES.splice(BENCHES.indexOf(b), 1);
  BENCHES.unshift(b);
});
