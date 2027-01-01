import React, { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, EASE } from "./motion";
import { chauffer, chauffeUtile } from "./chauffe";
import { compositeur, etapes, mouvement } from "./compositeur";
import { announceBuild, introMode, releaseIntro } from "./intro";
import { whenLoaded } from "./ready";
import { isSoundOn, play } from "./sound";
import accelerationGraphique from "./acceleration";

// Les trois langues du site, puis le nom : le compteur de chargement les rythme
const GREETINGS = ["Bonjour", "Hello", "Hola", "Arthur BRU"];

const pad = (n) => String(n).padStart(2, "0");
const BUILD = (() => {
  const d = new Date();
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
})();

// Journal de démarrage. `wait` : la ligne se valide quand la scène 3D est réellement chargée.
const logFor = (mode) => {
  if (mode === "short") {
    return [
      { text: `init tome_${new Date().getFullYear()}`, state: "", tone: "dim" },
      { text: "ink /planches", state: "ok", tone: "ok" },
      { text: "ready", state: "go!", tone: "go" },
    ];
  }
  return [
    { text: `init tome_${new Date().getFullYear()}`, state: "", tone: "dim" },
    { text: "ink /planches", state: "ok", tone: "ok" },
    { text: "apply screentones", state: "ok", tone: "ok" },
    { text: "load ink.field", state: "ok", tone: "ok", wait: true },
    { text: "sync sfx", state: isSoundOn() ? "armed" : "muted", tone: "dim" },
    { text: "ready", state: "go!", tone: "go" },
  ];
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const WAIT_CAP = 7000;

export default function Preloader() {
  const rootRef = useRef(null);
  const [done, setDone] = useState(introMode === "none");
  const [log] = useState(() => (introMode === "none" ? [] : logFor(introMode)));

  useGSAP(
    () => {
      if (introMode === "none") return undefined;

      const q = gsap.utils.selector(rootRef.current);
      // Un peu plus lent qu'avant : chaque salutation reste lisible (~0,7 s) avant que le nuage n'écrive le nom
      const duration = introMode === "full" ? 1.8 : 1.1; // première visite : environ 2 s avant que la page s'ouvre
      const counter = { value: 0 };
      const countEl = q(".preloader__count span")[0];
      const greetEl = q(".preloader__greet span")[0];
      const corners = q(".preloader__corner");
      const rail = q(".preloader__rail i")[0];
      const lines = q(".preloader__line");
      const texts = q(".preloader__line-text");
      const states = q(".preloader__line-state");

      const paint = () => {
        countEl.textContent = String(Math.round(counter.value)).padStart(3, "0");
      };

      // Chargements déclarés par la page (nuage de points) : évalués au dernier moment, plafonnés dans le temps
      let loaded = null;
      const whenAssetsReady = () => {
        if (!loaded) loaded = Promise.race([whenLoaded(), wait(WAIT_CAP)]);
        return loaded;
      };
      const needsWait = log.some((line) => line.wait);

      gsap.set(states, { opacity: 0 });

      const tl = gsap.timeline();
      const gap = duration / log.length;
      const step = duration / GREETINGS.length;
      const hold = duration + 0.2;
      const exit = hold + 0.77; // fin du compteur (0,02 + 0,45 s), puis un temps

      // Sur le compositeur (voir compositeur.js), les mouvements sont confiés au navigateur dès maintenant, avec leurs
      // délais : ils continuent pendant que le fil principal charge la page. Le compteur, le texte tapé et les états
      // du journal restent à GSAP. Sans le compositeur, l'animation GSAP d'origine.
      const animations = [];
      const poser = (el, de, a, options) => {
        const anim = mouvement(el, de, a, options);
        animations.push(anim);
        return anim;
      };
      // Mouvements qui suivent la pause du chargement : posés au passage de la tête de lecture, en rattrapant son
      // éventuel retard, et à la vitesse de la frise (passer l'intro l'accélère)
      const aPartirDe = (position, creer) =>
        tl.add(() => {
          const retard = Math.max(0, tl.time() - position) * 1000;
          creer().forEach((anim) => {
            anim.playbackRate = tl.timeScale();
            anim.currentTime = retard;
          });
        }, position);

      let barre = null;
      if (compositeur) {
        corners.forEach((el, i) => poser(el, { opacity: 0 }, { opacity: 1 }, { delai: 0.08 * i, duree: 0.8 }));
        q(".preloader__meta").forEach((el, i) =>
          poser(el, { opacity: 0, y: 14 }, { opacity: 1, y: 0 }, { delai: 0.1 * i, duree: 0.7, ease: EASE.out })
        );
        barre = poser(rail, { scaleX: 0 }, { scaleX: 0.9 }, { delai: 0.1, duree: duration, ease: "power2.inOut", fill: "both" });
      } else {
        tl.from(corners, { opacity: 0, duration: 0.8, stagger: 0.08 }, 0)
          .from(q(".preloader__meta"), { opacity: 0, y: 14, duration: 0.7, ease: EASE.out, stagger: 0.1 }, 0)
          .fromTo(rail, { scaleX: 0 }, { scaleX: 0.9, duration, ease: "power2.inOut" }, 0.1);
      }
      // Le compteur monte jusqu'à 90 % : la fin attend le chargement réel
      tl.to(counter, { value: 90, duration, ease: "power2.inOut", onUpdate: paint }, 0.1);

      // Journal tapé ligne à ligne
      log.forEach((line, i) => {
        const at = 0.15 + gap * i;
        if (compositeur) poser(lines[i], { opacity: 0 }, { opacity: 1 }, { delai: at, duree: 0.15 });
        else tl.fromTo(lines[i], { opacity: 0 }, { opacity: 1, duration: 0.15 }, at);
        tl.fromTo(
          texts[i],
          { clipPath: "inset(0 100% 0 0)" },
          {
            clipPath: "inset(0 0% 0 0)",
            duration: Math.min(0.5, gap * 0.9),
            ease: `steps(${line.text.length + 2})`,
          },
          at
        );

        if (line.wait) {
          // Clignote tant que la scène n'est pas prête, puis passe à « ok »
          tl.add(() => {
            const el = states[i];
            el.textContent = "···";
            el.classList.add("is-wait");
            gsap.set(el, { opacity: 1 });
            whenAssetsReady().then(() => {
              el.textContent = line.state;
              el.classList.remove("is-wait");
            });
          }, at + gap * 0.9);
        } else if (line.state) {
          tl.set(states[i], { opacity: 1 }, at + gap * 0.9);
        }
      });

      if (compositeur) {
        // Une boîte par salutation : chaque mot entre puis sort par son propre mouvement, sans attendre le fil principal
        // pour changer de texte. Le mouvement d'un mot tient en une seule animation (entrée interrompue par la sortie,
        // comme avec GSAP), et le mot attend caché sous sa boîte avant et après.
        const entree = gsap.parseEase(EASE.out);
        const sortie = step - 0.3; // la sortie d'un mot commence `sortie` s après son entrée
        // l'entrée (expo.out sur 0,55 s) jouée jusqu'à la fraction r seulement, ramenée à [0, 1]
        const entreeJusqua = (r) => (p) => entree(p * r) / entree(r);
        q(".preloader__greet span").forEach((el, i) => {
          const at = 0.1 + step * i;
          el.style.transform = "translateY(110%)";
          if (i === GREETINGS.length - 1) {
            poser(el, { yPercent: 110 }, { yPercent: 0 }, { delai: at, duree: 0.55, ease: EASE.out, fill: "forwards" });
          } else if (sortie > 0) {
            const depart = 110 * (1 - entree(sortie / 0.55));
            const anim = etapes(
              el,
              [
                { yPercent: 110, ease: entreeJusqua(sortie / 0.55) },
                { yPercent: depart, offset: sortie / step, ease: "power3.in" },
                { yPercent: -110 },
              ],
              { delai: at, duree: step }
            );
            animations.push(anim);
          } else {
            // intro courte : la sortie était masquée par l'entrée, le mot suivant le remplace aussitôt
            const fin = 110 * (1 - entree(step / 0.55));
            const anim = etapes(el, [{ yPercent: 110, ease: entreeJusqua(step / 0.55) }, { yPercent: fin }], {
              delai: at,
              duree: step,
            });
            animations.push(anim);
          }
        });
      }
      GREETINGS.forEach((word, i) => {
        const at = 0.1 + step * i;
        if (!compositeur) {
          tl.add(() => {
            greetEl.textContent = word;
          }, at).fromTo(greetEl, { yPercent: 110 }, { yPercent: 0, duration: 0.55, ease: EASE.out }, at);
          if (i < GREETINGS.length - 1) {
            tl.to(greetEl, { yPercent: -110, duration: 0.3, ease: "power3.in" }, at + step - 0.3);
          }
        }
        // Sur l'accueil, le nuage commence à écrire le nom derrière le rideau dès la troisième salutation
        if (i === 2 && introMode === "full") tl.add(announceBuild, at);
      });

      // Chauffe des shaders (voir chauffe.js), à la première visite de l'accueil dans Chromium : quand le préchargeur ne
      // bouge presque plus (compteur vers 90 %, dernier mot posé), 0,3 s avant la pause, une fois l'affiche dessinée
      let chauffe = null;
      if (chauffeUtile && accelerationGraphique()) tl.add(() => (chauffe = chauffer()), hold - 0.3);

      // Pause à 90 % tant que le chargement n'est pas terminé. Le chargement fini, la chauffe (voir chauffer() dans
      // chauffe.js) : attendue si elle a commencé ; lancée sans être attendue si l'affiche est chargée mais pas encore
      // signalée dessinée (téléphone) ; abandonnée sinon.
      tl.addLabel("hold", hold).add(() => {
        if (!needsWait) return;
        tl.pause();
        whenAssetsReady()
          .then(() => chauffe && chauffe.attendre())
          .then(() => tl.play());
      }, "hold");

      tl.to(counter, { value: 100, duration: 0.45, ease: "power2.out", onUpdate: paint }, "hold+=0.02");
      if (compositeur) {
        aPartirDe(hold + 0.02, () => {
          // une seule animation à la fois sur la barre (voir etapes) : la première, finie, laisse place à la suivante
          rail.style.transform = "scaleX(0.9)";
          barre.cancel();
          return [poser(rail, { scaleX: 0.9 }, { scaleX: 1 }, { duree: 0.45, ease: "power2.out", fill: "forwards" })];
        });
      } else {
        tl.to(rail, { scaleX: 1, duration: 0.45, ease: "power2.out" }, "hold+=0.02");
      }
      tl.addLabel("exit", exit)
        .add(() => play("boot"), "exit")
        .add(announceBuild, "exit");

      let volets = [];
      if (compositeur) {
        // Tout sauf les coins s'efface en cascade (0,04 s) ; les boîtes des salutations comptent pour une seule place
        let rang = -1;
        const sortants = q(".preloader__ui > *:not(.preloader__corner)").map((el, i, l) => {
          const salut = (n) => n.classList.contains("preloader__greet");
          if (!(i > 0 && salut(el) && salut(l[i - 1]))) rang += 1;
          return [el, rang];
        });
        aPartirDe(exit, () => {
          volets = [q(".preloader__panel--top")[0], q(".preloader__panel--bottom")[0]].map((el, i) =>
            poser(el, { yPercent: 0 }, { yPercent: i ? 100 : -100 }, { delai: 0.25, duree: 0.85, ease: EASE.inOut, fill: "forwards" })
          );
          return [
            ...corners.map((el) => poser(el, { opacity: 1 }, { opacity: 0 }, { duree: 0.4, fill: "forwards" })),
            ...sortants.map(([el, r]) =>
              poser(el, { opacity: 1, y: 0 }, { opacity: 0, y: -28 }, { delai: 0.04 * r, duree: 0.5, ease: EASE.inOut, fill: "forwards" })
            ),
            ...volets,
          ];
        });
        // la frise garde sa durée : les volets finissent 1,1 s après la sortie
        tl.to({}, { duration: 0.85 }, exit + 0.25);
      } else {
        tl.to(corners, { opacity: 0, duration: 0.4 }, "exit")
          .to(
            q(".preloader__ui > *:not(.preloader__corner)"),
            { opacity: 0, y: -28, duration: 0.5, ease: EASE.inOut, stagger: 0.04 },
            "exit"
          )
          .to(q(".preloader__panel--top"), { yPercent: -100, duration: 0.85, ease: EASE.inOut }, "exit+=0.25")
          .to(q(".preloader__panel--bottom"), { yPercent: 100, duration: 0.85, ease: EASE.inOut }, "exit+=0.25");
      }
      tl.add(() => {
        releaseIntro();
        document.documentElement.classList.remove("is-intro");
      }, "exit+=0.35");
      // Rideau ouvert (sur le compositeur : une fois les volets réellement arrivés), le préchargeur disparaît
      tl.add(() => {
        Promise.all(volets.map((a) => a.finished.catch(() => {}))).then(() => setDone(true));
      });

      // Passable : un clic ou une touche accélère la séquence (le chargement réel reste attendu)
      const root = rootRef.current;
      const skip = () => {
        tl.timeScale(4);
        animations.forEach((a) => a.updatePlaybackRate(4));
      };
      root.addEventListener("pointerdown", skip, { once: true });
      window.addEventListener("keydown", skip, { once: true });

      return () => {
        root.removeEventListener("pointerdown", skip);
        window.removeEventListener("keydown", skip);
        animations.forEach((a) => a.cancel());
      };
    },
    { scope: rootRef }
  );

  if (done) return null;

  return (
    <div className="preloader" ref={rootRef} aria-hidden="true">
      <div className="preloader__panel preloader__panel--top" />
      <div className="preloader__panel preloader__panel--bottom" />
      <div className="preloader__ui">
        <i className="preloader__corner hud__corner hud__corner--tl" />
        <i className="preloader__corner hud__corner hud__corner--tr" />
        <i className="preloader__corner hud__corner hud__corner--bl" />
        <i className="preloader__corner hud__corner hud__corner--br" />
        <span className="preloader__meta mono">Portfolio · Tome {new Date().getFullYear()}</span>
        <span className="preloader__meta preloader__meta--right mono">Build {BUILD}</span>
        {/* sur le compositeur, une boîte par mot (même mise en page que la boîte unique dont GSAP change le texte) */}
        {(compositeur ? GREETINGS : GREETINGS.slice(0, 1)).map((word) => (
          <div className="preloader__greet" key={word}>
            <span>{word}</span>
          </div>
        ))}
        <ul className="preloader__log mono">
          {log.map((line) => (
            <li className="preloader__line" key={line.text}>
              <span className="preloader__line-text">&gt; {line.text}</span>
              <span className="preloader__line-dots" />
              <span className={`preloader__line-state preloader__line-state--${line.tone}`}>
                {line.state}
              </span>
            </li>
          ))}
        </ul>
        <div className="preloader__count">
          <span>000</span>
        </div>
        <div className="preloader__rail">
          <i />
        </div>
      </div>
    </div>
  );
}
