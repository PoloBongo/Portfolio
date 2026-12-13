---
description: Exécuter un lot du plan motion v3 du portfolio, de la lecture à la vérification
argument-hint: "<numéro du lot, ou « suivant »>"
---

Exécutez le lot $ARGUMENTS du plan motion v3.

1. Lisez la mémoire `project_motion_v3_plan`, le skill `motion-recipes` et `.claude/plan-board.json`. Relisez les votes avec
   `/labo-avis` s'ils ont pu changer. Sans numéro, prenez le premier lot marqué `a-faire`.
2. Passez le lot à `en-cours` dans `.claude/plan-board.json`, le panneau `/suivi` se met à jour.
3. Annoncez en quelques lignes ce que le lot contient et ce qui en est exclu par les votes. N'élargissez pas le périmètre.
4. Avancez effet par effet, chacun avec son état fixe en mouvement réduit. Lisez sa fiche dans
   `.claude/skills/motion-recipes/references/recettes.md` et sa source avant de l'écrire. Mettez `MOTION.md` à jour.
5. Vérifiez avec le skill `portfolio-qa` : `CI=true npm run build`, bureau, mobile, mouvement réduit, FR/EN/ES, retour
   navigateur, console, 60 i/s, transitions filmées et décodées. Regardez les rendus, ne vous fiez pas aux seules mesures.
6. Passez le lot à `fait` seulement si tout cela est vérifié ; sinon `a-verifier`, avec ce qui reste dans `note`.
7. Mettez la mémoire à jour. Dites ce qui marche, ce qui ne marche pas et ce qui n'a pas été testé.

Ne commitez pas et ne poussez pas sans demande : le lot s'arrête à une arborescence de travail vérifiée.
