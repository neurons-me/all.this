# Documentation inventory: what is current, what is not, and what to do

Status: **2026-11-30**. This inventory lists every documentation file in the Neuroverse repos and on the public site,
with a verdict and an action for each.

**Method**
- The reference is [`Architecture.md`](Architecture.md), together with the corrections accepted the same day (§0.3).
- Seven read-only reviews ran in parallel, one per area. Each doc was checked against the reference and against the
  **code**, with a citation for every finding.
- I then checked the load-bearing verdicts again myself; those are marked **[R]**.
- Nothing was edited, no host was contacted, and the VM was not touched.

**The site was read from `origin/main`.** The local checkout of `neurons-me.github.io` sits on the branch
`docs/nrp-port-transport`, **218 commits behind** `origin/main`, which is what GitHub Pages serves. It also has one
uncommitted file of its own.

---

## 0. How to read this

### 0.1 Labels

**Layer**: which kind of truth a doc speaks for.

| Label | Meaning |
|---|---|
| MODEL | The agreed direction |
| NORMATIVE | A spec or contract |
| IMPLEMENTATION | What the code does |
| DEPLOYMENT | What runs where |
| EXPLAINER | Essay, demo or infographic |
| HISTORICAL | Dated record |
| AGENT | Instructions for AI agents |

A doc is wrong when it presents one layer as another, for example a target as if it were working, or when the code
contradicts it.

**Verdict**

| Verdict | Meaning |
|---|---|
| CURRENT | Holds today |
| OUTDATED | Was true once, stale now |
| CONTRADICTS | States something the code or the model contradicts |
| OBSOLETE | Describes things that were removed |
| NO-CLAIMS | Nothing checkable |

**Action**: KEEP · UPDATE · MARK-STATUS (add a dated status banner) · ARCHIVE · MERGE.

**Priority**

| Priority | Meaning |
|---|---|
| **P1** | Misleads on security, identity, keys, integrity, where compute happens, or what is deployed, or would make an AI agent act wrongly |
| P2 | Wrong technical detail |
| P3 | Cosmetic or naming |

### 0.2 Size

| Area | Docs reviewed | P1 |
|---|---|---|
| Public site (except NRP) | ~40 pages + 40 infographics | 9 |
| NRP spec | 16 | 6 |
| all.this root + this.url + release notes | 32 | 5 |
| `.me` kernel | ~94 | 9 |
| monad + cleaker | ~58 | 9 |
| netget | 41 | 10 |
| GUI | 51 | 7 |
| **Total** | **≈ 370** | **≈ 55** |

### 0.3 Corrections to `Architecture.md` accepted 2026-11-30, used as part of the reference

- **The notary is target, not built.** Today claims live inside each monad, and cleaker is a client and parser
  library.
- **identityHash.** `identityHash = keccak256(seed)`. A signature can bind a *declared* identityHash to a key; it
  cannot prove both come from the same seed. The proposal for v2 is that identityHash becomes the hash of the public
  key.
- **"The door does not compute"** means it does no **personal** compute. Verifying proofs and signing receipts are
  compute too.
- **relay vs proxy** is not yet defined precisely.
- **The bridge fix must keep the origin.** It must preserve the candidate's origin, follow no redirects, have a
  timeout and a size cap, always answer JSON, and decode inside `try`. Filtering `\` and `//` is not enough.
- **The notary design also needs** key rotation and compromise handling, a Merkle log with witnesses (so it cannot
  show different histories to different people), and revocation of keys and devices.
- **Versions:** monad.ai is 3.0.1 locally and 3.0.0 on npm (not a contradiction).

---

## 1. Decisions only the owner can make (they block some updates)

> **Revised 2026-12-01, corrected 2026-12-03** (see `Architecture.md` §1.1, §1.4, §6.4, §8). The model is **not**
> local-first: everything resolvable can work as your machine, under authority. The notary never custodies users'
> keys (**settled**); the 2026-11-12 custody decision is recorded as superseded, so the identity docs can be fixed
> now. Which runtimes of yours hold which keys is a separate, open policy question. What remains open in
> item 1 is only which origin serves the UI, which is a separate question from where the agent runs. Item 3 is **not**
> an owner decision any more: the spec stands, and the bridge is documented as non-conformant. A new open item is the
> notary's scope (attest vs grant exclusivity), which is tied to item 2.

1. **Where the identity agent lives.** These must be reconciled before the identity docs can be fixed:
   - `packages/GUI/Typescript/Identity-Access-Design.md:58-62` records an owner decision from **2026-11-12**:
     "`cleaker.me` is the namespace seeing itself, and the identity agent lives there … custodies and asks for
     approval". [R]
   - The model agreed on **2026-11-30** says cleaker.me is a **notary** that never holds users' keys, and that the UI
     talks to the person's own runtime.

   This is `Architecture.md` §8.1, the choice between (A) a local UI and (B) cleaker.me's origin.
