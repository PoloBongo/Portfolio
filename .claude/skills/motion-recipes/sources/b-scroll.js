// Chorégraphies de défilement : S1 le fil (SVG), S2 la fenêtre qui change de forme (shader + DOM)
import { add, quad, clip, NOISE, hexToVec, clamp, lerp, easeInOut, THREE } from "./core.js";

const gsap = window.gsap;

// Le trajet du fil : une isoligne qui s'échappe, souligne, encadre, sépare, dessine la manette, signe et ouvre sur le contact
const FIL = [
  "M -20 320 C 120 260 200 380 340 330 S 520 250 640 320 S 820 400 930 300",
  "C 985 250 985 390 900 420 C 760 470 420 420 120 470 C 30 490 20 560 110 590",
  "C 200 615 540 590 585 640 C 600 655 600 665 600 684",
  "L 600 1016 Q 600 1040 624 1040 L 876 1040 Q 900 1040 900 1016 L 900 684 Q 900 660 876 660 L 624 660 Q 600 660 600 684",
  "L 600 1010 C 600 1090 300 1080 110 1130 C 40 1150 30 1230 90 1260",
  "L 910 1260 C 980 1260 980 1400 910 1400 L 90 1400 C 20 1400 20 1540 90 1540 L 910 1540",
  "C 990 1540 980 1700 860 1740 C 760 1760 400 1760 300 1860",
  "C 340 1820 430 1830 500 1836 C 570 1830 660 1820 700 1860 C 770 1920 800 2060 780 2130 C 768 2180 710 2180 680 2130 C 650 2080 620 2050 580 2050 L 420 2050 C 380 2050 350 2080 320 2130 C 290 2180 232 2180 220 2130 C 200 2060 230 1920 300 1860",
  "C 230 1920 200 2060 220 2130 C 235 2200 160 2280 110 2320",
  "C 40 2460 180 2700 340 2720 L 450 2460 L 560 2720 C 520 2650 440 2620 390 2630 C 480 2610 590 2620 620 2620",
  "L 620 2460 C 720 2440 760 2540 640 2580 C 790 2570 800 2720 620 2720 L 620 2620 C 640 2740 800 2770 930 2700",
].join(" ");

