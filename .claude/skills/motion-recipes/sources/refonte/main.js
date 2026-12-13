// Pilotage du laboratoire : navigation, boucle d'image, défilement simulé, avis sur chaque effet.
import { BENCHES, getRenderer, pauseClips, clamp, smooth } from "./core.js";
import { FONTS } from "./benches.js";

const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const app = $("#app");
const stage = $("#stage");
const layer = $("#layer");
const scrubBar = $("#scrubbar");
const range = $("#scrub");
const playBtn = $("#play");
const railEl = $("#rail");

let view = "plan";
let active = null;
let inst = null;
let W = 1;
let H = 1;
let p = 0;
let target = 0;
let auto = !reduced;
let autoT = 0;
let lastLoop = 0;
let vel = 0;
let time = 0;
let last = performance.now();

const pointer = { u: 0.5, v: 0.5, px: 0, py: 0, inside: false, down: false };

// ---------- Avis ----------
const STORE_KEY = "labo-motion-avis";
let verdicts = {};
let db = null;
try {
  verdicts = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
} catch (e) {
  verdicts = {};
}

const STATUS_LABEL = { ok: "Je prends", revise: "À retravailler", no: "Non" };

function summary() {
  const lines = Object.keys(STATUS_LABEL).map((status) => {
    const ids = BENCHES.filter((b) => verdicts[b.id] && verdicts[b.id].status === status).map((b) => {
      const note = verdicts[b.id].note;
      return `${b.id.toUpperCase()}${note ? ` (${note})` : ""}`;
    });
    return ids.length ? `${STATUS_LABEL[status]} : ${ids.join(", ")}` : "";
  });
  return lines.filter(Boolean).join("\n");
}

function paintVerdicts() {
  const count = BENCHES.filter((b) => verdicts[b.id] && verdicts[b.id].status === "ok").length;
  $("#count").textContent = `${count} retenu${count > 1 ? "s" : ""} sur ${BENCHES.length}`;
  BENCHES.forEach((b) => {
    const link = railEl.querySelector(`[data-id="${b.id}"]`);
    if (link) link.dataset.status = (verdicts[b.id] && verdicts[b.id].status) || "";
  });
  if (active) {
    const v = verdicts[active.id] || {};
    document.querySelectorAll("#verdict button").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.status === v.status)));
    const note = $("#note");
    if (document.activeElement !== note) note.value = v.note || "";
  }
  $("#resume").textContent = summary() || "Aucun avis pour l'instant.";
}

function saveVerdict(id, next) {
  verdicts[id] = { ...(verdicts[id] || {}), ...next };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(verdicts));
  } catch (e) {
    // stockage indisponible : l'avis reste en mémoire le temps de la visite
  }
  paintVerdicts();
  if (db) db.doc(`verdicts/${id}`).set(verdicts[id]).catch(() => {});
}

async function connectDb() {
  if (!window.claude || !window.claude.use) return;
  try {
    db = await window.claude.use("db");
    if (!db) return;
    const snap = await db.collection("verdicts").get();
    snap.docs.forEach((doc) => {
      verdicts[doc.id] = doc.data();
    });
    paintVerdicts();
  } catch (e) {
    db = null;
  }
}

// ---------- Navigation ----------
function buildRail() {
  const groups = [];
  BENCHES.forEach((b) => {
    let g = groups.find((x) => x.name === b.group);
    if (!g) {
      g = { name: b.group, items: [] };
      groups.push(g);
    }
    g.items.push(b);
  });
  railEl.innerHTML = groups
    .map(
      (g) => `<div class="rail-group"><p class="mono">${g.name}</p><ul>${g.items
        .map((b) => `<li><a href="#${b.id}" data-id="${b.id}"><span class="mono">${b.id.toUpperCase()}</span>${b.name}</a></li>`)
        .join("")}</ul></div>`
    )
    .join("");
}

function setCaption(b) {
  $("#cap-id").textContent = `${b.id.toUpperCase()} · ${b.group}`;
  $("#cap-name").textContent = b.name;
  $("#cap-where").textContent = b.where;
  $("#cap-how").textContent = b.how;
  $("#cap-cost").textContent = b.cost;
  $("#cap-hint").textContent = b.hint || "";
  $("#cap-hint").hidden = !b.hint;
  railEl.querySelectorAll("a").forEach((a) => {
    if (a.dataset.id === b.id) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  });
  const link = railEl.querySelector(`[data-id="${b.id}"]`);
  if (link) link.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function measure() {
  const r = stage.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width));
  H = Math.max(1, Math.round(r.height));
  if (active && active.gl) {
    const renderer = getRenderer();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
  }
  if (inst && inst.resize) inst.resize(W, H);
}

function unmount() {
  if (inst && inst.dispose) inst.dispose();
  inst = null;
  pauseClips();
  layer.innerHTML = "";
  layer.className = "layer";
  stage.removeAttribute("style");
}

function activate(id) {
  const b = BENCHES.find((x) => x.id === id) || BENCHES[0];
  unmount();
  active = b;
  stage.dataset.gl = b.gl ? "1" : "0";
  scrubBar.hidden = b.scrub === false;
  auto = !reduced && !b.noAuto;
  playBtn.setAttribute("aria-pressed", String(auto));
  autoT = 0;
  lastLoop = 0;
  p = target = b.start || 0;
  range.value = p * 1000;
  setCaption(b);
  paintVerdicts();
  measure();
  inst = b.mount({ stage, layer, W, H, pointer, reduced, renderer: b.gl ? getRenderer() : null, isAuto: () => auto, seek: (v) => { stopAuto(); target = clamp(v); range.value = target * 1000; } });
  if (inst && inst.resize) inst.resize(W, H);
}

