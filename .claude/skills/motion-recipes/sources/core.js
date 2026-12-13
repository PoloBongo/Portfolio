// Socle du laboratoire : un banc d'essai = un effet monté dans la scène, piloté par un défilement simulé (p, de 0 à 1).
// Un seul contexte WebGL pour tous les bancs, comme le prévoit le plan pour le site.
import * as THREE from "three";

export { THREE };

export const BENCHES = [];
export const add = (bench) => BENCHES.push(bench);

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => t * t * t * (t * (6 * t - 15) + 10);
export const hexToVec = (hex) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// Le même bruit que le fond du site (src/Effects/stage3d/isolines.js)
export const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(7.3, 2.1);
    a *= 0.5;
  }
  return v;
}
float field(vec2 p) { return (fbm(p * 1.6 + vec2(3.1, 1.7)) + 0.35 * fbm(p * 3.4 - vec2(1.3, 0.4))) / 1.08; }
vec2 cover(vec2 uv, float stage, float tex) {
  vec2 s = stage > tex ? vec2(1.0, tex / stage) : vec2(stage / tex, 1.0);
  return (uv - 0.5) * s + 0.5;
}
`;

export const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

let renderer = null;
export function getRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById("gl"),
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x0a0a0f, 1);
  return renderer;
}

// Quad plein cadre avec un shader
export function quad(fragmentShader, uniforms) {
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.Camera();
  return {
    material,
    mesh,
    draw: () => getRenderer().render(scene, camera),
    dispose: () => {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

// Vidéos : une par nom, gardées en mémoire, en pause hors du banc qui les utilise
const clips = new Map();
export function clip(name) {
  if (clips.has(name)) {
    const known = clips.get(name);
    known.el.play().catch(() => {});
    return known;
  }
  const el = document.createElement("video");
  el.src = `clips/${name}.mp4`;
  el.muted = true;
  el.loop = true;
  el.playsInline = true;
  el.preload = "auto";
  el.setAttribute("aria-hidden", "true");
  const tex = new THREE.VideoTexture(el);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const entry = { el, tex, aspect: 16 / 9, name };
  el.addEventListener("loadedmetadata", () => {
    if (el.videoHeight) entry.aspect = el.videoWidth / el.videoHeight;
  });
  clips.set(name, entry);
  el.play().catch(() => {});
  return entry;
}
export const pauseClips = () => clips.forEach((c) => c.el.pause());
export const replayClips = () => clips.forEach((c) => c.active && c.el.play().catch(() => {}));

// Images du dossier img/ en texture
const images = new Map();
export function image(file) {
  if (images.has(file)) return images.get(file);
  const entry = { tex: null, aspect: 16 / 9 };
  entry.tex = new THREE.TextureLoader().load(`img/${file}`, (t) => {
    entry.aspect = t.image.width / t.image.height;
  });
  entry.tex.colorSpace = THREE.NoColorSpace;
  images.set(file, entry);
  return entry;
}

// Texture peinte en canvas 2D. draw(ctx, w, h)
export function paint(w, h, draw, { srgb = false, mips = true } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = mips;
  tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.anisotropy = 8;
  return { tex, canvas, ctx, aspect: w / h };
}

// Fond commun des bancs 3D : les isolignes du site, dans la scène, derrière l'objet
export function isolinesBackdrop(color = [0.74, 0.39, 1], opacity = 1) {
  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Vector3(...color) },
    uAsp: { value: 1 },
    uOpacity: { value: opacity },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime, uAsp, uOpacity;
      uniform vec3 uColor;
      ${NOISE}
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
        float t = uTime * 0.03;
        float n = fbm(p * 1.6 + vec2(t, -t * 0.7)) + 0.35 * fbm(p * 3.4 - vec2(t * 1.3, t));
        float l = n * 15.0;
        float minor = 1.0 - smoothstep(0.0, fwidth(l) * 1.5, abs(fract(l) - 0.5));
        float major = 1.0 - smoothstep(0.0, fwidth(l * 0.25) * 2.4, abs(fract(l * 0.25) - 0.5));
        float vig = mix(0.4, 1.0, smoothstep(1.2, 0.15, length(p * vec2(0.8, 1.0))));
        vec3 bg = vec3(0.039, 0.039, 0.059);
        gl_FragColor = vec4(bg + uColor * (minor * 0.14 + major * 0.26) * vig * uOpacity, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return { mesh, uniforms };
}

export function studioLights(scene) {
  const hemi = new THREE.HemisphereLight(0xcfc8ff, 0x0a0a12, 1.1);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(5, 7, 9);
  const rim = new THREE.DirectionalLight(0xb98cff, 4.2);
  rim.position.set(-7, 5, -5);
  const fill = new THREE.PointLight(0xbc63ff, 60, 30, 2);
  fill.position.set(0, -3, 6);
  scene.add(hemi, key, rim, fill);
  return { hemi, key, rim, fill };
}