add({
  id: "s1",
  group: "Chorégraphies",
  name: "Le fil",
  where: "Toute la page d'accueil. C'est le protagoniste qui manque : il relie le hero, le portrait, les projets, la manette et le contact, là où les sections se suivent aujourd'hui sans lien.",
  how: "Une seule courbe de niveau quitte le fond et devient le trait de la page : elle souligne, encadre, sépare, dessine la manette, signe AB et se termine en flèche vers le contact. La caméra suit la plume, chaque bloc apparaît quand le fil l'atteint. Idée reprise du point de Zajno, adaptée à vos isolignes.",
  cost: "SVG + DrawSVG et MotionPath (déjà dans gsap). Moins de 3 Ko. Sur mobile, un tracé dédié.",
  hint: "La molette ou le curseur font avancer le fil.",
  loop: 24,
  pingpong: true,
  mount({ layer }) {
    const faint = [...Array(9)]
      .map((_, i) => {
        const y = 40 + i * 62 + (i % 2) * 9;
        const a = 26 + (i * 13) % 38;
        return `<path class="s1-iso" d="M -20 ${y} C 120 ${y - a} 200 ${y + a} 340 ${y + 8} S 520 ${y - a} 640 ${y} S 820 ${y + a} 1020 ${y - 12}"/>`;
      })
      .join("");
    layer.innerHTML = `
      <svg class="s1" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
        <defs><linearGradient id="s1-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="2800">
          <stop offset="0" stop-color="#d9ff4a"/><stop offset=".22" stop-color="#63e6be"/><stop offset=".48" stop-color="#bc63ff"/>
          <stop offset=".72" stop-color="#ff5fa8"/><stop offset="1" stop-color="#f3f0ea"/></linearGradient></defs>
        <g class="s1-cam">
          ${faint}
          <g class="rev" data-y="0"><text x="60" y="190" class="s1-name">ARTHUR BRU</text></g>
          <g class="rev" data-y="300"><text x="62" y="438" class="s1-role">Développeur web</text></g>
          <g class="rev" data-y="600"><text x="60" y="720" class="s1-big">Web, IA</text><text x="60" y="790" class="s1-big">et jeu vidéo :</text><text x="60" y="860" class="s1-big s1-dim">trois métiers,</text><text x="60" y="930" class="s1-big s1-dim">un seul trait.</text></g>
          <image class="rev" data-y="640" href="img/arthur.webp" x="612" y="672" width="276" height="356" preserveAspectRatio="xMidYMid slice"/>
          <g class="rev" data-y="1240"><text x="90" y="1236" class="s1-row">01 · Projets web</text><text x="910" y="1236" class="s1-tag" text-anchor="end">08 projets</text></g>
          <g class="rev" data-y="1390"><text x="90" y="1376" class="s1-row">02 · IA &amp; automatisation</text><text x="910" y="1376" class="s1-tag" text-anchor="end">02 projets</text></g>
          <g class="rev" data-y="1530"><text x="90" y="1516" class="s1-row">03 · Jeu vidéo</text><text x="910" y="1516" class="s1-tag" text-anchor="end">13 projets</text></g>
          <g class="rev s1-pad" data-y="2120">
            <circle cx="620" cy="1920" r="15"/><circle cx="660" cy="1955" r="15"/><circle cx="580" cy="1955" r="15"/><circle cx="620" cy="1990" r="15"/>
            <path d="M 362 1910 h 26 v 30 h 30 v 26 h -30 v 30 h -26 v -30 h -30 v -26 h 30 z"/>
            <rect x="452" y="1890" width="96" height="40" rx="8"/><text x="500" y="1916" text-anchor="middle" class="s1-tag">PLAYER 1</text>
          </g>
          <g class="rev" data-y="2700"><text x="500" y="2860" text-anchor="middle" class="s1-big">Un projet en tête ?</text><text x="500" y="2930" text-anchor="middle" class="s1-serif">Parlons-en.</text></g>
          <path class="s1-glow" d="${FIL}"/>
          <path class="s1-line" d="${FIL}"/>
          <g class="s1-pen"><circle r="16"/><circle r="4.5"/></g>
        </g>
      </svg>`;
    const svg = layer.querySelector("svg");
    const cam = svg.querySelector(".s1-cam");
    const line = svg.querySelector(".s1-line");
    const glow = svg.querySelector(".s1-glow");
    const pen = svg.querySelector(".s1-pen");
    const revs = [...svg.querySelectorAll(".rev")].map((el) => ({ el, y: Number(el.dataset.y) }));
    const L = line.getTotalLength();
    const SAMPLES = 600;
    const maxY = new Float32Array(SAMPLES + 1);
    let top = -1e9;
    for (let i = 0; i <= SAMPLES; i += 1) {
      top = Math.max(top, line.getPointAtLength((i / SAMPLES) * L).y);
      maxY[i] = top;
    }
    [line, glow].forEach((path) => {
      path.style.strokeDasharray = `${L} ${L}`;
    });
    let vh = 560;
    let y = 0;
    return {
      frame({ p, dt }) {
        const d = L * clamp(p, 0.0005, 1);
        line.style.strokeDashoffset = L - d;
        glow.style.strokeDashoffset = L - d;
        const pt = line.getPointAtLength(d);
        pen.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
        const m = maxY[Math.round(p * SAMPLES)];
        revs.forEach((r) => r.el.classList.toggle("on", m >= r.y));
        const want = clamp(pt.y - vh * 0.48, 0, 2990 - vh);
        y += (want - y) * (1 - Math.exp(-dt * 7));
        cam.setAttribute("transform", `translate(0 ${(-y).toFixed(1)})`);
      },
      resize(w, h) {
        vh = (1000 * h) / w;
        svg.setAttribute("viewBox", `0 0 1000 ${vh.toFixed(1)}`);
      },
    };
  },
});

const CHAPTERS = [
  { clip: "funfair", name: "Funfair", sub: "Unreal 5.4 · 100 % Blueprint", bg: "#0b0d1c", ink: "#f3f0ea", acc: "#f4c430", shape: 0, c: [0.42, 0.0], s: [0.42, 0.42], side: "left" },
  { clip: "spacial-race", name: "Spacial Race", sub: "Physique Chaos · inversion de gravité", bg: "#e9e6df", ink: "#14161a", acc: "#ff7a1a", shape: 1, c: [-0.42, 0.02], s: [0.5, 0.36], side: "right" },
  { clip: "navy-bongo", name: "Navy Bongo", sub: "Unity · une semaine et demie", bg: "#f2b134", ink: "#0a2c4d", acc: "#0a2c4d", shape: 2, c: [0.46, -0.04], s: [0.29, 0.43], side: "left" },
  { clip: "depths-of-hue", name: "Depths Of Hue", sub: "Unity · lead tech", bg: "#031a1c", ink: "#e4fff4", acc: "#36e3a1", shape: 3, c: [0.0, 0.0], s: [0.8, 0.44], side: "bottom" },
];

