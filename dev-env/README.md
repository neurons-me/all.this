# dev-env — the shared local dev environment

One local namespace that every agent (Claude, Grok, ChatGPT) and you look at together, instead of each one building a
throwaway rig. It is **not** the machine's real gateway or monad: own ports, own HOME, own state under
`~/.get/dev/localhost/`. The real gateway, the real monad and the VM stay off limits for tests.

```
http://localhost:7400   the entry (what nginx would be)
  page + modules  -> the netget panel's dev server, vite on :7403 (GUI from source)
  /check-auth     -> a throwaway OpenResty (Lua), the generator's own config
  /me/gateway     -> answered by the front: { hostname: "localhost" }
  everything else -> the monad on :7401 (monad from main, this.me 5.1.0, netget's gateway module mounted)
```

## Who is in it

| namespace | what |
|---|---|
| `localhost` | the root; claimed by this installation with `devowner`'s key |
| `devowner.localhost` | the gateway's owner (gateway:read + gateway:write) |
| `claude.localhost`, `grok.localhost`, `chatgpt.localhost` | one node per agent, each with its own key |

Each identity is name + secret (the key the CLI and "sign in with name & secret" derive), so it can sign from the
browser and from the command line. Credentials: `~/.get/dev/localhost/creds/<name>.json` (0600, test values for this
environment only). Every agent wrote its own `agent` record at registration.

**Who wrote what.** Every write is signed; a key only writes its own node (another node or the root answers 403).
`dev-env log <namespace>` lists the writes: "signed by X" when the monad kept that write's own signature and it
re-verifies (monad `claim/writeEvidence.ts`), "no signature kept (claim now: X)" for older or unsigned writes, which
names only whoever holds the claim today. `explain` gives a value, what it derives from, and who signed its last write.

## A second instance: the gateway claimed from the browser

The shared instance writes `devowner`'s CLI key as the gateway's owner. To claim the gateway the way a real machine
does (from the browser, with the page's own key), run a second instance of the same root in its own folder:

```bash
DEV_ENV_INSTANCE=localhost-browser DEV_ENV_GATEWAY_OWNER=browser DEV_ENV_PORT=7410 all.this/dev-env/dev-env start
# panel: the "netget-dev-env-rig" preview (vite :7413) -> http://127.0.0.1:7410/netget/monads
```

`DEV_ENV_INSTANCE` names the folder (`~/.get/dev/localhost-browser`); `DEV_ENV_GATEWAY_OWNER=browser`:

- leaves the root and the gateway unclaimed (once a root has an owner, only that owner bootstraps a gateway on it:
  monad `ROOT_OWNER_ONLY`), and writes netget's install code to `creds/setup-code` (0600, new at every start while
  unclaimed, valid 10 minutes);
- names the monad `netget` and writes its record in this instance's `~/.monad/monads/netget/monad.json` (the claim
  checks that the monad it binds is the installation's own, alive and answering);
- reports that monad to this instance's gateway (`apps.json`) every 15 s, as the monad's own heartbeat would (that
  report is off here because it would reach the machine's real netget).

Then: sign in as `devowner` on the QR -> Monads -> install code -> "Sign the claim". The gateway anchors the browser's
key, so the CLI's `devowner` key is not the owner on this instance (the shared one keeps the CLI anchor).

## Commands

```bash
all.this/dev-env/dev-env start      # registers root, owner and agents on the first start
all.this/dev-env/dev-env status
all.this/dev-env/dev-env stop       # by recorded PID, OpenResty too; checks they are gone
all.this/dev-env/dev-env reset      # stopped only: moves the state aside (backup kept), next start is clean

all.this/dev-env/dev-env as claude write notes.hello '"hi"'
all.this/dev-env/dev-env as grok read agent
all.this/dev-env/dev-env log claude.localhost 10
all.this/dev-env/dev-env explain claude.localhost notes.hello

# agents under the owner (an executor key, no claim; docs/AgentsInTheTree.md §3 form 2, §5)
all.this/dev-env/dev-env grant claude agents.claude          # devowner grants claude's executor key that node
all.this/dev-env/dev-env as claude under agents.claude.notes.hi '"hi"'   # signed by the executor, in devowner's tree
all.this/dev-env/dev-env revoke claude
```

Apps in the tree (netget `docs/AppsInTheTree.md`, "Root apps, user apps, inheritance"). A user is one label under the
root (`claude.localhost`), never an app; an app is a path. The front serves a file app's live release:

| Address | What it serves |
| --- | --- |
| `http://localhost:7400/apps/<name>/` | the root's app (`netget.apps.<name>` of the root), from `netget-data/sites/<name>/<release>` |
| `http://<agent>.localhost:7400/apps/<name>/` | what that agent sees: its own app (`sites/@<agent>.localhost/<name>/<release>`), else the root's app marked `inherit` |

`/apps` alone (the panel's page, the registry's list) and a name the tree does not know go where they went before.
`<name>.localhost` no longer serves an app (it is the user `<name>`).
The decision and the answer are netget's own (`src/runtime/appResolve.ts`, `serveAppRequest`), the same ones the
gateway's nginx asks for, so the dev-env serves exactly what the gateway would: a process app or a POST goes where it
went before, a declared name that is not served is a 404 with its reason (`X-NetGet-App: refused; <reason>`), a served
file carries `X-NetGet-App: file`. netget's `tests/app-resolve.test.ts` and `apps-by-path-openresty.test.ts` hold one
table of cases against both.
A release is published whole and read-only (staging folder, then one rename; files 0444, folders 0555), its id names
its content, and a folder with a symlink is refused. To delete an old release by hand: `chmod -R u+w <folder>` first.

```bash
all.this/dev-env/dev-env app publish neurons.me ~/agent-tools/neurons-gui-welcome/dist "neurons.me" --inherit   # the root's, users see it
all.this/dev-env/dev-env app publish fulltrailer ./dist "my fork" --as claude    # claude's own, signed with claude's key
all.this/dev-env/dev-env apps                    # the root's apps
all.this/dev-env/dev-env apps --as grok          # what grok sees: own + inherited
all.this/dev-env/dev-env app release neurons.me <release> [--as <agent>]        # an earlier release live again (one write)
```

The executor key is created on first use in `creds/<agent>.executor.json` (0600). `log devowner.localhost` shows
those writes as `signed by claude (executor) under nodeGrants.claude`.

The panel: the `netget-dev-env` entry of `.claude/launch.json` (vite on :7403), then open `http://localhost:7400`
(not :7403: the page must be served through the front, as nginx would). Sign in with "name & secret".

## Rules

- Agents write in their own node; test domains under their own name (`*.claude.test`, `*.grok.test`).
- Destructive tests (security, migrations, deletes) still go in their own disposable rig.
- `reset` before a large test that needs a clean tree; say so in the shared notes.
- State survives restarts (snapshot on stop). The seed and credentials are files under `~/.get/dev/localhost`; never
  copy them anywhere else.
