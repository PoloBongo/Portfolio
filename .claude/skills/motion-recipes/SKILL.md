---
name: motion-recipes
description: >-
  Recettes techniques des effets du laboratoire motion du portfolio d'Arthur BRU (crue topographique, fil, fenêtre à
  formes SDF, nom en trois actes, rubans 3D, terrain de courbes de niveau, écran de commandes, mondes sur vrais clips,
  physique), avec leurs sources, le statut des votes et l'endroit où les intégrer. À utiliser pour tout travail
  d'animation du plan motion v3 : intégrer un effet au site, écrire un shader, une transition, une chorégraphie de
  défilement, un monde en plein écran, ou reprendre un lot du plan, même sans citer le nom de l'effet.
---

# Recettes motion du portfolio

> **Historique (plan v3, octobre-novembre 2026).** Le site a été refait en style manga et mis en ligne le 2026-11-15 :
> la « carte », plusieurs composants et le plan par lots cités ici n'existent plus. Les recettes (shaders, physique,
> chorégraphies) restent utiles ; vérifier dans `src/` avant de suivre un chemin de fichier.

Ce skill relie le laboratoire au site. Les effets du laboratoire sont des prototypes vérifiés : le travail restant est de
les porter dans `src/` sans perdre ce qui les rend beaux. Lire `MOTION.md` et la fiche mémoire `project_motion_v3_plan`
avant de commencer un lot : elles portent le plan, les votes et l'ordre.

- `references/recettes.md` : chaque effet, son principe, ses réglages clés et ses pièges. Lire la fiche de l'effet avant
  de l'intégrer.
- `sources/` : le code des bancs tel que publié (`b-*.js`, `core.js`, `style.css`). C'est une référence à porter, pas un
  module à importer : le site a son moteur, sa porte `onReady`, ses contraintes de SEO et de mouvement réduit.
- Le plan et les bancs jouables : https://claude.ai/artifact/8JRSESnszQRSnpkLTw3zkd (`#plan`, `#t1`…). Les votes vivent
  dans sa base, collection `verdicts` : `/labo-avis` les relit. Ils peuvent avoir changé depuis ce tableau.

## Statut des effets (votes du 2026-10-30)

