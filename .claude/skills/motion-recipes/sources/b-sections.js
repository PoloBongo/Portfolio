// Sections de l'accueil : C1 l'écran des commandes (compétences), K2 le nom se replie en logo
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { add, THREE, isolinesBackdrop, clamp, smooth, getRenderer } from "./core.js";
import { buildController } from "./controller.js";

const GROUPS = [
  { key: "web", match: "bumper", label: "Gâchettes", title: "Web", tags: "React · Next.js · TypeScript · Vue · PHP", count: "08 projets", color: "#d9ff4a", anchor: "bumpers" },
  { key: "ai", match: "screen", label: "Écran", title: "IA et agents", tags: "LLM · RAG · MCP · LangChain · n8n · Qdrant", count: "02 projets", color: "#63e6be", anchor: "screen" },
  { key: "tools", match: "stick", label: "Sticks", title: "Données et outils", tags: "Python · MySQL · Git · DevOps", count: "4 outils", color: "#6fb7ff", anchor: "sticks" },
  { key: "game", match: "face", label: "A B X Y", title: "Jeu vidéo", tags: "Unity · Unreal · C++ · C# · Lua", count: "13 projets", color: "#ff5fa8", anchor: "face" },
];

add({
  id: "c1",
  group: "Sections",
  name: "Compétences : l'écran des commandes",
  where: "Section Compétences de l'accueil. Aujourd'hui : 28 tuiles sur 2 300 px, toutes au même niveau, et une manette décorative à côté. Ici la manette devient l'interface.",
  how: "La section reprend l'écran « Commandes » d'un jeu : chaque zone de la manette correspond à un domaine. Survoler une ligne fait sortir la pièce et la relie à la ligne par un trait ; survoler une pièce fait l'inverse. Chaque ligne mène à ses projets. Une vraie manette branchée peut piloter l'écran (API Gamepad), c'est votre double métier en un geste.",
  cost: "Réutilise la manette et les annotations existantes. Texte réel et cliquable, rien de caché aux lecteurs d'écran. Gamepad : ≈ 1 Ko.",
  hint: "Survolez les lignes. Branchez une manette : les boutons répondent si le navigateur l'autorise.",
  gl: true,
  scrub: false,
  mount({ layer, W, H }) {
    const renderer = getRenderer();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1.7, 0.1, 100);
    cam.position.set(0, 0, 18);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.5;
    pmrem.dispose();
    const iso = isolinesBackdrop([0.74, 0.39, 1], 0.5);
    scene.add(iso.mesh);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(5, 7, 9);
    const rim = new THREE.DirectionalLight(0xb98cff, 3.6);
    rim.position.set(-7, 5, -5);
    scene.add(key, rim);
    const pad = buildController();
    const holder = new THREE.Group();
    holder.add(pad.root);
    scene.add(holder);

    layer.innerHTML = `
      <div class="c1">
        <svg class="c1-lead" aria-hidden="true"><path/><circle r="4"/></svg>
        <div class="c1-panel">
          <p class="mono c1-head">Options · Commandes</p>
          <ul>${GROUPS.map(
            (g) => `<li><a href="#c1" data-key="${g.key}" style="--c:${g.color}">
              <span class="mono c1-key">${g.label}</span>
              <span class="c1-title">${g.title}</span>
              <span class="c1-tags">${g.tags}</span>
              <span class="mono c1-count">${g.count}</span>
            </a></li>`
          ).join("")}</ul>
          <p class="mono c1-pad" id="c1-pad">Aucune manette détectée</p>
        </div>
      </div>`;
    const rows = [...layer.querySelectorAll(".c1-panel a")];
    const leadPath = layer.querySelector(".c1-lead path");
    const leadDot = layer.querySelector(".c1-lead circle");
    const padLabel = layer.querySelector("#c1-pad");
    let current = 0;
    let user = -10;
    let w = W;
    let h = H;
    let holdUntil = 0;
    const onEnter = (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      current = rows.indexOf(a);
      holdUntil = performance.now() + 5000;
    };
    const onClick = (e) => {
      if (e.target.closest("a")) e.preventDefault();
    };
    layer.addEventListener("pointerover", onEnter);
    layer.addEventListener("click", onClick);
    const v = new THREE.Vector3();
    const amounts = GROUPS.map(() => 0);
    const BUTTON_TO_GROUP = { 4: 0, 5: 0, 8: 1, 9: 1, 10: 2, 11: 2, 0: 3, 1: 3, 2: 3, 3: 3 };
    return {
      frame({ t, dt, pointer }) {
        iso.uniforms.uTime.value = t;
        if (performance.now() > holdUntil && t - user > 3.2) {
          current = (current + 1) % GROUPS.length;
          user = t;
        }
        const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
        if (pads[0]) {
          padLabel.textContent = `Manette détectée : ${pads[0].id.slice(0, 34)}`;
          pads[0].buttons.forEach((b, i) => {
            if (b.pressed && BUTTON_TO_GROUP[i] !== undefined) {
              current = BUTTON_TO_GROUP[i];
              holdUntil = performance.now() + 3000;
            }
          });
          holder.rotation.y += (pads[0].axes[0] || 0) * 0.04;
        }
        rows.forEach((r, i) => r.classList.toggle("on", i === current));
        const yaw = -0.34 + (pointer.u - 0.5) * 0.45;
        const pitch = -0.3 + (0.5 - pointer.v) * 0.25;
        holder.rotation.set(pitch, yaw, 0.05);
        pad.parts.forEach((part) => {
          part.hoverTarget = GROUPS[current].match && part.name.startsWith(GROUPS[current].match) ? 1 : 0;
        });
        pad.update(dt, t, { explode: 0 });
        GROUPS.forEach((g, i) => {
          amounts[i] += ((i === current ? 1 : 0) - amounts[i]) * (1 - Math.exp(-dt * 9));
          pad.parts.forEach((part) => {
            if (part.name.startsWith(g.match)) part.object.position.addScaledVector(part.ex, 0.3 * amounts[i]);
          });
        });
        renderer.render(scene, cam);
        pad.anchors[GROUPS[current].anchor].getWorldPosition(v);
        v.project(cam);
        const x = (v.x * 0.5 + 0.5) * w;
        const y = (-v.y * 0.5 + 0.5) * h;
        const box = rows[current].getBoundingClientRect();
        const root = layer.getBoundingClientRect();
        const rx = box.left - root.left;
        const ry = box.top - root.top + box.height / 2;
        const mid = (x + rx) / 2;
        leadPath.setAttribute("d", `M ${x.toFixed(1)} ${y.toFixed(1)} C ${mid.toFixed(1)} ${y.toFixed(1)} ${mid.toFixed(1)} ${ry.toFixed(1)} ${rx.toFixed(1)} ${ry.toFixed(1)}`);
        leadPath.style.stroke = GROUPS[current].color;
        leadDot.setAttribute("cx", x.toFixed(1));
        leadDot.setAttribute("cy", y.toFixed(1));
        leadDot.style.fill = GROUPS[current].color;
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
        cam.aspect = nw / nh;
        cam.updateProjectionMatrix();
        iso.uniforms.uAsp.value = nw / nh;
        const world = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * 18 * cam.aspect;
        const narrow = nw < 700;
        holder.position.set(narrow ? 0 : -world * 0.27, narrow ? 3 : -0.2, 0);
        holder.scale.setScalar(((narrow ? world * 0.7 : world * 0.42)) / 8.3);
      },
      dispose() {
        layer.removeEventListener("pointerover", onEnter);
        layer.removeEventListener("click", onClick);
        pad.dispose();
        env.dispose();
        renderer.toneMapping = THREE.NoToneMapping;
      },
    };
  },
});

