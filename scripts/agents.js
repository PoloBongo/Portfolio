// Lancé après « react-scripts build » (script « build » de package.json).
//
// Version Markdown de l'accueil pour les agents (requête « Accept: text/markdown ») : copie de llms.txt, servie en
// text/markdown grâce à son extension. Vercel sert les fichiers AVANT d'appliquer les réécritures de vercel.json :
// tant que build/index.html existe, « / » ne peut pas être aiguillé. La page de l'application devient donc app.html,
// et vercel.json envoie vers elle (ou vers le Markdown).
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const build = path.join(__dirname, "..", "build");
fs.mkdirSync(path.join(build, "agents"), { recursive: true });
fs.copyFileSync(path.join(build, "llms.txt"), path.join(build, "agents", "accueil.md"));
fs.renameSync(path.join(build, "index.html"), path.join(build, "app.html"));

// Index des « skills » (/.well-known/agent-skills) : écrit ici pour que l'empreinte corresponde toujours au fichier servi
const skills = path.join(build, ".well-known", "agent-skills");
const liste = fs
  .readdirSync(skills, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map(({ name }) => {
    const octets = fs.readFileSync(path.join(skills, name, "SKILL.md"));
    const description = octets.toString("utf8").match(/^description: (.*?)\r?$/m)[1];
    const empreinte = crypto.createHash("sha256").update(octets).digest("hex");
    return { name, type: "skill-md", description, url: `/.well-known/agent-skills/${name}/SKILL.md`, digest: `sha256:${empreinte}` };
  });
const index = { $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json", skills: liste };
fs.writeFileSync(path.join(skills, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
