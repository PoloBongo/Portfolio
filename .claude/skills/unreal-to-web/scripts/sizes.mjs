import fs from "node:fs";

for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + jsonLen).toString("utf8"));
  const imgViews = new Set((json.images || []).map((i) => i.bufferView).concat((json.textures || []).map((t) => t.extensions && t.extensions.EXT_texture_webp && json.images[t.extensions.EXT_texture_webp.source].bufferView)));
  let tex = 0;
  let geo = 0;
  (json.images || []).forEach((im, i) => {
    const v = json.bufferViews[im.bufferView];
    console.log("  image", im.name || i, v.byteLength);
  });
  json.bufferViews.forEach((v, i) => {
    const isImg = (json.images || []).some((im) => im.bufferView === i);
    if (isImg) tex += v.byteLength;
    else geo += v.byteLength;
  });
  console.log(f.split("/").pop(), "total", b.length, "geometry", geo, "textures", tex);
}