2. **The NRP wording on namespace authority.** v0.3.0 §1 says there is "no central registry that grants or revokes a
   namespace … owned by whoever holds its root key material" (`docs/NRP/v.0.3.0.md:92-93`). That conflicts with the
   target public notary, and with today's code, where each monad is the authority for its own root.
3. **Selectors.** Today the parser rejects the spec's bare monad-list and `[current]` selectors, and the bridge drops
   every `[...]` selector (§3). Either the docs say "not supported through `/resolve`", or the code gets fixed. Fixing
   it would make the bridge's `web:` fetch branch live, so that branch needs a review first.

---

## 2. P1 fixes across all repos, in the order I recommend

Agent-facing docs come first, because they make AI agents act on false premises. Public security and identity claims
come next.

### Agent-facing

| # | Doc | What is wrong | Evidence |
|---|---|---|---|
| 1 | `all.this/CLAUDE.md` | About 20 wrong statements. Every subdirectory is called a submodule. Secret branches are said to derive from the seed (it is the identity root). `MONAD_PRIVATE_KEY` is said to be derived from SEED (it is generated). `ME_RESEED` is said to be exported (it is not). "npm test runs axioms" (it does not). "netget runs 6 test files" (**103** [R]). The second UMD path does not exist [R]. The router lifecycle uses `/.monads`, "highest lastSeenMs" and `local.netget`. Gap #2 describes trust tiers in the wrong layer; gap #4 says announces are pending (they fail closed now). There is no pointer to `Architecture.md`, the model, or the disposable-infra rule. | Root review §B, line by line |
| 2 | `all.this/AGENTS.md:70-71` | "Don't introduce a registry or single point of truth", which is the opposite of the notary target. It offers `GET /resolve?target=` as a query tool (that is the C1 SSRF route) and says "no open priorities". | `bridgeHandler.ts:52` |
| 3 | `neurons-me.github.io/docs/llm.md` and `llms.txt` | ":22 *runs 100% locally with end-to-end encryption*" [R]. Wrong identityHash formula. Versions are 3.9/3.2/2.2/2.6. A8 is called "tamper-evident"; A9 is said to be `(timestamp, hash)`. Trust tiers are said to drive routing. llms.txt omits NRP v0.3.0. | `me.ts:151-153`, `utils.ts:7-14`, `core-index.ts:11-25`, `surface_proxy.lua:501` |
| 4 | `docs/NRP/llm.md` | Teaches `stealth` as a wire value. Says the server "re-parses, resolves each leaf, checks audience" (it does none of these). Puts contested detection in the Lua. | `nrpHandler.ts:20-23,163-180`; `synthesis.ts` |

### Public: security, identity and integrity

