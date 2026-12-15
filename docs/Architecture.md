# Neuroverse architecture: the model, the system as it is, and the gap

Status: **2026-11-30**, revised **2026-12-01**, and on **2026-12-03** corrected away from a local-first framing (§1.1:
everything resolvable can work as your machine). The 2026-12-01 revision added the corrections from two external reviews and the code findings of
the documentation inventory (`docs/Docs-Inventory.md` §0.3 and §3). Written from a full read-only study of every layer
(`.me`, monad, cleaker, netget, GUI, this.url, door front ends, deployment kits, release notes, NRP spec, apps). Nothing
in this document comes from memory alone: each statement cites the file and line it was read from. The load-bearing
findings were then re-verified by hand, and the most serious one by experiment.

**What this document is, and what it is not**
- It is the **direction** (§1, §6) and a **dated diagnosis** (§2-§5) of the code as read on these dates.
- It is **not normative**. The protocol contract is the NRP spec (`neurons-me.github.io/docs/NRP/`). Where code and
  spec disagree, this document records a **non-conformance**; it never lowers the spec to match the code.
- It is **not proof of what is deployed**. The VM was not contacted. Deployment statements come from kit manifests
  and notes and are tagged as such.
- Status words for fixes follow NRP v0.4: **Agreed** (decided), **Candidate** (built and tested, not released),
  **Published** (in a released package). **Deployed** means running on the VM.
- **Security work does not wait for the documentation alignment.** P0 (§7) has its own priority.
- **As of 2026-12-01 the diagnosis and the plan are corrected; the system is not.** None of the fixes in §7 is
  built, released or deployed, except where a line says so (`29e75bc3`, `be840997` and the identity-anchor commits
  are built and local).

**Legend**

| Tag | Meaning |
|---|---|
| **[V]** | Verified in code or a file (citation given) |
| **[R]** | Re-verified by hand for this document (source re-read, or re-run) |
| **[X]** | Proven by experiment on disposable infrastructure (in-process, loopback only, never the real VM or gateway) |
| **[N]** | Stated only in the owner's working notes; no file backs it |
| **[I]** | Inferred (the reasoning is given) |
| **[U]** | Unknown: needs a live check that was out of scope |

Nothing on the VM (cleaker.me / netget.site) was contacted. What "is deployed" comes from the kits' manifests and the
notes, and is marked as such.

Paths are relative to `all.this/` unless they start with `/`. Repos: `me/` (this.me), `modules/monad/`,
`modules/cleaker/`, `modules/netget/`, `packages/GUI/`, `packages/url/`.

---

## 1. The model (agreed 2026-11-30, corrected 2026-12-03)

