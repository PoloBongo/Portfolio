// Typographie : K1, le nom du hero change de nature à chaque acte (inspecteur web, attention, niveau de jeu jouable)
import { add, clamp, lerp } from "./core.js";

const gsap = window.gsap;
const NAME = "ARTHUR BRU";
const LABELS = ["Acte Web : le nom s'inspecte comme dans les DevTools", "Acte IA : chaque lettre porte de l'attention sur les autres", "Acte Jeu : le nom devient un niveau, flèches et espace pour jouer"];
const GLYPHS = "01<>/{}#_ABRTHU";

const SPRITE = [
  ["..XXXX..", ".XXXXXX.", ".XoXXoX.", ".XXXXXX.", "..XXXX..", ".XXXXXX.", ".X.XX.X.", "..X..X.."],
  ["..XXXX..", ".XXXXXX.", ".XoXXoX.", ".XXXXXX.", "..XXXX..", ".XXXXXX.", ".X.XX.X.", ".X....X."],
];

add({
  id: "k1",
  group: "Typographie",
  name: "Le nom joue les trois métiers",
  where: "Hero de l'accueil. Aujourd'hui le nom reste figé pendant les trois écrans du hero : seul le rôle change. Ici il devient l'argument de chaque acte.",
  how: "Web : le nom s'ouvre comme dans un inspecteur (boîtes, marges, mesures, grille), le survol d'une lettre affiche ses dimensions réelles. IA : la lettre sous le curseur envoie son attention sur les autres, en arcs dont l'épaisseur est le poids. Jeu : le même mot, en pixels, devient un niveau jouable.",
  cost: "Canvas 2D + spans existants. ≈ 4 Ko. Le texte HTML reste la source pour le SEO et les lecteurs d'écran.",
  hint: "Bougez le curseur sur les lettres. À l'acte Jeu : ← → et espace, ou clic pour sauter.",
  loop: 24,
  mount({ layer, pointer, reduced }) {
    layer.innerHTML = `
      <div class="k1" data-act="0">
        <canvas class="k1-over" aria-hidden="true"></canvas>
        <h3 class="k1-name" aria-label="${NAME}">${[...NAME].map((c) => `<span aria-hidden="true">${c === " " ? "&nbsp;" : c}</span>`).join("")}</h3>
        <canvas class="k1-game" aria-hidden="true"></canvas>
        <p class="tag k1-label"></p>
      </div>`;
    const root = layer.querySelector(".k1");
    const over = root.querySelector(".k1-over");
    const nameEl = root.querySelector(".k1-name");
    const spans = [...nameEl.querySelectorAll("span")];
    const game = root.querySelector(".k1-game");
    const label = root.querySelector(".k1-label");
    const g = over.getContext("2d");
    const gx = game.getContext("2d");
    let W = 1;
    let H = 1;
    let dpr = 1;
    let rects = [];
    let act = -1;
    let actAt = 0;
    let weights = spans.map(() => 0);

    const measure = () => {
      const box = root.getBoundingClientRect();
      rects = spans.map((s) => {
        const r = s.getBoundingClientRect();
        return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      });
    };

    // ---------- Niveau ----------
    const G = { w: 320, h: 180, buf: null, img: null, x: 10, y: 0, vx: 0, vy: 0, ground: false, coins: [], score: 0, dir: 1, step: 0, keys: {}, input: -10, pops: [] };
    const buildLevel = () => {
      G.h = Math.round((G.w * H) / W);
      game.width = G.w;
      game.height = G.h;
      const c = document.createElement("canvas");
      c.width = G.w;
      c.height = G.h;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.font = '800 100px "Bricolage Grotesque"';
      const size = 100 * ((G.w * 0.9) / x.measureText(NAME).width);
      x.font = `800 ${size}px "Bricolage Grotesque"`;
      x.fillStyle = "#fff";
      x.textBaseline = "alphabetic";
      const base = Math.round(G.h * 0.66);
      x.fillText(NAME, (G.w - x.measureText(NAME).width) / 2, base);
      const data = x.getImageData(0, 0, G.w, G.h);
      G.buf = new Uint8Array(G.w * G.h);
      const floor = G.h - 14;
      for (let py = 0; py < G.h; py += 1) {
        for (let px = 0; px < G.w; px += 1) {
          const i = py * G.w + px;
          const on = data.data[i * 4 + 3] > 110 || py >= floor;
          G.buf[i] = on ? 1 : 0;
          const shade = ((px ^ py) & 1) === 0 ? 0 : 1;
          const k = py / G.h;
          const ramp = k + shade * 0.1;
          const c0 = py >= floor ? [50, 30, 70] : ramp < 0.42 ? [255, 122, 190] : ramp < 0.58 ? [255, 95, 168] : [188, 99, 255];
          data.data[i * 4] = c0[0];
          data.data[i * 4 + 1] = c0[1];
          data.data[i * 4 + 2] = c0[2];
          data.data[i * 4 + 3] = on ? 255 : 0;
        }
      }
      x.putImageData(data, 0, 0);
      G.img = c;
      G.coins = [];
      for (let i = 0; i < 12; i += 1) {
        const cx = Math.round(G.w * (0.08 + (i / 11) * 0.84));
        let top = 0;
        while (top < G.h - 1 && !G.buf[top * G.w + cx]) top += 1;
        G.coins.push({ x: cx, y: top - 14, on: true });
      }
      G.x = 10;
      G.y = 8;
      G.vx = 0;
      G.vy = 0;
    };
    const solid = (x, y) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 0 || ix >= G.w) return false;
      if (iy < 0) return false;
      if (iy >= G.h) return true;
      return G.buf[iy * G.w + ix] === 1;
    };
    const hit = (x, y) => solid(x + 1, y) || solid(x + 6, y) || solid(x + 1, y + 7.5) || solid(x + 6, y + 7.5) || solid(x + 3.5, y + 4);
    const jump = () => {
      if (G.ground) {
        G.vy = -3.5;
        G.ground = false;
      }
    };
    const stepGame = (t) => {
      const human = t - G.input < 3;
      const want = human ? (G.keys.right ? 1 : 0) - (G.keys.left ? 1 : 0) : 1;
      G.vx += (want * 1.15 - G.vx) * 0.22;
      if (want) G.dir = want;
      const nx = G.x + G.vx;
      if (hit(nx, G.y)) {
        let climbed = false;
        for (let s = 1; s <= 4; s += 1) {
          if (!hit(nx, G.y - s)) {
            G.y -= s;
            G.x = nx;
            climbed = true;
            break;
          }
        }
        if (!climbed) {
          G.vx = 0;
          if (!human) jump();
        }
      } else G.x = nx;
      G.vy = Math.min(4, G.vy + 0.19);
      const ny = G.y + G.vy;
      if (hit(G.x, ny)) {
        if (G.vy > 0) G.ground = true;
        G.vy = 0;
      } else {
        G.y = ny;
        G.ground = false;
      }
      if (G.x > G.w + 4) {
        G.x = -8;
        G.y = 6;
      }
      if (G.x < -10) G.x = G.w;
      if (Math.abs(G.vx) > 0.2) G.step += 0.2;
      G.coins.forEach((c) => {
        if (c.on && Math.abs(G.x + 3.5 - c.x) < 7 && Math.abs(G.y + 4 - c.y) < 9) {
          c.on = false;
          G.score += 100;
          G.pops.push({ x: c.x, y: c.y, t: 0 });
          gsap.delayedCall(5, () => {
            c.on = true;
          });
        }
      });
      G.pops.forEach((c) => {
        c.t += 1 / 40;
      });
      G.pops = G.pops.filter((c) => c.t < 1);
    };
    const drawGame = (t) => {
      gx.imageSmoothingEnabled = false;
      gx.fillStyle = "#0d0a18";
      gx.fillRect(0, 0, G.w, G.h);
      gx.fillStyle = "rgba(188,99,255,.08)";
      for (let i = 0; i < 26; i += 1) gx.fillRect((i * 37 + 11) % G.w, (i * 53 + 7) % (G.h - 30), 1, 1);
      gx.drawImage(G.img, 0, 0);
      G.coins.forEach((c) => {
        if (!c.on) return;
        const w = Math.abs(Math.sin(t * 4 + c.x)) * 3 + 1;
        gx.fillStyle = "#f4c430";
        gx.fillRect(Math.round(c.x - w / 2), Math.round(c.y + Math.sin(t * 3 + c.x) * 1.5) - 3, Math.ceil(w), 6);
      });
      const frame = SPRITE[Math.floor(G.step) % 2];
      frame.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (ch === ".") return;
          gx.fillStyle = ch === "X" ? "#63e6be" : "#0d0a18";
          gx.fillRect(Math.round(G.x) + (G.dir > 0 ? x : 7 - x), Math.round(G.y) + y, 1, 1);
        });
      });
      gx.font = '8px "Press Start 2P"';
      gx.textBaseline = "top";
      G.pops.forEach((c) => {
        gx.fillStyle = "#f4c430";
        gx.fillText("100", c.x - 10, c.y - 8 - c.t * 12);
      });
      gx.fillStyle = "#f3f0ea";
      gx.fillText(`P1 ${String(G.score).padStart(6, "0")}`, 10, 9);
    };

    // ---------- Acte Web ----------
    const near = () => {
      let best = 0;
      let dist = 1e9;
      rects.forEach((r, i) => {
        if (spans[i].textContent.trim() === "") return;
        const d = Math.abs(pointer.px - (r.x + r.w / 2));
        if (d < dist) {
          dist = d;
          best = i;
        }
      });
      return best;
    };
    const mono = (size) => `500 ${size}px "JetBrains Mono", monospace`;
    const drawWeb = (k) => {
      const cols = 12;
      const gut = 24;
      const cw = (W - gut * 2) / cols;
      g.fillStyle = `rgba(217,255,74,${0.05 * k})`;
      for (let i = 0; i < cols; i += 1) g.fillRect(gut + i * cw + 6, 0, cw - 12, H);
      const hover = near();
      rects.forEach((r, i) => {
        if (spans[i].textContent.trim() === "") return;
        const q = clamp(k * 3.4 - i * 0.22);
        if (!q) return;
        const on = i === hover;
        if (on) {
          g.fillStyle = "rgba(246,178,107,.3)";
          g.fillRect(r.x - 12, r.y - 12, r.w + 24, r.h + 24);
          g.fillStyle = "rgba(147,196,125,.38)";
          g.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
          g.fillStyle = "rgba(111,168,220,.42)";
          g.fillRect(r.x, r.y, r.w, r.h);
          g.strokeStyle = "rgba(217,255,74,.55)";
          g.setLineDash([3, 4]);
          g.beginPath();
          g.moveTo(r.x, 0);
          g.lineTo(r.x, H);
          g.moveTo(r.x + r.w, 0);
          g.lineTo(r.x + r.w, H);
          g.moveTo(0, r.y);
          g.lineTo(W, r.y);
          g.moveTo(0, r.y + r.h);
          g.lineTo(W, r.y + r.h);
          g.stroke();
          g.setLineDash([]);
        }
        g.strokeStyle = `rgba(217,255,74,${(on ? 1 : 0.42) * q})`;
        g.lineWidth = 1;
        g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, (r.h - 1) * (q * q * (3 - 2 * q)));
        if (q > 0.9) {
          g.font = mono(10);
          g.fillStyle = on ? "#d9ff4a" : "rgba(217,255,74,.55)";
          g.fillText(`${Math.round(r.w)}`, r.x + 3, r.y - 6);
        }
      });
      const r = rects[hover];
      const tip = `span.split-char   ${Math.round(r.w)} × ${Math.round(r.h)}   wght 800`;
      g.font = mono(12);
      const tw = g.measureText(tip).width + 22;
      const tx = clamp(r.x, 12, W - tw - 12);
      const ty = r.y + r.h + 24;
      g.fillStyle = "#14141c";
      g.strokeStyle = "rgba(217,255,74,.5)";
      g.beginPath();
      g.roundRect(tx, ty, tw, 30, 6);
      g.fill();
      g.stroke();
      g.fillStyle = "#d9ff4a";
      g.fillText(tip, tx + 11, ty + 19);
    };

    // ---------- Acte IA ----------
    const pair = (a, b) => {
      const x = Math.sin((a + 1) * 12.9898 + (b + 1) * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    const drawAI = (k, t) => {
      const q = near();
      const raw = rects.map((r, i) => (spans[i].textContent.trim() === "" ? 0 : Math.exp(-Math.abs(i - q) * 0.34) * (0.25 + pair(q, i))));
      const sum = raw.reduce((a, b) => a + b, 0) || 1;
      const next = raw.map((v) => v / sum);
      weights = weights.map((w, i) => lerp(w, next[i], 0.12));
      const from = rects[q];
      const x0 = from.x + from.w / 2;
      const y0 = from.y + 6;
      rects.forEach((r, i) => {
        const w = weights[i];
        if (i === q || w < 0.005) return;
        const x1 = r.x + r.w / 2;
        const lift = 40 + Math.abs(x1 - x0) * 0.42;
        g.strokeStyle = `rgba(99,230,190,${(0.16 + w * 2.6) * k})`;
        g.lineWidth = 1 + w * 34;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo((x0 + x1) / 2, y0 - lift * 1.5, x1, r.y + 6);
        g.stroke();
        const s = (t * 0.7 + i * 0.13) % 1;
        const u = 1 - s;
        const px = u * u * x0 + 2 * u * s * ((x0 + x1) / 2) + s * s * x1;
        const py = u * u * y0 + 2 * u * s * (y0 - lift * 1.5) + s * s * (r.y + 6);
        g.fillStyle = `rgba(243,240,234,${0.9 * k})`;
        g.beginPath();
        g.arc(px, py, 1.5 + w * 9, 0, Math.PI * 2);
        g.fill();
      });
      rects.forEach((r, i) => {
        if (spans[i].textContent.trim() === "") return;
        const w = weights[i];
        const h = 6 + w * 150;
        g.fillStyle = i === q ? "rgba(188,99,255,.9)" : `rgba(99,230,190,${0.3 + w * 2})`;
        g.fillRect(r.x + 8, r.y + r.h + 18, r.w - 16, h * k);
        g.font = mono(11);
        g.fillStyle = "rgba(243,240,234,.75)";
        g.fillText(w.toFixed(2), r.x + 8, r.y + r.h + 14);
      });
      spans.forEach((s, i) => s.classList.toggle("is-q", i === q));
    };

    const scramble = () => {
      spans.forEach((s, i) => {
        const real = s.dataset.c;
        if (real === " ") return;
        const o = { v: 0 };
        gsap.to(o, {
          v: 1,
          duration: 0.5 + i * 0.05,
          ease: "none",
          onUpdate: () => {
            s.textContent = o.v > 0.95 ? real : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          },
          onComplete: () => {
            s.textContent = real;
            measure();
          },
        });
      });
    };
    spans.forEach((s) => {
      s.dataset.c = s.textContent === " " ? " " : s.textContent;
    });

    const setAct = (i, t) => {
      if (i === act) return;
      act = i;
      actAt = t;
      root.dataset.act = String(i);
      label.textContent = LABELS[i];
      if (i === 1 && !reduced) scramble();
      gsap.delayedCall(0.02, measure);
      gsap.delayedCall(0.3, measure);
      spans.forEach((s) => s.classList.remove("is-q"));
    };

    const onKey = (e) => {
      if (act !== 2 || !pointer.inside) return;
      const down = e.type === "keydown";
      if (e.key === "ArrowLeft") G.keys.left = down;
      else if (e.key === "ArrowRight") G.keys.right = down;
      else if (e.key === " " || e.key === "ArrowUp") {
        if (down) jump();
      } else return;
      e.preventDefault();
      G.input = performance.now() / 1000;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);

    return {
      frame({ p, t, dt }) {
        setAct(Math.min(2, Math.floor(p * 3)), t);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        const k = clamp((t - actAt) / 1.1);
        if (act === 0) drawWeb(k);
        else if (act === 1) drawAI(k, t);
        else {
          const steps = Math.min(3, Math.max(1, Math.round(dt * 60)));
          for (let i = 0; i < steps; i += 1) stepGame(performance.now() / 1000);
          drawGame(t);
        }
      },
      click() {
        if (act !== 2) return;
        jump();
      },
      resize(w, h) {
        W = w;
        H = h;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        over.width = w * dpr;
        over.height = h * dpr;
        nameEl.style.fontSize = `${w * 0.142}px`;
        buildLevel();
        measure();
      },
      dispose() {
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("keyup", onKey);
        gsap.killTweensOf(spans);
      },
    };
  },
});
