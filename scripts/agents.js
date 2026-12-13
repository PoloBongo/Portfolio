// Lancé après « react-scripts build » (script « build » de package.json).
//
// Version Markdown de l'accueil pour les agents (requête « Accept: text/markdown ») : copie de llms.txt, servie en
// text/markdown grâce à son extension. Vercel sert les fichiers AVANT d'appliquer les réécritures de vercel.json :
// tant que build/index.html existe, « / » ne peut pas être aiguillé. La page de l'application devient donc app.html,
// et vercel.json envoie vers elle (ou vers le Markdown).
const fs = require("fs");
const path = require("path");

const build = path.join(__dirname, "..", "build");
fs.mkdirSync(path.join(build, "agents"), { recursive: true });
fs.copyFileSync(path.join(build, "llms.txt"), path.join(build, "agents", "accueil.md"));
fs.renameSync(path.join(build, "index.html"), path.join(build, "app.html"));