| # | Doc | What is wrong | Evidence |
|---|---|---|---|
| 5 | `site/docs/QuickStart.Monads.html` | Teaches `SEED="Tetragramaton"` [R] without warning that the default seed is the guessable namespace string. Version "2.1.1". Says the monad "registers on the mesh so others can find it" (registration goes to a loopback netget). Presents multi-machine continuity as working. | `cli/runtime.ts:438-440`, `netgetRegistration.ts:48-51` |
| 6 | `site/docs/SEED-Monad-Minimal.html` | "**No backup needed if you remember**" [R]. This advice can cause data loss: secret branches depend on a random identity root that must be backed up. It also shows the v3 derivation. | `crypto.ts:719-752`, `identity-root.ts` |
| 7 | `site/docs/me.explain.why.did.you.say.that.html:85` (also `infoGraphics/me.html:72`) | "Ed25519 signed proof … **Signed over canonical JSON of trace … Binds value + expr + inputs**" [R]. No such signature exists: `prove()` signs only the identity, namespace and challenge. | `me.ts:688-700` |
| 8 | `site/docs/encrypted-audiences/index.html:95` | "Claiming a namespace is a signed proof anyone can check". The monad discards the proof and publishes only a boolean. | `records.ts:474-481` |
| 9 | `site/docs/index.html` (home) | Says Identity-Bound Secrets is "Proposed" (it is implemented). Shows a "living network of monads" (cross-host is not built). Gives "hash-chain integrity" as a guarantee. "The live network. Run a monad. Claim your namespace." (the VM has a curtain [N]). | Architecture §2.1, §2.2, §5 |
| 10 | `site/docs/Glossary.md` | cleaker = "network-wide DID … cleaker.me common-ground root". "Many monads share a namespace … without a central coordinator". `local.netget`. "Absolute privacy" and "mathematically indetectable". No notary, router or point-of-view entries. | Architecture §2.3 |
| 11 | `site/docs/me.URI.schema.md:52` | Teaches `me://secret:my-key@…`, a secret in a URI, which leaks through logs, Referer and history. It is also superseded by NRP v0.3.0. | `me-uri.ts:540` |
| 12 | `docs/NRP/Disclosure-Levels.md` | "closed: the server confirms the namespace is present". "`stealth` is the correct external label". `contested` described as different seeds. `opened` missing. | `pathResolver.ts:82-98`, `nrpHandler.ts:20-23`, `synthesis.ts:364-369`, `Beatle.types.ts:14` |
| 13 | `docs/NRP/v.0.3.0.md` | §8 lists `/resolve` with no security note (C1, HTML pass-through, decode outside `try`, `?target=`). §9 "reduces by recency" (old Lua). §10 says the parser migration is pending (it landed). Monad-list and `current` selectors do not parse. "cleaker(monad) lets resolvers confirm" (nothing verifies it). | NRP review, conformance table |
| 14 | `docs/NRP/Surface-Access-Points-and-Routing.md` | `local.netget` admin host. Express on :3432 (it is :3000). "Highest lastSeenMs". `nrp_handle.lua`, which does not exist. Dashboard fallback (it is a neutral 404). | `surface_proxy.lua:4-21`, `setNginxConfigRoutes.ts:1694-1720` |
| 15 | `docs/NRP/Virtual-Hosts-As-Semantic-Containers.md:52-60` | Says the keypair derives from SEED (it is random). Says a monad "cannot read another's namespace by construction" (one kernel holds many users, separated by guards). | `selfMapping.ts:223-252`, `manager.ts:279-294` |
| 16 | `me/docs/Axioms.md:214-218` | "logged with **cryptographic integrity**", "Tamper-evident", "provably consistent" [R]. The hash is FNV-1a 32-bit and is not verified when a snapshot loads. | `utils.ts:7-14`, `core-snapshot.ts:73-111` |
| 17 | `me/docs/Seed.md:168,199-205` | identityHash "shows two kernels come from the same seed". "Namespace claim … proves ownership to others: Yes" (the notary is target). Missing: the seed is reachable in-process, and a weak compound seed can be brute-forced offline. | `me.ts:155-157,352,404-410` |
| 18 | `me/Typescript/README.md` | The CommonJS example `require("this.me").default` is **broken** (it returns undefined) [R]. Presents the ledger as working. cleaker is called a "resolver". The "Cryptographic Set-Chemistry" example hashes the parties' raw seeds. The identity root is not mentioned. | `dist/me.cjs`; `audience.ts:207-260` |
| 19 | `me/README.md:410`, `me/Typescript/typedocs/index.md:3,7` | "`prove()` can cryptographically sign that state". "Runs 100% local with end-to-end encryption". | `me.ts:690-707` |
| 20 | `me/Typescript/typedocs/NRP-Kernel-Role.md` | Says the hash chain lets NRP verify freshness. Says multi-monad LWW is deterministic (no merge exists). `ME_RESEED` is called public API. | `core-index.ts:11-28`; `tests/Security/README.md:62-67,407-413` |
| 21 | `me/Typescript/typedocs/docs.md:164`, `Phases.md:113` | "There is no global unlock()" (`unlockIdentity` exists). "Snapshot preserves … secrets and noises exactly" (they are redacted). | `me.ts:847-860`, `core-snapshot.ts:48-49` |
| 22 | `monad/Typescript/README.md` and `typedocs/index.md` | "2.2.0". "Any monad can register on any surface" (announces fail closed). "Before a namespace can receive writes it must be claimed" (unclaimed namespaces accept unsigned writes). Claim bodies with `secret`. An HKDF identity from SEED (dead code). `CLEAKER_NAMESPACE_ROOT` (not read anywhere). | `meshAnnounce.ts:235-244`, `commandHandler.ts:301-310`, `selfMapping.ts:179,244` |
| 23 | `monad/typedocs/Initiating-Monads.md` (+ copy in `docs/`) | "Without SEED the monad does not start" (the CLI uses the namespace). Routes `/.monads/*` and `/apps/*` (they do not exist). netget at `local.netget`. | `cli/runtime.ts:433-441`, `app.ts:183-228` |
| 24 | `monad/typedocs/Mesh/status.md` | Lists `/resolve` with no security note. Phase 4 "selector-aware routing done" (the bridge drops selectors). Says the parser migration is pending (it is done). "v2.2.0". | NRP review, findings 1 and 3 |
| 25 | `monad/typedocs/Namespace-Keys.md:48-50`, `Monad-&&-Cleaker(me).md` | "The server never holds the claim key" is presented as fact (it is the target; H3). The cleaker role is shown as it was before the model. | `claim/manager.ts:233-284` |
| 26 | `cleaker/typedocs/Namespace-Is-Context.md:79-104`, `Surface-Identity-Claims.md` | A "claim ledger (cleaker) … with this proof" is presented as existing. "Nothing implemented" conflicts with sections marked "CLOSED". Claims are said to be "hash-chained" (they sit in `daemon.claims`, outside the chain). | `records.ts:474-481,609-611` |
| 27 | `release-notes/release-notes-monad.md` | Says server-side key generation was removed. It still happens when only a public key arrives, and a client `privateKey` is still stored. | `manager.ts:233-283` [R] |
| 28 | `netget/docs/installing-netget.md`, `local-netget.md` | The admin plane is said to live at `local.netget` (retired 2026-10-07). Wrong first-run flow (`monads start local`). Backend port 3432 (it is 3000). | `setNginxConfigRoutes.ts:1781-1814`, `netget.cli.ts:1092-1131`, `proxy.js:32` |
| 29 | `netget/Typescript/docs/index.md:5`, `Architecture.md`, `NamedSpaces.md`, `AppsAndMonads.md` | "Routes to whichever monad **owns** the hostname". It is selected from self-reported metadata; no ownership is verified. The layer table shows the old model. `gui/app.tsx` does not exist. | `surface_proxy.lua:496-505` |
| 30 | `netget/.../AdminRoutesAuditDeployment2026-10.md`, `AppsOverNetget.md`, `monad-exposure-policy.md` | Say the "RCE chain closed". The **anonymous spawn** in `/apps/<name>/` was missed: it runs before the exposure check [R], with an unquoted cwd, and is reachable on the **main server's public domain** [R]. | `monad_proxy.lua:51-61,187-193,240`; `setNginxConfigRoutes.ts:1129,1585` |
| 31 | `netget/.../NamespaceNetgetModel.md:205` | "Applied on the VM (build D4-FoTtX)". The VM now serves `index-NWfMnDcb.js` behind a curtain. | Architecture §5 |
| 32 | `GUI/typedocs/Cleaker-Access-Protocol.md` (+ `-Implementation`) | "Cleaker is the identity and key manager; apps request `keys.fulltrailer.password`". This is the opposite of the model, and it is **first** in the public docs nav. Its PIN/token API is **still exported** [R]. | `GUI/Typescript/index.ts:171-180` |
| 33 | `GUI/Typescript/Identity-Access-Design.md`, `Agent-Protocol.md`, `App-Session-Contract.md`, `src/agent/README.md` | "The agent lives on cleaker.me and custodies" (decision 1 in §1). The prototype status is wrong in both directions: it is wired through `AppShell`, and the monad v2 routes exist only on the `dev/agent-local` branch. | `AppShell.tsx:30,288-289` |
| 34 | `GUI/docs/Namespace.md:70-80,102` | "What a real door must answer" makes the shared door the runtime. Status pinned to 4.4.4. | Architecture §6.1 |
| 35 | `packages/url/docs/en/URL-and-DOM.md:17,129,144,189` | Written by me on 2026-11-27, before the decision: "the page is read on the server". The reader is now local and the package is published (2.0.0). Same with `packages/url/index.md:34-35`, "not yet on npm". | `npm/src/reader.ts` |

