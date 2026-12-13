import { firefox, webkit } from "playwright-core";
import fs from "node:fs";

const base = process.env.LOCALAPPDATA + "/ms-playwright";
const targets = [
  ["firefox", firefox, base + "/firefox-1555/firefox/firefox.exe"],
  ["webkit", webkit, base + "/webkit-2370/Playwright.exe"],
];
const pages = ["funfair", "inventory", "attraction-flow"];
const out = process.argv[2];
const url = process.argv[3] || "http://localhost:5055";
const mobile = process.argv[4] === "mobile";

for (const [name, type, exe] of targets) {
  let browser;
  try {
    browser = await type.launch({ headless: true });
  } catch (e) {
    console.log(name, "LAUNCH FAIL", String(e.message).split("\n")[0]);
    continue;
  }
  const ctx = await browser.newContext(
    mobile ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: name !== "firefox", hasTouch: true } : { viewport: { width: 1440, height: 900 } }
  );
  for (const p of pages) {
    const page = await ctx.newPage();
    const errs = [];
    page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 140)));
    page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e.message).slice(0, 140)));
    try {
      await page.goto(`${url}/fr/work/${p}`, { waitUntil: "load", timeout: 40000 });
      await page.waitForTimeout(8000);
      const info = await page.evaluate(() => ({
        live: !!document.querySelector(".vh.is-live"),
        canvas: !!document.querySelector(".vh canvas"),
        webgl2: (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch (e) { return false; } })(),
        title: document.querySelector(".vh__title")?.textContent,
        scrollW: document.documentElement.scrollWidth,
        innerW: innerWidth,
      }));
      await page.screenshot({ path: `${out}/${name}_${mobile ? "m" : "d"}_${p}.png` });
      console.log(name, p, JSON.stringify(info), "errors:", errs.length ? errs.join(" | ") : "none");
    } catch (e) {
      console.log(name, p, "FAIL", String(e.message).split("\n")[0]);
    }
    await page.close();
  }
  await browser.close();
}
