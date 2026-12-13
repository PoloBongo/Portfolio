// WebGL 2 disponible ? Un seul test pour tout le site et toute la visite, et son contexte d'essai est aussitôt rendu.
//
// Avant, chaque monde 3D créait le sien (la grande roue, un de plus à chaque visite), jamais rendu : chaque création
// bloquait la page ~0,1 s à l'arrivée sur le monde, et ces contextes restaient comptés parmi les contextes actifs du
// navigateur jusqu'au passage du ramasse-miettes. Chrome n'en garde que 16 : au-delà, il tue le plus ancien, celui du
// fond animé (aurore, isolignes), qui disparaissait au 8e monde 3D visité d'affilée.
//
// Le fond du site (stage3d/createScene.js) crée son propre contexte WebGL 2 au démarrage, avant les mondes : s'il y
// parvient, il le signale (signalerWebgl2) et aucun contexte d'essai n'est créé.
import accelerationGraphique from "./acceleration";

let disponible = null;

export function signalerWebgl2() {
  disponible = true;
}

export default function webgl2Disponible() {
  // Calculée par le processeur, la 3D vaut absente
  if (!accelerationGraphique()) return false;
  if (disponible === null) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      disponible = !!gl;
      const perte = gl && gl.getExtension("WEBGL_lose_context");
      if (perte) perte.loseContext();
    } catch (e) {
      disponible = false;
    }
  }
  return disponible;
}
