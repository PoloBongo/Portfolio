import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import Backend from "i18next-http-backend";

// La langue de l'adresse (/fr, /en, /es) passe en premier. Avant, la langue du navigateur décidait d'abord (un visiteur
// au navigateur anglais sur /fr téléchargeait l'anglais, la page s'affichait, puis LanguageWrapper repassait en français :
// deux traductions et deux rendus complets). Le résultat affiché ne change pas : c'est toujours la langue de l'adresse.
// Hors de ces adresses (racine « / »), la détection habituelle s'applique comme avant.
const detecteur = new LanguageDetector();
detecteur.addDetector({
  name: "adresse",
  lookup() {
    const m = typeof window !== "undefined" ? /^\/(fr|en|es)(?:\/|$)/.exec(window.location.pathname) : null;
    return m ? m[1] : undefined;
  },
});

i18n
  // i18next-http-backend
  // loads translations from your server
  // https://github.com/i18next/i18next-http-backend
  .use(Backend)
  // detect user language
  // learn more: https://github.com/i18next/i18next-browser-languageDetector
  .use(detecteur)
  // pass the i18n instance to react-i18next.
  .use(initReactI18next)
  // init i18next
  // for all options read: https://www.i18next.com/overview/configuration-options
  .init({
    debug: process.env.NODE_ENV === "development",
    fallbackLng: "fr",
    // fr-FR → fr : évite de chercher /locales/fr-FR/translation.json (inexistant)
    load: "languageOnly",
    // keySeparator: false,

    // ordre par défaut de i18next-browser-languagedetector, précédé de l'adresse
    detection: {
      order: ["adresse", "querystring", "cookie", "localStorage", "sessionStorage", "navigator", "htmlTag"],
      caches: ["localStorage"],
    },

    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
  });

i18n.on("initialized", () => {
  document.documentElement.lang = i18n.language;
});

i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});

export default i18n;