function route() {
  const hash = location.hash.replace("#", "");
  const bench = BENCHES.find((b) => b.id === hash);
  const nextView = hash === "labo" || bench ? "labo" : "plan";
  if (nextView !== view) {
    view = nextView;
    app.dataset.view = view;
  }
  document.querySelectorAll("[data-tab]").forEach((a) => {
    if (a.dataset.tab === view) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (view === "labo") {
    const id = bench ? bench.id : active ? active.id : BENCHES[0].id;
    if (!active || active.id !== id || !inst) activate(id);
    else measure();
  } else {
    unmount();
    active = null;
  }
}

// ---------- Boucle ----------
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (view !== "labo" || document.hidden || !inst) return;
  time += dt;
  if (!pointer.inside) {
    pointer.u = 0.5 + 0.3 * Math.sin(time * 0.55);
    pointer.v = 0.5 + 0.22 * Math.sin(time * 0.83 + 1.3);
    pointer.px = pointer.u * W;
    pointer.py = (1 - pointer.v) * H;
  }
  if (active.scrub !== false) {
    if (auto) {
      autoT += dt;
      const loop = active.loop || 8;
      const phase = autoT / loop;
      const n = Math.floor(phase);
      if (n !== lastLoop) {
        lastLoop = n;
        if (inst.wrap) inst.wrap();
      }
      const f = phase - n;
      target = active.pingpong ? (f < 0.5 ? smooth(0.05, 0.46, f) : 1 - smooth(0.56, 0.97, f)) : smooth(0.1, 0.86, f);
      p = target;
      range.value = p * 1000;
    } else {
      p += (target - p) * (1 - Math.exp(-dt * 9));
    }
  }
  vel *= Math.exp(-dt * 3.5);
  inst.frame({ p, t: time, dt, vel, pointer });
}

function stopAuto() {
  auto = false;
  playBtn.setAttribute("aria-pressed", "false");
}

// ---------- Entrées ----------
stage.addEventListener(
  "wheel",
  (e) => {
    if (!active || active.scrub === false) return;
    e.preventDefault();
    stopAuto();
    target = clamp(target + e.deltaY * 0.00055);
    range.value = target * 1000;
    vel = clamp(vel + e.deltaY * 0.0022, -3, 3);
  },
  { passive: false }
);
range.addEventListener("input", () => {
  stopAuto();
  target = range.value / 1000;
});
playBtn.addEventListener("click", () => {
  auto = !auto;
  playBtn.setAttribute("aria-pressed", String(auto));
  if (auto) {
    const loop = (active && active.loop) || 8;
    autoT = 0.1 * loop;
    lastLoop = 0;
  }
});
const toStage = (e) => {
  const r = stage.getBoundingClientRect();
  pointer.px = e.clientX - r.left;
  pointer.py = e.clientY - r.top;
  pointer.u = clamp(pointer.px / r.width);
  pointer.v = clamp(1 - pointer.py / r.height);
};
stage.addEventListener("pointermove", (e) => {
  toStage(e);
  pointer.inside = true;
});
stage.addEventListener("pointerleave", () => {
  pointer.inside = false;
  pointer.down = false;
});
stage.addEventListener("pointerdown", (e) => {
  toStage(e);
  pointer.inside = true;
  pointer.down = true;
});
window.addEventListener("pointerup", () => {
  pointer.down = false;
});
stage.addEventListener("click", (e) => {
  toStage(e);
  if (inst && inst.click) inst.click(pointer.u, pointer.v, e);
});

$("#verdict").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-status]");
  if (!btn || !active) return;
  const current = verdicts[active.id] && verdicts[active.id].status;
  saveVerdict(active.id, { status: current === btn.dataset.status ? "" : btn.dataset.status });
});
let noteTimer = 0;
$("#note").addEventListener("input", (e) => {
  if (!active) return;
  const id = active.id;
  const value = e.target.value;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => saveVerdict(id, { note: value }), 600);
});
$("#copy").addEventListener("click", async (e) => {
  const text = summary();
  try {
    await navigator.clipboard.writeText(text);
    e.target.textContent = "Copié";
  } catch (err) {
    e.target.textContent = "Copie refusée : recopiez le texte ci-dessous";
  }
  setTimeout(() => {
    e.target.textContent = "Copier ma sélection";
  }, 2200);
});

window.addEventListener("hashchange", route);
new ResizeObserver(measure).observe(stage);

// Les touches et le clic relancent les vidéos si le navigateur a bloqué leur lecture automatique
window.addEventListener("pointerdown", () => {
  layer.querySelectorAll("video").forEach((v) => v.play().catch(() => {}));
});

(async () => {
  buildRail();
  paintVerdicts();
  await Promise.race([Promise.all(FONTS.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]);
  route();
  requestAnimationFrame(tick);
  connectDb();
  if (location.protocol.startsWith("http") && location.hostname === "localhost") window.__lab = { activate, set: (v) => { auto = false; p = target = v; range.value = v * 1000; }, get bench() { return active; } };
})();
