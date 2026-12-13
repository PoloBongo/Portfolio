// Filme un banc pendant un défilement scripté : p va de A à B en D secondes, une image tous les 120 ms
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const [id = "r1", A = "0.1", B = "0.6", D = "12", out = "film"] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: "new",
    args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-webgl", "--window-size=1440,900"],
    defaultViewport: { width: 1440, height: 900 },
  });
  const page = await browser.newPage();
  await page.goto(`http://localhost:5090/#${id}`, { waitUntil: "domcontentloaded" });
  await wait(4000);
  await page.evaluate((a) => window.__lab.set(a), +A);
  await wait(2500);
  const box = await page.evaluate(() => {
    const b = document.querySelector("#stage").getBoundingClientRect();
    return { x: b.left, y: b.top, width: b.width, height: b.height };
  });
  const n = Math.round((+D * 1000) / 120);
  for (let i = 0; i <= n; i += 1) {
    const p = +A + ((+B - +A) * i) / n;
    await page.evaluate((v) => window.__lab.set(v), p);
    await wait(120);
    await page.screenshot({ path: path.join(out, `i${String(i).padStart(3, "0")}.jpg`), type: "jpeg", quality: 70, clip: box });
  }
  await browser.close();
  console.log("images", n + 1);
})();