---

## 3. Code findings that surfaced during the inventory (not doc issues)

These go into `Architecture.md` §4 on its next revision. **[R]** marks the ones I checked myself.

| # | Finding | Severity | Evidence |
|---|---|---|---|
| F1 | The bridge returns a non-JSON upstream body with `res.send(text)`, which Express serves as `text/html`. That is **XSS under the door's origin**. [R] | High | `bridgeHandler.ts:664` |
| F2 | `decodeURIComponent(target)` runs outside `try` in an `async` handler. **Process crash likely**, not yet confirmed on a disposable monad. [R, the code part] | High until confirmed | `bridgeHandler.ts:289` |
| F3 | C1 variants: `\\host`, tab or newline, `user@`, IPv6, decimal or hex IPs, `?`/`#` in the path, `monad[x]/\host`. From the external review, URL parsing only. | Critical (with C1) | — |
| F4 | The bridge **drops every `[...]` selector**: the namespace comes from `fqdn` and the selector sits in `contextRaw`. The selector branch is dead code. | Medium (spec vs code) | `runtime/bridge.ts:96`; `bridgeHandler.ts:316-375` |
| F5 | `closed` reveals **where secret scopes are**: it answers when a secret scope is at, above or below the path, and every other path gets 404. v0.3.0 allows this; v0.4 R5 forbids it. | Medium | `memoryStore.ts:334-351`, `pathResolver.ts:84-90,185-191` |
| F6 | The WebSocket `/nrp` has **no Origin check**. Any page can open it against a reachable monad, including `localhost`. | Medium | `nrpHandler.ts:340-348` |
| F7 | The synthesis candidate filter is missing the `pending` gate that single-route selection has. | Low (synthesis is off by default) | `meshSelectMulti.ts:109-115` |
| F8 | The `cleaker(monad)` continuity proof is published but nothing verifies it, and `monad_id` can be overridden. | Medium (identity) | `selfMapping.ts:162-166,257,575-606` |
| F9 | The **anonymous spawn** in netget `/apps/<name>/` runs before the exposure check, with an unquoted `cwd`, on the main server's public domain. [R] | High | `monad_proxy.lua:51-61,187-193,240` |
| F10 | GUI still **exports a parallel PIN/token identity path** (`requestAccess`, `PinVerificationModal`, `openCleakerSession`…). [R] | Medium | `GUI/Typescript/index.ts:171-180` |
| F11 | `/api/v1/sync` has no cap on `limit`. | Low | `syncHandler.ts:297` |

