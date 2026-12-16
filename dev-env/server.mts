// The shared local dev environment: one root namespace (`localhost`), one monad, netget's gateway, a throwaway
// OpenResty for what Lua answers, and a front that does what nginx does in front of all of it. Never the machine's
// real gateway or monad: its own ports, its own HOME, its own state under ~/.get/dev/<root>.
//
//   http://localhost:<front>      the entry: page + modules -> the panel's dev server (vite), /check-auth -> OpenResty,
//                                 /me/gateway -> answered here, everything else -> the monad
//   the monad                     netget's gateway module mounted; state persists across restarts (snapshot on stop)
//
// On first start it registers: the root, its owner, and one node per agent (claude, grok, chatgpt), each with its own
// key (name + secret), so every write is signed by whoever made it and explain() says who. Started by cli.mts.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as ThisMe from 'this.me';

const me = ThisMe as any;
const ALL_THIS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const NETGET = path.join(ALL_THIS, 'modules/netget/Typescript');
const MONAD_SRC = path.join(ALL_THIS, 'modules/monad/Typescript/src');
const ROOT = process.env.DEV_ENV_ROOT || 'localhost';
const BASE = process.env.DEV_ENV_BASE!;
const PORTS = { front: Number(process.env.DEV_ENV_FRONT_PORT), monad: Number(process.env.DEV_ENV_MONAD_PORT), page: Number(process.env.DEV_ENV_PAGE_PORT) };
const OWNER = 'devowner';
const AGENTS = (process.env.DEV_ENV_AGENTS || 'claude,grok,chatgpt').split(',').map((s) => s.trim()).filter(Boolean);
if (!BASE || !BASE.includes(`${path.sep}.get${path.sep}dev${path.sep}`)) throw new Error(`refusing: state dir is not under ~/.get/dev: ${BASE}`);

