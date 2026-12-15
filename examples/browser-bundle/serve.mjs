// serve.mjs — serves the PACKED all.this the way jsDelivr would, for examples/browser-bundle.
//
//   pnpm run build:browser
//   node examples/browser-bundle/serve.mjs          then open http://localhost:5197/
//
// npm pack (no scripts) writes the tarball to a temporary directory and it is unpacked there;
// /npm/all.this@<version>/<file> serves from it -- only what "files" in package.json publishes --
// and every other path from this folder. Loopback only.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const pkg = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".json": "application/json" };

export function packTarball() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "all-this-pack-"));
  const packed = spawnSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", work], { cwd: repo, encoding: "utf8" });
  if (packed.status !== 0) throw new Error("npm pack failed\n" + packed.stdout + packed.stderr);
  const info = JSON.parse(packed.stdout.slice(packed.stdout.indexOf("[")))[0];
  const untar = spawnSync("tar", ["-xzf", path.join(work, info.filename), "-C", work], { encoding: "utf8" });
  if (untar.status !== 0) throw new Error("tar failed\n" + untar.stderr);
  return { dir: path.join(work, "package"), work, files: info.files.map((f) => f.path), size: info.size, unpackedSize: info.unpackedSize };
}

export function startServer({ port = Number(process.env.PORT || 5197), packageDir }) {
  const prefix = "/npm/" + pkg.name + "@" + pkg.version + "/";
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    let file;
    if (url.pathname.startsWith(prefix)) file = path.join(packageDir, url.pathname.slice(prefix.length));
    else file = path.join(here, url.pathname === "/" ? "index.html" : url.pathname.slice(1));
    const base = url.pathname.startsWith(prefix) ? packageDir : here;
    if (!path.resolve(file).startsWith(path.resolve(base) + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "access-control-allow-origin": "*" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, origin: "http://localhost:" + port, prefix })));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const packed = packTarball();
  const { origin, prefix } = await startServer({ packageDir: packed.dir });
  console.log("package " + packed.dir + " (" + packed.files.length + " files)");
  console.log("bundle  " + origin + prefix + "dist/all.this.umd.js");
  console.log("page    " + origin + "/");
}
