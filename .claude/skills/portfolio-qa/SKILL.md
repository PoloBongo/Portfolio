---
name: portfolio-qa
description: Vérifier visuellement et mesurer le portfolio d'Arthur BRU avant de conclure une modification d'interface ou d'animation (serveur de dev, émulation mobile et mouvement réduit, vidéo des transitions décodée avec ffmpeg, images par seconde, Lighthouse, trace de performance, build CI).
---

# Vérifier le portfolio

## Serveurs
- Dev (HMR) en arrière-plan : `$env:BROWSER="none"; $env:PORT="3055"; npm start` → http://localhost:3055/fr. Le cache ESLint du serveur devient périmé : `rm node_modules/.cache/.eslintcache`, puis `touch` des fichiers.
- Build de production : `rm -f node_modules/.cache/.eslintcache; CI=true npm run build` (les avertissements ESLint font échouer le build), puis le servir (voir « Servir le build » plus bas). Mesurer Lighthouse et les images par seconde **sur ce build**, pas sur le serveur de dev.

## Navigateur de test (chrome-devtools)
- `emulate` : `viewport: "1440x900x1"`, `"390x844x3,mobile,touch"`, `"844x390x3,mobile,touch,landscape"` ; `prefersReducedMotion: "reduce"` ou `"no-preference"` (à remettre après un test).
- `navigate_page` (`type: "url"` ou `"reload"`, `ignoreCache: true`), `evaluate_script` (asynchrone possible, pas d'option `timeout`), `take_screenshot` avec `filePath` puis `Read` de l'image.
- Rejouer le préloader complet : `sessionStorage.removeItem("introPlayed")` puis recharger. En dev : `window.lenis.scrollTo(y, { immediate: true, force: true })`, `window.gsap`. (`__field.debug()` et `__rag` n'existent plus.)
- Une fenêtre Chrome de test **réduite** bride `requestAnimationFrame` à ~1 Hz (faux « 1 i/s ») : restaurer la fenêtre avant de mesurer.

## Juger une animation ou une transition
Une capture ne suffit pas : `screencast_start` → déclencher l'action (`evaluate_script`) → `screencast_stop` (fichier mp4), puis décoder avec ffmpeg
`ffmpeg -y -ss <début> -i <video> -vf "fps=8,scale=480:300,tile=4x5" -frames:v 1 planche.png` et lire la planche avec `Read` (1 fps pour repérer le moment, 8 fps pour le détail). Un appel d'outil dure plusieurs secondes : ne pas compter sur des captures successives pour attraper un instant précis.

## La carte (accueil, depuis 2026-11-07)
- Section sticky de 800 svh (`Carte.js`, canvas Three.js propre) : se déplacer par **fractions de défilement** (0 nom, ~0,3 repère, ~0,8 fil des étapes, 1 régions) avec `window.lenis.scrollTo`. Nav des étapes cliquable (`onSeek`).
- Tester en **cadres iframe** de 260 / 390 / 800 px de large (le viewport réel ne suffit pas) et en émulation mobile + `prefersReducedMotion: "reduce"` (liste statique des étapes). Vérifier le retour du navigateur depuis une page projet (ancre, Lenis `resize()` avant `scrollTo`).
- Sélection (`Featured.js`) : défilement horizontal épinglé, 70 svh par projet ; pile verticale ≤ 900 px et en mouvement réduit.
- Le hook du dépôt bloque les commandes de plus de 40 lignes : écrire les scripts dans le scratchpad.
- Le watcher CRA sous Windows rate parfois une édition : toucher le fichier. Ne pas lancer `prettier --write` sur les fichiers existants (CRLF, reformate tout).
- Avant de supprimer un composant, vérifier ses imports CSS (`css/Landing.css` n'était importé que par l'ancien `Hero.js`).

- **Juger la régularité d'une vidéo en texture** : les i/s ne la montrent pas (60 i/s stables avec une vidéo qui saccade). Instrumenter le moteur sur le serveur de dev (une ligne `// TMPDEBUG` poussant `[pos, p, mode, texture.version, el.currentTime]` dans `window.__scLog`), rejouer la molette, compter les intervalles (en rendus) entre deux changements de `version` : un clip 30 i/s sur 60 Hz doit donner 2, 2, 2… Comparer à un `<video>` ordinaire + `requestVideoFrameCallback` pour écarter l'environnement (116 écarts sur 119 à 2). Retirer les lignes `TMPDEBUG` avant le build (`grep -rn TMPDEBUG src`).
- **Rotation à la main** : `window.__field.debug()` donne `springs` (angles, vitesses), `zones` (où l'objet se prend) et `grabbing`. Tester sans souris avec des `PointerEvent` sur `window` (`pointerType: "mouse"`, `isPrimary: true`, `button: 0`) : `pointerdown` au centre d'une zone, une dizaine de `pointermove` toutes les 16 ms, capture d'écran **tenu**, puis `pointerup` et échantillonner `springs.<clé>.yaw` toutes les 60 ms (retour à 0 en ≈ 1,7 s avec un dépassement). Après un rechargement la mise en page bouge encore : redéfiler vers `[data-stage='skills']` deux ou trois fois avant de mesurer (la zone des compétences n'est active que quand la manette éclatée est bien au centre). Un clic synthétique sur un vrai lien (`.hero__act a`, `.skill a`) navigue pour de bon : le mettre en dernier dans un test.
- **Copie au clic** : remplacer `navigator.clipboard.writeText` par un espion avant de dispatcher un `MouseEvent('click', { clientX, clientY, detail: 1, bubbles: true })` sur `document.elementFromPoint(x, y)` (un clic synthétique n'a pas d'activation utilisateur) ; un `mousedown` avec `detail: 2` doit renvoyer `defaultPrevented === true`. Pour voir l'effet (≈ 1,7 s), filmer (`screencast`) puis décoder à 6 i/s.
- Une page de test restée ouverte pendant un rebuild du build statique donne `Unexpected token '<'` en console (anciens chunks absents, et le script Speed Insights en local) : faux positif.

## Mesures attendues
- Images par seconde : boucle `requestAnimationFrame` de 2 à 4 s au repos et pendant l'action, pire image < 25 ms (60 i/s sur Radeon RX 6600 ; une image de ~67 ms à la coupe d'une transition est acceptable).
- `lighthouse_audit` (bureau puis mobile, mode navigation) sur le build : accessibilité, SEO, agentic = 100, bonnes pratiques 100 (96 sur l'accueil servi en local : script Vercel Speed Insights absent, sans gravité). `performance_start_trace` avec `reload: true, autoStop: true` : LCP < 1,5 s, CLS < 0,1, puis `performance_analyze_insight` sur `CLSCulprits` si besoin.
- Règle d'accessibilité qui a déjà échoué : le nom accessible d'un bouton doit contenir son texte visible (`label-content-name-mismatch`).

## Parcourir tout le site d'un coup
Un appel d'outil par page coûte cher : pour les 23 mondes, écrire un script `puppeteer-core` (installé dans le scratchpad, jamais dans le projet) qui visite, attend et capture, puis assembler une planche. Lancer Chrome avec `headless: "new"` et `--use-angle=d3d11 --ignore-gpu-blocklist --enable-webgl --autoplay-policy=no-user-gesture-required` : sans `d3d11`, Chrome sans fenêtre rend en logiciel et les i/s ne valent rien. Pour éviter le préloader : `evaluateOnNewDocument` avec `sessionStorage.setItem("introPlayed", "1")`. Le script du skill `labo-motion` (`scripts/lab-check.js`) reprend ces réglages pour un laboratoire.
ffmpeg `tile` ne garde que la dernière image si les tailles diffèrent (le cadre change quand la barre de défilement disparaît) : normaliser d'abord chaque image avec `scale=700:420:force_original_aspect_ratio=decrease,pad=700:420:(ow-iw)/2:(oh-ih)/2`, puis `-framerate 1 -start_number 0 -i n%02d.jpg -vf tile=2x7 -frames:v 1`.
Un `fullPage` montre les blocs `Reveal` encore masqués : capturer à une position de défilement. Pour analyser une référence externe : `scrollTo` scripté sur 60 à 80 s pendant un `screencast`, puis `fps=1/2.2,scale=360:-1,tile=6x6`. `window.ScrollTrigger.getAll()` et `document.scripts` y révèlent la pile réelle.

## Critères ajoutés le 2026-10-30
- Aucun aplat clair plein écran brutal : un passage de page sombre à clair se juge sur vidéo, il ne doit pas éblouir.
- Le média occupe l'écran : refuser une petite vidéo dans un grand vide.
- Un monde ne montre jamais les images d'un autre projet.
- Le monde Portfolio et les textes ne parlent plus du nuage de points.

## À tester à chaque fois
Bureau 1440×900 et 1366×657, mobile 390×844, mouvement réduit, FR / EN / ES, retour du navigateur, aucune erreur console (hors script Vercel).

## Firefox et Safari (WebKit), ajouté le 2026-11-09
- Pas de téléphone ni de Firefox installé : utiliser **Playwright** dans le scratchpad (`npm i playwright-core`, jamais dans le projet) et `node node_modules/playwright-core/cli.js install firefox webkit`. L'installeur **supprime les anciens navigateurs de test** (Chromium compris) : ils se réinstallent avec la même commande. Les navigateurs préinstallés d'une autre version échouent avec `Browser.setDownloadOptions … legacyInterceptor`.
- `scripts/cross.mjs <dossier de captures> <url de base> desktop|mobile` : ouvre les covers (liste `pages` à adapter) dans Firefox et WebKit, attend 8 s, rend `.vh.is-live`, WebGL 2, erreurs console, débordement horizontal, capture. Servir d'abord le build (voir « Servir le build » plus bas). Mobile = 390×780, `deviceScaleFactor` 2, `isMobile` sauf Firefox (non pris en charge).
- **Limite connue** : le WebKit de Playwright sous Windows ne met pas les `<video>` en texture WebGL (clip noir, titre et effets présents). Les mondes sur clip validés avant (Shadow Scholar, Stay Soul) font pareil : ne pas conclure à un défaut du monde testé. `scripts/vid.mjs` confirme que la vidéo, elle, se décode (`loadeddata`). Un vrai iPhone ou Mac reste nécessaire ; Firefox, lui, rend les clips correctement.
- Lecture d'un canvas WebGL en 2D donne 0 (pas de `preserveDrawingBuffer`) : juger sur capture d'écran.
- Téléphone réel : `npm start` sert aussi sur le réseau local (`http://<IPv4>:3000`, `ipconfig`), même Wi-Fi.
- `lighthouse_audit` exige `pageId` et ne rend **ni score de performance ni LCP** (catégories accessibilité, bonnes pratiques, SEO, agentic) : le LCP et le CLS viennent de `performance_start_trace` (`reload: true, autoStop: true`) après `emulate` (`viewport: "412x823x2.6,mobile,touch"`, `networkConditions: "Fast 4G"`, `cpuThrottlingRate: 4`). Pour revenir au bureau : `emulate` avec `viewport: "1440x900x1"` seul (« No emulation » n'est pas une valeur valide ; omettre le champ), puis recharger. `window.lenis` n'existe qu'en développement : sur le build, `window.scrollTo`.
- Mesures de référence des covers du 2026-11-09 (build, mobile Fast 4G ×4) : Funfair LCP 2,1 s, Inventaire 2,0 s, Attraction Flow 2,1 s, CLS 0, 100/100/100 ; roue à 60 i/s.

## Servir le build (depuis le 2026-12-13)
La page s'appelle `build/app.html` (`scripts/agents.js` renomme `index.html` pour que Vercel puisse répondre en Markdown
sur « / »). `serve -s build` ne la trouve plus. Utiliser le serveur du banc, hors dépôt :
`node serveur.mjs <dossier build> <port>` dans `Documents/Web/Portfolio-atelier/perf` (HTTPS, se replie sur `app.html`),
et arrêter par son identifiant de tâche ce qu'on a lancé.

## Performance : toujours deux profils
- **Sans carte graphique** (ce que mesure PageSpeed) : Lighthouse avec `--use-angle=swiftshader --enable-unsafe-swiftshader`.
  Le site y affiche ses versions fixes (`Effects/acceleration.js`).
- **Avec carte graphique** (un visiteur) : `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`.
- Comparer deux builds en passages alternés (au moins 3), jamais une mesure isolée. Un changement dans l'ordre de
  création des contextes WebGL se paie : mesurer (créer à part le contexte du fond a coûté 9 points).
- Banc : `gl-espion.mjs` (temps du fil principal dans WebGL), `sortie-pages.mjs` (quitter chaque page sans recharger),
  `fonctionnel.mjs` (préchargeur), `scenes-navigateurs.mjs` (Chrome, Firefox, WebKit).

## Préversions Vercel
Protégées par la connexion Vercel. Un lien de partage temporaire ouvre l'accès à quiconque l'a : le créer seulement avec
l'accord de l'utilisateur, ne pas le diffuser. Les en-têtes, réécritures et fonctions `api/` ne se testent que là.
