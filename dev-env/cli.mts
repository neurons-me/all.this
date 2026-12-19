// dev-env: the shared local dev environment (see README.md).
//   start                       start the environment (registers root, owner and agents on the first start)
//   stop                        stop it by its recorded PID (and its OpenResty), and check they are gone
//   status                      what is running, where
//   reset                       stopped only: move the state aside (kept as a backup, never deleted) for a clean start
//   as <agent> write <expr> <json>   write in the agent's own node, signed with the agent's key
//   as <agent> read <expr>      read a path of the agent's node
//   explain <namespace> <expr>  what the kernel says about a value: its value and what it derives from
//   log <namespace> [n]         the last n writes of a namespace: signed and verified, or no signature kept
//   grant <agent> <nodePath>    devowner grants the agent's executor key writes under devowner.<root> <nodePath>
//   revoke <agent>              devowner revokes that grant
//   as <agent> under <expr> <json>   the agent writes in devowner's tree with its executor key, under its grant
//                               (monad claim/writeGrants.ts; the executor key lives in creds/<agent>.executor.json)
//   app publish <name> <dir> [title] [--as <agent>] [--inherit]
//                               copy a built site as a new release and make it live, signed. Without --as: the root's
//                               app (netget.apps of the root, devowner's key), served at <root>/apps/<name>/; --inherit
//                               lets the root's users see it. With --as: the agent's own app (its node's netget.apps,
//                               its key), served at <agent>.<root>/apps/<name>/
//   app release <name> <release> [--as <agent>]   make an earlier release live again (a rollback is one write)
//   apps [--as <agent>]         the root's apps, or what that agent sees (own + inherited), and where each is served
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ALL_THIS = path.resolve(HERE, '..');
const NETGET = path.join(ALL_THIS, 'modules/netget/Typescript');
const ROOT = process.env.DEV_ENV_ROOT || 'localhost';
// The state folder: ~/.get/dev/<instance>, the root's name unless DEV_ENV_INSTANCE names another (two instances of the
// same root, e.g. localhost with the CLI owner and localhost claimed from the browser).
const INSTANCE = process.env.DEV_ENV_INSTANCE || ROOT;
if (!/^[a-z0-9][a-z0-9.-]*$/.test(INSTANCE)) throw new Error(`DEV_ENV_INSTANCE: not a plain folder name: ${INSTANCE}`);
const BASE = path.join(os.homedir(), '.get', 'dev', INSTANCE);
// A second, separate instance (another root, other ports) for work that must not restart the shared one:
//   DEV_ENV_ROOT=rig.localhost DEV_ENV_PORT=7410 dev-env start   -> front :7410, monad :7411, panel vite :7413
// The same root, its gateway left with no owner, to be claimed from the browser (the install code in creds/setup-code):
//   DEV_ENV_INSTANCE=localhost-browser DEV_ENV_GATEWAY_OWNER=browser DEV_ENV_PORT=7410 dev-env start
const PORT0 = Number(process.env.DEV_ENV_PORT || 7400);
const PORTS = { front: PORT0, monad: PORT0 + 1, page: PORT0 + 3 };
const STATE = path.join(BASE, 'state.json');
const LOG = path.join(BASE, 'dev-env.log');

