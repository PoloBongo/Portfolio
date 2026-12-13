import React from "react";
import SceneHero from "../shared/SceneHero";
import { PALETTES, FONTS } from "../config";
import build from "./scene";
import FerrisWheel from "./FerrisWheel";
import webgl2Disponible from "../../Effects/webgl2";
import "./funfair.css";

// WebGL 2 : un seul test pour tout le site, contexte d'essai aussitôt rendu (voir Effects/webgl2.js)
const hasWebGL = webgl2Disponible;

// Hero de Funfair : la cover est la grande roue du jeu en 3D (modèle exporté d'Unreal), qui tourne au défilement.
// Sans WebGL 2 : la fête foraine d'origine (scène décorative).
export default function FunfairHero(props) {
  if (hasWebGL()) return <FerrisWheel palette={PALETTES.funfair} {...props} />;
  return <SceneHero id="funfair" build={build} palette={PALETTES.funfair} fonts={FONTS.funfair} {...props} />;
}
