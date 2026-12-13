// Mondes à partir des vrais clips : la vidéo devient la matière du monde, un shader traduit la mécanique du jeu.
import { add, quad, clip, paint, NOISE, clamp, THREE } from "./core.js";

const gsap = window.gsap;

// Banc vidéo : un clip, un fragment shader, des uniforms communs (uT, uM pointeur, uP défilement, uAsp, uVid)
function videoBench(def) {
  add({
    group: "Mondes en vidéo",
    gl: true,
    ...def,
    mount(ctx) {
      const c = clip(def.clip);
      const u = {
        uTex: { value: c.tex },
        uVid: { value: 1.77 },
        uAsp: { value: 1.7 },
        uT: { value: 0 },
        uP: { value: 0 },
        uM: { value: new THREE.Vector2(0.5, 0.5) },
        uVel: { value: 0 },
        uK: { value: 0 },
        uRes: { value: new THREE.Vector2(1, 1) },
        ...(def.uniforms ? def.uniforms(ctx) : {}),
      };
      const q = quad(`varying vec2 vUv;\nuniform sampler2D uTex;\nuniform float uVid, uAsp, uT, uP, uVel, uK;\nuniform vec2 uM, uRes;\n${NOISE}\n${def.frag}`, u);
      ctx.layer.innerHTML = def.html || "";
      const extra = def.setup ? def.setup(ctx, u) : {};
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      return {
        frame(f) {
          u.uVid.value = c.aspect;
          u.uT.value = f.t;
          u.uP.value = f.p;
          u.uVel.value = f.vel;
          const k = 1 - Math.exp(-f.dt * 9);
          u.uM.value.x += (f.pointer.u - u.uM.value.x) * k;
          u.uM.value.y += (f.pointer.v - u.uM.value.y) * k;
          if (extra.frame) extra.frame(f, u);
          q.draw();
        },
        click(cu, cv) {
          if (extra.click) extra.click(cu, cv, u);
        },
        resize(w, h) {
          u.uAsp.value = w / h;
          u.uRes.value.set(w * dpr, h * dpr);
          if (extra.resize) extra.resize(w, h, u);
        },
        dispose() {
          q.dispose();
          if (extra.dispose) extra.dispose();
        },
      };
    },
  });
}

videoBench({
  id: "m1",
  name: "Shadow Scholar : la lampe torche",
  clip: "shadow-scholar",
  where: "Page Shadow Scholar. Un jeu d'infiltration : on ne regarde pas la vidéo, on la fouille. Le monde remplace le cadre actuel par tout l'écran.",
  how: "La page est dans le noir, votre curseur est une lampe. Le vrai clip n'existe que dans le faisceau, le titre aussi : il se révèle lettre par lettre sous la lumière, avec poussière, vacillement et lames de store dans l'ombre.",
  cost: "Un shader de 40 lignes, le clip déjà en ligne.",
  hint: "Promenez la lampe, le titre ne se lit qu'en le visant.",
  scrub: false,
  frag: /* glsl */ `
  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
    vec2 m = (uM - 0.5) * vec2(uAsp, 1.0);
    float d = length(p - m);
    float flick = 0.95 + 0.05 * sin(uT * 37.0) * sin(uT * 13.0);
    float beam = smoothstep(0.66, 0.1, d + 0.03 * noise(p * 5.0 + uT * 0.4)) * flick;
    float core = smoothstep(0.26, 0.0, d);
    vec2 uv = cover(vUv + (p - m) * 0.01 * beam, uAsp, uVid);
    vec3 v = texture2D(uTex, uv).rgb;
    vec3 night = v * vec3(0.035, 0.05, 0.11) + vec3(0.006, 0.009, 0.02);
    float slats = 0.7 + 0.3 * smoothstep(0.35, 0.65, sin((vUv.y + sin(vUv.x * 3.0 + uT * 0.1) * 0.012) * 96.0) * 0.5 + 0.5);
    night *= slats;
    vec3 col = mix(night, v * (1.25 + core * 0.8), beam);
    vec2 gp = p * 30.0 + vec2(uT * 0.14, -uT * 0.22);
    vec2 id = floor(gp);
    vec2 o = fract(gp) - 0.5 - (vec2(hash(id), hash(id + 3.1)) - 0.5) * 0.7;
    float mote = step(0.86, hash(id + 9.7)) * smoothstep(0.11, 0.02, length(o));
    col += vec3(1.0, 0.92, 0.78) * mote * beam * 0.16;
    col += vec3(0.9, 0.34, 0.43) * exp(-pow((d - 0.6) * 13.0, 2.0)) * 0.1;
    col += (hash(gl_FragCoord.xy + uT) - 0.5) * 0.035;
    gl_FragColor = vec4(col, 1.0);
  }`,
  html: `<div class="m1"><h3>SHADOW<br>SCHOLAR</h3><p class="mono">La fac ultime · infiltration et enquête</p></div>`,
  setup({ layer, pointer }) {
    const el = layer.querySelector(".m1");
    return {
      frame() {
        el.style.setProperty("--x", `${pointer.px.toFixed(1)}px`);
        el.style.setProperty("--y", `${pointer.py.toFixed(1)}px`);
      },
    };
  },
});