const readState = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return null; } };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const listeners = (port: number) => { try { return execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number); } catch { return []; } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function start() {
  const st = readState();
  if (st && alive(st.pid)) { console.log(`already running (pid ${st.pid}) at ${st.front}`); return; }
  for (const port of [PORTS.front, PORTS.monad]) {
    const taken = listeners(port);
    if (taken.length) throw new Error(`port ${port} is taken by pid ${taken.join(',')}: not starting`);
  }
  fs.mkdirSync(BASE, { recursive: true, mode: 0o700 });
  const out = fs.openSync(LOG, 'a');
  const child = spawn(process.execPath, ['--import', 'tsx', '--import', pathToFileURL(path.join(HERE, 'me-loader.mjs')).href, path.join(HERE, 'server.mts')], {
    cwd: NETGET, detached: true, stdio: ['ignore', out, out],
    env: { ...process.env, DEV_ENV_ROOT: ROOT, DEV_ENV_BASE: BASE, DEV_ENV_FRONT_PORT: String(PORTS.front), DEV_ENV_MONAD_PORT: String(PORTS.monad), DEV_ENV_PAGE_PORT: String(PORTS.page) },
  });
  child.unref();
  for (let i = 0; i < 90; i++) {
    const now = readState();
    if (now && now.pid === child.pid) { console.log(`dev-env up (pid ${now.pid}): ${now.front}  -- panel: start the "netget-dev-env" preview (vite on :${PORTS.page})`); return; }
    if (!alive(child.pid!)) break;
    await sleep(1000);
  }
  throw new Error(`did not come up; see ${LOG}`);
}

async function stop() {
  const st = readState();
  if (!st) { console.log('not running (no state file)'); return; }
  const pids = [st.pid, st.nginx?.pid].filter(Boolean);
  if (alive(st.pid)) process.kill(st.pid, 'SIGTERM');
  for (let i = 0; i < 20 && pids.some(alive); i++) await sleep(500);
  const left = pids.filter(alive);
  if (left.length) throw new Error(`still alive: ${left.join(',')} (not killed further; look at them)`);
  fs.rmSync(STATE, { force: true });
  console.log(`stopped: ${pids.join(', ')} gone; ports ${PORTS.front}/${PORTS.monad} free: ${!listeners(PORTS.front).length && !listeners(PORTS.monad).length}`);
}

function status() {
  const st = readState();
  const registered = fs.existsSync(path.join(BASE, 'registered.json')) ? JSON.parse(fs.readFileSync(path.join(BASE, 'registered.json'), 'utf8')) : null;
  console.log(JSON.stringify({
    running: Boolean(st && alive(st.pid)), ...(st ? { pid: st.pid, front: st.front, monad: st.monad, page: st.page, nginx: st.nginx?.origin } : {}),
    pageServer: listeners(PORTS.page).length ? 'up' : 'down', state: BASE, registered,
  }, null, 2));
}