add({
  id: "k2",
  group: "Sections",
  name: "Le nom se replie en logo",
  where: "Sortie du hero. Aujourd'hui le nom s'efface en glissant (opacité 0,15). Ici il ne disparaît pas : il devient le logo de la barre de navigation.",
  how: "Au défilement, les lettres intérieures se referment, le A et le B glissent et rétrécissent jusqu'au logo en haut à gauche. C'est le principe de transformation de Zajno : un objet ne sort jamais de scène, il change de rôle. La continuité dit au visiteur que le site se souvient de lui.",
  cost: "Transformations seules, moins de 1 Ko, aucune mise en page recalculée.",
  hint: "Défilez lentement.",
  loop: 7,
  pingpong: true,
  mount({ layer }) {
    const NAME = "ARTHUR BRU";
    layer.innerHTML = `
      <div class="k2">
        <div class="k2-nav"><span class="k2-slot"></span><span class="mono">Menu</span></div>
        <h3 class="k2-name">${[...NAME].map((c) => `<span>${c === " " ? "&nbsp;" : c}</span>`).join("")}</h3>
        <div class="k2-next"><p class="mono">À propos</p><p class="k2-text">Développeur web et IA, en Master à Gaming Campus.</p></div>
      </div>`;
    const root = layer.querySelector(".k2");
    const nameEl = root.querySelector(".k2-name");
    const spans = [...nameEl.querySelectorAll("span")];
    const slot = root.querySelector(".k2-slot");
    const next = root.querySelector(".k2-next");
    const iA = 0;
    const iB = 7;
    let base = [];
    let target = null;
    let size = 100;
    const measure = () => {
      spans.forEach((s) => {
        s.style.transform = "";
        s.style.opacity = "";
      });
      const box = root.getBoundingClientRect();
      base = spans.map((s) => {
        const r = s.getBoundingClientRect();
        return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      });
      const r = slot.getBoundingClientRect();
      target = { x: r.left - box.left, y: r.top - box.top, h: r.height };
    };
    return {
      frame({ p }) {
        if (!target) return;
        const scale = (target.h * 1.12) / size;
        spans.forEach((s, i) => {
          const b = base[i];
          const key = i === iA || i === iB;
          const delay = Math.abs(i - 3.5) * 0.035;
          const e = smooth(delay, 0.5 + delay, p);
          if (key) {
            const m = smooth(0.18, 0.86, p);
            const tx = target.x + (i === iB ? base[iA].w * scale * 1.02 : 0) + 8;
            const dx = (tx - b.x) * m;
            const dy = (target.y - b.y) * m;
            const k = 1 + (scale - 1) * m;
            s.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${k.toFixed(4)})`;
          } else {
            const toward = (i < iB ? base[iA].x - b.x : base[iB].x - b.x) * e;
            s.style.transform = `translate(${toward.toFixed(2)}px, 0) scaleX(${(1 - e).toFixed(3)})`;
            s.style.opacity = (1 - smooth(0.3, 0.9, e)).toFixed(3);
          }
        });
        const c = smooth(0.58, 0.95, p);
        next.style.opacity = c.toFixed(3);
        next.style.transform = `translateY(${((1 - c) * 26).toFixed(1)}px)`;
      },
      resize(w) {
        size = Math.round(w * 0.142);
        nameEl.style.fontSize = `${size}px`;
        measure();
      },
    };
  },
});
