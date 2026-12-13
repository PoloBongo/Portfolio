// WebMCP : les actions du site proposées aux agents IA du navigateur. Chargé seulement si le navigateur sait les
// recevoir (voir index.js) ; les deux outils ne font que lire la liste des projets et changer de page.
import i18n from "../i18n";
import { CATEGORIES, WORKS, titleOf, workPath } from "../Pages/work";

const langue = () => {
  const l = (i18n.language || "").split("-")[0];
  return ["fr", "en", "es"].includes(l) ? l : "fr";
};

const PAGES = { home: "", contact: "/contactMe", ...Object.fromEntries(CATEGORIES.map((c) => [c.id, c.path])) };

const texte = (t) => ({ content: [{ type: "text", text: t }] });

const OUTILS = [
  {
    name: "list_projects",
    description: "List the projects of Arthur BRU's portfolio: title, category, short description and page URL.",
    inputSchema: {
      type: "object",
      properties: { category: { type: "string", enum: CATEGORIES.map((c) => c.id) } },
    },
    execute: ({ category } = {}) => {
      const t = i18n.getFixedT(langue());
      const liste = WORKS.filter((w) => !category || w.category.id === category).map((w) => ({
        id: w.slug,
        title: titleOf(w, t),
        category: w.category.id,
        description: t(`Work.Tagline.${w.slug}`),
        url: window.location.origin + workPath(langue(), w.slug),
      }));
      return texte(JSON.stringify(liste));
    },
  },
  {
    name: "open_page",
    description:
      "Show a page of this portfolio to the user: home, contact, a category, or one project (use an id returned by list_projects).",
    inputSchema: {
      type: "object",
      properties: { page: { type: "string", enum: [...Object.keys(PAGES), ...WORKS.map((w) => w.slug)] } },
      required: ["page"],
    },
    execute: ({ page } = {}) => {
      const chemin = Object.prototype.hasOwnProperty.call(PAGES, page)
        ? `/${langue()}${PAGES[page]}`
        : WORKS.some((w) => w.slug === page) && workPath(langue(), page);
      if (!chemin) return texte(`Unknown page: ${page}`);
      window.history.pushState({}, "", chemin);
      window.dispatchEvent(new PopStateEvent("popstate"));
      return texte(`Opened ${chemin}`);
    },
  },
];

export function declarerOutils(contexte) {
  OUTILS.forEach((outil) => {
    Promise.resolve(contexte.registerTool(outil)).catch(() => {});
  });
}