add({
  id: "s2",
  group: "Chorégraphies",
  name: "Fenêtre qui change de forme",
  where: "Sélection de projets de l'accueil et hubs de catégorie, en remplacement de la grille de cartes. Un écran épinglé, un projet par chapitre.",
  how: "Une seule fenêtre traverse tout : elle glisse, se contracte et change de forme (cercle, octogone, arche, plein cadre), pendant que le fond bascule d'un coup de valeur (nuit, clair, or, abysses) par un bord en courbe de niveau. Titre, numéro et couleur changent ensemble. C'est le masque de Zajno, calculé en distance signée dans un shader.",
  cost: "Un shader, deux textures vidéo à la fois. Moins de 2 Ko. Repli mobile : même fenêtre, plein cadre, sans glissement latéral.",
  hint: "Molette : un cran par chapitre, la forme se lit à mi-chemin.",
  gl: true,
  loop: 16,
  pingpong: true,
  mount({ layer }) {
    const clips = CHAPTERS.map((c) => clip(c.clip));
    const u = {
      uT1: { value: null },
      uT2: { value: null },
      uA1: { value: 1.77 },
      uA2: { value: 1.77 },
      uAsp: { value: 1.7 },
      uC: { value: new THREE.Vector2() },
      uS: { value: new THREE.Vector2(0.4, 0.4) },
      uShapeA: { value: 0 },
      uShapeB: { value: 1 },
      uBlend: { value: 0 },
      uBgA: { value: new THREE.Vector3() },
      uBgB: { value: new THREE.Vector3() },
      uWipe: { value: 0 },
      uTime: { value: 0 },
      uLine: { value: new THREE.Vector3() },
    };
    const q = quad(
      /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uT1, uT2;
      uniform float uA1, uA2, uAsp, uShapeA, uShapeB, uBlend, uWipe, uTime;
      uniform vec2 uC, uS;
      uniform vec3 uBgA, uBgB, uLine;
      ${NOISE}
      float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      float sdOct(vec2 p, vec2 b) {
        float r = min(b.x, b.y) * 0.46;
        vec2 q = abs(p);
        return max(max(q.x - b.x, q.y - b.y), (q.x + q.y - (b.x + b.y - r)) * 0.7071);
      }
      float sdEllipse(vec2 p, vec2 b) { float k = min(b.x, b.y); return (length(p / b) - 1.0) * k; }
      float sdArch(vec2 p, vec2 b) {
        float r = b.x;
        float top = length(p - vec2(0.0, b.y - r)) - r;
        float body = sdRound(p + vec2(0.0, r * 0.5), vec2(b.x, b.y - r * 0.5), 0.02);
        return min(top, body);
      }
      float shape(float i, vec2 p, vec2 b) {
        if (i < 0.5) return sdEllipse(p, b);
        if (i < 1.5) return sdOct(p, b);
        if (i < 2.5) return sdArch(p, b);
        return sdRound(p, b, 0.03);
      }
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
        float n = field(p + vec2(0.3, -0.2));
        float lv = mix(-0.2, 1.3, uWipe);
        float wd = n + (p.x / uAsp) * 0.55 - lv + 0.25;
        float wm = smoothstep(fwidth(wd), -fwidth(wd), wd);
        vec3 col = mix(uBgA, uBgB, wm);
        float l = n * 20.0;
        float line = 1.0 - smoothstep(0.0, fwidth(l) * 1.5, abs(fract(l) - 0.5));
        col += (uLine - col) * line * 0.5 * exp(-abs(wd) * 7.0) * step(0.001, uWipe) * step(uWipe, 0.999);
        col = mix(col, uLine, exp(-abs(wd) * 240.0) * step(0.001, uWipe) * step(uWipe, 0.999));
        vec2 q = p - uC;
        float d = mix(shape(uShapeA, q, uS), shape(uShapeB, q, uS), uBlend);
        float aa = fwidth(d) * 1.2;
        float inside = smoothstep(aa, -aa, d);
        vec2 w = q / (2.0 * uS);
        float ww = uS.x / uS.y;
        vec2 win = w * 0.96 + 0.5;
        float vn = field(p * 1.4 + 2.0);
        float vm = smoothstep(uBlend - 0.08, uBlend + 0.08, vn * 0.9 + 0.08);
        vec3 a = texture2D(uT1, cover(win, ww, uA1)).rgb;
        vec3 b = texture2D(uT2, cover(win, ww, uA2)).rgb;
        vec3 v = mix(b, a, vm);
        v *= 0.92 + 0.08 * smoothstep(0.5, 0.0, length(w));
        col = mix(col, v, inside);
        col = mix(col, uLine, exp(-abs(d) * 260.0) * 0.8);
        gl_FragColor = vec4(col, 1.0);
      }`,
      u
    );
    layer.innerHTML = `
      <div class="s2">
        <ol class="s2-rail mono">${CHAPTERS.map((c, i) => `<li>0${i + 1} ${c.name}</li>`).join("")}</ol>
        ${CHAPTERS.map(
          (c, i) => `<div class="s2-copy s2-${c.side}" data-i="${i}">
            <p class="mono s2-num">0${i + 1} / 0${CHAPTERS.length}</p>
            <h3>${[...c.name].map((ch) => `<span><i>${ch === " " ? "&nbsp;" : ch}</i></span>`).join("")}</h3>
            <p class="s2-sub mono">${c.sub}</p>
          </div>`
        ).join("")}
      </div>`;
    const root = layer.querySelector(".s2");
    const copies = [...root.querySelectorAll(".s2-copy")];
    const rail = [...root.querySelectorAll(".s2-rail li")];
    let shown = -1;
    const showCopy = (i) => {
      if (i === shown) return;
      const prev = copies[shown];
      shown = i;
      const c = CHAPTERS[i];
      root.style.setProperty("--ink", c.ink);
      root.style.setProperty("--acc", c.acc);
      rail.forEach((li, k) => li.classList.toggle("on", k === i));
      if (prev) {
        gsap.killTweensOf(prev.querySelectorAll("i"));
        gsap.to(prev.querySelectorAll("i"), { yPercent: -110, duration: 0.4, ease: "power3.in", stagger: 0.012 });
        gsap.to(prev.querySelectorAll(".mono"), { autoAlpha: 0, duration: 0.25 });
      }
      const next = copies[i];
      gsap.killTweensOf(next.querySelectorAll("i"));
      gsap.fromTo(next.querySelectorAll("i"), { yPercent: 110 }, { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.022, delay: 0.14 });
      gsap.fromTo(next.querySelectorAll(".mono"), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.6, delay: 0.3, ease: "power3.out" });
    };
    gsap.set(root.querySelectorAll(".s2-copy i"), { yPercent: 110 });
    gsap.set(root.querySelectorAll(".s2-copy .mono"), { autoAlpha: 0 });
    return {
      frame({ p, t }) {
        const pos = p * (CHAPTERS.length - 1);
        const i = Math.min(CHAPTERS.length - 2, Math.floor(pos));
        const f = pos - i;
        const e = easeInOut(clamp((f - 0.2) / 0.6));
        const a = CHAPTERS[i];
        const b = CHAPTERS[i + 1];
        const dip = Math.sin(e * Math.PI) * 0.42;
        u.uC.value.set(lerp(a.c[0], b.c[0], e) * (u.uAsp.value / 1.78), lerp(a.c[1], b.c[1], e));
        u.uS.value.set(lerp(a.s[0], b.s[0], e) * (1 - dip) * (b.shape === 3 && e > 0.5 ? lerp(1, (u.uAsp.value / 1.78) * 1.02, (e - 0.5) * 2) : 1), lerp(a.s[1], b.s[1], e) * (1 - dip));
        u.uShapeA.value = a.shape;
        u.uShapeB.value = b.shape;
        u.uBlend.value = e;
        u.uBgA.value.copy(hexToVec(a.bg));
        u.uBgB.value.copy(hexToVec(b.bg));
        u.uLine.value.copy(hexToVec(e < 0.5 ? a.acc : b.acc));
        u.uWipe.value = e;
        u.uT1.value = clips[i].tex;
        u.uA1.value = clips[i].aspect;
        u.uT2.value = clips[i + 1].tex;
        u.uA2.value = clips[i + 1].aspect;
        u.uTime.value = t;
        q.draw();
        showCopy(Math.round(i + e));
      },
      resize(w, h) {
        u.uAsp.value = w / h;
      },
      dispose() {
        q.dispose();
        gsap.killTweensOf("*");
      },
    };
  },
});
