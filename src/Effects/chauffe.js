// Chauffe des shaders du processus graphique, à la fin du préchargeur de la première visite de l'accueil (Chromium).
//
// Chrome sous Windows (Skia Graphite sur Dawn / Direct3D 11) compile un shader la première fois qu'il rencontre une
// nouvelle façon de dessiner : un dégradé de 5 à 8 arrêts, un dégradé conique, un dégradé mélangé en oklab, un coin
// arrondi rogné par un parent arrondi… Chaque compilation coûte de 20 à 250 ms et TOUT l'affichage l'attend (rideau,
// avatar, défilement). À la première visite, l'ouverture du rideau et le premier défilement butaient ainsi sur ces
// compilations : rideau ~0,3 s gelé en deux à-coups, couverture (bande des yeux, page tournée, éclat), portes des mondes.
//
// On les déclenche toutes d'un coup (elles se compilent alors en parallèle) sur de petits carrés quasi invisibles, au
// moment où le préchargeur ne bouge presque plus : compteur qui ralentit vers 90 %, dernier mot posé à 95 %. Les vraies
// cases retrouvent ensuite les shaders prêts. Posée plus tôt, la chauffe retardait l'affiche (LCP) ; avant le premier
// affichage, elle retardait le FCP.
// Mesuré (profil neuf, A/B en alternance) : PC, rideau 40 → 60 i/s (0 ms gelé contre ~0,3 s), entrée 504 → 19 ms
// perdues, défilement 954 → 346 ms ; téléphone (émulé), ouverture du rideau 11 → 26 i/s, défilement 2,6 → 2,3 s
// perdues, entrée sans image de plus de 0,1 s quand l'avatar est prêt avant l'ouverture. FCP, LCP et instant
// d'ouverture inchangés. Contrepartie : un arrêt de ~0,3 s (PC) à ~0,45 s (téléphone) vers 90 % du compteur, quand le
// préchargeur ne bouge presque plus.
import { introMode } from "./intro";

// Chaque carré reproduit un TYPE de dessin du site, pas son apparence (couleurs du fond, opacité 1 %).
const CARRE = "display:block;width:8px;height:8px;";
const MOTIFS = [
  // dégradé de 5 à 8 arrêts (envers de la page tournée)
  "background:linear-gradient(90deg,#0a0a0f,#0b0b10 20%,#0a0a10 40%,#0b0a0f 60%,#0a0b0f 80%,#0b0b0f)",
  // dégradé de 9 arrêts et plus (bande des yeux, .mg-focus)
  "background:linear-gradient(90deg,#0a0a0f,#0b0b10 10%,#0a0a10 20%,#0b0a0f 30%,#0a0b0f 40%,#0b0b0f 50%,#0a0a0f 60%,#0b0b10 70%,#0a0a10 80%,#0b0a0f)",
  // dégradé radial de 5 à 8 arrêts (masque de l'éclat, .ax-burst)
  "background:radial-gradient(#0a0a0f,#0b0b10 20%,#0a0a10 40%,#0b0a0f 60%,#0a0b0f 80%,#0b0b0f)",
  // dégradé conique de 5 à 8 arrêts (traits de vitesse, .mg-speed)
  "background:repeating-conic-gradient(#0a0a0f 0 10deg,#0b0b10 10deg 20deg,#0a0a10 20deg 30deg,#0b0a0f 30deg 40deg)",
  // dégradé radial avec color-mix(), donc interpolé en oklab (portes des mondes, .mg-world) : à plat, arrondi, penché
  "background:radial-gradient(#0b0b10,color-mix(in srgb,#0b0b10 35%,#0a0a0f) 38%,#0a0a0f 78%)",
  "border-radius:2px;background:radial-gradient(#0b0b10,color-mix(in srgb,#0b0b10 35%,#0a0a0f) 38%,#0a0a0f 78%)",
  "transform:skewX(-5deg);background:radial-gradient(#0b0b10,color-mix(in srgb,#0b0b10 35%,#0a0a0f) 38%,#0a0a0f 78%)",
  // coin arrondi + dégradé linéaire (entrée de la page)
  "border-radius:2px;background:linear-gradient(#0a0a0f,#0b0b10)",
  // dégradés conique et radial dessinés penchés (traits de vitesse de la couverture et leur masque, qui vibrent en
  // tournant : à l'ouverture du rideau sur téléphone) ; même façon de dessiner qu'un coin arrondi
  "border-radius:2px;background:repeating-conic-gradient(#0a0a0f 0 10deg,#0b0b10 10deg 20deg,#0a0a10 20deg 30deg,#0b0a0f 30deg 40deg)",
  "border-radius:2px;background:radial-gradient(#0a0a0f,#0b0b10)",
  // ombre portée floue d'un calque à part (page tournée)
  "will-change:transform;background:#0b0b10;filter:drop-shadow(16px 22px 14px rgba(0,0,0,.4))",
];
// un pixel PNG opaque, de la couleur du fond (69 octets, sans requête)
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mPg5hYAAABLACcdmM36AAAAAElFTkSuQmCC";
const HTML =
  MOTIFS.map((m) => `<i style="${CARRE}${m}"></i>`).join("") +
  // coin arrondi rogné par un parent arrondi (entrée de la page)
  `<b style="${CARRE}overflow:hidden;border-radius:3px"><i style="${CARRE}border-radius:2px;background:#0b0b10;margin:-1px"></i></b>` +
  // image passée par deux filtres de couleur (couverture, étape « trame » : l'avatar en gris contrasté, ~2 s après
  // l'ouverture sur PC)
  `<img alt="" src="${PIXEL}" style="${CARRE}filter:grayscale(1) contrast(1.5)">`;
