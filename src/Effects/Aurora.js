import React, { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./motion";
import { fieldState, subscribeTint } from "./fieldBus";
import accelerationGraphique from "./acceleration";

const VERTEX = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Aurore violette : bruit fractal déformé (domain warping) + halo qui suit la souris
const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uTint;
uniform float uTintMix;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * 0.045;

  vec2 q = vec2(fbm(p * 1.4 + t), fbm(p * 1.4 + vec2(5.2, 1.3) - t));
  vec2 r = vec2(
    fbm(p * 1.6 + 3.0 * q + vec2(1.7, 9.2) + t * 1.4),
    fbm(p * 1.6 + 3.0 * q + vec2(8.3, 2.8) - t)
  );
  float f = fbm(p * 1.2 + 3.0 * r);

  vec2 m = (uMouse - 0.5) * vec2(aspect, 1.0);
  float glow = exp(-distance(p, m) * 3.4);

  vec3 base = vec3(0.039, 0.039, 0.059);
  vec3 violet = vec3(0.36, 0.15, 0.7);
  vec3 magenta = vec3(0.7, 0.26, 0.66);
  vec3 indigo = vec3(0.1, 0.17, 0.58);

  // Couleur du monde en cours (acte du hero) : l'aurore vire vers elle, en restant sombre
  violet = mix(violet, uTint * 0.5, uTintMix * 0.85);
  magenta = mix(magenta, uTint * 0.62, uTintMix * 0.8);
  indigo = mix(indigo, uTint * 0.25, uTintMix * 0.7);

  vec3 col = base;
  col = mix(col, indigo, smoothstep(0.35, 0.95, length(q)) * 0.5);
  col = mix(col, violet, smoothstep(0.3, 0.9, f) * 0.46);
  col = mix(col, magenta, smoothstep(0.55, 1.05, length(r)) * 0.12);
  col += mix(vec3(0.74, 0.39, 1.0), uTint, uTintMix) * glow * 0.18;

  float vig = 1.0 - smoothstep(0.2, 1.15, length(uv - 0.5) * 1.25);
  col *= mix(0.5, 1.0, vig);
  col = mix(col, base, (1.0 - smoothstep(0.0, 0.5, uv.y)) * 0.92);

  gl_FragColor = vec4(col, 1.0);
}
`;

// Compilation lancée sans en attendre le résultat (voir plus bas : KHR_parallel_shader_compile)
function shader(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  return s;
}

// Fond WebGL plein cadre. Pause hors écran / onglet masqué, image fixe si mouvement réduit.
// Le canvas est créé ici (et non par React) : chaque montage obtient un contexte neuf,
// ce qui évite de réutiliser un contexte perdu quand React monte deux fois en développement.
export default function Aurora({ className = "" }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = document.createElement("canvas");
    canvas.className = "aurora__canvas";
    host.appendChild(canvas);

    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
    });
    const secours = () => {
      host.classList.add("aurora--fallback");
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
    // Sans accélération graphique : le dégradé de secours, comme sans WebGL (le test se fait sur ce contexte)
    if (!gl || !accelerationGraphique(gl)) {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      secours();
      return undefined;
    }
    // À la première visite (aucun shader en cache), attendre le résultat de la compilation figeait la page ~0,45 s au
    // démarrage du préchargeur. La compilation se fait maintenant dans le processus graphique pendant que la page vit
    // (KHR_parallel_shader_compile) : on vient voir à chaque image si elle est finie, puis l'aurore démarre. D'ici là le
    // canvas reste caché (le fond de la page est la couleur de base de l'aurore, et le fond est encore transparent).
    const parallele = gl.getExtension("KHR_parallel_shader_compile");
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    canvas.style.visibility = "hidden";

    let arret = null;
    let attente = 0;
    let mort = false;

    const lancer = () => {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        secours();
        return;
      }
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(program, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(program, "uRes");
      const uTime = gl.getUniformLocation(program, "uTime");
      const uMouse = gl.getUniformLocation(program, "uMouse");
      const uTint = gl.getUniformLocation(program, "uTint");
      const uTintMix = gl.getUniformLocation(program, "uTintMix");

      // Teinte du monde en cours : la valeur affichée rejoint la cible à chaque image
      const tint = { rgb: [...fieldState.tint.rgb], mix: fieldState.tint.mix };
      const tintTarget = { rgb: [...fieldState.tint.rgb], mix: fieldState.tint.mix };

      // Résolution de rendu réduite : le dégradé reste lisse et le coût GPU baisse beaucoup
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const scale = coarse ? 0.35 : 0.5;

      // La boîte du canvas (fixe, plein écran) est mesurée au changement de taille, pas à chaque mouvement de souris
      let rect = { left: 0, top: 0, width: 1, height: 1 };
      const resize = () => {
        rect = canvas.getBoundingClientRect();
        const w = Math.max(2, Math.floor(canvas.clientWidth * scale));
        const h = Math.max(2, Math.floor(canvas.clientHeight * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
      };

      const mouse = { x: 0.62, y: 0.55 };
      const target = { x: 0.62, y: 0.55 };
      const onMove = (e) => {
        target.x = (e.clientX - rect.left) / rect.width;
        target.y = 1 - (e.clientY - rect.top) / rect.height;
      };

      const start = performance.now();
      let raf = 0;
      let inView = true;

      const draw = (now) => {
        mouse.x += (target.x - mouse.x) * 0.06;
        mouse.y += (target.y - mouse.y) * 0.06;
        for (let c = 0; c < 3; c += 1) tint.rgb[c] += (tintTarget.rgb[c] - tint.rgb[c]) * 0.045;
        tint.mix += (tintTarget.mix - tint.mix) * 0.045;
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, (now - start) / 1000 + 12);
        gl.uniform2f(uMouse, mouse.x, mouse.y);
        gl.uniform3f(uTint, tint.rgb[0], tint.rgb[1], tint.rgb[2]);
        gl.uniform1f(uTintMix, tint.mix);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      // Un dégradé lent : une image sur deux suffit ; rien sous les pages papier opaques de l'accueil
      let impaire = false;
      const loop = (now) => {
        raf = requestAnimationFrame(loop);
        impaire = !impaire;
        if (impaire || document.documentElement.classList.contains("mg-couvre")) return;
        draw(now);
      };

      const play = () => {
        if (!raf && inView && !document.hidden) raf = requestAnimationFrame(loop);
      };
      const pause = () => {
        cancelAnimationFrame(raf);
        raf = 0;
      };

      resize();
      draw(start);
      canvas.style.visibility = "";

      const reduced = prefersReducedMotion();
      const stopTint = subscribeTint(({ rgb, mix }) => {
        tintTarget.rgb = [rgb[0], rgb[1], rgb[2]];
        tintTarget.mix = mix;
        if (reduced) {
          tint.rgb = [rgb[0], rgb[1], rgb[2]];
          tint.mix = mix;
          draw(performance.now());
        }
      });
      const observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        if (inView) play();
        else pause();
      });
      const onVisibility = () => (document.hidden ? pause() : play());
      const onResize = () => {
        resize();
        draw(performance.now());
      };

      if (!reduced) {
        observer.observe(canvas);
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pointermove", onMove, { passive: true });
        play();
      }
      window.addEventListener("resize", onResize);

      arret = () => {
        pause();
        stopTint();
        observer.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("resize", onResize);
      };
    };

    const verifier = () => {
      attente = 0;
      if (mort) return;
      if (!parallele || gl.getProgramParameter(program, parallele.COMPLETION_STATUS_KHR)) lancer();
      else attente = requestAnimationFrame(verifier);
    };
    verifier();

    return () => {
      mort = true;
      cancelAnimationFrame(attente);
      if (arret) arret();
      const lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, []);

  return <div ref={hostRef} className={`aurora ${className}`} aria-hidden="true" />;
}