videoBench({
  id: "m2",
  name: "Depths Of Hue : la plongée",
  clip: "depths-of-hue",
  where: "Page Depths Of Hue. Le titre du jeu est sa mécanique : la couleur. Aujourd'hui, cinq hublots gris dans un cadre.",
  how: "Le défilement devient la profondeur. L'absorption de la lumière est physique : le rouge disparaît d'abord, puis le vert, jusqu'aux abysses. Votre curseur est le seul endroit où la couleur revient, avec caustiques à la surface et rayons qui s'éteignent en descendant.",
  cost: "Un shader, le clip déjà en ligne. Mobile : le point lumineux suit le doigt, ou la zone de lecture sans toucher.",
  hint: "Défilez pour descendre. Cliquez : une onde rend la couleur à tout l'écran.",
  loop: 13,
  pingpong: true,
  start: 0.1,
  uniforms: () => ({ uPulse: { value: new THREE.Vector3(0, 0, -10) } }),
  frag: /* glsl */ `
  uniform vec3 uPulse;
  float caust(vec2 p, float t) {
    p += 0.35 * vec2(noise(p * 0.9 + t * 0.2), noise(p * 0.9 - t * 0.17));
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = 8.0;
    float b = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = vec2(hash(i + g), hash(i + g + 7.3));
        o = 0.5 + 0.5 * sin(t * 0.9 + 6.2831 * o);
        float d = length(g + o - f);
        if (d < a) {
          b = a;
          a = d;
        } else if (d < b) {
          b = d;
        }
      }
    }
    return pow(1.0 - smoothstep(0.0, 0.17, b - a), 2.0);
  }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
    vec2 m = (uM - 0.5) * vec2(uAsp, 1.0);
    float depth = uP * 2.6;
    vec2 wob = vec2(sin(vUv.y * 9.0 + uT * 0.8), cos(vUv.x * 7.0 + uT * 0.6)) * 0.0035;
    vec3 v = texture2D(uTex, cover(vUv + wob, uAsp, uVid)).rgb;
    v = pow(v, vec3(0.78)) * 1.25;
    vec3 sea = v * exp(-depth * vec3(2.6, 0.82, 0.3)) + vec3(0.0, 0.035, 0.05) * depth;
    vec3 gray = vec3(dot(sea, vec3(0.3, 0.59, 0.11)));
    sea = mix(gray, sea, 0.62);
    float r = length(p - m);
    float n = noise(p * 5.0 + uT * 0.3);
    float hue = smoothstep(0.34, 0.06, r + 0.05 * n);
    float age = uT - uPulse.z;
    if (age < 3.0) {
      float dp = length(p - uPulse.xy);
      float front = age * 0.85;
      hue = max(hue, smoothstep(front + 0.04, front - 0.1, dp) * smoothstep(3.0, 1.2, age));
      hue += exp(-pow((dp - front) * 22.0, 2.0)) * smoothstep(3.0, 0.4, age) * 0.6;
    }
    vec3 vivid = v * vec3(1.45, 1.2, 1.05);
    vec3 col = mix(sea, vivid, clamp(hue, 0.0, 1.0));
    float near = exp(-depth * 1.4);
    float c = caust(p * 7.5 + vec2(3.0, uT * 0.05), uT) * smoothstep(-0.55, 0.5, p.y);
    col += vec3(0.35, 0.85, 0.75) * c * near * 0.22 * (1.0 - hue * 0.5);
    float rays = pow(noise(vec2(p.x * 4.0 + p.y * 1.3, uT * 0.14)), 3.0) * smoothstep(-0.5, 0.5, p.y) * near;
    col += vec3(0.5, 0.85, 0.8) * rays * 0.45;
    gl_FragColor = vec4(col, 1.0);
  }`,
  html: `<div class="m2"><h3>Depths<br><em>Of Hue</em></h3><p class="mono" id="m2-depth">− 0 m</p></div>`,
  setup({ layer }) {
    const depth = layer.querySelector("#m2-depth");
    return {
      frame({ p }) {
        depth.textContent = `− ${Math.round(p * 300)} m`;
      },
      click(cu, cv, u) {
        u.uPulse.value.set((cu - 0.5) * u.uAsp.value, cv - 0.5, u.uT.value);
      },
    };
  },
});

