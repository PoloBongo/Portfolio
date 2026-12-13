// La 3D est-elle dessinée par une carte graphique ? Sans accélération (désactivée dans le navigateur, pilote refusé,
// machine virtuelle, robots de mesure), Chrome la calcule sur le processeur : la page se figeait plusieurs secondes.
// Le site montre alors ses versions fixes (affiche de l'avatar, fond en dégradé, mondes sans scène 3D).
//
// Le fond (Aurora.js), premier contexte 3D de la page, est passé en paramètre et sert au test : aucun contexte de plus
// pour les visiteurs équipés. Ne pas créer ce contexte à part pour le lui transmettre ensuite : mesuré avec
// Lighthouse, le démarrage en devenait nettement plus bloquant (86 → 77 sur ordinateur).
const LOGICIEL = /swiftshader|llvmpipe|softpipe|software|basic render/i;

let verdict = null;

function materiel(gl) {
  let nom = String(gl.getParameter(gl.RENDERER));
  // Chrome et Safari masquent le nom derrière « WebKit WebGL » ; Firefox le donne directement
  if (/^webkit/i.test(nom)) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    if (info) nom = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  }
  return !LOGICIEL.test(nom);
}

export default function accelerationGraphique(contexte) {
  if (verdict !== null) return verdict;
  try {
    const gl = contexte || document.createElement("canvas").getContext("webgl");
    verdict = !!gl && materiel(gl);
    if (gl && !contexte) gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch (e) {
    verdict = false;
  }
  return verdict;
}