---

## 4. By area

Only rows that need action are listed here. Rows that are CURRENT or NO-CLAIMS are counted at the end of each area.
Doc lines and code evidence for each row are in §2 or in the review it came from.

### 4.1 Public site: `neurons-me.github.io` (served from `docs/`; read at `origin/main`)

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| `llm.md`, `llms.txt` | NORMATIVE (self-presented) | CONTRADICTS | UPDATE (rewrite from Architecture) | P1 |
| `index.html` (home) | EXPLAINER | OUTDATED | UPDATE | P1 |
| `Glossary.md` | MODEL/EXPLAINER | OUTDATED | UPDATE | P1 |
| `QuickStart.Monads.html` | IMPLEMENTATION | CONTRADICTS | UPDATE | P1 |
| `SEED-Monad-Minimal.html` | EXPLAINER | CONTRADICTS | UPDATE | P1 |
| `me.explain.why.did.you.say.that.html` | EXPLAINER | CONTRADICTS | UPDATE | P1 |
| `encrypted-audiences/index.html` | EXPLAINER + status | CONTRADICTS | UPDATE | P1 |
| `me.URI.schema.md` | NORMATIVE (superseded) | OUTDATED | MARK-STATUS + remove the secret-in-URI example | P1 |
| `Secretos-me.md` | IMPLEMENTATION explainer | OUTDATED (v3, `stealth` on the wire) | UPDATE | P2 |
| `Namespace.html` | MODEL | OUTDATED (`local.cleaker`; cleaker.me default shown as the model) | UPDATE | P2 |
| `architecture/identity-bound-secrets.md` | IMPLEMENTATION | Contradicts itself (:10 vs :115) | UPDATE | P2 |
| `Knowledge/claude-analysis-2026-07.md` | HISTORICAL | OUTDATED; lines 1-11 are a raw transcript | MARK-STATUS + strip | P2 |
| `README-—-Zero-Marketing.html` | EXPLAINER | CONTRADICTS (`audienceSeed` does not exist) | UPDATE | P2 |
| `infoGraphics/*` (40 files) | EXPLAINER drafts | Mixed; several contradict; published and indexable; 6 duplicates | ARCHIVE (out of `docs/` or noindex) | P2 |
| `KnowledgeGraph/index.md`, `digital-space-algebra/index.html`, `index.json` | EXPLAINER/nav | OUTDATED (minor) | UPDATE / regenerate | P3 |
| 7 Affinity variants, Wallet, the root copies | EXPLAINER | NO-CLAIMS; duplicates; titled "React Artifact" | Keep one, ARCHIVE the rest | P3 |

Current or no claims: `docs/index.html`, `me.explain.html`, `me.whatever.what.html`, `Get.me.started.html`,
`ContextualMomentum.html`, the algebra essays (EN/ES/JA), Equations (EN/ES/JA), Inverted-Dependency, the demo hubs,
`privacy.md`, `terms.md`, and the site infrastructure.

**Structure**

- **Newcomer path.** A newcomer goes Home → Docs hub → project sites. LLMs read `llms.txt` → `llm.md`, the most
  outdated file. **Neither path reaches the agreed model.**
- **Weakly linked pages.** The Glossary is reachable only from llms.txt, and QuickStart only from the Glossary.
  Knowledge, KnowledgeGraph, the URI schema and the infographics have no inbound links.
- **Duplicates.**
  - The me:// grammar is described in three places: `me.URI.schema.md`, `llm.md` and NRP v0.3.0.
  - The secrets model is described twice: `Secretos-me.md` (v3, ES) and `identity-bound-secrets.md` (v4, EN).

