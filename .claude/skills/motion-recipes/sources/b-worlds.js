// Mondes sur mesure : W1 plan → maquette (B.A Immobilier), W2 fil physique (Au fil des images), W3 tableau à palettes (RATP)
import { add, THREE, getRenderer, clamp, smooth, lerp } from "./core.js";

const gsap = window.gsap;

// Plan de l'appartement : mêmes pièces que la scène actuelle du monde
const ROOMS = [
  { name: "Séjour", x: 0, z: 0, w: 6.2, d: 4.4, floor: 0x2b2e31 },
  { name: "Cuisine", x: 6.2, z: 0, w: 3.8, d: 2.6, floor: 0x3a342c },
  { name: "Chambre", x: 6.2, z: 2.6, w: 3.8, d: 3.8, floor: 0x2b2e31 },
  { name: "Salle de bain", x: 0, z: 4.4, w: 3.2, d: 2, floor: 0x24373a },
  { name: "Entrée", x: 3.2, z: 4.4, w: 3, d: 2, floor: 0x2b2e31 },
];

add({
  id: "w1",
  group: "Mondes sur mesure",
  name: "B.A Immobilier : du plan à la maquette",
  where: "Page B.A Immobilier, et méthode pour tout projet où un dessin devient un objet.",
  how: "Le plan d'architecte se trace trait par trait, les cotes s'affichent, puis les murs montent, le mobilier se pose et la caméra bascule de la vue de dessus vers la maquette. Les lignes turquoise restent visibles sur les arêtes : on garde le dessin dans la 3D.",
  cost: "Géométrie simple, moins de 3 Ko de données. Une version cuite dans Blender peut remplacer les boîtes sans changer le geste.",
  hint: "Défilez : plan, murs, maquette.",
  gl: true,
  loop: 12,
  pingpong: true,
  mount({ layer }) {
    const renderer = getRenderer();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x232527);
    const cam = new THREE.PerspectiveCamera(34, 1.7, 0.1, 100);
    const root = new THREE.Group();
    root.position.set(-5, 0, -3.2);
    scene.add(root);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x303438, 1.6));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.8);
    sun.position.set(8, 12, 6);
    scene.add(sun);

    const grid = new THREE.GridHelper(40, 40, 0x1fb8c4, 0x1fb8c4);
    grid.material.transparent = true;
    grid.material.opacity = 0.07;
    grid.position.set(5, -0.01, 3.2);
    root.add(grid);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e6, roughness: 0.8, transparent: true, opacity: 1 });
    const lineMat = new THREE.LineBasicMaterial({ color: 0x1fb8c4, toneMapped: false });
    const walls = [];
    const addWall = (x1, z1, x2, z2, delay) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const box = new THREE.BoxGeometry(len + 0.14, 1, 0.14);
      box.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(box, wallMat);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), lineMat);
      const holder = new THREE.Group();
      holder.add(mesh, edges);
      holder.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
      holder.rotation.y = Math.atan2(z1 - z2, x2 - x1);
      root.add(holder);
      walls.push({ holder, delay, mesh });
    };
    let k = 0;
    ROOMS.forEach((r) => {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), new THREE.MeshStandardMaterial({ color: r.floor, roughness: 0.9, transparent: true, opacity: 0 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(r.x + r.w / 2, 0.005, r.z + r.d / 2);
      root.add(floor);
      r.mesh = floor;
      [[r.x, r.z, r.x + r.w, r.z], [r.x + r.w, r.z, r.x + r.w, r.z + r.d], [r.x + r.w, r.z + r.d, r.x, r.z + r.d], [r.x, r.z + r.d, r.x, r.z]].forEach((w) => {
        addWall(...w, (k += 1) * 0.04);
      });
    });
    // Mobilier
    const furniture = [];
    const addBox = (x, z, w, d, h, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      m.position.set(x, h / 2, z);
      root.add(m);
      furniture.push(m);
    };
    addBox(1.8, 1.0, 2.6, 0.9, 0.45, 0x1fb8c4);
    addBox(1.8, 2.2, 1.2, 0.7, 0.3, 0xf2b97a);
    addBox(8.4, 4.8, 2.0, 1.8, 0.5, 0xe8e8e6);
    addBox(7.6, 0.5, 2.6, 0.6, 0.9, 0xf2b97a);
    addBox(1.2, 5.6, 1.5, 0.7, 0.5, 0xbfd8dc);

    layer.innerHTML = `
      <div class="w1">
        <h3>B.A IMMOBILIER</h3>
        <p class="mono">Mon tout premier site, réalisé pour le Bac</p>
        ${ROOMS.map((r) => `<span class="w1-room mono">${r.name}</span>`).join("")}
      </div>`;
    const labels = [...layer.querySelectorAll(".w1-room")];
    const v = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    const top = new THREE.Vector3(0, 19, 0.01);
    const side = new THREE.Vector3(9, 8.5, 12.5);
    let W = 1;
    let H = 1;
    return {
      frame({ p, t, pointer }) {
        const lift = smooth(0.2, 0.62, p);
        walls.forEach((w) => {
          const e = clamp((lift - w.delay * 0.7) / (1 - 0.7 * 0.5));
          w.holder.scale.y = 0.005 + Math.pow(e, 1.4) * 1.3;
          w.mesh.visible = e > 0.01;
        });
        const fur = smooth(0.62, 0.8, p);
        furniture.forEach((m, i) => {
          const e = clamp(fur * 1.6 - i * 0.12);
          m.visible = e > 0.01;
          m.scale.y = e;
          m.position.y = 0.25 * e;
        });
        ROOMS.forEach((r) => {
          r.mesh.material.opacity = smooth(0.32, 0.6, p);
        });
        const c = smooth(0.14, 0.86, p);
        camPos.copy(top).lerp(side, c);
        camPos.x += (pointer.u - 0.5) * 1.6 * c;
        camPos.y += (pointer.v - 0.5) * 1.2 * c;
        cam.position.copy(camPos);
        cam.lookAt(0, 0.3 * c, 0);
        cam.updateMatrixWorld();
        ROOMS.forEach((r, i) => {
          v.set(r.x + r.w / 2 - 5, lift * 1.5 + 0.1, r.z + r.d / 2 - 3.2).project(cam);
          labels[i].style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
        });
        grid.material.opacity = 0.07 + Math.sin(t * 0.8) * 0.01;
        renderer.render(scene, cam);
      },
      resize(w, h) {
        W = w;
        H = h;
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        renderer.toneMapping = THREE.NoToneMapping;
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
      },
    };
  },
});