videoBench({
  id: "m3",
  name: "Stay Soul : la trame",
  clip: "stay-soul",
  where: "Page Stay Soul. Le logo est en pixels, le jeu en 3D brumeuse : la trame réunit les deux au lieu d'en choisir un.",
  how: "Le vrai clip passe par une trame de Bayer 8×8 et la palette du logo : la résolution se règle au défilement. Autour du curseur, le fantôme du logo dissout la trame et laisse voir l'image réelle.",
  cost: "Un shader de 25 lignes. Fonctionne pour tout monde rétro : réutilisable.",
  hint: "Défilez : la trame s'affine. Le fantôme suit le curseur.",
  loop: 11,
  pingpong: true,
  frag: /* glsl */ `
  uniform sampler2D uGhost;
  float b2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float b4(vec2 a) { return b2(0.5 * a) * 0.25 + b2(a); }
  float b8(vec2 a) { return b4(0.5 * a) * 0.25 + b2(a); }
  vec3 ramp(float t) {
    vec3 a = vec3(0.027, 0.02, 0.047);
    vec3 b = vec3(0.208, 0.149, 0.302);
    vec3 c = vec3(0.482, 0.412, 0.659);
    vec3 d = vec3(0.945, 0.941, 0.894);
    if (t < 0.34) return mix(a, b, floor(t * 6.0 + 0.5) / 2.0);
    if (t < 0.67) return mix(b, c, floor((t - 0.33) * 6.0 + 0.5) / 2.0);
    return mix(c, d, floor((t - 0.66) * 6.0 + 0.5) / 2.0);
  }
  void main() {
    float size = floor(mix(9.0, 2.0, uP) * uRes.y / 900.0 + 1.0);
    vec2 cell = floor(gl_FragCoord.xy / size);
    vec2 uv = (cell * size + size * 0.5) / uRes;
    vec3 tex = texture2D(uTex, cover(uv, uAsp, uVid)).rgb;
    float l = pow(dot(tex, vec3(0.3, 0.59, 0.11)) * 1.5, 0.72);
    float q = floor(l * 6.0 + b8(cell)) / 6.0;
    vec3 col = ramp(clamp(q, 0.0, 1.0));
    vec2 p = (uv - 0.5) * vec2(uAsp, 1.0);
    vec2 m = (uM - 0.5) * vec2(uAsp, 1.0);
    float d = length(p - m);
    vec2 gp = (p - m) / 0.34 + 0.5;
    vec4 ghost = vec4(0.0);
    if (gp.x > 0.0 && gp.x < 1.0 && gp.y > 0.0 && gp.y < 1.0) ghost = texture2D(uGhost, gp);
    vec3 real = pow(texture2D(uTex, cover(uv, uAsp, uVid)).rgb, vec3(0.7)) * 1.6;
    col = mix(col, real, ghost.r);
    col = mix(col, vec3(0.945, 0.941, 0.894), ghost.g);
    col = mix(col, vec3(0.027, 0.02, 0.047), ghost.b);
    gl_FragColor = vec4(col, 1.0);
  }`,
  html: `<div class="m3"><h3>STAY SOUL</h3></div>`,
  uniforms: () => {
    // Fantôme du logo : rouge = fenêtre sur l'image réelle, vert = contour crème, bleu = yeux et bouche
    const ROWS = ["................", ".....gggggg.....", "...ggrrrrrrgg...", "..grrrrrrrrrrg..", ".grrrrrrrrrrrrg.", ".grrbbrrrrbbrrg.", ".grrbbrrrrbbrrg.", ".grrrrrrrrrrrrg.", ".grrrrrbbrrrrrg.", ".grrrrrrrrrrrrg.", ".grrrrrrrrrrrrg.", ".grrrrrrrrrrrrg.", ".grrgrrggrrgrrg.", ".grg.grg.grg.rg.", ".gg...g...g..gg.", "................"];
    const t = paint(16, 16, (g) => {
      ROWS.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (ch === ".") return;
          g.fillStyle = ch === "r" ? "#f00" : ch === "g" ? "#0f0" : "#00f";
          g.fillRect(x, y, 1, 1);
        });
      });
    }, { mips: false });
    t.tex.magFilter = THREE.NearestFilter;
    t.tex.minFilter = THREE.NearestFilter;
    return { uGhost: { value: t.tex } };
  },
});

