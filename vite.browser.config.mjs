// vite.browser.config.mjs — all.this's static-page bundle (see browser-bundle.ts).
//
//   pnpm run build:browser   ->  dist/all.this.umd.js, dist/all.this.mjs,
//                                dist/all.this.css, dist/material-symbols-rounded.woff2
//
// Bundles the BUILT packages (this.me, cleaker, this.gui dist), so build those first
// (pnpm build, or each package's own build). React and ReactDOM are bundled here, once:
// resolve.dedupe makes every importer -- this entry, this.gui, MUI, Emotion -- use the
// root's single react / react-dom.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const require = createRequire(import.meta.url);

// this.gui's own stylesheet (the Material Symbols Rounded face) and the font file it points
// at, emitted beside the bundle as dist/all.this.css + dist/material-symbols-rounded.woff2.
// Not imported through the JS: Vite's library mode inlines every asset, which would turn
// the 5 MB font into base64 inside the CSS.
function guiStyles() {
  return {
    name: "all-this-gui-styles",
    generateBundle() {
      const css = require.resolve("this.gui/style.css");
      const source = readFileSync(css, "utf8");
      const fonts = [...source.matchAll(/url\(["']?\.\/([^"')]+)["']?\)/g)].map((m) => m[1]);
      if (!fonts.length) this.error("this.gui/style.css: no ./font url found");
      this.emitFile({ type: "asset", fileName: "all.this.css", source });
      for (const file of fonts) {
        this.emitFile({ type: "asset", fileName: file, source: readFileSync(join(dirname(css), file)) });
      }
    },
  };
}

export default defineConfig({
  root,
  plugins: [guiStyles()],
  base: "./",
  publicDir: false,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __ALL_THIS_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
    sourcemap: false,
    lib: {
      entry: fileURLToPath(new URL("./browser-bundle.ts", import.meta.url)),
      name: "AllThis",
      formats: ["umd", "es"],
      fileName: (format) => (format === "umd" ? "all.this.umd.js" : "all.this.mjs"),
    },
    rollupOptions: {
      // MUI's "use client" directives mean nothing in a browser bundle.
      onwarn(warning, warn) {
        if (warning.code === "MODULE_LEVEL_DIRECTIVE") return;
        warn(warning);
      },
      output: {
        exports: "named",
        // One file per format: a static page loads exactly one script.
        inlineDynamicImports: true,
      },
    },
  },
});