add({
  id: "w2",
  group: "Mondes sur mesure",
  name: "Au fil des images : le fil est réel",
  where: "Page Au fil des images, votre premier client. Le fil de la scène actuelle est une courbe animée, il devient un objet physique.",
  how: "Une corde simulée (Verlet, 46 points) tendue entre deux clous. Les cadres y sont accrochés et se balancent avec leur inertie. Le fil réagit au curseur et à la vitesse de défilement ; on peut le tirer et le lâcher.",
  cost: "Canvas 2D, moins de 2 Ko. Les vraies photos de l'association remplaceront les vignettes.",
  hint: "Attrapez le fil, tirez, lâchez. Défilez vite pour le secouer.",
  loop: 8,
  pingpong: true,
  mount({ layer, pointer }) {
    layer.innerHTML = `<div class="w2"><canvas></canvas><h3>Au fil des images</h3></div>`;
    const canvas = layer.querySelector("canvas");
    const g = canvas.getContext("2d");
    const FILES = ["au-fil-des-images", "funfair", "celtic-la-riche-basket", "navy-bongo", "depths-of-hue"];
    const imgs = FILES.map((f) => {
      const im = new Image();
      im.src = `img/${f}.webp`;
      return im;
    });
    const COUNT = 46;
    let pts = [];
    let W = 1;
    let H = 1;
    let dpr = 1;
    let held = -1;
    const frames = [];
    const reset = () => {
      pts = [];
      const y0 = H * 0.2;
      for (let i = 0; i < COUNT; i += 1) {
        const x = -30 + (i / (COUNT - 1)) * (W + 60);
        const sag = Math.sin((i / (COUNT - 1)) * Math.PI) * 26;
        pts.push({ x, y: y0 + sag, px: x, py: y0 + sag, pin: i === 0 || i === COUNT - 1 });
      }
      frames.length = 0;
      FILES.forEach((f, i) => {
        frames.push({ at: 8 + i * 7.4, a: 0, v: 0, img: imgs[i], tilt: (i % 2 ? 1 : -1) * 0.05 });
      });
    };
    const seg = () => ((W + 60) / (COUNT - 1)) * 1.015;
    const step = (dt, push) => {
      pts.forEach((q, i) => {
        if (q.pin || i === held) return;
        const vx = (q.x - q.px) * 0.985;
        const vy = (q.y - q.py) * 0.985;
        q.px = q.x;
        q.py = q.y;
        q.x += vx + push * Math.sin(i * 0.5) * 0.4;
        q.y += vy + 0.42;
      });
      const rest = seg();
      for (let n = 0; n < 8; n += 1) {
        for (let i = 0; i < COUNT - 1; i += 1) {
          const a = pts[i];
          const b = pts[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const diff = (d - rest) / d / 2;
          if (!a.pin && i !== held) {
            a.x += dx * diff;
            a.y += dy * diff;
          }
          if (!b.pin && i + 1 !== held) {
            b.x -= dx * diff;
            b.y -= dy * diff;
          }
        }
      }
    };
    const onDown = () => {
      let best = -1;
      let dist = 46;
      pts.forEach((q, i) => {
        const d = Math.hypot(q.x - pointer.px, q.y - pointer.py);
        if (d < dist && !q.pin) {
          dist = d;
          best = i;
        }
      });
      held = best;
    };
    const onUp = () => {
      held = -1;
    };
    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    return {
      frame({ t, dt, vel, p }) {
        const push = vel * 2.4 + Math.sin(t * 1.3) * 0.08 + (p - 0.5) * 0.3;
        step(dt, push);
        if (held >= 0) {
          pts[held].x = pointer.px;
          pts[held].y = pointer.py;
        } else if (pointer.inside) {
          pts.forEach((q, i) => {
            if (q.pin) return;
            const d = Math.hypot(q.x - pointer.px, q.y - pointer.py);
            if (d < 70) q.x += ((q.x - pointer.px) / (d + 1)) * 0.8;
            if (i < 0) q.y += 0;
          });
        }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        g.fillStyle = "#3a2a1e";
        g.lineWidth = 1;
        [pts[0], pts[COUNT - 1]].forEach((q) => {
          g.beginPath();
          g.arc(q.x, q.y, 5, 0, Math.PI * 2);
          g.fill();
        });
        g.strokeStyle = "#ff7a59";
        g.lineWidth = 2.6;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < COUNT - 1; i += 1) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          const my = (pts[i].y + pts[i + 1].y) / 2;
          g.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        g.stroke();
        const fw = Math.min(170, W * 0.135);
        const fh = fw * 1.14;
        frames.forEach((f) => {
          const i = Math.floor(f.at);
          const q = pts[i];
          const r = pts[i + 1];
          const slope = Math.atan2(r.y - q.y, r.x - q.x);
          const ax = (q.x - q.px) * 0.018;
          f.v += (-f.a * 0.045 - ax - f.v * 0.04 + slope * 0.012);
          f.a += f.v;
          f.a = clamp(f.a, -0.9, 0.9);
          g.save();
          g.translate(q.x, q.y);
          g.rotate(f.a + f.tilt);
          g.fillStyle = "#2b1650";
          g.fillRect(-4, -8, 8, 22);
          g.shadowColor = "rgba(43,22,80,.28)";
          g.shadowBlur = 22;
          g.shadowOffsetY = 12;
          g.fillStyle = "#fffaf2";
          g.fillRect(-fw / 2, 10, fw, fh);
          g.shadowColor = "transparent";
          if (f.img.complete && f.img.naturalWidth) {
            const iw = fw - 18;
            const ih = fh - 44;
            const ar = f.img.naturalWidth / f.img.naturalHeight;
            const sh = f.img.naturalHeight;
            const sw = Math.min(f.img.naturalWidth, sh * (iw / ih));
            g.drawImage(f.img, (f.img.naturalWidth - sw) / 2, 0, sw, sh, -iw / 2, 19, iw, ih);
            if (ar < 0) g.restore();
          }
          g.restore();
        });
      },
      resize(w, h) {
        W = w;
        H = h;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        reset();
      },
      dispose() {
        canvas.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointerup", onUp);
      },
    };
  },
});