const BOITE =
  "position:fixed;left:0;top:0;display:flex;flex-wrap:wrap;width:120px;opacity:.01;pointer-events:none;z-index:2147483647";

// Seulement avec le préchargeur complet de l'accueil, et seulement dans Chromium (Chrome, Edge… : navigator.userAgentData
// n'existe que là) : c'est là que ces compilations à la volée ont été mesurées. Firefox (WebRender) et Safari compilent
// autrement ; la chauffe ne leur apporterait que l'attente de la pause à 90 %.
export const chauffeUtile = introMode === "full" && typeof navigator !== "undefined" && !!navigator.userAgentData;

// La chauffe est-elle passée (ou n'a-t-elle pas lieu) ? Les emblèmes 3D des portes (anime/index.js) ouvrent leur
// contexte WebGL derrière le rideau, avec une trentaine d'allers-retours synchrones avec le processus graphique :
// pendant la chauffe, chacun attendait les compilations (fil principal figé ~0,28 s, mesuré). Ils attendent donc
// qu'elle soit finie.
let finie = !chauffeUtile;
export const chauffeFinie = () => finie;
// (Les préparations de scènes 3D, stage3d/gpu.js, n'attendent PAS la chauffe : essayé, elles passaient alors l'une
// après l'autre au lieu d'avancer en parallèle, et sur téléphone le rideau s'ouvrait ~0,8 s plus tard.)

const troisImages = () =>
  new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))));

// L'affiche de la couverture (l'image LCP de l'accueil) doit être dessinée AVANT la chauffe : sur téléphone, elle
// arrive vers la fin du préchargeur, et la chauffe (processus graphique pris ~0,3 s) retardait parfois son affichage
// (LCP +0,1 à 0,15 s, mesuré).
// (Le plus souvent, sur PC, elle est déjà à l'écran depuis longtemps : le navigateur l'a signalée comme plus grand
// élément peint, LCP ; on ne l'attend alors pas du tout.)
// Le signal le plus rapide est l'entrée LCP de l'affiche (le navigateur la donne dès qu'elle est à l'écran) : sur un
// téléphone qui charge encore la page, attendre son chargement puis trois images ratait souvent le moment de la chauffe.
let afficheVue = false;
let quandAfficheVue = null;
if (chauffeUtile) {
  try {
    const lcp = new PerformanceObserver((liste) => {
      if (liste.getEntries().some((e) => e.element && e.element.classList && e.element.classList.contains("mg-poster"))) {
        afficheVue = true;
        lcp.disconnect();
        if (quandAfficheVue) quandAfficheVue();
      }
    });
    lcp.observe({ type: "largest-contentful-paint", buffered: true });
  } catch (e) {
    // pas d'observateur LCP : on attendra l'image elle-même
  }
}