videoBench({
  id: "m4",
  name: "Spacial Race : la gravité s'inverse",
  clip: "spacial-race",
  where: "Page Spacial Race. La mécanique du jeu est le geste du site : un clic inverse la gravité, et c'est toute la page qui se retourne.",
  how: "Le vrai clip file sous des traits de vitesse aux couleurs du jeu, sa dispersion suit la vitesse de défilement. Le bouton retourne l'image en perspective, comme la route du jeu. Sur le site, le contenu entier suit le geste.",
  cost: "Un shader. Mouvement réduit : un fondu.",
  hint: "Cliquez pour inverser la gravité. La molette donne de la vitesse.",
  loop: 9,
  pingpong: true,
  uniforms: () => ({ uFlip: { value: 0 } }),
  frag: /* glsl */ `
  uniform float uFlip;
  void main() {
    vec2 p = vUv - 0.5;
    float a = uFlip * 3.14159;
    float c = cos(a);
    float s = sin(a);
    float z = 1.0 + p.y * s * 1.1;
    vec2 q = vec2(p.x * z, p.y * z / (abs(c) < 0.02 ? 0.02 : c));
    if (abs(q.y) > 0.5 || abs(q.x) > 0.5) {
      gl_FragColor = vec4(0.03, 0.03, 0.04, 1.0);
      return;
    }
    vec2 uv = q + 0.5;
    float speed = clamp(0.35 + uP * 0.9 + abs(uVel) * 0.5, 0.0, 1.6);
    vec2 dir = uv - 0.5;
    float k = 0.014 * speed;
    vec3 v = vec3(
      texture2D(uTex, cover(0.5 + dir * (1.0 - k), uAsp, uVid)).r,
      texture2D(uTex, cover(uv, uAsp, uVid)).g,
      texture2D(uTex, cover(0.5 + dir * (1.0 + k), uAsp, uVid)).b
    );
    vec2 r = (uv - 0.5) * vec2(uAsp, 1.0);
    float ang = atan(r.y, r.x);
    float rad = length(r);
    float n = noise(vec2(ang * 70.0, rad * 2.2 - uT * 4.0 * speed));
    float line = pow(n, 26.0) * smoothstep(0.26, 0.8, rad) * speed * 16.0;
    vec3 streak = mix(vec3(1.0, 0.2, 0.7), vec3(0.5, 0.4, 1.0), noise(vec2(ang * 9.0, 0.5)));
    vec3 col = v * (1.0 - 0.3 * smoothstep(0.3, 0.85, rad));
    col += streak * min(line, 1.2) * 0.8;
    gl_FragColor = vec4(col, 1.0);
  }`,
  html: `<div class="m4"><p class="mono">Gravité</p><b id="m4-state">Normale</b></div>`,
  setup({ layer }) {
    const state = layer.querySelector("#m4-state");
    let flipped = false;
    return {
      click(cu, cv, u) {
        flipped = !flipped;
        state.textContent = flipped ? "Inversée" : "Normale";
        gsap.to(u.uFlip, { value: flipped ? 1 : 0, duration: 1.1, ease: "back.inOut(1.2)" });
      },
    };
  },
});

