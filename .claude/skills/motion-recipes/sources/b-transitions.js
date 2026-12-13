// Transitions : T1 crue topographique (shader), T2 carte → monde (élément partagé, DOM + GSAP)
import { add, quad, clip, paint, NOISE, hexToVec, THREE } from "./core.js";

const gsap = window.gsap;

// Page d'accueil peinte, pour que la crue parte d'une vraie composition
function homePage() {
  return paint(1600, 900, (g, w, h) => {
    g.fillStyle = "#0a0a0f";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f3f0ea";
    g.font = '800 236px "Bricolage Grotesque"';
    g.textBaseline = "alphabetic";
    if ("letterSpacing" in g) g.letterSpacing = "-8px";
    g.fillText("ARTHUR BRU", 60, 400);
    if ("letterSpacing" in g) g.letterSpacing = "0px";
    g.fillStyle = "#d9ff4a";
    g.font = '800 66px "Bricolage Grotesque"';
    g.fillText("DÉVELOPPEUR WEB", 64, 520);
    g.fillStyle = "#a3a1b0";
    g.font = '500 26px "JetBrains Mono"';
    g.fillText("INTERFACES REACT, NEXT.JS & VUE, RAPIDES ET ACCESSIBLES", 64, 580);
    g.fillStyle = "#bc63ff";
    g.beginPath();
    g.roundRect(64, 720, 300, 84, 42);
    g.fill();
    g.fillStyle = "#0a0a0f";
    g.font = '700 30px "Bricolage Grotesque"';
    g.fillText("Mes compétences", 104, 773);
  });
}

