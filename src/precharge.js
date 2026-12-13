// Première visite : ce que la page va demander part dès que le code principal s'exécute (ce module est importé en
// premier par index.js).
//
// Avant, l'avatar de l'accueil (0,7 Mo) et les modules 3D n'étaient demandés qu'après le premier rendu de React,
// l'arrivée des traductions et le montage de la couverture : 3,3 s après l'ouverture de la page sur un téléphone en 4G,
// si bien que la couverture s'ouvrait sur un avatar encore en route. Ici, rien n'est exécuté ni affiché : les fichiers
// se téléchargent et attendent que les composants les demandent (mêmes promesses, mêmes fichiers, aucun en double).

import delaSfx from "./fonts/dela-sfx.woff";
import accelerationGraphique from "./Effects/acceleration";

const ACCUEIL = /^\/(fr|en|es)?\/?$/;
const AVATAR = ["arthur.vrm", "repos.json", "course.json", "marche.json"];

// L'avatar et ses animations (aussi appelé par la couverture, au cas où l'on arrive sur l'accueil depuis une autre page)
export function prechargerAvatar() {
  if (document.querySelector("link[data-avatar]")) return;
  AVATAR.forEach((f) => {
    const l = document.createElement("link");
    Object.assign(l, { rel: "preload", as: "fetch", href: `${process.env.PUBLIC_URL || ""}/avatar/${f}`, crossOrigin: "anonymous" });
    l.dataset.avatar = "";
    document.head.appendChild(l);
  });
}

if (typeof window !== "undefined") {
  // Lancé juste APRÈS l'exécution du code principal, pas pendant : pour chaque fichier demandé, webpack crée une erreur
  // (new Error(), qui servirait si le téléchargement échouait) ; créée pendant l'évaluation des modules, sa pile
  // d'appels contient tout le code principal, que V8 devait alors relire en entier pour situer chaque ligne (mesuré :
  // ~190 ms de plus sur téléphone, avant le premier affichage). Une fois ce code exécuté, la pile est courte.
  Promise.resolve().then(() => {
    // Le fond 3D de toutes les pages (three.js) : le préchargeur l'attend
    import("./Effects/stage3d/createScene").catch(() => {});

    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const carte = new URLSearchParams(window.location.search).has("carte");
    // La police des kana (18 Ko) : les katakana de la couverture en ont besoin dès son premier rendu ; arrivée après,
    // le navigateur les aurait d'abord dessinés avec une police japonaise du système, lourde à charger
    if (ACCUEIL.test(window.location.pathname) && !carte) {
      const l = document.createElement("link");
      Object.assign(l, { rel: "preload", as: "font", type: "font/woff", href: delaSfx, crossOrigin: "anonymous" });
      document.head.appendChild(l);
    }
    if (ACCUEIL.test(window.location.pathname) && !reduit && !carte) {
      import("./Effects/manga/paper").catch(() => {});
      // L'avatar (le plus gros fichier) part une fois les modules arrivés : il ne leur prend pas la bande passante, et le
      // fond 3D, que le préchargeur attend, n'est pas retardé sur une connexion lente
      const avatar = () => accelerationGraphique() && prechargerAvatar();
      import("./Effects/manga/cover").then(avatar, avatar);
    }
  });
}
