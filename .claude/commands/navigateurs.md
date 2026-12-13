---
description: Tester une page ou un monde du portfolio dans Firefox et WebKit (bureau et mobile), puis lire les captures
argument-hint: "<slug du projet, ou plusieurs séparés par des espaces>"
---

Testez `$ARGUMENTS` (sans argument : les mondes modifiés depuis le dernier commit) dans Firefox et WebKit.

1. Lisez le skill `portfolio-qa`, section « Firefox et Safari (WebKit) » (installation de Playwright dans le scratchpad, limite
   connue des clips noirs dans le WebKit de Windows).
2. Construisez le site (`CI=true npm run build`) puis servez-le en arrière-plan comme le dit la section « Servir le build » du skill (port 5055).
3. Copiez `.claude/skills/portfolio-qa/scripts/cross.mjs` dans le scratchpad (là où `playwright-core` est installé), mettez
   les slugs dans `pages`, lancez `desktop` puis `mobile`, assemblez les captures en planches et lisez-les.
4. Rapportez par navigateur : monde vivant (`.vh.is-live`), WebGL 2, erreurs console, débordement horizontal, rendu. Distinguez
   un défaut du monde d'une limite de l'environnement (clips noirs dans WebKit sous Windows : comparer avec un monde déjà validé).
5. Arrêtez le serveur. Ne modifiez pas le code sans accord.