### 4.2 NRP: `docs/NRP/` (+ monad stubs)

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| `v.0.3.0.md` | NORMATIVE (+ binding §§7-11) | OUTDATED, partly CONTRADICTS | UPDATE → v0.3.1 | P1 |
| `Disclosure-Levels.md` | (presented as NORMATIVE) | CONTRADICTS | UPDATE (from v0.3.0 §4 + F5) | P1 |
| `Surface-Access-Points-and-Routing.md` | DEPLOYMENT | CONTRADICTS | UPDATE or move to netget | P1 |
| `Virtual-Hosts-As-Semantic-Containers.md` | MODEL/proposal | CONTRADICTS (isolation, keypair) | UPDATE | P1 |
| `llm.md` | EXPLAINER for agents | CONTRADICTS | UPDATE | P1 |
| `v.0.4.0-draft.md` | NORMATIVE draft | CURRENT as a draft; needs two clarifications (identityHash binding; "near" vs R5) | UPDATE | P2 |
| `v.0.1.2.md` | HISTORICAL | OBSOLETE, not labelled | MARK-STATUS (archived banner) | P2 |
| `Beatle.md`, `NamespaceChannel.md`, `NRPExpression-Parser.md` | IMPLEMENTATION (GUI) | OUTDATED (`stealth`; "the server verifies or re-parses") | UPDATE | P2 |
| `Surface-and-Overlay.md` | MODEL as if working | OUTDATED (the server ignores the overlay) | MARK-STATUS (design) | P3 |
| `index.md`, `Namespace-Protocol-Resolution.md` | nav | minor | UPDATE / MERGE | P3 |

Current: `v.0.2.1.md` (already labelled archived), `status.md`, and the monad `NRP-v0.3.0.md` stub.

**v0.3.0 conformance**, summarized from the full table in the NRP review:

| Status | Parts of the spec |
|---|---|
| Implemented | Synthesis (§6.1-6.5, opt-in); `stealth` never on the wire; collapse to `closed`; WS message set; learning as policy |
| Partial | R1 (X-Forwarded-Host steers the namespace); `monad_id`; grammar; disclosure labels (`opened` is never emitted) |
| Not implemented | R2 selectors through `/resolve` (F4); §6.6 "closed source value null"; verification of the `cleaker(monad)` proof (F8) |

### 4.3 all.this root, this.url, release notes

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| `CLAUDE.md` | AGENT | CONTRADICTS (~20 statements; line list in the root review) | UPDATE (rewrite the Architecture section, point to Architecture.md) | P1 |
| `AGENTS.md` | AGENT | CONTRADICTS | UPDATE | P1 |
| `release-notes/release-notes-monad.md` | HISTORICAL | CONTRADICTS (key custody) | UPDATE (correction note) | P1 |
| `packages/url/docs/en/URL-and-DOM.md`, `packages/url/index.md` | MODEL / EXPLAINER | CONTRADICTS / OUTDATED | UPDATE | P1/P2 |
| `ALL_THIS_OVERVIEW.md` | EXPLAINER (unpublished 2026-09 draft) | OUTDATED | ARCHIVE | P2 |
| `README.md` | EXPLAINER | OUTDATED (submodules, counts, cleaker role) | UPDATE | P2 |
| `typedocs/Architecture/Identity-Namespace-Recovery-Audit.md` | HISTORICAL | OUTDATED; the status of its §0 bug is unknown | MARK-STATUS | P2 |
| `neurons.me/docs/en/*` (NRP v0.1.2, NRP.md, Canonical Identity, grammar v0.2, Spec v1.1) and `es/Arquitectura.md` | HISTORICAL | OBSOLETE / CONTRADICTS | MARK-STATUS / ARCHIVE | P2/P3 |
| `docs/me-audience-audit.md`, `docs/audits/2026-09-26-*`, `docs/intersection-proof/` | HISTORICAL | OUTDATED (audiences now exist in 4.4.0) | MARK-STATUS | P3 |
| `this.DOM/README.md` | EXPLAINER | OUTDATED against its role | UPDATE | P3 |
| `release-notes/release-notes-gui.md` | HISTORICAL | OUTDATED (no 4.5.0) | UPDATE | P3 |
| `NRP-CONTINUITY-NOTES.md` | HISTORICAL | One stale pointer | UPDATE | P3 |

Current: `index.md`, `src/npm/README.md`, `scripts/e2e-hosts/README.md`, `packages/url/README.md`,
`npm/README.md`, `docs/en/Place.md`, and `release-notes-cleaker.md`.

### 4.4 `.me` kernel

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| `Typescript/README.md` (npm) | EXPLAINER+IMPL | CONTRADICTS | UPDATE | P1 |
| `README.md` (root) :410, `typedocs/index.md` | EXPLAINER | CONTRADICTS | UPDATE | P1 |
| `docs/Axioms.md`, `docs/Seed.md` | NORMATIVE | CONTRADICTS (integrity; identityHash; notary) | UPDATE | P1 |
| `typedocs/NRP-Kernel-Role.md`, `docs.md`, `Phases.md` | MODEL/EXPLAINER | CONTRADICTS | UPDATE (or retire NRP-Kernel-Role) | P1 |
| `typedocs/guides/Secrets.md`, `es/*` (Fractalismo…), `tests/*.md` (tamper wording), `Tests/fire.test.md` (seed exposure listed as a feature) | EXPLAINER / HISTORICAL | OUTDATED / CONTRADICTS | UPDATE / MARK-STATUS | P2 |
| `typedocs/old/*` (WHITEPAPER: cleaker as an SQLite "universal ledger") | HISTORICAL | OBSOLETE, still published | ARCHIVE | P2 |
| `typedocs/Identity-Bound-Secrets.md`, `docs/Audiences.md` | IMPL | Current for the kernel; dated across repos / changes at the next release | MARK-STATUS / UPDATE at release | P2 |
| `index.md` (4.2.1 pins), `me/docs/Architecture.md` (name clash) | — | minor | UPDATE / rename | P3 |