1. **Everything resolvable can work as your machine.** This is **not** local-first. "Your machine" is not the device
   in front of you; it is every runtime that resolves as yours: your Mac, a remote instance, a Raspberry, a phone,
   several at once. A link by cable is no more a link than one by satellite. Your space can be resolved and operated
   from different **authorized** monads without its physical location changing who you are or what your information
   means. (NRP v0.3.0 Rule 2: monads are invisible execution routes; hosts and ports are execution details.)
   - **Being reachable is not enough.** Each runtime must prove for which namespace and which operations it is
     authorized.
   - **The monad mesh picks by subtraction** (subtractive synthesis, `modules/monad/Typescript/typedocs/Subtractive-Synthesis.md`).
     The target, with authority as an **admission condition**:

     ```
     candidates to resolve your namespace
       − those that do not prove authority          (admission: not built yet)
       − those incompatible with the operation and its constraints
       − those expired or unavailable               (built: TTL and health)
       → selection, or synthesis among the eligible
     ```

     A good health or speed score never makes up for missing authority. This filter needs the verifiable link
     between a `.me` and a monad (surface claims, CLAUDE.md gap #1), which does not exist yet.
   - **Selection, answer synthesis and history reconciliation are three different jobs.** Two authorized monads can
     disagree: being authorized does not prove they are synchronized. `contested` says the answers did not
     converge under the synthesis policy; it does not merge the histories.
2. **`.me` (this.me)** is *who*. It is memory and meaning (paths, values, derivations, secrets, identity) and has no
   place of its own. It never touches the network.
3. **monad** is *from where*. It runs the same kernel, placed on a particular machine, port and network: a point of
   view where a `.me` positions itself. One `.me` can have several monads, and the real state is the sum of their
   views. A monad imports `.me` and the domain packages (such as this.url) and adds no logic of its own to them.
4. **cleaker** is the **notary** (**target; not built**, see §2.3): a centralized, reachable public ledger of claims
   where anyone can check that a claim is real. `cleaker(x)` means "add this claim to the ledger so it can be
   verified". cleaker signs only its *own* attestations, never on a user's behalf, and never holds users' keys. It
   stores only the minimal public registry (name → public key, proofs, attestations). It does no **personal**
   compute; verifying proofs and signing receipts are compute too, and they are its job.
   - **The notary never custodies users' keys.** This is settled. The 2026-11-12 decision that cleaker.me's agent
     custodies keys (`packages/GUI/Typescript/Identity-Access-Design.md:58-62`) is **superseded**, and docs that still
     say it record an earlier, replaced decision.
   - **Keys need a policy per function** (open, §8). Authorizing a monad to answer for you does not mean handing it
     the root or all your keys: which keys a given runtime of yours may hold is a separate decision.
   - **Attesting is not granting.** Recording a verifiable attestation ("this key claimed this name at T") is
     different from granting the exclusive right for a name to exist. Which of the two the notary does is still open
     (§8).
5. **netget** is the **router**: it decides where traffic goes (gateway, domains, relaying between machines that cannot
   reach each other). netget does not mean local; it means resolvable. It should route a namespace only to a runtime
   whose claim the notary verifies: the authority subtraction of item 1.
6. **Domain packages** bring their own dictionaries: this.url (places, pages, links, the local reader) and this.DOM
   (regions inside a page). **GUI** (this.gui) renders, and render never acts.
7. **There is no "VM" piece. There are instances.** Four words, kept apart:

   | Word | Means |
   |---|---|
   | **Instance** | One concrete runtime running on one machine |
   | **Namespace** | The name of a space, such as `cleaker.me` |
   | **Role** | What an instance offers: personal compute, notary, routing, relay |
   | **Trust** | The proofs and references that let others accept what an instance says |

   - Every instance **can mount** the same pieces (a monad, netget, the notary role). None is required: a monad
     does not need netget or the notary role if it does not use them.
   - The **public instance** is today the VM, with root `cleaker.me`. It is the same stack as any other instance,
     reachable at a public IP. What sets it apart is **the roles it offers to others**: notary, router, relay and the
     static entry.
   - **A monad of yours on the VM is valid.** The problem today is not distance. It is custody, isolation and
     effective authority: one kernel under one operator holds everyone's trees (`users.<handle>`), and nothing proves
     which surface belongs to which `.me`. Several `.me` in one process are not wrong by themselves, and separate
     processes do not guarantee isolation by themselves either; isolation and authorization have to be shown.
   - **The plan takes from the public instance the responsibilities nobody authorized it for. It does not require a
     different stack for it.** Your operations run in your authorized monads, wherever they resolve; the public
     instance offers verifiable services that connect participants.
   - **A configured root grants no authority.** An instance configured with root `cleaker.me` has no authority over
     that name because of the configuration; the authority has to be proven.
   - **A notary on any instance** (your localhost included) uses the same module as the public one, with its own key and its own log. It can
     serve third parties if they can reach it through an authorized path and trust its key. What decides is
     reachability and trust in the key, not where it runs. This is the **implementation target**; the notary role
     does not exist yet as a complete capability (§2.3).
   - **Relay vs proxy** is not defined precisely yet: what a relay may carry, and what makes it a proxy, needs its own
     definition before cross-host work (§6.3).
8. **A namespace and its environment** (2026-12-03). The namespace *is* its `.me`: the meaning, the tree, the
   identity (NRP Rule 1). That does not change when monads, hosts or routes change. cleaker, netget and the monads
   form its **environment**: what makes that meaning verifiable, reachable and operable.

   | Piece | What it gives the namespace | Without it |
   |---|---|---|
   | **monads** | It **runs**: they compute its operations; the sum of their views is the real state | Nobody answers |
   | **netget** | It is **reachable by name**: each operation goes to the monad that should answer | It works only if you already know the exact address |
   | **cleaker** | It is **verifiable**: a third party can check that this name belongs to this key, and that this monad is yours | It works, but nobody else can trust that it is yours |

   - The pieces are not all-or-nothing; **each adds a property**. A `.me` with one monad on your localhost is
     already a working namespace; it lacks only being verifiable and reachable by name for others.
   - Seen from outside, a namespace is a set of operations (read, write, claim, route). Each operation is valid only
     if it passes three checks, in this order:
     1. **Is it authorized?** cleaker's job: claims that a third party can verify.
     2. **Did it reach the right monad?** netget's job: the subtractive synthesis of §1.1, with authority as its
        first subtraction.
     3. **Was it computed correctly?** The monads' job.
   - **Today check 1 exists only inside each monad**, for that monad itself: a monad stores the namespace claims it
     received and requires the owner's signature for writes to a claimed namespace (§2.3). What is missing is (a) a
     claim that binds a monad's key to a namespace (surface claims, gap #1), (b) a verifier a third party can
     consult (the notary, §6.2), and (c) netget using it (§6.3). That is why check 2 today compares strings that
     each monad declares about itself.

---

## 2. The system as it is

### 2.1 `.me`: the kernel (this.me 4.4.0)

**Data model**
- A memory is `{path, operator, expression, value, hash, prevHash, timestamp, seq}` (`me/Typescript/src/types.ts:43-80`). [V]
- Last-write-wins orders by `(seq, hash)`, where `seq` is a per-instance counter. The code says merging across
  histories does not exist yet (`src/core-index.ts:11-60`, `src/types.ts:74-77`). [V]
- Operators: `_` secret, `~` noise, `__`/`->` pointer, `@` identity, `=` derivation, `?` query, `-` remove
  (`src/utils.ts:288-296`). `+` registers new operators at runtime, and those persist in snapshots
  (`src/core-snapshot.ts:104-108`). [V]
- Selectors: `[i]`, ranges `[a..b]`, key lists, transforms, and filters with `> < >= <= == !=` joined by `&&` / `||`
  (`src/utils.ts:153-283`, `src/core-read.ts:110-300`). There is no text operator. [V][R]

**Network.** None. A full grep for fetch / http / WebSocket / XHR finds no network code. The only I/O is:
- `DiskStore` (Node file system, `src/instance-store.ts:377-400`);
- vector-index JSON files;
- `localStorage` for the anonymous seed (`src/me.ts:171,185`). [V] **Update 2026-12-08:** removed in .me `90832cb`
  (after 4.5.0): `new ME()` is now the void constant `ANONYMOUS_SEED`, and the kernel reads and writes no storage.

The model's rule that `.me` never touches the network holds in code.

**Identity and keys**
- `identityHash = keccak256("this.me/identity:v1::" + seed)` (`src/me.ts:151-153`). [V] It is derived from the
  *seed*, so nobody can check that a given identityHash belongs to a given public key without the seed. A signature
  can bind a *declared* identityHash to a key; it cannot prove that both come from the same seed. This matters for the
  notary (§6.2). [I] The proposal for an identity v2 is that identityHash becomes the hash of the public key, so it
  can be checked by anyone. **Proposal only.**
- A compound seed is `keccak256("me.seed/compound:v1::who::secret")`: one fast hash (`src/me.ts:155-157`). Because
  the identityHash is published in every proof, a weak password can be brute-forced offline. [I]
- Claim and proof keys are Ed25519, derived per expression with HKDF from the seed. They are signed locally in
  `prove()` (`src/me.ts:679-713`, `src/crypto.ts:1259-1304`). [V]
- The identity root is 32 random bytes, wrapped with PBKDF2 at 600k iterations (`src/identity-root.ts`). Branch
  encryption v4 uses the identity root and the secret/noise chain, **not** the seed (`src/crypto.ts:719-752`). [V][R]
- Audiences: `sealAudience` / `openAudience` (P-256 ECDH, AND via XOR shares, `src/audience.ts:207-260`). [V]

**Integrity.** The memory hash chain is **FNV-1a 32-bit** (`src/utils.ts:7-14`) [V][R], and snapshots are loaded
without verifying the chain (`src/core-snapshot.ts:73-111`) [V][R]. It detects accidents, not tampering.

**Weak isolation of the seed inside the process.**
- Reachable via `Symbol.for("me.seed")`.
- Printed by Node's inspect (`src/me.ts:352,404-410`).
- The anonymous seed sits in `localStorage` in plain form (`src/me.ts:185`). *(Fixed 2026-12-08, .me `90832cb`: no
  anonymous seed is generated or stored; `new ME()` is one public constant.)*

[V]

**State**
- `package.json` is 4.4.0.
- One local commit is unpushed: `fe03f96`, the audience exports.
- The axioms suite (A0-A9) runs only in the prebuild gate, not in `npm test` (`tests/pre-build.test.mjs:6`).

[V]

### 2.2 monad: the runtime (monad.ai 3.0.1 in the local `package.json`; 3.0.0 on npm)

**One kernel, many users.**
- `getKernel()` builds a single `new ME(SEED)` (`src/kernel/manager.ts:131-143`).
- Every handle under a root maps into it as `users.<handle>` (`manager.ts:279-294`).
- Claims are stored in the same kernel (`claim/records.ts:479`).

A monad is single-*operator*, multi-*user*. When the operator is the person, the monad is theirs. On the VM, the
operator is the public instance, which holds everyone's trees under its own authority, and nothing proves which tree
or surface belongs to which `.me`. [V] The issue is that authority and isolation, not where the monad runs (§1.1).

**Seed.** By default the CLI seed is the namespace string itself (`cli/runtime.ts:438-440`), which is guessable. [V]

**Routes.** These are classified against the model. The full table is in the study, cited route by route:

| Class | Routes |
|---|---|
| NOTARY (fits) | `POST /me/kernel:claim\|open`, `/claims/*`, `/api/v1/keychain/*`, `/api/v1/gateway/:id/*`, `GET /api/v1/claim-status`, `/write-head` |
| ROUTE/RELAY | `GET /resolve`, any `GET /` with a `target` query parameter (the mesh bridge), `/.mesh/*` |
| PERSONAL COMPUTE (fine in a monad authorized as yours, wherever it runs; wrong when a shared instance does it for everyone under its own authority) | `POST /` (semantic writes), `/api/v1/commit`, `/explain`, `/inspect`, `GET /api/v1/sync`, `GET /`, `/blocks`, `/blockchain`, `/@*`, `GET /*`, the `/nrp` WebSocket, `/url/read` (opt-in) |
| ADMIN/OPS | `/__monads` (orders refused over HTTP at HEAD), `/__surface*`, `/__bootstrap`, `/__provider*`, `/.mesh/weights`, logs/OpenResty read-through |
| STATIC | `/gui`, `/me`, `/cleaker`, `/vendor/*`, `/routes.js`, the front-end dir |
| LEGACY | `/api/v1/session/*` and `POST /users` (410), `GET /users/:u`, `/api/v1/hosts/*` |

Mount order is in `src/app.ts:124-228`. [V]

**Global middleware.**
- `cors()` with defaults (`app.ts:141`): any origin, every preflight approved.
- `trust proxy = true`, and namespace resolution prefers `X-Forwarded-Host` (`app.ts:127`, `namespace.ts:63-74`).

[V]

**Unsigned writes to unclaimed namespaces.** When a namespace has no claim, a `POST /` write is accepted without a
signature, except for reserved paths (`handlers/commandHandler.ts:212-346`). [V] The notes say the VM's root
`cleaker.me` is unclaimed. [N]

**Mesh.**
- Announces are refused unless an allowlist file is configured (`http/meshAnnounce.ts:235-244`).
- The bridge does one hop.
- Synthesis is off by default.

Multi-hop, index sync and tree sync are not built (`typedocs/Mesh/status.md:220-235`). [V]

**Non-conformance with NRP: the bridge drops selectors.** The namespace is taken from `fqdn`, and the selector stays
in `contextRaw`, so every `[...]` selector is ignored and the selector branch is dead code (`runtime/bridge.ts:96`,
`handlers/bridgeHandler.ts:316-375`). [V] The parser also rejects the spec's bare monad-list and `[current]`
selectors. The spec's requirement stands; this is a conformance gap in the code. Fixing it would make the
`web:` branch live. That branch **does** check the destination before fetching
(`assertForwardAllowed(new URL(webTarget), true)`, `bridgeHandler.ts:337`) [R], but the protection is incomplete:
the `fetch` follows redirects, has no timeout and no size cap (`:338`), and when the client does not ask for JSON it
returns the upstream body with the **upstream's own Content-Type** (`:339-345`), the same class as H5. The
destination check also inherits the DNS-rebinding gap (M7). These must be closed before the branch goes live.

### 2.3 cleaker: the notary as it is today

**There is no cleaker server.**
- The `cleaker` package (4.0.2) is a client library plus a parser that servers import. It has no server code (a grep
  for listen / express is empty).
- The "ledger" is implemented **inside each monad**, and each monad is the authority for its own root
  (`claim/records.ts:609-611`).
- cleaker.me is a monad whose root is `cleaker.me`.

[V] [I]

**Claim lifecycle (with sources).**
1. The device signs `prove({rootNamespace})` with a key derived from its seed. Only `{publicKey, message, signature}`
   travels (`cleaker/src/binder.ts:566-594,1509-1515`). [V]
2. The client sends `POST /me/kernel:claim/<ns>`. The monad requires the proof, a canonical message with the same
   namespace, a timestamp of 5 minutes or less, and a valid Ed25519 signature (`claim/records.ts:128-174`). [V]
3. The monad stores three things:
   - a kernel record `daemon.claims.<ns>` = `{namespace, identityHash, publicKey, createdAt, updatedAt}`
     (`records.ts:474-481`);
   - a `PersistentClaimV1` file (`claim/manager.ts`);
   - a handle pointer.

   **The user's signed proof is discarded.** [V]
4. Re-open needs a fresh signed nonce, the same public key, and the monad's own root (`records.ts:590-656`). [V]
5. The only public check is `GET /api/v1/claim-status` → `{claimed, since}`. `verifyPersistentClaim` has no route.
   [V]

**Keys on the server: this contradicts the model.**
- When a claim carries only a public key and nothing is stored yet, the monad **generates an Ed25519 "proof key" pair
  for that namespace and keeps the private key on disk** (`claim/manager.ts:255-284`). It signs the claim file with
  it. [V][R]
- If the client sends a `privateKey`, the monad **accepts and stores it** (`manager.ts:233-251`). Both claim routes
  pass it through (`http/claims.ts:139`, `handlers/commandHandler.ts:99`). [V][R] cleaker itself never sends one.
  [V]
- So there is a server-held signature over each claim, but it uses a per-namespace key, it certifies itself (the
  verifying key sits inside the record), and it is not published. **No notary attestation exists.** [V]

**The ledger as published.**
- `GET /blockchain`, `/blocks` and `/@user` publish rows from the kernel log with `hash/prevHash`, but always with
  `signature: null` (`claim/memoryStore.ts:148`). [V][R]
- The rows list every non-system path of the root, user sub-paths included (`memoryStore.ts:354-381`). [V][R]
- `POST /claims` requires email and phone and writes them as **public** memories `me.email.primary` and
  `me.phone.primary` (`claim/claimSemantics.ts:19-20`). Whoever uses that route publishes their email and phone on
  `/blockchain`. [V][R] (The GUI uses the other claim route. Whether anything external calls `/claims` is unknown.
  [U])

**What a third party can verify today: almost nothing.**
- The proofs are discarded.
- Ledger rows are unsigned.
- `claim-status` is a boolean.
- The users directory with public keys is shown only to the root's own address (`handlers/ledgerHandler.ts:58-71`).

[V]

**Built vs designed.**
- `keys.*` writes are refused while a namespace has no claim (`claim/namespaceKeys.ts`, commit `292dbfaf`, on the VM
  2026-11-27 [N]).
- Namespace-Keys steps 2-5 (App ID in the tree, claiming the root, the server's X25519 key, the encrypted App Secret)
  are not built (`typedocs/Namespace-Keys.md`). [V]
- Surface identity claims are **design only** (`cleaker/Typescript/typedocs/Surface-Identity-Claims.md`, CLAUDE.md
  gap #1). [V]

### 2.4 netget: the router as it is

**Components.**
- OpenResty config generators: `setNginxConfigFile.ts` (default servers, domain-map routing, SNI certs) and
  `setNginxConfigRoutes.ts` (per-host blocks and the admin block).
- Lua handlers in `src/modules/NetGetX/OpenResty/lua/` (surface_proxy, monad_proxy, apps, claim_identity, auth,
  me_sig, …).
- An Express backend, either standalone on 127.0.0.1:3000 or mounted into a monad through `MONAD_MODULES`.
- The CLI.

[V]

**Request path.** Every non-static path under `/` goes to the selected monad. There is **no path allowlist** (the
`location /` blocks at `setNginxConfigRoutes.ts:1592-1597,1678-1683,1715-1720,1757-1762`). [V]

**How `surface_proxy.lua` selects a monad.** It checks, in order:
1. a route declared in `domain-map.json`, bound to an `identity` when one is set;
2. monads whose *self-reported* metadata declares the host. More than one identity makes it a conflict;
3. an authorized root;
4. otherwise, a 404.

**Trust tiers are copied but never used** (`surface_proxy.lua:501`). [V][R] CLAUDE.md's "owner > admin > peer > guest"
describes the TS `resolveSurface` (`kernel/topologyResolver.ts:137-147`), which no longer matches the Lua. [V]

**The notary ↔ router seam is missing.**
- Routing never consults any ledger.
- Identity is a string comparison against an `identity_hash` the registrant reports about itself.
- `/apps/report` stores the client's body as sent: `directEndpoint`, `identity_hash`, `ttlMs` (`apps.lua:372-444`).
- The only containment is that registration accepts loopback callers only (`apps.lua:29-32`).

[V] The code itself warns that a cross-host relay would remove that containment
(`Auth/gatewaySetupSession.ts:500-518`). [V]

**Other facts.**
- An **anonymous** request to `/apps/<name>/` runs the catalog's command when the monad is not alive
  (`monad_proxy.lua:51-61,187-193`), before the exposure gate. The `cwd` is not quoted. The command comes from the
  operator; the trigger is anyone. [V][R] (§4 H7)
- `POST /me/claim` validates only the *format* of `identityHash` (`claim_identity.lua:151`) and verifies the signature
  with the key the client supplied (`:206`). [V][R] Its internal hand-off probably gets a 401 from the admin gate.
  [I]
- netget also runs a server-side Facebook OAuth exchange that holds `META_APP_SECRET`
  (`gateway/adminGate.mjs:40-42`). That is compute and a secret on the door. [V]
- The Lua crypto hardcodes the macOS path `/opt/homebrew/.../libcrypto.3.dylib` (`me_sig.lua:93-95`,
  `claim_identity.lua:49`). On Linux, signature checks would fail closed. [I]

### 2.5 The client: GUI (this.gui 4.5.0), this.url (2.0.0), door front ends

**Where the kernel runs.**
- The browser's `.me` runs in the tab (`react/Me.tsx:76`), and so does the session kernel
  (`core/session/createCleakerSession.ts:249`).
- Every session operation goes to `transportOrigin` (`createCleakerSession.ts:287`).

[V]

**How the transport is chosen.**
- `<Cleaker namespace>` picks the transport prop, else the page origin, else an address derived from the name
  (`Cleaker.tsx:131-136`, `react/namespaceAddress.ts:38-39`).
- The door front end fixes it to **the origin that served the page**, or `<origin>/apps/netget`
  (`netget/.../frontend_local/src/session/providerBoot.js:74-82`). It does this on purpose: operations go to where
  the client came from.

[V][R] **The client does not resolve the person's namespace to their authorized monads.** It uses the address
it was given or came from. Whether the monad that answers is authorized for that namespace is not checked, so it is
"theirs" only by coincidence of configuration (for example, when the door is their own monad). [V]

**monad0.** It labels whatever answered at the transport. It "is not bound to your .me identity yet"
(`react/session/monad0.ts:7-8`). [V]

**Hardcoded central hosts.**

| What | Where |
|---|---|
| `wss://cleaker.me/nrp` resolver | `Beatle.types.ts:202` |
| "Connect to cleaker.me" fallback | `ConnectFailure.tsx:12`, `QRConnect.tsx:781` |
| `https://cleaker.me` default trust | `agent/cleakerTrust.ts:19` |
| `cleaker.me` root defaults | `CleakerGroup.tsx:171`, `CleakerUser.resolver.tsx:21` |

[V] These contradict the rule that no module owns a domain.

**Signing.** `signedRequest` falls back to an **unsigned** fetch if `prove()` throws (`Cleaker/signedRequest.ts:254-257`).
This contradicts its own comment. [V][R]

**this.url.**
- 2.0.0 is published.
- The local reader (`reader.ts`) never reads loopback, link-local or metadata addresses, and reads private networks
  only with `allowPrivate`.
- DNS is pinned inside the socket lookup, and every redirect is checked again.
- `readerHandler` answers only its own interface: a Host allowlist, a required header, and Origin / Sec-Fetch-Site
  checks.

[V] The GUI never fetches other sites (`URLExplorer.tsx`, `URLGraph.tsx`). [V] **No production reader is wired.** Only
the dev demo provides one (`demo/cleakerUrl.main.tsx`). The monad mounts it at `/url/read` only with
`MONAD_URL_READER=1` (`modules/monad/.../src/app.ts:132-140`, commit `29e75bc3`, local). [V]

**Door bundles.**
- The netget panel and cleaker.me are the same bundle, `frontend_local`. It links this.gui through `file:`.
- Local builds date from Nov 24 and predate 4.5.0.
- The vendored `this.gui.umd.js` in netget assets is from September and carries no version stamp.

What the VM serves is UI `index-NWfMnDcb.js`. [V] [N]

---

## 3. Model vs code: the gap matrix

| Principle | Holds? | Evidence |
|---|---|---|
| `.me` never touches the network | **Yes** | §2.1 |
| Your space runs in monads authorized as yours | **No.** Selection subtracts only expired and unhealthy monads, never unauthorized ones; on the VM one kernel holds and computes everyone's trees under its own authority; the UI uses the page's origin instead of resolving the namespace. | §1.1, §2.2, §2.5 |
| cleaker is a separate public notary | **No.** The ledger lives inside each monad; there is no notary key, no published proofs, and no third-party verification. | §2.3 |
| The notary never holds users' keys | **No.** It generates per-namespace proof keys and accepts client private keys. | §2.3 |
| The notary stores only the minimal registry | **No.** It stores user trees, telemetry, and email/phone through `/claims`. | §2.2, §2.3 |
| The router routes only to verified claimants | **No.** It uses self-reported metadata and string identity matching. | §2.4 |
| The door does not proxy or read for others | **No.** See §4: `/__fetch` (deployed) and the bridge SSRF. | §4 |
| No module owns a domain | **Mostly.** There are `cleaker.me` constants in the GUI. | §2.5 |
| A monad is a point of view of a `.me` | **Not bound.** The surface key is not claimed, and monad0 is unbound. | §2.3, §2.5 |
| The reference runtime conforms to NRP | **No, in one place.** The bridge drops selectors (non-conformance; the spec stands). | §2.2 |

---

## 4. Security findings

Ordered by severity. "Deployed" means it is in the VM's monad base `7488d31f` (plus the keys kit), per the kit
manifests [V] and notes [N]. None of these was tested against the VM.

### Critical

**C1. Open SSRF through the mesh bridge.** Status: deployed, not fixed anywhere. Proven by experiment. [X]

`GET /resolve?target=me://<any-namespace>/\<host:port>/<path>` makes the monad fetch any host and return the body,
with no identity required, under `cors()`. The second entry point is any `GET /` whose query string carries a
`target` parameter, in any position (`?a=1&target=…` works too): `ledgerHandler.ts:79` delegates to the bridge
whenever `req.query.target` is set [R]. It is a condition on the parameter, not a literal path.

Mechanism:
- `parseBridgeTarget` strips only leading `/` (`src/runtime/bridge.ts:99`).
- `buildForwardUrl` calls `new URL("/" + path, origin)` (`src/handlers/bridgeHandler.ts:52`).
- `new URL("/\\evil.example/x", "http://localhost:8161")` gives `http://evil.example/x`: the origin is discarded. [R]
- A self-target is checked only against the literal `169.254.169.254` (`bridgeHandler.ts:71-90`). [R]

Proof: a disposable in-process monad was given `/resolve?target=me://probe.test/\127.0.0.1:<port>/x`. It fetched a
local "internal" service and returned its secret body (`INTERNAL-ONLY-7f3a`) with status 200. [X] The probe used
`/resolve`; the `target`-parameter entry point runs the same handler. [V]

Same class: a self-forward to the monad's own `/__monads/*` reads (status, log tails). [I]

Other shapes of the same hole, from URL parsing only (not each one tested): `\\host`, a tab or newline inside the
path, `user@host`, IPv6 literals, decimal or hex IPs, `?` or `#` inside the path, and `monad[x]/\host`. [I] So
filtering `\` and `//` is not a fix by itself.

Aggravating facts on the same forward (`bridgeHandler.ts:613`) [R]:
- It has **no timeout**: no abort signal is passed (the synthesis path, line 181, has one).
- It **follows redirects**, since `fetch` follows them by default and no `redirect` option is set.
- It has no size cap.

**C2. Open fetch proxy `/__fetch`.** Status: deployed. Fixed in `29e75bc3`, which is local and unpushed.

Any address, redirects followed, no size cap, no auth (deployed `src/surfaces/fetchSurface.ts`, verified with
`git show 7488d31f`). [V][R]

### High

**H1. `/__monads` process orders can be forged with headers.** Status: deployed. Fixed in `be840997`, not deployed.
Start, stop, restart and delete were guarded only by Host/Origin. The fix commit records five bypasses. [V]

**H2. identityHash impersonation.** Status: deployed. Fixed in `cda690a3`, `4501dd0d` and `b2581b4b`, not deployed.
The identity kit is stale and conflicts with the applied keys kit. [V] [I]

**H3. Key custody on the door.** Status: deployed, not fixed.
- Per-namespace private proof keys are generated and stored (`claim/manager.ts:255-284`).
- A client `privateKey` is accepted and stored (`manager.ts:233-251`).
- The notes say users' PEMs sit in the VM's `claims/.keys/`.

[V][R] [N]

**H4. Unsigned writes to unclaimed namespaces.** Status: deployed. Includes the root (`commandHandler.ts:212-346`).
The notes say the VM's root `cleaker.me` is unclaimed. [V] [N]

**H5. XSS under the door's origin through the bridge.** Status: deployed (same code), not fixed. When the upstream
body is not JSON, the bridge returns it with `res.send(text)` (`bridgeHandler.ts:664`) [R]. Express serves a string
as `text/html`, so with C1 any page an attacker controls is served as HTML from the door's origin.

**H6. Likely process crash from one request.** Status: deployed (same code), not fixed, **not yet confirmed by
experiment**. `decodeURIComponent(rawTarget)` runs outside the handler's `try` in an `async` handler
(`bridgeHandler.ts:289`) [R]. A malformed `%` sequence throws, and the rejection is not handled.

**H7. Anonymous spawn in netget `/apps/<name>/`.** Status: in netget main; whether the VM's nginx serves this
location was not checked [U]. When the monad is not alive, an anonymous request runs the catalog's command
(`monad_proxy.lua:187-193`), **before** the exposure gate (`:240`) [R], with an unquoted `cwd`
(`:51-61`). The location is generated on the main server's public domain (`setNginxConfigRoutes.ts:1129,1585`) [V].
The command comes from the operator; the trigger is anyone. (This was M3 in the first version; it is moved up because
it runs before the exposure check and is reachable on the public domain.)

### Medium

| # | Finding | Evidence |
|---|---|---|
| M1 | `POST /claims` publishes email and phone through `/blockchain` | `claimSemantics.ts:19-20`, `memoryStore.ts:354-381` [V][R] |
| M2 | Bulk reads with no identity: `POST /inspect` returns the whole kernel inspection; `GET /api/v1/sync?namespace=` returns any namespace's memories. (Corrected 2026-12-04: `/claims/open` is **not** in this class. It returns a namespace's memories only after a verified, nonce-checked claim proof for that same namespace (`openNamespace`, `claim/records.ts:590-600`), the same handler as `/claims/signIn`.) Fixed locally 2026-12-04, not deployed: both answer only the monad's internal token, and `limit` is capped | `explainHandler.ts:51-68`, `syncHandler.ts:290-307` [V][R] |
| M3 | Moved to **H7** | — |
| M4 | `/me/claim` checks only the *format* of the declared `identityHash` and verifies the signature with the key the client supplied, so the signature binds that key to a *declared* identityHash; nothing shows that both come from one seed, and with today's seed-derived identityHash nothing can (§2.1). Its internal hand-off probably fails | `claim_identity.lua:151,206` [V][R] [I] |
| M5 | `signedRequest` falls back to unsigned | `signedRequest.ts:254-257` [V][R] |
| M6 | `trust proxy = true`: any client's `X-Forwarded-Host` steers namespace resolution | `app.ts:127`, `namespace.ts:63-74` [V] |
| M7 | DNS-rebinding gap in the mesh forward policy (documented in its header) | `meshForwardPolicy.ts:14-17` [V] |
| M8 | `closed` reveals where secret scopes are: it answers when a secret scope is at, above or below the path, and every other path gets 404. v0.3.0 allows this; the v0.4 draft's R5 forbids it | `memoryStore.ts:334-351`, `pathResolver.ts:84-90,185-191` [V] |
| M9 | The `/nrp` WebSocket has no Origin check: any page can open it against a reachable monad, `localhost` included | `nrpHandler.ts:340-348` [R] |
| M10 | The `cleaker(monad)` continuity proof is published but nothing verifies it, and `monad_id` can be overridden | `selfMapping.ts:162-166,257,575-606` [V] |
| M11 | The GUI still exports a parallel PIN/token identity path (`requestAccess`, `PinVerificationModal`, `openCleakerSession`, …), opposite to the model | `GUI/Typescript/index.ts:171-180` [R] |
| M12 | The bridge drops NRP selectors (non-conformance, §2.2). Its `web:` branch (dead today) checks the destination, but follows redirects, has no timeout or size cap, and passes the upstream Content-Type through | `runtime/bridge.ts:96`, `bridgeHandler.ts:316-375,337-345` [V][R] |

### Low

| # | Finding | Evidence |
|---|---|---|
| L1 | Hash chain is FNV-32 and not verified on load | §2.1 [V][R] |
| L2 | Seed reachable in-process (Symbol, inspect); anonymous seed stored in plain `localStorage` (this half fixed 2026-12-08, .me `90832cb`) | §2.1 [V] |
| L3 | Lua crypto path is macOS-only | §2.4 [I] |
| L4 | Monad seed defaults to the namespace string | `cli/runtime.ts:438-440` [V] |
| L5 | The synthesis candidate filter lacks the `pending` gate that single-route selection has (synthesis is off by default) | `meshSelectMulti.ts:109-115` [R] |
| L6 | `/api/v1/sync` has no cap on `limit` | `syncHandler.ts:297` [R] |

---

## 5. What runs where (newest evidence)

| Where | What | Source |
|---|---|---|
| VM (GCE, cleaker.me and netget.site) | netget (routing only; its :3000 backend is not running) plus one monad on :8161. Release `r20261108-3`. Monad base `7488d31f` plus kits security, telemetry, guards, mesh, publicreads, nsowner and keys (applied 2026-11-27). UI `index-NWfMnDcb.js` (2026-11-27). "Coming Soon" curtain in front of cleaker.me and netget.site. | kit manifests [V], notes [N] |
| VM: prepared but not active | identity kit (stale). Monad commits after `7488d31f`: `be840997`, the identity-anchor commits, `5fd09af4`, `29e75bc3`. | git [V], notes [N] |
| VM: operations | No monad autostart (needs nvm Node 24). Snapshot saved only at start and SIGTERM (~20 h lost on 11-14). Disk 88 %, error.log 2.4 GB. The release tree has drifted from its tarball. | notes [N] |
| Owner's Mac | netget via launchd (`com.netget.openresty`). Whether any monad, backend or app attach is running now is unknown; the records are stale. | file [V], [U] |
| npm | this.me 4.4.0, cleaker 4.0.2, monad.ai 3.0.0, netget 2.7.7, this.gui 4.5.0, this.url 2.0.0 | registry query [V] |

**Apps**

| App | Purpose and state | Source |
|---|---|---|
| FullTrailer | Trucking ops, own monad :4100. Its default origin is the retired `local.netget`. | [V] |
| FullTrailer-access | Real login, local branch | [V] |
| Polls.Studio | Own monad :4200. Seed login broken against hardened monads. | [V] [N] |
| DelPais.mx | **Broken**: imports a deleted file | [V] |
| Caelestibus | Stub | [V] |
| neurons.me | Static site | [V] |

---

## 6. Target architecture

### 6.1 Responsibilities

| Component | Does | Never does |
|---|---|---|
| `.me` | Memory, derivation, identity, local signing, sealing | Network |
| monad (yours) | Hosts *your* kernel wherever it resolves (your Mac, a remote instance, several at once), once authorized for your namespace and for specific operations; mounts domain packages (this.url reader, opt-in); serves your UI | Answer for a namespace it is not authorized for; hold others' trees without proven isolation and authorization; proxy for others |
| cleaker (notary) | Registry name → public key; verifies proofs; **signs receipts with its own key**; publishes them; answers "is this claim real?" | Hold users' keys; store user data; compute for users (verifying and signing receipts is its own compute) |
| netget (router) | Domains, TLS, relay; routes to a runtime only if the notary verifies its claim | Compute for users; hold app secrets for users; spawn on anonymous request |
| The public instance (today the VM, root `cleaker.me`) | Any instance that offers others the notary role, routing, relay and the static entry. Same stack as yours | Personal compute for others; anything in the "never" column above |
| GUI | Renders; resolves **your namespace** and talks to the authorized monad that answers; signs where your keys are | Fall back to unsigned; hardcode a central host; trust the page's origin as authority |
| this.url / this.DOM | Places, pages, links, regions; the reader, mounted in your monads | Run in a shared instance for others |

### 6.2 The notary, concretely

1. **Certify name → public key**, not name → identityHash. Two different checks must not be confused:
   - *verifying a signed declaration*: "the holder of key K signed this statement" can be checked by anyone with K;
   - *proving a derivation from the seed*: "K and this identityHash come from the same seed" cannot be checked by a
     third party today, because the identityHash is seed-derived (§2.1).

   The notary can do the first and must not claim the second. (With the identity v2 proposal, identityHash would be
   the hash of the key, and the second question would disappear.)
2. **Keep the user's signed proof** and publish it with the claim. Anyone can re-verify it with the public key alone.
3. **One notary key**, published at a well-known path. It signs a receipt
   `{namespace, publicKey, proofHash, issuedAt, seq, prevReceipt}`. Receipts go into an append-only **Merkle log**
   (SHA-256, not FNV) that third parties can download and verify.
   - **Target, not a guarantee of the format:** independent witnesses that co-sign the log's head, so that showing
     different histories to different people would be detected. A Merkle log alone does not give that. It holds
     only once these are defined, and they are **open**:
     - who the witnesses are, and why they are independent of the notary;
     - what each witness checks before co-signing (at least: the new head extends the previous one, by a
       consistency proof);
     - which heads a client accepts (for example: only heads co-signed by k of n known witnesses, no older than T),
       and what the client does when it sees two heads that do not extend each other.
4. **Public verification route**: `GET <notary>/claims/<namespace>` returns the proof plus the receipt, with no
   identity required.
5. **No private key ever reaches the notary.** Remove `privateKey` from both claim routes and stop generating
   per-namespace proof keys (§2.3, H3).
6. **Surface claims** (CLAUDE.md gap #1): "this monad (its key) is a point of view of `jabellae`". This is the same
   mechanism: a claim signed by the user's key over the monad's public key, notarized like any other.
7. **Key rotation and compromise.** A signed hand-over from the old key to the new one. A recovery path for when the
   old key is lost or stolen, which by definition cannot rely on the stolen key alone.
8. **Revocation** of keys and of devices (surface claims), published in the same log.
9. **Scope.** Whether a receipt only attests ("key K claimed name N at T, first seen") or also grants the name
   exclusively is an owner decision (§8). It also decides how NRP v0.3.0's "no central registry that grants or revokes
   a namespace" (§1, `docs/NRP/v.0.3.0.md:92-93`) is read: an attesting notary is compatible with that sentence; a
   granting one is not.

### 6.3 Router ↔ notary

- A monad's registration carries a **signed heartbeat** under its surface key. netget accepts the registration only if
  the notary holds a surface claim binding that key to the namespace (6.2.6). This closes CLAUDE.md gap #2 and is the
  prerequisite for any cross-host relay.
- In the subtractive synthesis (§1.1) this is the **authority subtraction**, applied as admission **before** scoring:
  a candidate without a verified surface claim for the namespace (and for the operation) is removed, whatever its
  health, recency or speed. Today `meshSelect.ts` and `surface_proxy.lua` subtract only expired and unhealthy
  entries and compare self-reported identity strings (§2.4).
- Path allowlist on the shared door: notary routes, static entry, relay. Personal-compute routes are not reachable
  through a shared door.
- **Relay vs proxy** must be defined before this work. A proposed line: a relay carries bytes between two endpoints
  that both chose each other and authenticate end to end, without reading or answering for them; a proxy makes
  requests on someone's behalf. **Proposal only.**

### 6.4 The UI and your space

- The UI **resolves your namespace** and talks to the authorized monad that answers for it, wherever it runs. Finding
  a monad on `localhost` is one possibility among others, not the goal. The page's origin is where the UI came from,
  not an authority.
- **Settled:** the notary never custodies your keys (§1.4). **Open:** which of your runtimes may hold which keys
  (policy per function, §8). Authorizing a monad to answer does not hand it the root.
- **The origin that serves the UI is a separate question** from which monads answer. A UI served by cleaker.me can
  talk to monads of yours anywhere, under a **connection and authorization contract**: what that origin may ask,
  each request authorized by a key of yours, revocable. The contract, not the origin, is the boundary.
- One concrete constraint: browsers block a public https page from calling private addresses (`localhost`, the LAN)
  unless the target opts in (private-network preflight). It applies only when the answering monad of yours sits on
  a private address.

---

## 7. Ordered plan

**P0: close what is exposed.** Security; each item is small. It runs on its own priority and does not wait for the
documentation work.
0. **Containment at the door's nginx**, possibly first. From outside, deny:
   - `/resolve`, `/__fetch`, `/__monads`;
   - **any request whose query string carries a `target` parameter**, in any position (match on the parameter,
     e.g. `$arg_target`, not on a literal `/?target=`);
   - the bulk reads of M2: `POST /inspect` and `GET /api/v1/sync`.

   **Evidence before and after.** Before saying this "breaks nothing", collect three things: the VM's access logs
   for those paths, the known consumers (the GUI bundles the door serves, the netget panel, the apps), and the
   active nginx and monad configuration. Even together they do not *prove* that nobody uses a path; they make the
   risk visible. That uncertainty is **not a reason to leave a confirmed exposure open indefinitely**: contain,
   watch the logs for refusals, and reopen narrowly if a legitimate use shows up. Containment does not replace the
   code fixes.
1. Fix C1 (bridge SSRF) together with H5 and H6, in the same handler:
   - Build the forward URL so that it **keeps the candidate's origin**, and check that the result's origin equals it
     (covers every variant in C1, not only `\` and `//`).
   - **Follow no redirects** (`redirect: "manual"`, treat 3xx as an answer).
   - Add a **timeout** and a **size cap**.
   - **Always answer JSON**: wrap a non-JSON upstream body, never `res.send(text)` (H5).
   - Decode the target **inside `try`** (H6).
   - Apply `checkMeshDestination` to self-forwards too, or forbid self-forwards to `/__*`.
   - Regression tests: the §4 C1 probe, its variants, a malformed `%`, and an HTML upstream.
2. Push and deploy `29e75bc3` (C2), `be840997` (H1) and the identity-anchor commits (H2), as **one new kit** built on
   the keys kit. The identity kit is stale.
3. Claim the VM root `cleaker.me` (H4). Decide `/claims` (M1): remove the email/phone path, or make it secret.
4. Fix the bulk reads (M2) in code: `/inspect` and `/api/v1/sync` (with a cap on `limit`, L6) answer only to an
   authorized caller. `/claims/open` already requires a claim proof for its own namespace (corrected 2026-12-04). Move the netget spawn (H7) behind the exposure gate
   and auth, and quote its `cwd`.

**P0 closes when** the negative tests pass (each probe above is refused) **and** the corrected version is confirmed
deployed. Until then this document has corrected the diagnosis and the plan, not the system.

**P1: a minimal real notary** (§6.2, items 1-5). Rotation and revocation (items 7-8) and the witnesses of item 3 can
follow, but the log format must leave room for them, and until the witness requirements are defined the docs must
not claim split-view protection. Remove key custody (H3).

**P2: the router consults the notary** (§6.3). Surface claims plus signed heartbeats, then the path allowlist on the
door. Authority becomes the first subtraction in the synthesis. **Closes when** a runtime that claims your namespace
without a verified surface claim gets no traffic, however healthy it is.

**P3: the UI resolves your namespace** (§6.4). Talk to the authorized monad that answers, not the page's origin. Wire
this.url's reader into your monads. Remove the `cleaker.me` constants.
Never fall back to unsigned requests (M5). Remove the parallel PIN/token exports (M11). Check Origin on `/nrp` (M9).
Fix the bridge's selector non-conformance (M12) once its `web:` branch is guarded.

**P4: the sum of views.** Merge across histories (the kernel says it does not exist yet), index sync and tree sync.
Phase 3 of the roadmap.

**The demonstrable closure** is not "everything runs on one device". It is: **the same space resolves from authorized
runtimes in different places, keeps its guarantees, and continues when one of them disappears.** Selection (P2),
answer synthesis and history reconciliation (P4) are separate pieces of it.

**Operations, in parallel**
- Monad autostart and periodic snapshots on the VM.
- Log rotation.
- A reproducible release, instead of kits on top of a drifted tree.
- Version stamps on the door bundles.

---

## 8. Decisions that are the owner's

Settled, not to be asked again:
- The model is not local-first: everything resolvable can work as your machine, under authority (§1.1).
- The notary never custodies users' keys; the 2026-11-12 custody decision is superseded (§1.4).

Open:

1. Which origin serves the UI, and the connection and authorization contract between that origin and your monads
   (§6.4).
2. The notary's scope: attest only, or also grant exclusivity of a name (§6.2.9), and with it the reading of NRP
   v0.3.0's "no central registry" sentence.
3. Whether the public instance's notary role runs as its own process, or as a monad whose only role is the notary and which has no
   user trees.
4. What the notary publishes: name, key and proof. Is anything else public (a profile)?
5. Whether `POST /claims` (email/phone) still has a purpose.
6. Whether the P0 fixes ship as one kit now, and whether nginx containment (P0.0) goes first.
7. The definition of relay vs proxy (§6.3).
8. **Key policy per function:** which of your runtimes may hold which keys (root, signing, sealing, per-operation),
   and how a runtime is authorized for a namespace *and* for specific operations.
9. **Hosting:** whether one monad may host several `.me` (with isolation and authorization shown), or each `.me`
   gets its own monads. Neither is right or wrong by construction.
10. **Synthesis policy:** when authorized monads of yours disagree, what `contested` means for the user, and when
    history reconciliation (P4) takes over.

Not an owner decision: the bridge's selector gap. The spec stands and the code is non-conformant (§2.2); only *when*
to fix it is a scheduling question.

## 9. Docs and notes that are stale

This table keeps only the first findings. The full list (about 370 docs, about 55 P1) is in `docs/Docs-Inventory.md`.

| Where | What is wrong | Evidence |
|---|---|---|
| `packages/GUI/Typescript/Identity-Access-Design.md:58-62` (and `Agent-Protocol.md`, `App-Session-Contract.md`, `src/agent/README.md`) | Record the 2026-11-12 decision that cleaker.me's agent custodies keys. Superseded: mark as an earlier, replaced decision | §1.4 |
| `AGENTS.md:70-71` | "Don't introduce a registry"; offers `GET /resolve?target=` (the C1 route) as a query tool | §4 C1 |
| `CLAUDE.md:142` | Says secret branches derive from the seed. They do not (v4 = identity root + secret chain). | §2.1 [R] |
| `CLAUDE.md:37` | Says `npm test` runs the axioms. It does not. | `me/Typescript/tests/pre-build.test.mjs:6` [V] |
| `CLAUDE.md` gap #2 | The trust-tier text describes the TS resolver, not `surface_proxy.lua` | §2.4 [V][R] |
| `CLAUDE.md:224,234` | Cite `me/Typescript/docs/` (it is `typedocs/`) | [V] |
| `CLAUDE.md` gap #4 | Its closed list covers announce only, not the bridge self-forward (C1) | §4 |
| `ALL_THIS_OVERVIEW.md:23-26,73` | Seed-derived secrets; VM as an "immediate target" | [V] |
| `packages/GUI/.../URL/urlReader.tsx:12-14` | Names the deleted `server/pageFetch.mjs` | [V] |
| `apps/FullTrailer/README` | Describes a Rust bot that does not exist | [V] |