const P = {
  home: path.join(BASE, 'home'), data: path.join(BASE, 'netget-data'), monad: path.join(BASE, 'monad'),
  creds: path.join(BASE, 'creds'), seed: path.join(BASE, 'seed'), registered: path.join(BASE, 'registered.json'), state: path.join(BASE, 'state.json'),
};
for (const dir of [P.home, path.join(P.data, 'runtime'), P.monad, P.creds]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

// this process is the gateway's world: nothing of the machine's
process.env.HOME = P.home;
process.env.NETGET_DATA_DIR = P.data;
process.env.NETGET_MONAD_NAMESPACE = ROOT;
process.env.NETGET_MAIN_SERVER_RECONCILE_MS = '0';
process.env.MONAD_NETGET_DISABLED = '1';
process.env.ME_STATE_DIR = path.join(P.monad, 'me-state');
delete process.env.NETGET_MONAD_ORIGIN;
delete process.env.MONAD_INTERNAL_TOKEN;

const secretFile = (file: string, make: () => string) => {
  if (!fs.existsSync(file)) fs.writeFileSync(file, make(), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
};
const seed = secretFile(P.seed, () => crypto.randomBytes(32).toString('hex'));
const credsOf = (name: string) => JSON.parse(secretFile(path.join(P.creds, `${name}.json`),
  () => JSON.stringify({ username: name, password: crypto.randomBytes(12).toString('base64url'), namespace: `${name}.${ROOT}` })));

// ── the monad ───────────────────────────────────────────────────────────────────────────────────────────────────────
const { createMonadApp } = await import(pathToFileURL(path.join(MONAD_SRC, 'index.ts')).href);
const { saveSnapshot } = await import(pathToFileURL(path.join(MONAD_SRC, 'kernel/manager.ts')).href);
const app: any = await createMonadApp({
  cwd: P.monad, seed, namespace: ROOT,
  stateDir: path.join(P.monad, 'me-state'), claimDir: path.join(P.monad, 'claims'), selfConfigPath: path.join(P.monad, 'self.json'),
  selfIdentity: ROOT, selfHostname: ROOT, selfEndpoint: `http://127.0.0.1:${PORTS.monad}`, selfTags: ['local', 'dev'], port: PORTS.monad,
  routesPath: path.join(P.monad, 'routes.js'), modules: [path.join(NETGET, 'src/gateway/monadModule.mjs')], logger: false,
});
if (app.monadModules?.failed?.length) throw new Error('gateway module failed: ' + JSON.stringify(app.monadModules.failed));
const server: http.Server = await new Promise((resolve, reject) => { const s = app.listen(PORTS.monad, '127.0.0.1', () => resolve(s)); s.once('error', reject); });
const origin = `http://127.0.0.1:${PORTS.monad}`;
process.env.NETGET_MONAD_ORIGIN = origin;

// ── first start: the root, its owner, the agents ────────────────────────────────────────────────────────────────────
const { ownerSigner, signedTreeWrite } = await import(pathToFileURL(path.join(NETGET, 'src/runtime/signedTreeWrite.ts')).href);
async function claim(signer: any, headers: Record<string, string> = {}, identityHash = signer.identityHash) {
  const timestamp = Date.now();
  const message = me.normalizeProofMessage({ identityHash, expression: identityHash, namespace: signer.namespace, rootNamespace: ROOT, challenge: null, timestamp });
  const res = await fetch(`${origin}/`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ operation: 'claim', namespace: signer.namespace, secret: crypto.randomBytes(16).toString('hex'), identityHash,
      proof: { message, signature: await signer.sign(message), publicKey: signer.publicKey, timestamp } }),
  });
  if (res.status !== 201) throw new Error(`claim ${signer.namespace}: ${res.status} ${(await res.text()).slice(0, 300)}`);
}
const signerOf = async (name: string, namespace?: string) => { const c = credsOf(name); return ownerSigner(c.username, c.password, namespace || c.namespace); };
const owner = await signerOf(OWNER);
if (!fs.existsSync(P.registered)) {
  await claim(owner);
  // the root: claimed by this installation, with the owner's key; its own identity hash (a hash belongs to one claim)
  const rootSigner = await signerOf(OWNER, ROOT);
  await claim(rootSigner, { 'x-monad-internal-token': String(process.env.MONAD_INTERNAL_TOKEN || '') },
    crypto.createHash('sha256').update(`dev-env-root-claim:${ROOT}`).digest('hex'));
  for (const agent of AGENTS) {
    const s = await signerOf(agent);
    await claim(s);
    // what the agent is, written by the agent itself: its node says who it is, and explain() of anything it writes says who did it
    const res = await signedTreeWrite(origin, s, 'agent', { name: agent, kind: 'agent', environment: `dev-env@${ROOT}`, registeredAt: new Date().toISOString() });
    if (!res.ok) throw new Error(`agent record ${agent}: ${res.status}`);
  }
  // the gateway's owner (gateway-claims.json: what Lua's /check-auth and the panel read)
  const { getGatewayClaimsPath } = await import(pathToFileURL(path.join(NETGET, 'src/modules/NetGetX/Auth/GatewayClaimsManager.ts')).href);
  const claimsPath = getGatewayClaimsPath();
  fs.mkdirSync(path.dirname(claimsPath), { recursive: true });
  fs.writeFileSync(claimsPath, JSON.stringify({
    gatewayId: `dev-env.${ROOT}`, owner: owner.identityHash,
    admins: { [owner.identityHash]: true }, grants: { [owner.identityHash]: ['gateway:read', 'gateway:write'] },
    pubkeys: { [owner.identityHash]: owner.publicKey }, usernames: { [owner.identityHash]: OWNER },
    namespaces: { [owner.identityHash]: owner.namespace },
  }, null, 2), { mode: 0o600 });
  saveSnapshot();
  fs.writeFileSync(P.registered, JSON.stringify({ root: ROOT, owner: owner.namespace, agents: AGENTS.map((a) => `${a}.${ROOT}`), at: new Date().toISOString() }, null, 2));
  console.log('registered', ROOT, 'owner', owner.namespace, 'agents', AGENTS.join(','));
}