function reset() {
  const st = readState();
  if (st && alive(st.pid)) throw new Error('running: stop it first');
  if (!fs.existsSync(BASE)) { console.log('nothing to reset'); return; }
  const kept = `${BASE}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  fs.renameSync(BASE, kept);
  console.log(`state moved to ${kept}; the next start registers from scratch`);
}

async function as(agent: string, op: string, expr: string, json?: string) {
  const st = readState();
  if (!st || !alive(st.pid)) throw new Error('not running');
  const credsFile = path.join(BASE, 'creds', `${agent}.json`);
  if (!fs.existsSync(credsFile)) throw new Error(`no agent "${agent}" in this environment`);
  const c = JSON.parse(fs.readFileSync(credsFile, 'utf8'));
  const { ownerSigner, signedTreeWrite } = await import(pathToFileURL(path.join(NETGET, 'src/runtime/signedTreeWrite.ts')).href);
  if (op === 'write') {
    if (json === undefined) throw new Error('write needs a JSON value');
    const s = await ownerSigner(c.username, c.password, c.namespace);
    const r = await signedTreeWrite(st.monad, s, expr, JSON.parse(json));
    console.log(JSON.stringify({ ok: r.ok, status: r.status, namespace: c.namespace, expression: expr }));
    if (!r.ok) process.exitCode = 1;
  } else if (op === 'under') {
    return under(agent, expr, json);
  } else if (op === 'read') {
    const res = await fetch(`${st.monad}/${expr.split('.').join('/')}`, { headers: { 'x-forwarded-host': c.namespace, accept: 'application/json' } });
    console.log(res.status, await res.text());
  } else throw new Error(`unknown op ${op}`);
}

const stable = (v: unknown): string => v === null || typeof v !== 'object' ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as any)[k])}`).join(',')}}`;

/** The agent's executor key (form 2 of docs/AgentsInTheTree.md §3): its own Ed25519 key, no claim. Created once. */
async function executorKey(agent: string) {
  const crypto = await import('node:crypto');
  const file = path.join(BASE, 'creds', `${agent}.executor.json`);
  if (!fs.existsSync(path.join(BASE, 'creds', `${agent}.json`))) throw new Error(`no agent "${agent}" in this environment`);
  if (!fs.existsSync(file)) {
    const { privateKey } = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(file, JSON.stringify({ agent, privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }) }), { mode: 0o600 });
  }
  const privateKey = crypto.createPrivateKey(JSON.parse(fs.readFileSync(file, 'utf8')).privateKey);
  const raw = (crypto.createPublicKey(privateKey).export({ format: 'jwk' }) as { x: string }).x;
  return { raw, sign: async (m: string) => crypto.sign(null, Buffer.from(m), privateKey).toString('base64') };
}

async function ownerWrite(expr: string, value: unknown) {
  const st = readState();
  if (!st || !alive(st.pid)) throw new Error('not running');
  const c = JSON.parse(fs.readFileSync(path.join(BASE, 'creds', 'devowner.json'), 'utf8'));
  const { ownerSigner, signedTreeWrite } = await import(pathToFileURL(path.join(NETGET, 'src/runtime/signedTreeWrite.ts')).href);
  const r = await signedTreeWrite(st.monad, await ownerSigner(c.username, c.password, c.namespace), expr, value);
  console.log(JSON.stringify({ ok: r.ok, status: r.status, namespace: c.namespace, expression: expr, ...(r.ok ? {} : { body: r.body }) }));
  if (!r.ok) process.exitCode = 1;
}

async function grant(agent: string, nodePath: string, revoke = false) {
  if (!agent || nodePath === undefined) throw new Error('usage: grant <agent> <nodePath>');
  const key = await executorKey(agent);
  const record: Record<string, unknown> = { executorPublicKey: key.raw, nodePath, operations: ['write'], label: agent };
  if (revoke) {
    const st = readState();
    const owner = JSON.parse(fs.readFileSync(path.join(BASE, 'creds', 'devowner.json'), 'utf8'));
    const res = await fetch(`${st.monad}/nodeGrants/${agent}`, { headers: { 'x-forwarded-host': owner.namespace, accept: 'application/json' } });
    const current = (await res.json().catch(() => null))?.target?.value;
    if (!current) throw new Error(`no grant for ${agent}`);
    Object.assign(record, current, { revokedAt: Date.now() });
  }
  await ownerWrite(`nodeGrants.${agent}`, record);
}

async function under(agent: string, expr: string, json?: string) {
  if (json === undefined) throw new Error('under needs a JSON value');
  const st = readState();
  if (!st || !alive(st.pid)) throw new Error('not running');
  const namespace = JSON.parse(fs.readFileSync(path.join(BASE, 'creds', 'devowner.json'), 'utf8')).namespace;
  const key = await executorKey(agent);
  const head = await (await fetch(`${st.monad}/api/v1/write-head?namespace=${encodeURIComponent(namespace)}`)).json();
  const fields = { operation: 'write', expression: expr, value: JSON.parse(json), namespace, expectedHeadHash: head.expectedHeadHash, grantId: agent };
  const signedPayload = stable(fields);
  const res = await fetch(`${st.monad}/`, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-host': namespace },
    body: JSON.stringify({ ...fields, signedPayload, signature: await key.sign(signedPayload) }),
  });
  const body: any = await res.json().catch(() => null);
  console.log(JSON.stringify({ ok: res.ok, status: res.status, namespace, expression: expr, ...(res.ok ? {} : { error: body?.error }) }));
  if (!res.ok) process.exitCode = 1;
}

async function netgetModule(rel: string) { return import(pathToFileURL(path.join(NETGET, rel)).href); }
const sitesOf = async () => (await netgetModule('src/runtime/appTree.ts')).sitesDir(path.join(BASE, 'netget-data'));

/** `--as <agent>` and `--inherit` out of the arguments; the rest stays positional. */
function appFlags(args: string[]) {
  const out = { as: null as string | null, inherit: false, positional: [] as string[] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--as') { out.as = args[++i] ?? null; if (!out.as) throw new Error('--as needs an agent'); }
    else if (args[i] === '--inherit') out.inherit = true;
    else if (args[i] !== undefined) out.positional.push(args[i]);
  }
  return out;
}

/** Whose app: the root's (devowner's key on the root) or an agent's own node (the agent's key). */
function appOwner(agent: string | null) {
  const st = readState();
  if (!st || !alive(st.pid)) throw new Error('not running');
  const credsFile = path.join(BASE, 'creds', `${agent ?? 'devowner'}.json`);
  if (!fs.existsSync(credsFile)) throw new Error(`no agent ${agent} in this environment`);
  const c = JSON.parse(fs.readFileSync(credsFile, 'utf8'));
  return { st, creds: c, namespace: agent ? String(c.namespace) : String(st.root), isRoot: agent === null };
}

/** Where the owner's releases are: the root's at sites/<name>, anyone else's at sites/@<owner>/<name> (appTree.ts). */
async function ownerSites(o: { namespace: string; isRoot: boolean }) {
  const { ownerSitesDir } = await netgetModule('src/runtime/appTree.ts');
  const dir = ownerSitesDir(o.isRoot ? null : o.namespace, await sitesOf());
  if (!dir) throw new Error(`not an owner: ${o.namespace}`);
  return dir;
}

/** Copies <dir> (a built site with index.html) as a new release of the owner and writes the owner's declaration. */
async function appPublish(args: string[]) {
  const { as, inherit, positional: [name, dir, title] } = appFlags(args);
  if (inherit && as) throw new Error('--inherit is the root\'s: a user passes nothing down');
  const crypto = await import('node:crypto');
  const { escapeAppKey, checkAppRecord } = await netgetModule('src/runtime/appTree.ts');
  const o = appOwner(as);
  const src = path.resolve(dir || '');
  if (!fs.existsSync(path.join(src, 'index.html'))) throw new Error(`${src} has no index.html: publish a built folder`);
  // the release id names its content: a hash of every path and file (a release never contains a symlink: refused here,
  // never followed by the gateway either)
  const contentHash = (root: string) => {
    const hash = crypto.createHash('sha256');
    const walk = (d: string) => {
      for (const f of fs.readdirSync(d).sort()) {
        const p = path.join(d, f);
        const st = fs.lstatSync(p);
        if (st.isSymbolicLink()) throw new Error(`${p} is a symlink: a release contains real files only`);
        if (st.isDirectory()) walk(p); else if (st.isFile()) hash.update(path.relative(root, p)).update('\0').update(fs.readFileSync(p)).update('\0');
        else throw new Error(`${p} is not a file or a folder`);
      }
    };
    walk(root);
    return hash.digest('hex');
  };
  const digest = contentHash(src);
  const release = `r${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${digest.slice(0, 8)}`;
  const current = await readApp(o.namespace, name);
  const record = {
    entry: 'static', release,
    ...(title ? { title } : current?.title ? { title: current.title } : {}),
    ...(inherit || (o.isRoot && current?.inherit === true) ? { inherit: true } : {}),
  };
  const checked = checkAppRecord(name, record);
  if (!checked.ok) throw new Error(checked.detail);
  // Published whole and read-only: copied to a staging folder (never a valid release name), made read-only, then moved
  // into place in one rename. A release that is already here must be a real folder of its owner with the same content.
  const { physicallyBelow } = await netgetModule('src/runtime/appTree.ts');
  const sites = await sitesOf();
  const dest = path.join(await ownerSites(o), name, release);
  if (fs.existsSync(dest)) {
    if (!physicallyBelow(sites, path.join(dest, 'index.html'))) throw new Error(`${dest} is not a real folder of ${o.namespace} (a symlink below sites)`);
    if (contentHash(dest) !== digest) throw new Error(`${dest} exists with different content: a release is never changed in place`);
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!physicallyBelow(sites, path.dirname(dest))) throw new Error(`${path.dirname(dest)} is not a real folder of ${o.namespace} (a symlink below sites)`);
    const staging = path.join(path.dirname(dest), `.staging-${release}-${process.pid}`);
    fs.cpSync(src, staging, { recursive: true });
    const readOnly = (d: string) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.lstatSync(p).isDirectory()) readOnly(p); else fs.chmodSync(p, 0o444); } fs.chmodSync(d, 0o555); };
    readOnly(staging);
    fs.renameSync(staging, dest);
  }
  console.log(`release ${release}: ${dest} (read-only)`);
  await appOwnerWrite(o, `netget.apps.${escapeAppKey(name)}`, record);
  const port = new URL(o.st.front).port;
  console.log(`served at http://${o.namespace}:${port}/apps/${name}/`);
}

