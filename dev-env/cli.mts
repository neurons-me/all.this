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
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ALL_THIS = path.resolve(HERE, '..');
const NETGET = path.join(ALL_THIS, 'modules/netget/Typescript');
const ROOT = process.env.DEV_ENV_ROOT || 'localhost';
const BASE = path.join(os.homedir(), '.get', 'dev', ROOT);
const PORTS = { front: 7400, monad: 7401, page: 7403 };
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
  revoke: () => grant(rest[0], '', true),
};
if (!run[cmd]) { console.log('usage: dev-env start|stop|status|reset|as <agent> write <expr> <json>|as <agent> read <expr>|as <agent> under <expr> <json>|grant <agent> <nodePath>|revoke <agent>|explain <namespace> <expr>|log <namespace> [n]'); process.exit(2); }
Promise.resolve(run[cmd]()).catch((e) => { console.error(String(e?.message || e)); process.exit(1); });
