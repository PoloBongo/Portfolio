// Lancé après « react-scripts build » (script « build » de package.json, que Vercel exécute aussi).
//
// Ajoute en tête du code principal l'indice de compilation de V8 (« //# allFunctionsCalledOnLoad », Chrome 136 et
// plus) : Chrome compile alors toutes ses fonctions PENDANT le téléchargement, sur un autre fil, au lieu de les compiler
// une à une sur le fil principal au moment où elles servent pour la première fois. Presque tout ce fichier sert dès
// l'arrivée (React, GSAP, l'accueil) : mesuré sur un téléphone émulé, premier affichage ~190 ms plus tôt.
// Les autres navigateurs ignorent ce commentaire. Terser retire les commentaires, d'où cet ajout après la construction.
// La carte de source est décalée d'une ligne (« ; » en tête des correspondances) pour rester juste.
const fs = require("fs");
const path = require("path");

const INDICE = "//# allFunctionsCalledOnLoad\n";
const dossier = path.join(__dirname, "..", "build", "static", "js");
const fichiers = fs.existsSync(dossier) ? fs.readdirSync(dossier).filter((f) => /^main\.[0-9a-f]+\.js$/.test(f)) : [];

if (!fichiers.length) console.warn("indices-compilation : aucun main.*.js dans build/static/js, rien n'est modifié");

fichiers.forEach((f) => {
  const chemin = path.join(dossier, f);
  const code = fs.readFileSync(chemin, "utf8");
  if (code.startsWith(INDICE)) return;
  fs.writeFileSync(chemin, INDICE + code);
  const carte = `${chemin}.map`;
  if (fs.existsSync(carte)) {
    const m = JSON.parse(fs.readFileSync(carte, "utf8"));
    m.mappings = `;${m.mappings}`;
    fs.writeFileSync(carte, JSON.stringify(m));
  }
  console.log(`indices-compilation : ${f} sera compilé pendant son téléchargement`);
});
