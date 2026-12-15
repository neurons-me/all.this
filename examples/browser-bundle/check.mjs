// check.mjs — loads examples/browser-bundle in headless Chromium from the packed tarball and checks it.
//
//   pnpm run build:browser && pnpm run test:browser
//   SCREENSHOT_DIR=<dir> keeps the screenshots there (default: a temporary directory)
//
// Checks: the page renders the .GUI index with its theme, the .me values, the QR and the icon
// font; AllThis.version is package.json's; no page error, console error or failed request.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { packTarball, startServer } from "./serve.mjs";

const pkg = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const shots = process.env.SCREENSHOT_DIR || fs.mkdtempSync(path.join(os.tmpdir(), "all-this-shots-"));
fs.mkdirSync(shots, { recursive: true });
let failed = 0;
const report = (ok, name, info = "") => { if (!ok) failed += 1; console.log((ok ? "PASS " : "FAIL ") + name + (info ? " — " + info : "")); };

const packed = packTarball();
report(packed.files.includes("dist/all.this.umd.js") && packed.files.includes("dist/all.this.css") && packed.files.includes("dist/material-symbols-rounded.woff2"),
  "the tarball carries the bundle, its CSS and the font", packed.files.join(", "));
const { server, origin } = await startServer({ packageDir: packed.dir });
const browser = await chromium.launch();
try {
  for (const colorScheme of ["light", "dark"]) {
    const context = await browser.newContext({ colorScheme, viewport: { width: 1200, height: 900 } });
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); });
    page.on("requestfailed", (r) => problems.push("requestfailed: " + r.url()));
    page.on("response", (r) => { if (r.status() >= 400) problems.push("http " + r.status() + ": " + r.url()); });
    await page.goto(origin + "/", { waitUntil: "load" });
    try {
      await page.waitForSelector('[data-test="me-facts"]', { timeout: 20000 });
      await page.waitForSelector('[data-test="qr"] svg, [data-test="qr"] canvas', { timeout: 20000 });
    } catch (e) {
      problems.push("render: " + e.message.split("\n")[0]);
    }
    await page.evaluate(() => document.fonts.ready);
    const state = await page.evaluate(() => ({
      version: window.AllThis && window.AllThis.version,
      guiVersion: window.AllThis && window.AllThis.gui.version,
      leakedGlobals: ["React", "ReactDOM", "GUI", "Me"].filter((k) => k in window),
      css: Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.href),
      total: document.querySelector('[data-test="me-total"]')?.getAttribute("data-total"),
      facts: document.querySelector('[data-test="me-facts"]')?.textContent || "",
      font: document.fonts.check('24px "Material Symbols Rounded"'),
      icons: document.querySelectorAll(".material-symbols-rounded").length,
      bg: getComputedStyle(document.body.querySelector("#root > *") || document.body).backgroundColor,
    }));
    report(state.version === pkg.version, colorScheme + ": AllThis.version is " + pkg.version, String(state.version) + ", .GUI " + state.guiVersion);
    report(state.leakedGlobals.length === 0, colorScheme + ": only window.AllThis is set", state.leakedGlobals.join(", "));
    report(state.css.some((h) => h.endsWith("/dist/all.this.css")), colorScheme + ": all.this.css linked from beside the bundle", state.css.join(", "));
    report(state.total === "1400" && /me\("total"\)\s+\/\/ 1400/.test(state.facts), colorScheme + ": .me computes total = 1400", state.facts.replace(/\n/g, " | "));
    report(state.font, colorScheme + ": icon font loaded", "icons on page: " + state.icons);
    const file = path.join(shots, "all-this-browser-bundle-" + colorScheme + ".png");
    await page.screenshot({ path: file, fullPage: true });
    report(problems.length === 0, colorScheme + ": no page error, console error or failed request", problems.join(" | "));
    console.log("screenshot " + file + " (background " + state.bg + ")");
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
  fs.rmSync(packed.work, { recursive: true, force: true });
}
console.log(failed ? failed + " failed" : "all passed");
process.exit(failed ? 1 : 0);