async function appRelease(args: string[]) {
  const { as, positional: [name, release] } = appFlags(args);
  const { escapeAppKey } = await netgetModule('src/runtime/appTree.ts');
  const o = appOwner(as);
  const current = await readApp(o.namespace, name);
  if (!current) throw new Error(`no app ${name} in ${o.namespace}`);
  if (!fs.existsSync(path.join(await ownerSites(o), name, release, 'index.html'))) throw new Error(`release ${release} of ${name} is not on this machine`);
  await appOwnerWrite(o, `netget.apps.${escapeAppKey(name)}`, { ...current, release });
}

async function readApp(namespace: string, name: string) {
  const st = readState();
  const { escapeAppKey } = await netgetModule('src/runtime/appTree.ts');
  const res = await fetch(`${st.monad}/netget/apps/${escapeAppKey(name)}`, { headers: { 'x-forwarded-host': namespace, accept: 'application/json' } });
  return res.ok ? (await res.json())?.target?.value ?? null : null;
}

/** A write in the owner's own tree with the owner's own key: devowner holds the root's claim, an agent its node's. */
async function appOwnerWrite(o: ReturnType<typeof appOwner>, expr: string, value: unknown) {
  const { ownerSigner, signedTreeWrite } = await netgetModule('src/runtime/signedTreeWrite.ts');
  const r = await signedTreeWrite(o.st.monad, await ownerSigner(o.creds.username, o.creds.password, o.namespace), expr, value);
  console.log(JSON.stringify({ ok: r.ok, status: r.status, namespace: o.namespace, expression: expr, ...(r.ok ? {} : { body: r.body }) }));
  if (!r.ok) process.exitCode = 1;
}