videoBench({
  id: "m5",
  name: "Funfair : le mur d'ampoules",
  clip: "funfair",
  where: "Page Funfair. La scène actuelle est un collage ; le jeu est une vraie fête foraine sous Unreal. On affiche donc le vrai jeu, sur un mur de lumière de fête.",
  how: "Chaque ampoule lit une zone du clip. Le titre s'allume dans la même grille, avec chenillard et lueur tungstène. Le défilement rapproche le mur, un rond de vérité au curseur montre l'image d'origine.",
  cost: "Un shader, une texture de titre. Le coût ne dépend pas du nombre d'ampoules.",
  hint: "Défilez pour changer la taille des ampoules. Le curseur ouvre le rond de vérité.",
  loop: 12,
  pingpong: true,
  uniforms: () => {
    const t = paint(512, 288, (g, w, h) => {
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff";
      g.font = 'italic 400 100px "Bevan"';
      const size = 100 * ((w * 0.84) / g.measureText("FUNFAIR").width);
      g.font = `italic 400 ${size}px "Bevan"`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("FUNFAIR", w / 2, h * 0.5);
    });
    t.tex.flipY = true;
    return { uTitle: { value: t.tex } };
  },
  frag: /* glsl */ `
  uniform sampler2D uTitle;
  void main() {
    float rows = floor(mix(62.0, 30.0, uP));
    vec2 g = vec2(vUv.x * uAsp, vUv.y) * rows;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 c = (id + 0.5) / rows / vec2(uAsp, 1.0);
    vec3 v = texture2D(uTex, cover(c, uAsp, uVid)).rgb;
    v = pow(v, vec3(0.75)) * vec3(1.35, 1.1, 0.8);
    float title = texture2D(uTitle, c).r;
    float chase = 0.7 + 0.3 * sin((id.x + id.y) * 0.9 - uT * 6.0);
    vec3 tung = vec3(1.0, 0.72, 0.28) * 1.7 * chase;
    v = mix(v * 0.42, tung, step(0.45, title));
    float d = length(f);
    float bulb = smoothstep(0.43, 0.32, d);
    float halo = exp(-d * d * 5.0) * 0.4;
    float glint = smoothstep(0.13, 0.0, length(f - vec2(-0.13, 0.14)));
    vec3 col = v * (bulb + halo) + v * glint * 0.4;
    col += vec3(0.012, 0.012, 0.03);
    vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
    vec2 m = (uM - 0.5) * vec2(uAsp, 1.0);
    float r = length(p - m);
    float iris = smoothstep(0.17, 0.16, r);
    col = mix(col, texture2D(uTex, cover(vUv, uAsp, uVid)).rgb * 1.25, iris);
    col += vec3(1.0, 0.75, 0.3) * exp(-pow((r - 0.17) * 70.0, 2.0)) * 0.8;
    gl_FragColor = vec4(col, 1.0);
  }`,
});