| Id | Effet | Vote | Cible | Lot |
| --- | --- | --- | --- | --- |
| T1 | Crue topographique | Retenu | `PageTransition.js`, `Preloader.js`, canvas de fond | 1 |
| K1 | Le nom joue les trois métiers | Caduc : `Hero.js` supprimé (2026-11-07), le nom ouvre `Carte.js` | `Carte.js` | A |
| K2 | Le nom se replie en logo | Caduc (Hero supprimé), à refaire si besoin depuis `Carte` | `Carte.js`, `Navbar` | 2 |
| D5 | Rubans de compétences | Caduc : `Marquee` supprimé, compétences refaites (voir C1) | | |
| S1 | Le fil | Retenu | `Effects/Thread.js` à créer | 3 |
| T2 | Carte → monde | FAIT et validé (2026-11-09) en **pré-geste** : la carte cliquée se soulève, les autres reculent (0,52 s), puis la transition signature du monde joue, inchangée (pas de morphing) | `Effects/lift.js`, `PageTransition.js`, balises `data-lift` / `data-lift-dim` / `data-lift-scope` | 4 |
| HUB | Fil de la région en tête des hubs | FAIT et validé (2026-11-09) | `RegionThread.js`, `ProjectsPage.js`, `HubShowcase.js` | 4 |
| S2 | Fenêtre qui change de forme | Remplacé par `Featured.js` (« le fil des lieux », défilement horizontal épinglé, boucle vidéo du projet actif) | `Featured.js`, `Featured.css` | 4 |
| M1 | Shadow Scholar, lampe | FAIT (2026-11-09) | `Worlds/shadow-scholar` | 5 |
| M2 | Depths Of Hue, plongée | FAIT (2026-11-09) | `Worlds/depths-of-hue` | 5 |
| M4 | Spacial Race, gravité | FAIT (2026-11-09) | `Worlds/spacial-race` | 5 |
| M3 | Stay Soul, trame | FAIT retravaillé : cellule fine, sans fantôme (2026-11-09) | `Worlds/stay-soul` | 5 |
| M5 | Funfair | REFAIT en maquette tilt-shift (le collage et le mur d'ampoules lui déplaisaient) (2026-11-09) | `Worlds/funfair` | 5 |
| D3 | La carte se soulève | FAIT dans `Carte` (tranche 1), à valider | `Carte.js`, `Effects/carte/` | A |
| I1 | Arthur sort de la carte, parcours lycée, Bachelor, Master | Prototype, détails à revoir | banc `i1` de l'Artifact Wb1kCMhZgDDvduMeApXjbq | A |
| A3 | Avatar d'Arthur, version peinture | Prototype, détails à revoir | plugin `avatar-3d` | A |
| R1–R4 | Refonte « La carte » : **R4 choisi** (repère « Arthur est ici »), R1–R3 abandonnés, avatars supprimés | FAIT : arrivée, fil des 5 étapes, 3 régions, accueil basculé ; non commité, à valider | `Carte.js`, `Effects/carte/{terrain,scene}.js`, `Carte.css` ; maquette Artifact Wb1kCMhZgDDvduMeApXjbq | A |
| C1 | Écran des commandes | Remplacé : compétences « preuve par les projets » (28 compétences, rattachement par `tags` des projets + certificats Educative), plus de manette | `Skills.js`, `skillsData.js`, `Skills.css` | 7 |
| P1 | Le nom tombe | FAIT et validé (2026-11-09) : `Effects/footerDrop.js`, Matter.js en chunk à part, lettres attrapables et poussées, curseur « Attraper » | `Footer.js`, `Effects/footerDrop.js` | 7 |
| U1 | Micro-interactions | Retenu ; le menu a reçu « le fil » (repère « Arthur est ici » qui glisse sur la liste) le 2026-11-09 | `Cursor.js`, `Button.js`, `Navbar`, `Hud` | 1 et 9 |
| CERT | Certifications : passeport de tampons qui s'impriment au défilement | FAIT et validé (2026-11-09) | `CertificateCarousel.js`, `css/Passport.css` | 7 |
| 404 | Le repère de la carte remplace le « 0 », « Arthur est perdu » | FAIT et validé (2026-11-09) | `Pages/ErrorPage.js`, `css/Pages.css` | 7 |
| W1 | B.A Immobilier | FAIT (2026-11-09), à valider | `Worlds/ba-immobilier` | 8 |
| M6 | Météo, pluie | FAIT, temps réel de Tours, la buée ne revient pas (2026-11-09) | `Worlds/meteo-dashboard` | 8 |
| W2 | Au fil des images | FAIT avec les vraies photos de la boutique (2026-11-09), à valider | `Worlds/au-fil-des-images` | 8 |
| W3 | RATP, palettes | FAIT en complément (2026-11-09), à valider | `Worlds/ratp` | 8 |
| D1 | Manette à travers le nom | **Refusé** | ne pas construire | |
| D2 | Un objet, trois ombres | **Refusé** le 2026-10-31 | ne pas construire | |
| D4 | Quatrième dimension | **Refusé** le 2026-10-31 | ne pas construire | |

## Règles d'intégration

- **Le texte reste du HTML.** Un effet peint en canvas double un vrai texte, jamais l'inverse.
- **Mouvement réduit d'abord.** Écrire l'état fixe en même temps que l'effet : `prefersReducedMotion()`, rien en boucle.
- **Porte de démarrage.** Toute entrée de page passe par `onReady(() => tl.play())`.
- **WebGL** : `Stage.js` garde le fond d'isolignes seul ; la carte (`Carte`) a son propre canvas Three.js à part. Pas d'autre contexte sans raison. `controller.js` et `objects.js` ne servent plus qu'à la carte.
- **Jetons de mouvement** : pas de courbe en dur, passer par `EASE` de `Effects/motion.js`.
- **Pas de CSS calc mélangé** en `cqw` ou `var()` (`postcss-calc`), pas de regex à recherche arrière (Safari ancien).
- **Chunks** : tout ce qui dépasse quelques Ko se charge à la demande, le JS principal reste sous 200 Ko gzip.
- Vérifier chaque lot avec le skill `portfolio-qa`, puis le build CI. Commit et push seulement sur demande.