const BOARD = [
  ["CHATELET", "2"],
  ["NATION", "5"],
  ["LA DEFENSE", "8"],
];
const NEXT = [
  ["GARE DE LYON", "1"],
  ["BASTILLE", "3"],
  ["CONCORDE", "9"],
];
const ALPHA = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

add({
  id: "w3",
  group: "Mondes sur mesure",
  name: "RATP : le tableau à palettes",
  where: "Page RATP Maintenance Challenge. Un vrai tableau d'affichage mécanique plutôt qu'un cadre texte, et la ligne de métro qui se dessine au défilement.",
  how: "Chaque caractère est une palette en 3D CSS : elle tombe, découvre la suivante et claque à l'arrivée, avec un retard de colonne en colonne. Le texte reste lisible à tout moment car les palettes passent par l'alphabet réel.",
  cost: "HTML et CSS 3D, sans WebGL. Moins de 2 Ko, excellent sur mobile.",
  hint: "Le tableau change seul. Cliquez pour forcer la prochaine annonce.",
  scrub: false,
  mount({ layer }) {
    const COLS = 18;
    layer.innerHTML = `
      <div class="w3">
        <p class="mono w3-top">Prochains passages · Ligne 1</p>
        <div class="w3-board">${[0, 1, 2]
          .map(() => `<div class="w3-row">${Array.from({ length: COLS }, () => `<span class="flap"><i class="t"></i><i class="b"></i><i class="ft"></i><i class="fb"></i></span>`).join("")}</div>`)
          .join("")}</div>
        <svg class="w3-line" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true"><path d="M 10 30 H 990"/></svg>
      </div>`;
    const rows = [...layer.querySelectorAll(".w3-row")].map((r) => [...r.querySelectorAll(".flap")]);
    const state = rows.map((r) => r.map(() => " "));
    const flip = (flap, from, to, delay) => {
      const [t, b, ft, fb] = flap.children;
      t.textContent = to;
      b.textContent = from;
      ft.textContent = from;
      fb.textContent = to;
      gsap.fromTo(ft, { rotateX: 0 }, { rotateX: -90, duration: 0.07, ease: "power1.in", delay });
      gsap.fromTo(fb, { rotateX: 90 }, { rotateX: 0, duration: 0.08, ease: "power1.out", delay: delay + 0.07, onComplete: () => (b.textContent = to) });
    };
    const roll = (r, c, target, delay) => {
      const from = ALPHA.indexOf(state[r][c]);
      const to = ALPHA.indexOf(target);
      const steps = (to - from + ALPHA.length) % ALPHA.length;
      const hops = Math.min(steps, 7);
      for (let i = 1; i <= hops; i += 1) {
        const a = ALPHA[(to - (hops - i + 1) + ALPHA.length) % ALPHA.length];
        const z = i === hops ? target : ALPHA[(to - (hops - i) + ALPHA.length) % ALPHA.length];
        flip(rows[r][c], i === 1 ? state[r][c] : a, z, delay + i * 0.11);
      }
      state[r][c] = target;
    };
    const show = (data) => {
      data.forEach(([stop, min], r) => {
        const text = `${stop.padEnd(COLS - 6, " ")}${min.padStart(2, " ")} MIN`;
        [...text].forEach((ch, c) => roll(r, c, ch, r * 0.12 + c * 0.03));
      });
    };
    let flipIt = false;
    const next = () => {
      flipIt = !flipIt;
      show(flipIt ? NEXT : BOARD);
    };
    next();
    const timer = gsap.delayedCall(0, () => {});
    timer.kill();
    let call = gsap.delayedCall(5, function loop() {
      next();
      call = gsap.delayedCall(5, loop);
    });
    return {
      frame() {},
      click() {
        call.kill();
        next();
        call = gsap.delayedCall(6, function loop() {
          next();
          call = gsap.delayedCall(5, loop);
        });
      },
      dispose() {
        call.kill();
        rows.flat().forEach((f) => gsap.killTweensOf(f.children));
      },
    };
  },
});
