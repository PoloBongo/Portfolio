import { onReady, whenReady } from "../motion";
import { chauffeFinie } from "../chauffe";
import { impact } from "./impact";
import { startTilt } from "./tilt";
import { verifierMini } from "./mini";
import "../../css/Anime.css";

// Kit « anime » de la refonte manga, chargé à part après le premier rendu (jamais en mouvement réduit) :
// - un clic sur un lien qui change de page frappe l'écran (image d'impact, Effects/anime/impact.js) avant la transition ;
// - chaque titre de section arrive comme un coup : lignes de concentration derrière lui, onomatopée tamponnée à côté
//   (elle reste imprimée sur la page, comme dans une case), petite secousse, et le fond WebGL réagit.

const TITLES = ".section-head, .mg-chap__head, .page-hero, [data-slam]";
const SOUNDS = ["ドン", "ゴゴゴ", "バン", "ドドド", "ズン"];

const internalLink = (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const a = event.target.closest && event.target.closest("a[href]");
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  if (url.pathname === window.location.pathname) return null;
  return url;
};

// Le compagnon de l'accueil est à l'écran : au clic, il plonge dans la case (sa propre incision, Effects/manga/cover.js)
const compagnonLa = () => {
  const b = document.querySelector(".mg-buddy.is-on");
  return !!b && window.getComputedStyle(b).display !== "none";
};

const onClick = (event) => {
  const url = internalLink(event);
  if (!url) return;
  // Chapitre 2 : la porte cliquée s'ouvre en grand pendant que le rideau se lève
  const porte = event.target.closest(".mg-world");
  if (porte) porte.classList.add("is-open");
  if (compagnonLa()) return;
  // Clavier : le centre du lien
  let { clientX: x, clientY: y } = event;
  if (event.detail === 0) {
    const r = event.target.closest("a").getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  }
  impact({ x, y, text: /\/work\//.test(url.pathname) ? "ドン" : "バン" });
};

let count = 0;
const slam = (host) => {
  host.classList.add("ax-host");
  const burst = document.createElement("i");
  burst.className = "ax-burst";
  burst.setAttribute("aria-hidden", "true");
  host.prepend(burst);
  // Les en-têtes de page ont déjà leur kana vertical : pas d'onomatopée en plus
  if (!host.querySelector(".ax-stamp, .page-hero__kana")) {
    const stamp = document.createElement("b");
    stamp.className = "ax-stamp";
    stamp.setAttribute("aria-hidden", "true");
    stamp.textContent = host.dataset.slam || SOUNDS[count % SOUNDS.length];
    count += 1;
    host.appendChild(stamp);
  }
  // relance l'animation
  void host.offsetWidth;
  host.classList.add("ax-hit");
  const r = host.getBoundingClientRect();
  window.dispatchEvent(
    new CustomEvent("anime:impact", { detail: { x: r.left + r.width * 0.3, y: r.top + Math.min(r.height, 260) * 0.5, strength: 0.45 } })
  );
  setTimeout(() => burst.remove(), 900);
};

// Les emblèmes 3D des portes du chapitre 2 (chargés à part, seulement quand les portes sont dans la page)
//
// Ils ouvrent leur propre contexte WebGL : une trentaine d'allers-retours synchrones avec le processus graphique. Si
// celui-ci est encore pris par les premiers rendus de l'avatar (shaders, textures), chacun attend son tour : mesuré à
// la première visite, la page restait figée 0,3 à 0,4 s, contre ~45 ms quand la carte graphique est libre. On attend
// donc que la couverture soit prête (ou absente) puis un moment calme (plusieurs images d'affilée à l'heure) : derrière
// le préchargeur s'il est encore là, sinon une fois l'entrée de la page jouée et hors défilement. Et tout de suite si
// l'on approche des portes (elles sont ~7 écrans plus bas à l'arrivée).
const couverturePrete = () => {
  const m = document.querySelector(".manga");
  return !m || m.classList.contains("is-live") || m.classList.contains("is-still");
};
let dernierDefilement = 0;
let defilementSuivi = false;
let emblemes = null;
const verifierEmblemes = () => {
  const liste = document.querySelector(".mg-worlds");
  if (liste && !emblemes) {
    if (!defilementSuivi) {
      defilementSuivi = true;
      window.addEventListener("scroll", () => (dernierDefilement = performance.now()), { passive: true });
    }
    emblemes = { liste, fin: null, arret: null };
    const moi = emblemes;
    let lance = false;
    let image = 0;
    let ouverte = 0;
    let avant = 0;
    let suite = 0;
    const lancer = () => {
      if (lance || emblemes !== moi) return;
      lance = true;
      moi.arret();
      import("./emblemes").then(({ creerEmblemes }) => {
        if (emblemes === moi && moi.liste.isConnected) moi.fin = creerEmblemes(moi.liste);
      });
    };
    const proche = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && lancer(), { rootMargin: "0px 0px 150% 0px" });
    proche.observe(liste);
    whenReady().then(() => (ouverte = performance.now()));
    const guetter = (t) => {
      image = 0;
      if (lance || emblemes !== moi) return;
      suite = avant && t - avant < 24 ? suite + 1 : 0;
      avant = t;
      // derrière le rideau : une fois la chauffe des shaders passée (voir chauffe.js)
      const derriereLeRideau = document.documentElement.classList.contains("is-intro") && chauffeFinie();
      const pageCalme = ouverte > 0 && t - ouverte > 3500 && t - dernierDefilement > 400;
      if (suite >= 8 && couverturePrete() && (derriereLeRideau || pageCalme)) lancer();
      else image = requestAnimationFrame(guetter);
    };
    moi.arret = () => {
      proche.disconnect();
      cancelAnimationFrame(image);
      image = 0;
    };
    image = requestAnimationFrame(guetter);
  } else if (emblemes && (!liste || liste !== emblemes.liste)) {
    emblemes.arret();
    if (emblemes.fin) emblemes.fin();
    emblemes = null;
    if (liste) verifierEmblemes();
  }
};

export function startAnime() {
  document.addEventListener("click", onClick, true);
  const stopTilt = startTilt();

  const seen = new WeakSet();
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || seen.has(entry.target)) return;
        seen.add(entry.target);
        io.unobserve(entry.target);
        onReady(() => slam(entry.target));
      });
    },
    { rootMargin: "0px 0px -28% 0px" }
  );
  const scan = () => {
    verifierMini();
    verifierEmblemes();
    document.querySelectorAll(TITLES).forEach((el) => {
      if (seen.has(el) || el.dataset.axWatched) return;
      el.dataset.axWatched = "1";
      io.observe(el);
    });
  };
  scan();
  // Les pages changent sans rechargement : on surveille les nouveaux titres
  // Regroupé (au plus toutes les 0,4 s) et sourd au HUD et au curseur, qui changent de texte en continu
  let pending = 0;
  const mo = new MutationObserver((mutations) => {
    if (pending) return;
    const utile = mutations.some((m) => {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      return !el || !el.closest(".hud, .cursor, .preloader");
    });
    if (utile)
      pending = window.setTimeout(() => {
        pending = 0;
        scan();
      }, 400);
  });
  mo.observe(document.getElementById("root") || document.body, { childList: true, subtree: true });

  return () => {
    stopTilt();
    document.removeEventListener("click", onClick, true);
    io.disconnect();
    mo.disconnect();
  };
}

export { impact };
