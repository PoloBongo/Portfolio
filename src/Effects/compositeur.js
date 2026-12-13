// Animations confiées au compositeur du navigateur (Web Animations, sur transform et opacity) plutôt que calculées
// image par image par GSAP sur le fil principal : elles continuent de bouger quand la page est occupée. À la première
// visite, le préchargeur tourne pendant que React monte la page et que three.js et l'avatar s'installent : sur un
// téléphone moyen, le fil principal n'y rend qu'une douzaine d'images par seconde, et une animation GSAP saccade
// d'autant ; celles-ci restent à la cadence de l'écran.
//
// Mêmes courbes que GSAP : chaque ease est échantillonnée en une fonction CSS linear() (écart < 1/2000). Sans linear()
// (Chrome < 113, Firefox < 112, Safari < 17.2), `compositeur` vaut false et l'appelant garde ses animations GSAP.
import { gsap } from "./motion";

export const compositeur = (() => {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.Element.prototype.animate === "function" &&
      window.CSS.supports("animation-timing-function", "linear(0, 1)")
    );
  } catch (e) {
    return false;
  }
})();

const arrondi = (v) => Math.round(v * 1e5) / 1e5;
const courbes = new Map();

// Ease GSAP (son nom, ou une fonction de [0, 1] dans [0, 1]) → linear() : 400 échantillons, réduits aux points utiles
// (Ramer-Douglas-Peucker)
export function courbe(nom) {
  if (courbes.has(nom)) return courbes.get(nom);
  const f = typeof nom === "function" ? nom : gsap.parseEase(nom);
  const n = 400;
  const y = Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const garder = new Set([0, n]);
  const pile = [[0, n]];
  while (pile.length) {
    const [a, b] = pile.pop();
    let ecart = 0;
    let k = -1;
    for (let i = a + 1; i < b; i += 1) {
      const d = Math.abs(y[i] - (y[a] + ((y[b] - y[a]) * (i - a)) / (b - a)));
      if (d > ecart) {
        ecart = d;
        k = i;
      }
    }
    if (ecart > 0.0005) {
      garder.add(k);
      pile.push([a, k], [k, b]);
    }
  }
  const points = [...garder].sort((p, q) => p - q);
  const css = `linear(${points
    .map((i) => (i === 0 || i === n ? `${arrondi(y[i])}` : `${arrondi(y[i])} ${arrondi((i / n) * 100)}%`))
    .join(", ")})`;
  courbes.set(nom, css);
  return css;
}

// Valeurs écrites comme pour GSAP (opacity, y en px, yPercent, scaleX) → image clé CSS
const image = ({ opacity, y, yPercent, scaleX }) => {
  const k = {};
  if (opacity !== undefined) k.opacity = opacity;
  const t = [];
  if (yPercent !== undefined) t.push(`translateY(${yPercent}%)`);
  if (y !== undefined) t.push(`translateY(${y}px)`);
  if (scaleX !== undefined) t.push(`scaleX(${scaleX})`);
  if (t.length) k.transform = t.join(" ");
  return k;
};

// Un mouvement de `de` à `a`, après `delai` secondes, pendant `duree` secondes. `fill` comme en CSS : "backwards"
// (l'état de départ s'applique dès maintenant), "forwards" (l'état d'arrivée reste), "both".
export const mouvement = (el, de, a, { delai = 0, duree, ease = "power1.out", fill = "backwards" }) =>
  el.animate([image(de), image(a)], { duration: duree * 1000, delay: delai * 1000, easing: courbe(ease), fill });

// Plusieurs étapes en une seule animation : [{ ...valeurs, offset, ease }], l'ease d'une étape menant à la suivante.
// Une seule animation par propriété et par élément : Chrome refuse de confier au compositeur deux animations du même
// transform sur un élément (l'une des deux reste alors sur le fil principal, et l'autre avec elle).
export const etapes = (el, liste, { delai = 0, duree, fill = "none" }) =>
  el.animate(
    liste.map(({ offset, ease, ...v }) => ({
      ...image(v),
      ...(offset !== undefined ? { offset } : {}),
      ...(ease ? { easing: courbe(ease) } : {}),
    })),
    { duration: duree * 1000, delay: delai * 1000, fill }
  );
