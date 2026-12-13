// Détails : P1 le pied de page qui tombe (physique), U1 les micro-interactions
import { add, clamp } from "./core.js";

const gsap = window.gsap;
const Matter = window.Matter;

add({
  id: "p1",
  group: "Détails",
  name: "Le nom tombe dans le pied de page",
  where: "Bas de l'accueil et de chaque page. Le grand nom gris, peu lisible et coupé par le HUD, devient l'interaction de fin de visite. C'est la physique de Zajno, mise au service de votre nom.",
  how: "Quand le pied de page entre à l'écran, les lettres de ARTHUR BRU tombent, rebondissent et s'empilent. On peut les attraper et les lancer. Les compétences peuvent suivre le même chemin.",
  cost: "Matter.js, ≈ 25 Ko gzip, chargé seulement à l'approche du pied de page. Mouvement réduit : le nom reste posé.",
  hint: "Attrapez une lettre et lancez-la. Cliquez dans le vide pour la relancer du haut.",
  scrub: false,
  mount({ layer, W, H }) {
    layer.innerHTML = `<div class="p1"><h3>Un projet en tête ?<em>Parlons-en.</em></h3><canvas></canvas></div>`;
    const canvas = layer.querySelector("canvas");
    const g = canvas.getContext("2d");
    const { Engine, Bodies, Composite, Body, Mouse, MouseConstraint } = Matter;
    const engine = Engine.create({ gravity: { x: 0, y: 1.25 } });
    let letters = [];
    let walls = [];
    let dpr = 1;
    let mouse = null;
    let mc = null;
    const NAME = "ARTHURBRU";
    const COLORS = ["#f3f0ea", "#f3f0ea", "#f3f0ea", "#f3f0ea", "#f3f0ea", "#f3f0ea", "#bc63ff", "#bc63ff", "#bc63ff"];
    const build = () => {
      Composite.clear(engine.world, false);
      const t = 60;
      walls = [
        Bodies.rectangle(W / 2, H + t / 2, W + 200, t, { isStatic: true }),
        Bodies.rectangle(-t / 2, H / 2, t, H * 4, { isStatic: true }),
        Bodies.rectangle(W + t / 2, H / 2, t, H * 4, { isStatic: true }),
      ];
      Composite.add(engine.world, walls);
      const size = Math.min(W / 6.6, H / 3.2);
      g.font = `800 ${size}px "Bricolage Grotesque"`;
      letters = [...NAME].map((ch, i) => {
        const m = g.measureText(ch);
        const w = m.width * 0.96;
        const h = size * 0.74;
        const b = Bodies.rectangle(W * (0.12 + (i / (NAME.length - 1)) * 0.76), -h - i * 120 - Math.random() * 60, w, h, {
          restitution: 0.32,
          friction: 0.6,
          density: 0.0016,
          chamfer: { radius: 6 },
          angle: (Math.random() - 0.5) * 0.7,
        });
        return { ch, b, w, h, size, color: COLORS[i] };
      });
      Composite.add(engine.world, letters.map((l) => l.b));
      mouse = Mouse.create(canvas);
      mouse.pixelRatio = 1;
      mc = MouseConstraint.create(engine, { mouse, constraint: { stiffness: 0.16, damping: 0.1, render: { visible: false } } });
      Composite.add(engine.world, mc);
    };
    return {
      frame({ dt }) {
        Engine.update(engine, Math.min(16.6, dt * 1000));
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        letters.forEach((l) => {
          g.save();
          g.translate(l.b.position.x, l.b.position.y);
          g.rotate(l.b.angle);
          g.font = `800 ${l.size}px "Bricolage Grotesque"`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = l.color;
          g.fillText(l.ch, 0, l.size * 0.04);
          g.restore();
        });
      },
      click(u, v, e) {
        if (mc && mc.body) return;
        const hit = Matter.Query.point(letters.map((l) => l.b), { x: u * W, y: (1 - v) * H });
        if (hit.length || (e && e.detail === 0)) return;
        const l = letters[Math.floor(Math.random() * letters.length)];
        Body.setPosition(l.b, { x: u * W, y: -80 });
        Body.setVelocity(l.b, { x: 0, y: 6 });
        Body.setAngularVelocity(l.b, (Math.random() - 0.5) * 0.3);
      },
      resize(w, h) {
        W = w;
        H = h;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        build();
      },
      dispose() {
        Composite.clear(engine.world, false);
        Engine.clear(engine);
        if (mouse) Mouse.clearSourceEvents(mouse);
      },
    };
  },
});