async function apps(args: string[]) {
  const { as } = appFlags(args);
  const o = appOwner(as);
  const { readAppTree, readUserApps, releaseFolder } = await netgetModule('src/runtime/appTree.ts');
  const { readFromMonad } = await netgetModule('src/kernel/monadHttpClient.ts');
  const read = async (ns: string, p: string) => (await readFromMonad(o.st.monad, ns, p)).value;
  const rootView = await readAppTree(o.st.root, read);
  const view = o.isRoot ? rootView : await readUserApps(o.st.root, String(o.namespace).slice(0, -(o.st.root.length + 1)), read, rootView);
  const sites = await sitesOf();
  const port = new URL(o.st.front).port;
  console.log(`apps seen by ${o.namespace}`);
  for (const a of view.served) {
    const folder = releaseFolder(a, sites);
    const at = a.source === 'node' ? 'a node app: reached by a domain pointing at app:' + a.name : `http://${o.namespace}:${port}/apps/${a.name}/`;
    const where = folder ? at : a.release ? `release ${a.release} not on this machine` : 'a process app (netget attach)';
    console.log(`${a.name.padEnd(20)} ${a.entry.padEnd(7)} ${(a.release ?? '-').padEnd(20)} ${a.source}:${a.owner}${(a as any).inherit ? ' (inherit)' : ''}  ${where}`);
  }
  for (const n of view.notServed) console.log(`${n.name.padEnd(20)} not served: ${n.reason}${n.detail ? ` (${n.detail})` : ''}  [${n.owner ?? '-'}]`);
  if (!view.served.length && !view.notServed.length) console.log('no apps yet: dev-env app publish <name> <dir> [--as <agent>]');
}

