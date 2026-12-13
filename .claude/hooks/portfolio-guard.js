#!/usr/bin/env node
// Garde-fous du portfolio, lancé par les hooks de .claude/settings.json. Chaque règle vient d'une panne déjà vécue.
// Avant une commande : refuse ce qui casserait à coup sûr. Après une écriture : signale, sans bloquer.
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();

const answer = (value) => {
  process.stdout.write(JSON.stringify(value));
  process.exit(0);
};
const deny = (reason) =>
  answer({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });
const notify = (lines) =>
  answer({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `Garde-fou du portfolio :\n- ${lines.join("\n- ")}` } });

// Un fichier suivi par git et contenant TMPDEBUG : les lignes de mesure temporaires ne partent jamais en commit
function debugLeft() {
  try {
    return execSync('git grep -n "TMPDEBUG" -- src', { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch (e) {
    return "";
  }
}

function beforeCommand(input) {
  const command = (input.tool_input && input.tool_input.command) || "";

  // Les gros blocs en ligne de commande cassent sur les guillemets : deux pannes vécues
  const heredoc = command.match(/<<-?\s*['"]?\w+['"]?\n([\s\S]*)/);
  if (heredoc && heredoc[1].split("\n").length > 40) {
    deny("Bloc de plus de 40 lignes en ligne de commande : écrire le script avec l'outil Write dans le scratchpad, puis le lancer.");
  }

  if (/\bgit\s+commit\b/.test(command)) {
    const left = debugLeft();
    if (left) deny(`Lignes TMPDEBUG encore présentes, à retirer avant le commit :\n${left.slice(0, 600)}`);
  }

  // Le cache ESLint périmé produit des erreurs fantômes au build
  if (/\bnpm\s+run\s+build\b/.test(command)) {
    try {
      fs.rmSync(path.join(ROOT, "node_modules/.cache/.eslintcache"), { force: true });
    } catch (e) {
      // sans gravité : le build dira si le cache gêne
    }
  }
}

function afterWrite(input) {
  const file = input.tool_input && input.tool_input.file_path;
  if (!file) return;
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  if (rel.startsWith("..")) return;
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    return;
  }
  const issues = [];

  if (/^public\/locales\/[^/]+\/translation\.json$/.test(rel)) {
    const lf = (text.match(/(?<!\r)\n/g) || []).length;
    if (lf > 0) issues.push(`${rel} a ${lf} fin(s) de ligne LF : ces fichiers sont en CRLF, insérer par un script Node.`);
    try {
      JSON.parse(text);
    } catch (e) {
      issues.push(`${rel} n'est plus un JSON valide : ${e.message}`);
    }
  }

  if (/^src\/.*\.js$/.test(rel)) {
    const look = new RegExp("\\(\\?<[=!]");
    if (look.test(text)) issues.push(`${rel} contient une regex à recherche arrière : erreur de syntaxe sur Safari < 16.4, tout le bundle tomberait.`);
    if (/\b(?:uniform|varying)\s+\w+\s+active\b|\b(?:float|vec[234])\s+active\s*[=;]/.test(text)) issues.push(`${rel} : « active » est un mot réservé en GLSL.`);
    if (/startViewTransition\s*\([\s\S]{0,400}requestAnimationFrame/.test(text)) issues.push(`${rel} : requestAnimationFrame près d'une View Transition ; dans son rappel le rendu est suspendu, abandon après 4 s.`);
  }

  if (/^src\/.*\.css$/.test(rel) && /calc\([^;{}]*cqw[^;{}]*\)/.test(text)) {
    issues.push(`${rel} : calc() avec cqw ; postcss-calc échoue au build sur les unités mélangées, calculer en JS ou en pourcentages.`);
  }

  if (issues.length) notify(issues);
}

let raw = "";
process.stdin.on("data", (d) => {
  raw += d;
});
process.stdin.on("end", () => {
  let input = {};
  try {
    input = JSON.parse(raw || "{}");
  } catch (e) {
    process.exit(0);
  }
  if (input.hook_event_name === "PreToolUse") beforeCommand(input);
  else if (input.hook_event_name === "PostToolUse") afterWrite(input);
  process.exit(0);
});