add({
  id: "t1",
  group: "Transitions",
  name: "Crue topographique",
  where: "Remplace le rideau à cinq colonnes sur tout le site : sortie du préloader, navigation entre pages, retour à l'accueil. Les 17 transitions signature des mondes restent pour l'entrée dans un projet.",
  how: "Un seul shader. Le bruit des isolignes du fond devient un terrain ; un niveau d'eau monte depuis le clic et découvre la page suivante. Les courbes de niveau s'allument à l'approche du front, l'image se réfracte sur la ligne d'eau.",
  cost: "≈ 1 Ko gzip, dans le canvas de fond déjà présent. 60 i/s sur la Radeon RX 6600, à valider sur mobile milieu de gamme.",
  hint: "Cliquez dans le cadre : la crue repart de ce point. La molette la pilote à la main.",
  gl: true,
  loop: 6.5,
  mount({ layer }) {
    const home = homePage();
    const pages = [
      { label: "Accueil", tex: home.tex, aspect: home.aspect, color: "#bc63ff" },
      { label: "Funfair", ...pick("funfair"), color: "#f4c430" },
      { label: "Depths Of Hue", ...pick("depths-of-hue"), color: "#36e3a1" },
      { label: "Spacial Race", ...pick("spacial-race"), color: "#ff7a1a" },
    ];
    function pick(name) {
      const c = clip(name);
      return { get tex() { return c.tex; }, get aspect() { return c.aspect; } };
    }
    let i = 0;
    const u = {
      uA: { value: null },
      uB: { value: null },
      uAA: { value: 1.77 },
      uBA: { value: 1.77 },
      uAsp: { value: 1.7 },
      uP: { value: 0 },
      uO: { value: new THREE.Vector2(-0.3, -0.1) },
      uC: { value: new THREE.Vector3() },
    };
    const q = quad(
      /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uA, uB;
      uniform float uAA, uBA, uAsp, uP;
      uniform vec2 uO;
      uniform vec3 uC;
      ${NOISE}
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
        float n = field(p);
        float r = length(p - uO) / (0.72 * length(vec2(uAsp, 1.0)));
        float h = mix(n, r, 0.6);
        float d = h - mix(-0.1, 1.05, uP);
        vec2 g = vec2(dFdx(h), dFdy(h));
        g /= length(g) + 1e-5;
        float band = exp(-abs(d) * 22.0);
        vec2 off = g * band * 0.05;
        vec2 ua = cover((vUv - 0.5) / (1.0 + 0.07 * uP) + 0.5 + off, uAsp, uAA);
        vec2 ub = cover((vUv - 0.5) / (1.09 - 0.09 * uP) + 0.5 - off * 0.7, uAsp, uBA);
        vec3 a = texture2D(uA, ua).rgb;
        float ca = band * 0.016;
        vec3 b = vec3(texture2D(uB, ub + g * ca).r, texture2D(uB, ub).g, texture2D(uB, ub - g * ca).b);
        float w = fwidth(d) * 1.4;
        float m = smoothstep(w, -w, d);
        a *= 1.0 - 0.6 * exp(-max(d, 0.0) * 9.0);
        vec3 col = mix(a, b, m);
        float l = n * 15.0;
        float fw = fwidth(l);
        float line = 1.0 - smoothstep(0.0, fw * 1.6, abs(fract(l) - 0.5));
        float major = 1.0 - smoothstep(0.0, fw * 0.25 * 3.0, abs(fract(l * 0.25) - 0.5));
        float ahead = exp(-max(d, 0.0) * 6.5) * step(0.0, d);
        float behind = exp(min(d, 0.0) * 15.0) * step(d, 0.0);
        col += uC * (line * 0.5 + major * 0.8) * ahead;
        col += mix(uC, vec3(1.0), 0.4) * (line * 0.32 + major * 0.32) * behind;
        col += mix(uC, vec3(1.0), 0.45) * exp(-abs(d) * 260.0) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }`,
      u
    );
    layer.innerHTML = `<div class="tag" id="t1-tag"></div>`;
    const tag = layer.querySelector("#t1-tag");
    const apply = () => {
      const a = pages[i];
      const b = pages[(i + 1) % pages.length];
      tag.textContent = `${a.label} → ${b.label}`;
      u.uC.value.copy(hexToVec(b.color));
    };
    apply();
    return {
      frame({ p }) {
        const a = pages[i];
        const b = pages[(i + 1) % pages.length];
        u.uA.value = a.tex;
        u.uAA.value = a.aspect;
        u.uB.value = b.tex;
        u.uBA.value = b.aspect;
        u.uP.value = p;
        q.draw();
      },
      wrap() {
        i = (i + 1) % pages.length;
        apply();
      },
      click(cu, cv) {
        u.uO.value.set((cu - 0.5) * u.uAsp.value, cv - 0.5);
      },
      resize(w, h) {
        u.uAsp.value = w / h;
      },
      dispose() {
        q.dispose();
        home.tex.dispose();
      },
    };
  },
});

const WORLDS = [
  { id: "funfair", t: "Funfair", tag: "Unreal 5.4 · Blueprint", line: "Une fête foraine interactive, 100 % Blueprint.", bg: "#0b0d1c", accent: "#f4c430", font: '"Bevan", serif' },
  { id: "navy-bongo", t: "Navy Bongo", tag: "Unity · C#", line: "Un jeu de bateaux conçu en une semaine et demie.", bg: "#0a2c4d", accent: "#f2b134", font: '"Cinzel", serif' },
  { id: "spacial-race", t: "Spacial Race", tag: "Unreal 5.4 · Chaos", line: "Une course basée sur la physique, avec inversion de gravité.", bg: "#14161a", accent: "#ff7a1a", font: '"Chakra Petch", sans-serif' },
  { id: "depths-of-hue", t: "Depths Of Hue", tag: "Unity · Lead tech", line: "Un jeu mobile narratif d'énigmes sous-marines.", bg: "#031a1c", accent: "#36e3a1", font: '"Cormorant", serif' },
  { id: "shadow-scholar", t: "Shadow Scholar", tag: "Unity · Infiltration", line: "Un jeu narratif d'infiltration et d'enquête.", bg: "#03050f", accent: "#e5566d", font: '"Anton", sans-serif' },
  { id: "stay-soul", t: "Stay Soul", tag: "Game Jam · 42 h", line: "Un jeu créé en 42 h, thème « Jeux d'enfants ».", bg: "#07050c", accent: "#a99ad6", font: '"Bricolage Grotesque", sans-serif' },
];

add({
  id: "t2",
  group: "Transitions",
  name: "Carte → monde",
  where: "Du clic sur une carte de projet (accueil, hubs) à la page projet. C'est le maillon qui manque : aujourd'hui le visuel disparaît puis réapparaît ailleurs.",
  how: "Élément partagé : la vignette reste le même objet du début à la fin, sa forme change en route (rectangle, presque cercle, plein cadre) et sa vidéo démarre pendant le trajet. Le titre vole de la carte à sa place dans le hero, le fond prend la couleur du monde.",
  cost: "GSAP Flip, déjà dans le bundle. Compatible avec les View Transitions du site.",
  hint: "Cliquez sur une carte, puis sur « Retour ». Sans clic, la démonstration tourne seule.",
  scrub: false,
  mount({ layer, reduced }) {
    layer.innerHTML = `
      <div class="t2">
        <div class="t2-grid">
          ${WORLDS.map(
            (w, i) => `<button class="t2-card" type="button" data-i="${i}">
              <span class="t2-media"><img src="img/${w.id}.webp" alt=""></span>
              <span class="t2-name">${w.t}</span>
              <span class="t2-tag mono">${w.tag}</span>
            </button>`
          ).join("")}
        </div>
        <div class="t2-ghost"><video muted loop playsinline preload="auto"></video><i></i></div>
        <div class="t2-hero">
          <h3 class="t2-title"></h3>
          <p class="t2-line"></p>
          <p class="t2-tags mono"></p>
          <button class="t2-back mono" type="button">← Retour</button>
        </div>
      </div>`;
    const root = layer.querySelector(".t2");
    const cards = [...root.querySelectorAll(".t2-card")];
    const ghost = root.querySelector(".t2-ghost");
    const video = ghost.querySelector("video");
    const title = root.querySelector(".t2-title");
    const line = root.querySelector(".t2-line");
    const tags = root.querySelector(".t2-tags");
    const back = root.querySelector(".t2-back");
    gsap.set([ghost, title, line, tags, back], { autoAlpha: 0 });
    let tl = null;
    let open = -1;
    let user = false;
    let idle = null;

    const show = (i) => {
      const w = WORLDS[i];
      const card = cards[i];
      const box = root.getBoundingClientRect();
      const media = card.querySelector(".t2-media").getBoundingClientRect();
      const name = card.querySelector(".t2-name");
      const nameBox = name.getBoundingClientRect();
      video.poster = `img/${w.id}.webp`;
      video.src = `clips/${w.id}.mp4`;
      video.play().catch(() => {});
      title.textContent = w.t;
      title.style.fontFamily = w.font;
      title.style.color = "#f3f0ea";
      line.textContent = w.line;
      tags.textContent = w.tag;
      tags.style.color = w.accent;
      gsap.set(title, { clearProps: "transform" });
      const end = title.getBoundingClientRect();
      const s = nameBox.height / end.height;
      const dx = nameBox.left - end.left;
      const dy = nameBox.top - end.top;
      const others = cards.filter((c) => c !== card);
      const dur = reduced ? 0.01 : 1.15;
      tl = gsap.timeline({ defaults: { ease: "expo.inOut" } });
      tl.set(ghost, { autoAlpha: 1, left: media.left - box.left, top: media.top - box.top, width: media.width, height: media.height, borderRadius: 12 }, 0)
        .to(others, { autoAlpha: 0, scale: 0.92, duration: 0.5, ease: "power3.in", stagger: { each: 0.03, from: i } }, 0)
        .to(card, { autoAlpha: 0, duration: 0.01 }, 0.02)
        .to(root, { backgroundColor: w.bg, duration: 0.7, ease: "power2.inOut" }, 0.1)
        .to(ghost, { left: 0, top: 0, width: box.width, height: box.height, duration: dur }, 0.1)
        .to(ghost, { borderRadius: "48%", duration: dur * 0.5, ease: "power2.in" }, 0.1)
        .to(ghost, { borderRadius: 0, duration: dur * 0.5, ease: "power2.out" }, 0.1 + dur * 0.5)
        .fromTo(video, { scale: 1.3 }, { scale: 1, duration: dur + 0.2 }, 0.1)
        .fromTo(title, { autoAlpha: 1, x: dx, y: dy, scale: s, transformOrigin: "0 0" }, { x: 0, y: 0, scale: 1, duration: dur }, 0.1)
        .fromTo(line, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.95)
        .fromTo(tags, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out" }, 1.02)
        .fromTo(back, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: "none" }, 1.15);
      open = i;
    };
    const hide = () => {
      if (!tl) return;
      const old = tl;
      old.eventCallback("onReverseComplete", () => {
        gsap.set(cards, { clearProps: "all" });
        video.pause();
      });
      old.timeScale(1.25).reverse();
      open = -1;
    };

    let next = 0;
    const demo = () => {
      if (user) return;
      if (open < 0) {
        show(next);
        next = (next + 1) % WORLDS.length;
        idle = gsap.delayedCall(4.2, demo);
      } else {
        hide();
        idle = gsap.delayedCall(2.2, demo);
      }
    };
    if (!reduced) idle = gsap.delayedCall(1.4, demo);

    const onClick = (e) => {
      user = true;
      if (idle) idle.kill();
      const card = e.target.closest(".t2-card");
      if (card && open < 0) show(Number(card.dataset.i));
      else if (e.target.closest(".t2-back")) hide();
    };
    root.addEventListener("click", onClick);

    return {
      frame() {},
      dispose() {
        if (idle) idle.kill();
        if (tl) tl.kill();
        root.removeEventListener("click", onClick);
        video.pause();
        video.removeAttribute("src");
      },
    };
  },
});
