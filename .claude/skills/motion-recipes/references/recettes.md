# Recettes des effets

Une fiche par effet : le principe, les réglages qui font le rendu, les pièges rencontrés. Sources : `../sources/`.

## Sommaire

Transitions : T1, T2. Chorégraphies : S1, S2. Typographie : K1, K2. Volumes : D3, D5, C1, D1, D2, D4.
Mondes vidéo : fabrique, M1 à M6. Mondes sur mesure : W1 à W3. Détails : P1, U1.

## T1 · Crue topographique (`b-transitions.js`)

Le bruit des isolignes devient un terrain, un niveau d'eau monte et découvre la page suivante.

```glsl
float n = field(p);                                  // même bruit que le fond
float r = length(p - uO) / (0.72 * length(vec2(uAsp, 1.0)));
float h = mix(n, r, 0.6);                            // 0,6 : la crue part du clic sans perdre le relief
float d = h - mix(-0.1, 1.05, uP);                   // d < 0 : submergé
vec2 g = normalize(vec2(dFdx(h), dFdy(h)));
float band = exp(-abs(d) * 22.0);                    // réfraction le long du front
// a échantillonne uv + g*band*0.05, b uv - g*band*0.035, dispersion ±0.016*band sur R et B
```

Réglages : lignes `n * 15.0` (24 était trop dense), ligne d'eau `exp(-abs(d)*260.0)*1.1` (170 et 1,3 faisaient un contour
trop épais), assombrir la page sortante près du front (`a *= 1.0 - 0.6*exp(-max(d,0.0)*9.0)`), zoom léger croisé
(×1,07 sur l'ancienne, ×1,09 → 1 sur la nouvelle). Le bruit doit être celui de `isolines.js` : c'est ce qui fait croire
que la carte se noie. Sur le site : capturer la page sortante et remplacer le rideau de `playWorld`, les genres signature
restent à l'entrée d'un monde. Tester le coût sur mobile, la dérivée `fwidth` demande WebGL2.

## T2 · Carte → monde (`b-transitions.js`)

La vignette reste le même objet. Mesurer le cadre de la carte, poser un fantôme dessus, puis en parallèle : les autres
cartes partent (0,5 s, `power3.in`, décalage depuis la carte choisie), le fantôme va au plein cadre (1,15 s, `expo.inOut`),
son arrondi passe de 12 px à 48 % puis 0 (les deux moitiés du trajet), la vidéo démarre, le titre vole de la carte à sa
place (FLIP sur `x`, `y`, `scale`). `timeline.reverse()` fait le retour. Sur le site : `Flip` est déjà importé ; compatible
avec les View Transitions à condition de ne pas poser de `requestAnimationFrame` dans leur rappel.

## S1 · Le fil (`b-scroll.js`)

Un seul `<path>` SVG dans un repère de 1000 de large. `strokeDashoffset = L - d`, plume = `getPointAtLength(d)`, caméra qui
suit la plume à 48 % de la hauteur, avec amortissement. Dégradé `userSpaceOnUse` sur toute la hauteur (lime, menthe,
violet, rose, crème) : la couleur du fil raconte la page. Chaque bloc apparaît quand le maximum de `y` atteint par la plume
le dépasse : tableau pré-calculé de 600 points, aucun calcul de longueur par bloc. Le tracé fait : isoligne, soulignement,
tour du portrait, séparateurs de lignes, silhouette de manette, monogramme AB, flèche. Doublon épais à 16 % d'opacité
pour le halo. Sur le site : ancrer le tracé aux blocs réels au lieu de coordonnées fixes, un tracé par point de rupture,
tracé vertical dédié sur mobile.

## S2 · Fenêtre qui change de forme (`b-scroll.js`)

Formes en distance signée, mêlées par `mix(d1, d2, e)` : ellipse, octogone, arche, rectangle arrondi. Pas de 20 à 80 %
de chaque chapitre, creux `sin(e·π)*0.42` au milieu. Fond à deux couleurs mêlées par un bord en courbe de niveau.
**À retravailler** : la fenêtre doit occuper la majeure partie de l'écran dans chaque chapitre, sans grand aplat clair.

## K1 · Le nom joue les trois métiers (`b-type.js`)

Un canvas d'annotations sur les spans du nom, relus par `getBoundingClientRect` après chaque changement de police.

- **Web** : grille de 12 colonnes, cadre par lettre révélé en cascade, marge, marge intérieure et contenu en orange, vert et
  bleu sur la lettre survolée, repères pointillés, infobulle réelle (largeur × hauteur, graisse).
- **IA** : la lettre sous le curseur est la requête. Poids `exp(-|i-q|*0.34) * (0.25 + hasard(q,i))`, normalisés, lissés
  à 12 % par image. Arcs quadratiques d'épaisseur `1 + w*34`, impulsions, barres de poids sous les lettres. Décodage
  `scramble` à l'entrée, police serif italique.
- **Jeu** : logique en 320 px de large, canvas en `image-rendering: pixelated`. Le mot rasterisé donne la carte de
  collisions (`alpha > 110`) et l'image dégradée. Personnage 8 × 8, gravité 0,19, saut −3,5, montée de marches jusqu'à
  4 px, pièces au sommet de chaque colonne, course seule tant qu'on ne joue pas.

Sur le site : garder le `h1`, ne pas décaler la ligne (largeurs figées de `Hero.js`), corriger d'abord la collision T/H.

## K2 · Le nom se replie en logo (`b-sections.js`)

Mesurer les lettres une fois, puis tout en `transform`. Le A et le B glissent vers le logo et rétrécissent, les autres se
referment vers le A ou le B (`scaleX` et opacité), avec un décalage depuis le centre du mot. `transform-origin: 0 0`.

## D3 · La carte se soulève (`b-3d.js`)

Plan de 300 × 300 segments, hauteurs calculées **en JS** une fois (attribut `aH`), pour que sentier et relief soient
exactement sur le même terrain : le hash du GPU ne se reproduit pas en JS. `y = aH * uLift`. Courbes par `fwidth` sur
`vH * 7`, fines et marquées, teinte violette vers menthe avec l'altitude, brouillard par distance. Vue de dessus à
y = 15 pour rester à l'intérieur du plan (à 30 ses bords se voient). `lift` monte de 6 à 34 % du défilement, le sentier
de 26 à 98 %. Tube dessiné par `setDrawRange`. Étiquettes : DOM projeté. Étapes réelles uniquement, dates à fournir.

## D5 · Rubans (`b-3d.js`)

`PlaneGeometry(1, 1, 260, 1)` enroulé en anneau dans le vertex shader, ondulation `sin(3a + t)`. Deux rayons (6,4 et 7,1),
deux inclinaisons opposées, sens inverses. `gl_FrontFacing` retourne l'UV pour garder le texte à l'endroit, le fond est
atténué par `sin(a)`. Vitesse `1 + |vel|*5 + p*2`, amplitude qui baisse avec la vitesse : le ruban se tend. Texture 4096 ×
256 répétée. Dans la même scène que la manette : la profondeur est vraie.

## C1 · Écran des commandes (`b-sections.js`)

Chaque ligne correspond à un préfixe de pièces (`bumper`, `screen`, `stick`, `face`). `part.hoverTarget = 1` allume, puis
après `pad.update` : `part.object.position.addScaledVector(part.ex, 0.3 * amount)` sort la pièce. Trait de la pièce projetée
vers la ligne, courbe de Bézier en SVG. API Gamepad : boutons 4-5 Web, 8-9 IA, 10-11 outils, 0-3 jeu ; à valider sur une
vraie manette, non testée. Le texte reste réel et cliquable.

## Mondes vidéo : fabrique (`b-video.js`)

Un clip, un fragment shader, un calque DOM. Uniforms communs : `uTex`, `uVid`, `uAsp`, `uT`, `uP`, `uM`, `uVel`, `uRes`.
Pointeur lissé. Sur le site : réutiliser `ClipTexture` de `showcaseGL.js`, le `VideoTexture` tremble pendant le défilement.
Monde en plein écran dans le canvas persistant, titre en HTML.

- **M1 Lampe** : nuit `v * vec3(0.035, 0.05, 0.11)`, lames de store, faisceau `smoothstep(0.66, 0.1, d)`, vacillement,
  grain. Titre masqué par `radial-gradient` CSS centré sur le curseur. Poussière : un point par cellule, jamais `pow(noise)`.
- **M2 Plongée** : absorption physique `v * exp(-depth * vec3(2.6, 0.82, 0.3))`, rouge d'abord. Couleur rendue autour du
  curseur, onde au clic. Caustiques : Voronoï F2 − F1 animé et déformé, échelle 7,5, intensité 0,22, à retirer en
  profondeur. Rayons par bruit étiré.
- **M3 Trame** : Bayer 8 × 8 récursif, cellule de 9 à 2 px, six niveaux, palette du logo. **À retravailler** : cellule plus
  fine, fantôme retiré.
- **M4 Gravité** : retournement en perspective (`z = 1 + y*sin(a)*1.1`), `back.inOut`, dispersion radiale selon la vitesse.
  Traits `pow(noise(angle*70, ...), 26)` : fins et plafonnés, ou ils brûlent l'image.
- **M5 Ampoules** : grille de 62 à 30 rangées, chaque ampoule lit le centre de sa cellule, lumière tungstène, chenillard,
  reflet. Titre dans une texture lue sur la même grille, image atténuée ×0,42. Rond de vérité au curseur.
- **M6 Pluie** : trois couches de gouttes en grille, dôme `sqrt(1 - d²)`, réfraction `-n * dôme * 0.05`, traînées. Flou de
  12 échantillons en spirale. Canvas 256 × 144 pour la buée, essuyé par le pointeur : **retirer la repousse**.

## Mondes sur mesure

- **W1 Plan → maquette** : murs `BoxGeometry` montés par `scale.y`, arêtes turquoise conservées (`EdgesGeometry`), mobilier
  ensuite, caméra du dessus vers trois quarts. Étiquettes projetées.
- **W2 Corde** : Verlet, 46 points, 8 itérations de contrainte, cadres pendulaires. **À refaire** : vraies images de
  l'association, mise en page tirée de son site.
- **W3 Palettes** : `rotateX` CSS sur deux demi-faces, 7 sauts au plus par caractère, retard par colonne. Texte aligné par
  calcul de longueur. **En complément** de la scène actuelle.

## P1 · Le nom tombe, U1 · Détails (`b-details.js`)

Matter.js : un corps rectangulaire par lettre, `restitution` 0,32, `MouseConstraint`, lettres dessinées en canvas. Charger
Matter à l'approche du pied de page (≈ 25 Ko gzip), nom posé en mouvement réduit.

U1 : curseur qui prend le cadre de la cible (`quickTo` ou `to`, `overwrite: "auto"`), remplissage de bouton par une courbe
SVG, soulignement à onde, logo AB dont les contreformes portent les pupilles, compteur à rouleaux, onde sonore sur canvas.

## Refusés et sans vote

D1 (nom plan alpha-testé dans la scène, ombre portée) : refusé, ne pas réintroduire. D2 (intersection de trois lettres
extrudées, I à empattements obligatoire, W-I-J 2,9 % au pire, W-A-G 2,2 %) et D4 (hypercube, fibration de Hopf) restent
dans `sources/b-3d.js`, en attente d'une décision.
