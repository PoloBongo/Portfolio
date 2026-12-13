import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMeshQuantization, KHRTextureTransform } from "@gltf-transform/extensions";
import { weld, simplify, dedup, prune, quantize, reorder, flatten, join } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const D = globalThis.process.env.WHEEL_OUT_DIR || "wheel_out";
const OUT = globalThis.process.env.OUT_DIR || "../../../../public/models/funfair";
fs.mkdirSync(OUT, { recursive: true });

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMeshQuantization, KHRTextureTransform]).registerDependencies({
  "meshopt.encoder": MeshoptEncoder,
});

// webp rééchantillonné : size = côté voulu, q = qualité, alphaQ = qualité de l'alpha
async function webp(file, size, q, alphaQ = 80) {
  return sharp(path.join(D, "baked", file + ".png")).resize(size, size, { kernel: "lanczos3" }).webp({ quality: q, alphaQuality: alphaQ, effort: 6 }).toBuffer();
}

function tex(doc, name, buf) {
  return doc.createTexture(name).setImage(new Uint8Array(buf)).setMimeType("image/webp");
}

function material(emi, mat, { albedo, orm, emissive, strength, factor = [1, 1, 1, 1], alphaMask = false }) {
  mat.setBaseColorTexture(albedo).setBaseColorFactor(factor).setMetallicFactor(1).setRoughnessFactor(1);
  mat.setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setOcclusionStrength(1);
  if (emissive) {
    mat.setEmissiveTexture(emissive).setEmissiveFactor([1, 1, 1]);
    mat.setExtension("KHR_materials_emissive_strength", emi.createEmissiveStrength().setEmissiveStrength(strength));
  }
  mat.setAlphaMode("OPAQUE").setDoubleSided(false);
}

// UV en 16 bits normalisés : la plage de chaque matériau (union de ses primitives) passe dans KHR_texture_transform
function quantizeUVs(doc) {
  const ext = doc.createExtension(KHRTextureTransform).setRequired(true);
  const ranges = new Map();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute("TEXCOORD_0");
      if (!uv || uv.getComponentType() !== 5126) continue;
      const a = uv.getArray();
      const m = prim.getMaterial();
      const r = ranges.get(m) || { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
      for (let i = 0; i < a.length; i += 2) {
        r.u0 = Math.min(r.u0, a[i]);
        r.u1 = Math.max(r.u1, a[i]);
        r.v0 = Math.min(r.v0, a[i + 1]);
        r.v1 = Math.max(r.v1, a[i + 1]);
      }
      ranges.set(m, r);
    }
  }
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute("TEXCOORD_0");
      const r = ranges.get(prim.getMaterial());
      if (!uv || !r || uv.getComponentType() !== 5126) continue;
      const a = uv.getArray();
      const su = Math.max(r.u1 - r.u0, 1e-6);
      const sv = Math.max(r.v1 - r.v0, 1e-6);
      const q = new Uint16Array(a.length);
      for (let i = 0; i < a.length; i += 2) {
        q[i] = Math.round(((a[i] - r.u0) / su) * 65535);
        q[i + 1] = Math.round(((a[i + 1] - r.v0) / sv) * 65535);
      }
      prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(q).setNormalized(true).setBuffer(uv.getBuffer()));
    }
  }
  for (const [mat, r] of ranges) {
    const t = () => ext.createTransform().setOffset([r.u0, r.v0]).setScale([r.u1 - r.u0, r.v1 - r.v0]);
    [mat.getBaseColorTextureInfo(), mat.getMetallicRoughnessTextureInfo(), mat.getOcclusionTextureInfo(), mat.getEmissiveTextureInfo()].forEach((info) => info && info.setExtension("KHR_texture_transform", t()));
  }
}

async function process(label, inFile, outFile, { ratio, error, textures }) {
  const doc = await io.read(path.join(D, inFile));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: process_env("METHOD", "FILTER") === "QUANTIZE" ? EXTMeshoptCompression.EncoderMethod.QUANTIZE : EXTMeshoptCompression.EncoderMethod.FILTER });
  const before = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0);
  const emi = doc.createExtension(KHRMaterialsEmissiveStrength);
  for (const mat of doc.getRoot().listMaterials()) {
    const t = textures[mat.getName()];
    if (!t) continue;
    material(emi, mat, {
      albedo: tex(doc, mat.getName() + "_albedo", await webp(t.albedo, t.size, 82, 70)),
      orm: tex(doc, mat.getName() + "_orm", await webp(t.orm, t.ormSize, t.ormQ)),
      emissive: tex(doc, mat.getName() + "_emissive", await webp(t.emissive, 256, 70)),
      strength: t.strength,
    });
  }
  await doc.transform(weld({ tolerance: 0.0001 }), simplify({ simplifier: MeshoptSimplifier, ratio, error }), dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: Number(process_env("POS_BITS", "12")), quantizeNormal: 8, quantizeTexcoord: 12 }));
  if (process_env("UVQ", "1") === "1") quantizeUVs(doc);
  const after = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0);
  await io.write(path.join(OUT, outFile), doc);
  console.log("OPT", label, "tris", Math.round(before), "->", Math.round(after), "bytes", fs.statSync(path.join(OUT, outFile)).size);
}

const tag = (globalThis.process.env.TAG || "");
const ratioWheel = Number(process_env("WHEEL_RATIO", "0.3"));
const ratioCabin = Number(process_env("CABIN_RATIO", "0.4"));
function process_env(k, d) {
  return (globalThis.process && globalThis.process.env[k]) || d;
}

await process("wheel", "geo_wheel" + tag + ".glb", "wheel.glb", {
  ratio: ratioWheel,
  error: Number(process_env("WHEEL_ERROR", "0.002")),
  textures: {
    trim: { albedo: "trim_albedo", orm: "trim_orm", emissive: "trim_emissive", size: 1024, ormSize: 512, ormQ: 60, strength: 1.5 },
    cabin: { albedo: "cabin_albedo", orm: "cabin_orm", emissive: "cabin_emissive", size: 512, ormSize: 256, ormQ: 60, strength: 2 },
  },
});

await process("cabin", "geo_cabin" + tag + ".glb", "cabin.glb", {
  ratio: ratioCabin,
  error: Number(process_env("CABIN_ERROR", "0.004")),
  textures: {
    cabin: { albedo: "cabin_albedo_tint", orm: "cabin_orm", emissive: "cabin_emissive", size: 512, ormSize: 256, ormQ: 60, strength: 3 },
  },
});