function afficheDessinee() {
  const affiche = document.querySelector("img.mg-poster");
  if (!affiche || afficheVue) return Promise.resolve();
  const parLcp = new Promise((ok) => {
    quandAfficheVue = ok;
  });
  // repli, si le navigateur ne la signale pas (après un clic ou une touche, le LCP n'est plus suivi) : l'image chargée,
  // décodée, puis trois images
  const chargee = affiche.complete
    ? Promise.resolve()
    : new Promise((ok) => {
        affiche.addEventListener("load", ok, { once: true });
        affiche.addEventListener("error", ok, { once: true });
      });
  const parImage = chargee.then(() => (affiche.decode ? affiche.decode().catch(() => {}) : null)).then(troisImages);
  return Promise.race([parLcp, parImage]);
}

// Lance la chauffe : attend que l'affiche soit dessinée, pose les carrés, les laisse dessiner (trois images : une image
// ne peut être validée tant que la précédente n'est pas dessinée, compilations comprises), puis les retire.
// Rend `attendre()`, appelé par la pause à 90 % du préchargeur une fois le chargement terminé :
// - chauffe commencée : sa promesse (le rideau ne s'ouvre jamais plus tard pour elle que le temps d'une chauffe déjà
//   commencée) ;
// - pas encore commencée, mais l'affiche chargée (préchargée dès le HTML, elle l'est presque toujours) : la chauffe part
//   tout de suite, sans être attendue. C'est le cas du téléphone, où l'affiche n'est signalée dessinée qu'au moment de la
//   pause : ses compilations tombent pendant la fin du compteur (90 → 100 %), bien avant que les volets ne bougent
//   (0,77 + 0,25 s plus tard). Abandonnée, elle laissait ces compilations tomber en pleine ouverture du rideau ;
// - affiche encore en route (réseau lent) : la chauffe est abandonnée, rien n'est attendu.
export function chauffer() {
  let lancee = false;
  let abandon = false;
  let finir = null;
  const fin = new Promise((ok) => {
    finir = ok;
  });
  const lancer = () => {
    if (lancee || abandon) return;
    lancee = true;
    poser().then(finir);
  };
  afficheDessinee().then(lancer);
  return {
    attendre() {
      if (lancee) return fin;
      const affiche = document.querySelector("img.mg-poster");
      if (affiche && affiche.complete && affiche.naturalWidth > 0) {
        lancer();
        return null;
      }
      abandon = true;
      finie = true;
      finir();
      return fin;
    },
  };
}

function poser() {
  return new Promise((fini) => {
    if (!document.body) {
      finie = true;
      fini();
      return;
    }
    const boite = document.createElement("div");
    boite.setAttribute("aria-hidden", "true");
    boite.style.cssText = BOITE;
    boite.innerHTML = HTML;
    document.body.appendChild(boite);
    let fait = false;
    let garde = 0;
    const fin = () => {
      if (fait) return;
      fait = true;
      clearTimeout(garde);
      boite.remove();
      finie = true;
      fini();
    };
    let n = 0;
    const suite = () => {
      n += 1;
      if (n < 3) requestAnimationFrame(suite);
      else fin();
    };
    requestAnimationFrame(suite);
    // onglet en arrière-plan (pas d'images) : on n'attend pas indéfiniment
    garde = setTimeout(fin, 2000);
  });
}
