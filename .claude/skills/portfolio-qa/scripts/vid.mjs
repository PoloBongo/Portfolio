import { webkit } from "playwright-core";

const b = await webkit.launch({ headless: true });
const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto("http://localhost:5055/fr/work/inventory", { waitUntil: "load" });
await page.waitForTimeout(6000);
const r = await page.evaluate(async () => {
  const v = document.createElement("video");
  const can = { mp4: v.canPlayType('video/mp4; codecs="avc1.42E01E"'), webm: v.canPlayType('video/webm; codecs="vp9"') };
  const vids = [...document.querySelectorAll("video")].map((e) => ({ src: e.currentSrc.split("/").pop(), ready: e.readyState, err: e.error && e.error.code, paused: e.paused }));
  const probe = document.createElement("video");
  probe.muted = true;
  probe.src = "/clips/inventory.mp4";
  const res = await new Promise((ok) => {
    probe.onloadeddata = () => ok("loadeddata " + probe.videoWidth);
    probe.onerror = () => ok("error " + (probe.error && probe.error.code));
    setTimeout(() => ok("timeout rs=" + probe.readyState), 6000);
  });
  return { can, vids, res };
});
console.log(JSON.stringify(r));
await b.close();