Current: `CHANGELOG.md`, `Runtime-Surface`, `Memory`, `QuickStart`, `Installation`, `Builds`, the 10 source maps pinned
to 4.2.1, `tests/Security/README.md` (**the most accurate security doc**; use it as the reference),
`docs/me-uri.md`, the 13 model and explainer pages, the 10 demos, and the benchmarks.

### 4.5 monad and cleaker

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| monad `Typescript/README.md`, `typedocs/index.md` | IMPL+DEPLOY | CONTRADICTS | UPDATE | P1 |
| monad `typedocs/Initiating-Monads.md` (+ copy in `docs/`) | IMPL+DEPLOY | CONTRADICTS | UPDATE one, redirect the copy | P1 |
| monad `typedocs/Mesh/status.md` | IMPL status | OUTDATED, with no security section | UPDATE | P1 |
| monad `typedocs/Namespace-Keys.md`, `Monad-&&-Cleaker(me).md` | NORMATIVE design / MODEL | Target presented as fact | MARK-STATUS / UPDATE | P1 |
| cleaker `typedocs/Namespace-Is-Context.md`, `Surface-Identity-Claims.md` | MODEL / design | A ledger presented as existing; contradicts itself | MARK-STATUS | P1 |
| monad `README.md` (root), `typedocs/Mesh/monad-control-orders.md`, `typedocs/architecture/nrp-chemistry.md`, `docs/Notes.md` (`me://kernel:*`, which returns 501) | various | OUTDATED | UPDATE / MARK-STATUS | P2 |
| cleaker `README.md`, `Typescript/README.md`, `typedocs/index.md`, `Algebra-of-Me.md` (Ax5 caveat), `Notes.md` | EXPLAINER/IMPL | OUTDATED (versions; custody not mentioned; unclaimed writes) | UPDATE | P2 |
| monad `es/Namespace_Claim.md`, `tests/Security/README.md`, `tests/inits/public_figures`; cleaker `tests/README.md` | HISTORICAL / IMPL | OUTDATED | ARCHIVE / UPDATE | P3 |

Current: monad `Mesh/scoring`, `learning-*`, `testing`, `KnowledgeGraph`, `Subtractive-Synthesis`, the NRP stubs and
`es/Algebra…`; cleaker `The-Model`, `Statuses`, `NRP-Namespaces`, `Cleaker.md` and `The-Flat-Universe`.

cleaker's `typedocs/*.md` files are generated from `docs/en/*.md`, so fix `docs/en` and regenerate.

### 4.6 netget

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| `docs/installing-netget.md`, `docs/local-netget.md` | DEPLOY / IMPL | CONTRADICTS / OBSOLETE | UPDATE (admin block = localhost / 127.0.0.1) | P1 |
| `Typescript/docs/index.md`, `Architecture.md`, `NamedSpaces.md`, `AppsAndMonads.md` | various | "Owns the hostname" / old layer table | UPDATE | P1 |
| `AdminRoutesAuditDeployment2026-10.md`, `AppsOverNetget.md`, `monad-exposure-policy.md` | HIST / NORMATIVE | Miss the anonymous spawn (F9) | MARK-STATUS + add the residual | P1 |
| `NamespaceNetgetModel.md` | MODEL | OUTDATED (VM build; terms) | UPDATE | P1 |
| `README.md`, `index.md`, `whatever-localhost.md`, `custom-domains.md` (`netget domain add` does not exist), `signed-gateway-capabilities.md`, `GatewayCapabilityModel.md`, `EncryptedAudienceCapabilityTests.md` (still steers readers to the real gateway), `DomainMap.md`, `Placement.md` (`netget://` does not exist), `NetGet.md`, `facebook-connect.md` (secret on the door), `frontend_local/README.md`, `NetGet-Deploy/README.md` (SQLite) | various | OUTDATED / CONTRADICTS | UPDATE / MARK-STATUS | P2 |
| `multi-domain-architecture.md` (`netget.json`, never implemented), `GatewayClaimsLedger.md`, `FrontEndNavigation.md`, `MULTI_INSTANCE_GUIDE.md`, `Structure.md`, `Packaging.md`, `Typescript/typedocs/**` (a stale committed build), `Rust/**/target` | HIST | OBSOLETE / stale | ARCHIVE / untrack | P3 |

Current: `AGENTS.md`, `DomainStoreSplitBrain.md` (historical), `PatchBay.md`, `DoorConnections.md` (whether these are
activated is unknown), `OneEntry.md` (one stale line) and `TestEnvironment.md`.