async function explain(namespace: string, expr: string) {
  const st = readState();
  if (!st || !alive(st.pid)) throw new Error('not running');
  const res = await fetch(`${st.monad}/explain`, {
    method: 'POST', headers: { 'x-forwarded-host': namespace, accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ path: expr }),
  });
  console.log(res.status, await res.text());
}

async function log(namespace: string, n = '10') {
  const st = readState();
  if (!st || !alive(st.pid)) throw new Error('not running');
  const res = await fetch(`${st.monad}/?limit=${Number(n) || 10}`, { headers: { 'x-forwarded-host': namespace, accept: 'application/json' } });
  const body: any = await res.json();
  const names = new Map<string, string>();
  for (const f of fs.readdirSync(path.join(BASE, 'creds'))) {
    const c = JSON.parse(fs.readFileSync(path.join(BASE, 'creds', f), 'utf8'));
    const u = (body.users || []).find((x: any) => x.username === c.username);
    if (u) names.set(u.identityHash, c.namespace);
  }
  const crypto = await import('node:crypto');
  // The root's claim is the installation's (server.mts: sha256('dev-env-root-claim:<root>')), signed with devowner's key.
  names.set(crypto.createHash('sha256').update(`dev-env-root-claim:${ROOT}`).digest('hex'), `${ROOT} (root, devowner's key)`);
  for (const f of fs.readdirSync(path.join(BASE, 'creds')).filter((x) => x.endsWith('.executor.json'))) {
    const e = JSON.parse(fs.readFileSync(path.join(BASE, 'creds', f), 'utf8'));
    const raw = (crypto.createPublicKey(crypto.createPrivateKey(e.privateKey)).export({ format: 'jwk' }) as { x: string }).x;
    names.set(`executor:${crypto.createHash('sha256').update(raw).digest('base64url').slice(0, 22)}`, `${e.agent} (executor)`);
  }
  for (const b of body.blocks || []) {
    const name = names.get(b.authorIdentityHash) || (b.authorIdentityHash ? `${String(b.authorIdentityHash).slice(0, 12)}…` : 'nobody');
    // signed: the write's own signature was kept and re-verifies. Otherwise the monad only names today's claim holder.
    const who = b.attribution === 'signed'
      ? `signed by ${name}${b.signedBy?.grant ? ` under ${b.signedBy.grant}` : ''}${b.signedBy?.verified ? '' : ` (DOES NOT VERIFY: ${b.signedBy?.reason})`}`
      : `no signature kept (claim now: ${name})`;
    console.log(`${new Date(b.timestamp).toISOString()}  ${b.namespace}  ${b.path}  ${who}  = ${JSON.stringify(b.value).slice(0, 80)}`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
const run: Record<string, () => unknown> = {
  start, stop, status, reset,
  as: () => as(rest[0], rest[1], rest[2], rest[3]),
  explain: () => explain(rest[0], rest[1]),
  log: () => log(rest[0], rest[1]),
  grant: () => grant(rest[0], rest[1]),
  app: () => rest[0] === 'publish' ? appPublish(rest.slice(1)) : rest[0] === 'release' ? appRelease(rest.slice(1)) : Promise.reject(new Error('usage: app publish <name> <dir> [title] [--as <agent>] [--inherit] | app release <name> <release> [--as <agent>]')),
  apps: () => apps(rest),
  revoke: () => grant(rest[0], '', true),
};
if (!run[cmd]) { console.log('usage: dev-env start|stop|status|reset|as <agent> write <expr> <json>|as <agent> read <expr>|as <agent> under <expr> <json>|grant <agent> <nodePath>|revoke <agent>|explain <namespace> <expr>|log <namespace> [n]'); process.exit(2); }
Promise.resolve(run[cmd]()).catch((e) => { console.error(String(e?.message || e)); process.exit(1); });