add({
  id: "u1",
  group: "Détails",
  name: "Micro-interactions",
  where: "Toute l'interface : curseur, boutons, liens, logo, compteurs, son. Ce sont les détails que l'on ne remarque pas consciemment, et qui font la différence entre propre et habité.",
  how: "Curseur qui épouse la forme de la cible au lieu de la survoler. Bouton dont le fond monte en courbe de niveau. Soulignement qui ondule comme une isoligne. Logo AB avec du caractère : ses deux lettres cachent une paire d'yeux dans leurs contreformes. Compteurs mécaniques à la place des chiffres qui défilent. Interrupteur de son avec une vraie forme d'onde.",
  cost: "CSS et GSAP, 2 à 3 Ko au total. Tout passe par un seul fichier de jetons de mouvement.",
  hint: "Survolez chaque élément.",
  scrub: false,
  mount({ layer, pointer }) {
    layer.innerHTML = `
      <div class="u1">
        <div class="u1-cell" data-c="Curseur qui épouse la cible">
          <div class="u1-row"><button class="u1-chip" data-snap>Projets</button><button class="u1-chip" data-snap>Compétences</button><button class="u1-chip" data-snap>Contact</button></div>
        </div>
        <div class="u1-cell" data-c="Remplissage en courbe de niveau">
          <button class="u1-fill"><svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"><path d=""/></svg><span>Voir le projet</span></button>
        </div>
        <div class="u1-cell" data-c="Lien : soulignement isoligne">
          <a class="u1-link" href="#u1" onclick="return false"><span>arthur.plfm@gmail.com</span><svg viewBox="0 0 260 10" preserveAspectRatio="none" aria-hidden="true"><path d=""/></svg></a>
        </div>
        <div class="u1-cell" data-c="Logo avec du caractère">
          <div class="u1-logo" aria-hidden="true"><svg viewBox="0 0 160 100"><text x="80" y="82" text-anchor="middle" class="m">AB</text><g id="u1-eyes"><circle cx="49" cy="62" r="6.5" class="p" id="u1-p1"/><circle cx="107" cy="39" r="6.5" class="p" id="u1-p2"/></g></svg></div>
        </div>
        <div class="u1-cell" data-c="Compteur mécanique">
          <div class="u1-odo mono" aria-label="23 projets"><span class="col"><i>0123456789</i></span><span class="col"><i>0123456789</i></span><b>projets</b></div>
        </div>
        <div class="u1-cell" data-c="Son : la forme d'onde répond">
          <button class="u1-sound" aria-pressed="false"><canvas width="240" height="64"></canvas><span class="mono">Son coupé</span></button>
        </div>
      </div>
      <div class="u1-cursor"><i></i></div>`;
    const root = layer.querySelector(".u1");
    const cursor = layer.querySelector(".u1-cursor");
    const box = () => root.getBoundingClientRect();
    gsap.set(cursor, { x: 100, y: 100, width: 34, height: 34, borderRadius: 40 });
    const snaps = [...root.querySelectorAll("[data-snap]")];
    let snapped = null;
    snaps.forEach((el) => {
      el.addEventListener("pointerenter", () => {
        snapped = el;
      });
      el.addEventListener("pointerleave", () => {
        snapped = null;
      });
    });
    // Remplissage du bouton : une isoligne qui monte
    const fillPath = root.querySelector(".u1-fill path");
    const fillBtn = root.querySelector(".u1-fill");
    let level = 0;
    let levelTo = 0;
    fillBtn.addEventListener("pointerenter", () => {
      levelTo = 1;
    });
    fillBtn.addEventListener("pointerleave", () => {
      levelTo = 0;
    });
    const linkPath = root.querySelector(".u1-link path");
    const link = root.querySelector(".u1-link");
    let amp = 0;
    let ampTo = 0;
    link.addEventListener("pointerenter", () => {
      ampTo = 1;
    });
    link.addEventListener("pointerleave", () => {
      ampTo = 0;
    });
    const p1 = root.querySelector("#u1-p1");
    const p2 = root.querySelector("#u1-p2");
    const eyes = root.querySelector("#u1-eyes");
    const blink = gsap.timeline({ repeat: -1, repeatDelay: 2.6 });
    blink.to(eyes, { scaleY: 0.06, transformOrigin: "50% 50%", duration: 0.07, ease: "power2.in" }).to(eyes, { scaleY: 1, duration: 0.13, ease: "power2.out" });
    const cols = [...root.querySelectorAll(".u1-odo .col i")];
    const odo = (value) => {
      const s = String(value).padStart(2, "0");
      cols.forEach((c, i) => gsap.to(c, { yPercent: (-Number(s[i]) * 100) / 10, duration: 1.2, ease: "expo.inOut", delay: i * 0.06 }));
    };
    odo(23);
    const odoTimer = gsap.delayedCall(4, function again() {
      odo(Math.random() > 0.5 ? 23 : 8);
      odoCall = gsap.delayedCall(3.6, again);
    });
    let odoCall = odoTimer;
    const sound = root.querySelector(".u1-sound");
    const sc = sound.querySelector("canvas").getContext("2d");
    let on = false;
    let energy = 0;
    sound.addEventListener("click", (e) => {
      e.stopPropagation();
      on = !on;
      sound.setAttribute("aria-pressed", String(on));
      sound.querySelector("span").textContent = on ? "Son actif" : "Son coupé";
    });
    return {
      frame({ t, dt }) {
        const b = box();
        if (snapped) {
          const r = snapped.getBoundingClientRect();
          gsap.to(cursor, { x: r.left - b.left - 5, y: r.top - b.top - 5, width: r.width + 10, height: r.height + 10, borderRadius: 14, duration: 0.3, ease: "power3.out", overwrite: "auto" });
        } else {
          gsap.to(cursor, { x: pointer.px - 17, y: pointer.py - 17, width: 34, height: 34, borderRadius: 40, duration: 0.35, ease: "power3.out", overwrite: "auto" });
        }
        level += (levelTo - level) * (1 - Math.exp(-dt * 7));
        let d = `M 0 80 L 0 ${(84 - level * 96).toFixed(1)}`;
        for (let x = 0; x <= 300; x += 12) {
          const y = 84 - level * 96 + Math.sin(x * 0.03 + t * 3) * 5 * Math.sin(level * Math.PI) + Math.sin(x * 0.075 - t * 2) * 3 * Math.sin(level * Math.PI);
          d += ` L ${x} ${y.toFixed(1)}`;
        }
        fillPath.setAttribute("d", `${d} L 300 80 Z`);
        fillBtn.classList.toggle("is-on", level > 0.5);
        amp += (ampTo - amp) * (1 - Math.exp(-dt * 8));
        let l = "M 0 5";
        for (let x = 0; x <= 260; x += 6) l += ` L ${x} ${(5 + Math.sin(x * 0.07 - t * 5) * 3.4 * amp).toFixed(2)}`;
        linkPath.setAttribute("d", l);
        const eye = root.querySelector(".u1-logo").getBoundingClientRect();
        const dx = pointer.px + b.left - (eye.left + eye.width / 2);
        const dy = pointer.py + b.top - (eye.top + eye.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, dist / 180) * 3.2;
        [p1, p2].forEach((c, i) => {
          c.setAttribute("cx", (i ? 107 : 49) + (dx / dist) * k);
          c.setAttribute("cy", (i ? 39 : 62) + (dy / dist) * k);
        });
        energy += ((on ? 1 : 0.04) - energy) * (1 - Math.exp(-dt * 5));
        sc.clearRect(0, 0, 240, 64);
        sc.strokeStyle = on ? "#63e6be" : "#a3a1b0";
        sc.lineWidth = 2;
        sc.beginPath();
        for (let x = 0; x <= 240; x += 3) {
          const env = Math.sin((x / 240) * Math.PI);
          const y = 32 + (Math.sin(x * 0.09 + t * 7) * 11 + Math.sin(x * 0.21 - t * 11) * 7 + Math.sin(x * 0.043 + t * 3) * 6) * env * energy;
          if (x === 0) sc.moveTo(x, y);
          else sc.lineTo(x, y);
        }
        sc.stroke();
        clamp(0);
      },
      dispose() {
        blink.kill();
        odoCall.kill();
        gsap.killTweensOf(cursor);
        gsap.killTweensOf(cols);
      },
    };
  },
});
