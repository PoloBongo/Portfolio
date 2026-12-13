// Serveur MCP du portfolio (Streamable HTTP, sans session, réponses JSON), en lecture seule : un agent peut lire le
// profil et la liste des projets. Une seule source : public/llms.txt (inclus dans la fonction, voir vercel.json).
const fs = require("fs");
const path = require("path");

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVEUR = { name: "arthur-bru-portfolio", title: "Arthur BRU — Portfolio", version: "1.0.0" };
const CATEGORIES = {
  "Web projects": "web",
  "AI projects": "ai",
  "Unity projects": "unity",
  "Unreal Engine projects": "unreal",
  "Game jams": "gamejam",
};

let contenu = null;

// llms.txt → { resume, liens, projets }
function lire() {
  if (contenu) return contenu;
  const texte = fs.readFileSync(path.join(process.cwd(), "public", "llms.txt"), "utf8").replace(/\r/g, "");
  const sections = new Map(
    texte.split(/^## /m).slice(1).map((s) => [s.slice(0, s.indexOf("\n")).trim(), s.slice(s.indexOf("\n") + 1)])
  );
  const lignes = (bloc = "") =>
    [...bloc.matchAll(/^- \[([^\]]+)\]\(([^)]+)\)(?:: (.*))?$/gm)].map(([, titre, url, description = ""]) => ({
      titre,
      url,
      description,
    }));
  const details = new Map(lignes(sections.get("AI projects")).map((p) => [p.url, p.description]));
  const projets = [];
  (sections.get("Project pages") || "")
    .split(/^### /m)
    .slice(1)
    .forEach((bloc) => {
      const category = CATEGORIES[bloc.slice(0, bloc.indexOf("\n")).trim()];
      lignes(bloc).forEach(({ titre, url, description }) =>
        projets.push({ id: url.split("/").pop(), title: titre, category, url, description, details: details.get(url) })
      );
    });
  contenu = {
    resume: (texte.match(/^> (.*)$/m) || [])[1] || "",
    liens: [...lignes(sections.get("Main pages")), ...lignes(sections.get("Elsewhere"))].map(({ titre, url }) => ({
      title: titre,
      url,
    })),
    projets,
  };
  return contenu;
}

const OUTILS = [
  {
    name: "get_profile",
    description: "Who Arthur BRU is (web and AI developer) and where to reach them: contact page, GitHub, LinkedIn.",
    inputSchema: { type: "object", properties: {} },
    appel: () => ({ summary: lire().resume, links: lire().liens }),
  },
  {
    name: "list_projects",
    description: "List the portfolio projects: id, title, category, short description and page URL.",
    inputSchema: {
      type: "object",
      properties: { category: { type: "string", enum: Object.values(CATEGORIES) } },
    },
    appel: ({ category }) =>
      lire()
        .projets.filter((p) => !category || p.category === category)
        .map(({ details, ...p }) => p),
  },
  {
    name: "get_project",
    description: "One project by id (see list_projects), with its technical details when available.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    appel: ({ id }) => lire().projets.find((p) => p.id === id) || null,
  },
];

const reponse = (id, result) => ({ jsonrpc: "2.0", id, result });
const erreur = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

function traiter(message) {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return erreur(null, -32600, "Invalid Request");
  }
  const { id, method, params = {} } = message;
  if (id === undefined) return null; // notification : rien à répondre
  if (method === "initialize") {
    const voulue = params.protocolVersion;
    return reponse(id, {
      protocolVersion: VERSIONS.includes(voulue) ? voulue : VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: SERVEUR,
    });
  }
  if (method === "ping") return reponse(id, {});
  if (method === "tools/list") return reponse(id, { tools: OUTILS.map(({ appel, ...outil }) => outil) });
  if (method === "tools/call") {
    const outil = OUTILS.find((o) => o.name === params.name);
    if (!outil) return erreur(id, -32602, `Unknown tool: ${params.name}`);
    const resultat = outil.appel(params.arguments || {});
    return reponse(id, {
      content: [{ type: "text", text: resultat === null ? "No project with this id." : JSON.stringify(resultat) }],
      isError: resultat === null,
    });
  }
  return erreur(id, -32601, `Method not found: ${method}`);
}

module.exports = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json(erreur(null, -32000, "Use POST (Streamable HTTP, stateless)"));
  }
  let corps = req.body;
  if (typeof corps === "string") {
    try {
      corps = JSON.parse(corps);
    } catch (e) {
      corps = undefined;
    }
  }
  if (!corps) return res.status(400).json(erreur(null, -32700, "Parse error"));
  const lot = Array.isArray(corps);
  const reponses = (lot ? corps : [corps]).map(traiter).filter(Boolean);
  if (!reponses.length) return res.status(202).end();
  return res.status(200).json(lot ? reponses : reponses[0]);
};
