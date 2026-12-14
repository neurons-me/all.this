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
The ledger keeps the author of each write: `dev-env log <namespace>`. `explain` gives a value and what it derives from.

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
```

The panel: the `netget-dev-env` entry of `.claude/launch.json` (vite on :7403), then open `http://localhost:7400`
(not :7403: the page must be served through the front, as nginx would). Sign in with "name & secret".

## Rules

- Agents write in their own node; test domains under their own name (`*.claude.test`, `*.grok.test`).
- Destructive tests (security, migrations, deletes) still go in their own disposable rig.
- `reset` before a large test that needs a clean tree; say so in the shared notes.
- State survives restarts (snapshot on stop). The seed and credentials are files under `~/.get/dev/localhost`; never
  copy them anywhere else.