videoBench({
  id: "m6",
  name: "Météo : pluie sur la vitre",
  clip: "meteo-dashboard",
  where: "Page Météo Dashboard. On lit son propre tableau de bord derrière une vitre embuée, qu'il faut essuyer pour voir la température.",
  how: "Gouttes calculées en grille : chacune réfracte l'image à l'envers, laisse une traînée, glisse. La buée floute tout sauf ce que votre curseur essuie, puis elle revient. Sur le site, le temps réel de Tours peut régler pluie, neige ou soleil.",
  cost: "Un shader, un petit canvas de buée. Météo réelle : une requête Open-Meteo sans clé.",
  hint: "Essuyez la buée avec le curseur. Le défilement règle l'intensité de la pluie.",
  loop: 12,
  pingpong: true,
  uniforms: () => {
    const fog = paint(256, 144, (g, w, h) => {
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h);
    }, { mips: false });
    return { uFog: { value: fog.tex }, _fog: { value: fog } };
  },
  frag: /* glsl */ `
  uniform sampler2D uFog;
  vec3 layer(vec2 uv, float t, float cols) {
    vec2 a = vec2(cols * uAsp, cols * 0.55);
    vec2 st = uv * a;
    float col = floor(st.x);
    float speed = 0.16 + 0.22 * hash(vec2(col, 3.1));
    st.y += t * speed + hash(vec2(col, 7.7)) * 4.0;
    vec2 id = floor(st);
    vec2 f = fract(st) - 0.5;
    float h = hash(id + 1.3);
    if (h < 0.62) return vec3(0.0);
    float x = (hash(id + 4.1) - 0.5) * 0.56 + sin(st.y * 7.0 + h * 6.0) * 0.04;
    float y = -0.12 + 0.18 * sin(t * 1.4 + h * 40.0);
    vec2 q = (f - vec2(x, y)) * vec2(1.25, 1.0 + 0.35 * step(0.0, f.y - y));
    float size = 0.13 + 0.12 * fract(h * 7.7);
    float d = length(q) / size;
    float drop = smoothstep(1.0, 0.82, d);
    vec2 n = q / size;
    float dome = sqrt(max(0.0, 1.0 - min(d * d, 1.0)));
    float tr = smoothstep(0.05, 0.01, abs(f.x - x)) * smoothstep(y + 0.06, 0.5, f.y) * step(y, f.y);
    return vec3(-n * dome * drop * 0.05, max(drop, tr * 0.22));
  }
  vec3 blur(vec2 uv) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.399;
      vec2 o = vec2(cos(a), sin(a)) * sqrt(float(i) + 0.5) * 0.0105;
      c += texture2D(uTex, cover(uv + o, uAsp, uVid)).rgb;
    }
    return c / 12.0;
  }
  void main() {
    float rain = 0.5 + uP * 0.5;
    vec3 l1 = layer(vUv, uT, 9.0);
    vec3 l2 = layer(vUv + 0.37, uT * 1.2, 16.0);
    vec3 l3 = layer(vUv + 0.71, uT * 0.8, 30.0);
    vec2 refr = l1.xy + l2.xy * 0.6 + l3.xy * 0.35;
    float wet = max(l1.z, max(l2.z, l3.z)) * rain;
    float clear = texture2D(uFog, vUv).r;
    vec3 sharp = texture2D(uTex, cover(vUv + refr * 2.2, uAsp, uVid)).rgb;
    vec3 soft = blur(vUv) * 0.8 + vec3(0.1, 0.13, 0.17);
    vec3 col = mix(soft, sharp * 1.08, clamp(clear + wet, 0.0, 1.0));
    col += vec3(0.85, 0.92, 1.0) * wet * clamp(dot(refr * 40.0, vec2(-0.5, 0.8)), 0.0, 1.0) * 0.5;
    gl_FragColor = vec4(col, 1.0);
  }`,
  setup(ctx, u) {
    const fog = u._fog.value;
    const g = fog.ctx;
    return {
      frame({ pointer }) {
        g.globalCompositeOperation = "source-over";
        g.fillStyle = "rgba(0,0,0,0.012)";
        g.fillRect(0, 0, 256, 144);
        if (pointer.inside) {
          g.globalCompositeOperation = "lighter";
          const x = pointer.u * 256;
          const y = (1 - pointer.v) * 144;
          const grad = g.createRadialGradient(x, y, 2, x, y, 30);
          grad.addColorStop(0, "rgba(255,255,255,0.9)");
          grad.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = grad;
          g.beginPath();
          g.arc(x, y, 30, 0, Math.PI * 2);
          g.fill();
        } else {
          g.globalCompositeOperation = "lighter";
          const x = pointer.u * 256;
          const y = (1 - pointer.v) * 144;
          g.fillStyle = "rgba(255,255,255,0.05)";
          g.beginPath();
          g.arc(x, y, 22, 0, Math.PI * 2);
          g.fill();
        }
        fog.tex.needsUpdate = true;
      },
      dispose() {
        fog.tex.dispose();
      },
    };
  },
});