Also:
- The VitePress sidebar lists only 10 of about 22 pages.
- `GatewayAccessContract.md` and `GatewayExecutionRoute.md` live only on design branches.

### 4.7 GUI

| Doc | Layer | Verdict | Action | P |
|---|---|---|---|---|
| `typedocs/Cleaker-Access-Protocol.md` (+ `-Implementation`) | MODEL v0.1 | OBSOLETE / CONTRADICTS, and first in the nav | ARCHIVE + flag the exports (F10) | P1 |
| `Identity-Access-Design.md`, `Agent-Protocol.md`, `App-Session-Contract.md`, `src/agent/README.md` | MODEL / NORMATIVE / IMPL | Conflict with the 2026-11-30 model; wrong prototype status | MARK-STATUS (pending decision §1.1) + UPDATE | P1 |
| `docs/Namespace.md` | IMPL | Door shown as the runtime; status 4.4.4 | UPDATE (today vs target) | P1 |
| `Identity-Custody-Contract.md`, `Interface-Binding-Principle.md` (still "proposed", though agreed), `Identity-Proof-Migration.md`, `Identity-Migration-Plan.md`, `Agent-Bootstrap-Server-Path.md`, `Root-Endpoint-Publication-Review.md`, `Roles-and-Territories.md`, `Facebook-Connect.md` | MODEL / NORMATIVE | Sound in substance; status or model labels missing | MARK-STATUS / UPDATE | P2 |
| `SetChemistry.findings.md` (says "last hardcoded root removed"; it is not), `typedocs/Semantic-Taxonomy.md`, `typedocs/Monad-Discovery.md`, `Runtime-Contract.md` (`local.netget`), `demo/README.md` (`CleakerLanding`, which does not exist; ~14 demos missing), `CHANGELOG.md` (no 4.5.0), `RELEASE_NOTES_v5.0.0.md` (`<Cleaker me>` is not a prop), `AGENTS.md` | various | OUTDATED / CONTRADICTS | UPDATE / ARCHIVE | P2 |
| 4 Port-Namespace docs, `Namespace-App-Responsibilities.md` (merged into main), `tests/port-namespace/README.md`, `docs/Tests.md`, `docs/GUI-Registry.md` | HIST / IMPL | OUTDATED | ARCHIVE / regenerate | P3 |

Current: `Modules-Plan`, `typedocs/Declarative-Requirements` (promote it into the nav), `Typescript/README.md` (it
misses some entries), `RELEASE_NOTES_v3`, the 5 dated evidence files, and 11 docs with no checkable claims.

**Missing doc:** "Sessions and transport, today vs target". Nothing explains that the transport today is the door, that
monad0 is unbound, the `cleaker.me` hardcodes, the unsigned fallback, or the missing production reader.

Also: `packages/GUI/.claude/worktrees/agent-*` holds about 45 stale copies of these docs. They should be excluded from
any search or index; removing them is the owner's call.

---

## 5. Structural recommendations

1. **One canonical home per topic. The others link to it.**

   | Topic | Canonical home |
   |---|---|
   | Model and system | `all.this/docs/Architecture.md` (published on the site once settled) |
   | Protocol | NRP on the site |
   | Kernel security limits | `me/Typescript/tests/Security/README.md` |
   | Each repo | Its README, plus its own docs |

2. **A standard status banner** at the top of any doc that is not plain implementation:
   `Status: MODEL | NORMATIVE vX | IMPLEMENTATION (verified against <commit>, <date>) | HISTORICAL (<date>, superseded by <x>)`.
3. **Archive, do not delete.** Move archived docs to a `history/` folder with a banner, outside the published nav, and
   mark them noindex on the site.
4. **The entry path states the model first.**
   - Home → "How it works" (Architecture, public version) → projects.
   - `llms.txt` → that same page.
5. **Generated or duplicated trees stay out of git.**
   - netget `Typescript/typedocs/` and `Rust/**/target`.
   - cleaker `typedocs` is generated from `docs/en`; fix it at the source.

## 6. Suggested order of work

1. **Decisions in §1.** At least decision 1 (the agent origin) affects about 10 docs.
2. **Revise `Architecture.md`** with §0.3 and §3, so the reference is right before anything points to it.
3. **Agent-facing docs:** `CLAUDE.md`, `AGENTS.md`, the site's `llm.md` / `llms.txt`, and NRP `llm.md`.
4. **Public P1 docs on the site and the NRP spec:** QuickStart, SEED, explain-signature, encrypted-audiences, home,
   Glossary, URI schema, Disclosure-Levels, v0.3.1, Surface-Access, Virtual-Hosts.
5. **P1 docs in the repos:** `.me` (Axioms, Seed, READMEs), monad, cleaker, netget, GUI, url, release notes.
6. **P2 and P3 docs, archives, and the nav and structure work in §5.**