// ── OpenResty: what Lua answers (/check-auth) ───────────────────────────────────────────────────────────────────────
const { startDisposableOpenResty } = await import(pathToFileURL(path.join(NETGET, 'tests/helpers/disposableOpenResty.ts')).href);
const ng = await startDisposableOpenResty({ backendPort: PORTS.monad, luaRoot: path.join(NETGET, 'src/modules/NetGetX/OpenResty/lua') });
const nginx = new URL(ng.origin);

// ── apps from the tree (netget docs/AppsInTheTree.md, "Root apps, user apps, inheritance") ──────────────────────────
//   <root>:<front>/apps/<name>/...           the root's own app
//   <handle>.<root>:<front>/apps/<name>/...  what that user sees: its own app, or the root's app it inherits
// The decision and the answer are netget's own (src/runtime/appResolve.ts), the same ones nginx asks for through
// lib/app_tree.lua, so the dev-env serves exactly what the gateway would. Anything that is not an app of the tree (the
// panel's /apps page, a process app, a POST) keeps going where it went before.
const { sitesDir } = await import(pathToFileURL(path.join(NETGET, 'src/runtime/appTree.ts')).href);
const { serveAppRequest } = await import(pathToFileURL(path.join(NETGET, 'src/runtime/appResolve.ts')).href);
const { readFromMonad } = await import(pathToFileURL(path.join(NETGET, 'src/kernel/monadHttpClient.ts')).href);
const SITES = sitesDir(P.data);
const readTree = async (ns: string, p: string) => (await readFromMonad(origin, ns, p)).value;

// ── the front: what nginx does in front of the gateway ──────────────────────────────────────────────────────────────
const PAGE = /^\/(@vite|@fs|@id|@react-refresh|node_modules|src)\//;
const ASSET = /\.(css|js|mjs|jsx|ts|tsx|woff2?|svg|png|jpe?g|ico|map)$/;
const front = http.createServer(async (req, res) => {
  const url = String(req.url || '/');
  // An app path (<root>/apps/<name>, <handle>.<root>/apps/<name>) is answered from the tree, before anything else.
  try {
    if (await serveAppRequest(req, res, { root: ROOT, read: readTree, sites: SITES })) return;
  } catch (e) {
    res.writeHead(502, { 'content-type': 'text/plain' }); res.end(`dev-env: could not read the apps from the tree: ${e instanceof Error ? e.message : e}`); return;
  }
  if (url === '/me/gateway') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ hostname: ROOT })); return; }
  const isPage = req.method === 'GET' && (String(req.headers.accept || '').includes('text/html') || PAGE.test(url) || url.startsWith('/@react-refresh') || ASSET.test(url.split('?')[0]));
  const dest = isPage ? { hostname: '127.0.0.1', port: String(PORTS.page) } : url.startsWith('/check-auth') ? nginx : { hostname: '127.0.0.1', port: String(PORTS.monad) };
  const up = http.request({ host: dest.hostname, port: dest.port, method: req.method, path: url, headers: req.headers }, (r) => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res); });
  up.on('error', () => { res.writeHead(502, { 'content-type': 'text/plain' }); res.end(isPage ? `dev-env: the panel's dev server is not running on :${PORTS.page}` : 'dev-env: upstream unreachable'); });
  req.pipe(up);
});
await new Promise<void>((resolve, reject) => { front.listen(PORTS.front, '127.0.0.1', () => resolve()); front.once('error', reject); });

fs.writeFileSync(P.state, JSON.stringify({
  pid: process.pid, root: ROOT, startedAt: new Date().toISOString(),
  front: `http://localhost:${PORTS.front}`, monad: origin, page: `http://127.0.0.1:${PORTS.page}`,
  nginx: { origin: ng.origin, dir: ng.dir, pid: Number(fs.readFileSync(path.join(ng.dir, 'nginx.pid'), 'utf8').trim()) },
}, null, 2));
console.log(`dev-env up: ${ROOT} at http://localhost:${PORTS.front} (monad ${origin}, pid ${process.pid})`);

let stopping = false;
async function stop() {
  if (stopping) return; stopping = true;
  saveSnapshot();
  await ng.stop().catch(() => {});
  front.close(); server.close();
  fs.rmSync(P.state, { force: true });
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
