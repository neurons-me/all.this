// browser-bundle.ts — entry of all.this's static-page bundle.
//
// Built by vite.browser.config.mjs into:
//   dist/all.this.umd.js   one <script> tag, global window.AllThis
//   dist/all.this.mjs      the same bundle as an ES module (import * as AllThis from ".../all.this.mjs")
//   dist/all.this.css      this.gui's icon font face (Material Symbols Rounded), copied from
//                          this.gui/style.css with the material-symbols-rounded.woff2 it points at
//
// For a page with no build step (GitHub Pages): React, ReactDOM, this.gui, this.me and
// cleaker are each bundled ONCE here -- the page loads nothing else. this.gui's library
// build keeps this.me and cleaker external (packages/GUI/Typescript/vite.config.js), so
// the kernel the page creates (AllThis.me.ME) is the same module this.gui reads.
// An app WITH a bundler should import this.gui / this.me / cleaker directly instead,
// so React stays its own single copy.
//
// Loading this file sets only window.AllThis (UMD). Nothing mounts, nothing is stored and
// no stylesheet is added until the page calls AllThis.mount() (or AllThis.ensureStyles()).
import * as React from "react";
import * as ReactDOMLegacy from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as facade from "./browser";

export { me, cleaker, gui, guiRuntime, guiDevtools, guiReact, guiCleaker } from "./browser";

declare const __ALL_THIS_VERSION__: string;
export const version: string = __ALL_THIS_VERSION__;

// ReactDOM as a UMD page knows it (window.ReactDOM in React 18): the legacy surface plus
// createRoot/hydrateRoot from react-dom/client, which this.gui's mount() calls.
export const ReactDOM = { ...ReactDOMLegacy, createRoot: ReactDOMClient.createRoot, hydrateRoot: ReactDOMClient.hydrateRoot };
export { React };

// Where this bundle was loaded from, read while it runs (UMD: the <script>'s src; ES: the
// module URL). all.this.css sits beside it in dist/.
const STYLE_FILE = "all.this.css";
const bundleUrl: string = (() => {
  try {
    return String(import.meta.url || "");
  } catch {
    return "";
  }
})();

export function styleUrl(): string {
  return bundleUrl ? new URL(STYLE_FILE, bundleUrl).href : STYLE_FILE;
}

// Adds <link rel="stylesheet" href=".../all.this.css"> once, unless the page already links
// it (for example with its own integrity attribute). Returns the link element.
export function ensureStyles(): HTMLLinkElement | null {
  if (typeof document === "undefined") return null;
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
  const existing = links.find((l) => {
    try {
      return new URL(l.href, document.baseURI).pathname.endsWith("/" + STYLE_FILE);
    } catch {
      return false;
    }
  });
  if (existing) return existing;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = styleUrl();
  link.crossOrigin = "anonymous";
  document.head.appendChild(link);
  return link;
}

type MountArgs = Parameters<typeof facade.gui.mount>;

// this.gui's mount(spec, target, options) with this bundle's own React, ReactDOM and .GUI
// surface, so the page needs no window.React / window.ReactDOM / window.GUI. Anything in
// options (gui with a page Theme or registry, me, devtools, ctx) is passed through as is.
export function mount(spec: MountArgs[0], target: MountArgs[1], options: Record<string, unknown> = {}) {
  ensureStyles();
  return facade.gui.mount(spec, target, { gui: facade.gui, React, ReactDOM, ...options } as MountArgs[2]);
}
