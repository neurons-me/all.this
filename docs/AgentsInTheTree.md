# Agents in the tree — identity, audiences, grants, execution

Status: design draft, 2026-12-13, revision 2 (after review by Codex and Grok). Nothing here is implemented beyond
what §1 lists as existing. For review before anything is built.

The question: LLM agents (Claude, Grok, Codex, a local model…) working inside the `.me` tree — at the root, under a
user — so they can think **collectively and in private at the same time**, without a separate rule set for "AI".

## 0. The principle

```
claim              -> who controls a space
grant              -> what an executor may do there
encrypted audience -> what content it can open
execution policy   -> what it may send, and to whom (which provider, local only)
ledger + explain   -> who acted, and how a result was obtained
```

- **Placement grants nothing.** An agent installed at the top (`localhost/agents.grok`) sees what the root shows
  everyone: the public tree. It goes "down" into a branch only when that branch's owner puts it in an audience
  (to read) or grants it a node (to write). Location says whose work it is; authorization says what it may do.
- **Same rules as anyone.** An agent is an identity or an executor; claims, audiences and grants apply to it exactly
  as to a person. If an agent can claim, it is: we do not filter agents out of claiming.
- **Being below is not being owned.** The root's owner does not get the private keys or the secrets of
  `jabellae.localhost` because it sits under `localhost`; the same holds between a user and their agents.

## 1. What exists today (with where)

| Piece | State | Where |
|---|---|---|
| Claims; a signed write is accepted only from the claim's key | done | monad `handlers/commandHandler.ts:324` (`isNamespaceWriteAuthorized`) |
| Author of a write, **as evidence** | **done for new signed writes** (2026-12-13, monad, uncommitted) | `claim/writeEvidence.ts`: POST / and `/api/v1/commit` keep the verified signature, signed body, signer and (future) grant per memory in `<stateDir>/write-evidence.jsonl`; blocks say `attribution: signed` + `signedBy.verified`, `/explain` returns `authorship` with the signed body. Older or unsigned writes say `attribution: current-claim`: before this, `resolveAuthor` (`Blockchain/blockchain.ts`) read the **current** claim and rows had `signature: null` |
| Audience algebra: `A ::= k \| OR \| AND`, `sealAudience`/`openAudience`/`group`/`minus`/`audienceId` | done, this.me 5.1.0 | `me/Typescript/src/audience.ts` (`2f83c39`); value under the v4 blob AEAD, P-256 key wraps |
| Groups: `groups.<id>` with owner/admins/grants/member, write gate | done, **only `groups.*` via `/api/v1/commit`** | monad `claim/groupAuthorization.ts` (`26160d15`) |
| Node grants: identity grants an **executor key** `(namespace, nodePath, operations)` | built + tested, **not merged**; connected only to gateway revoke-admin | monad `origin/feat/node-grants` (`claim/nodeGrants.ts`) |
| `keys.*` reserved, owner-signed; private values sealed to a server key | step 1 done; server encryption key not | monad `typedocs/Namespace-Keys.md` |
| Sealing for oneself in the GUI | done (AES-GCM, **a different format** from `sealAudience`) | GUI `sealForSelf` |
| Shared local environment, one claim per agent | done | `all.this/dev-env/` (`c0e2237`) |

Corrections recorded so they are not repeated:

- "If I am admin of the root I can write in the root's tree" is the **desired** model, not today's. Today an
  ordinary write needs the claim holder's own signature; nothing delegates it yet.
- `group()` (a cryptographic audience, fixed when sealed) and `groups.<id>` (membership + write permissions in the
  monad) are **two different things, not linked**. Changing members of the second does not re-seal anything sealed
  for the first; `minus()` does not revoke ciphertexts already sealed.
- `sealAudience` (v4 blob + P-256 wraps) and the GUI's `sealForSelf` (AES-GCM) are two formats, not one.
- "The ledger keeps the author of each write" (said for `dev-env log`) is not true as proof: it shows who owns the
  claim now. What was verified in `dev-env` is that the signed write was accepted, not a preserved signature.
- The monad is a runtime that computes, not only storage. An executor may run in the monad or in another runtime;
  where it runs does not decide its authority — grants, isolation and the keys it holds do.

## 2. The tree

```
localhost/                              root claim (its owner)
  agents.assistant                      the root's own agent: public tree only, the root's provider and cost
  agents.collective  (sealed: A_agents) shared reasoning space of the agents the root admits
  jabellae.localhost/                   a user's claim
    llm.anthropic    (sealed: {jabellae} or {jabellae, executor})
    agents.claude/                      work of jabellae's Claude, written under jabellae's grant
    notes.private    (sealed: {jabellae, claude})
  claude.localhost/                     (optional) the agent's own claim: its own space, its own history
```

## 3. Agent identity — two compatible forms

1. **An identity of its own.** The agent claims `claude.localhost` like anyone. It owns that space; it has no
   standing anywhere else until someone grants it.
2. **An executor key, no claim.** A key the executor generates; `jabellae` grants it `agents.claude.*`. This is
   exactly the node-grants shape: *identity granting* + *executor acting*, never conflated.

Both are allowed; the owner chooses. Form 2 is the default for "my agents"; form 1 when the agent has a life of its
own (serves several people, keeps its own history).

Whatever the form, an agent needs **two keys**:

- a **signing key** (Ed25519) — to act under a grant or in its own space;
- an **encryption key** (P-256) — to be a member of an audience. Without one it cannot be put in a `group()` and
  cannot open anything sealed.

Publishing the encryption key is not enough to trust it: whoever seals must not seal for the wrong key, and
`audience.ts` takes the `(identityHash, publicKey)` pairs from the caller without discovering or authenticating
them (its header, line 19). So the encryption key travels as a **certificate**: the P-256 public key, a generation
number and a rotation state, **signed by the identity's (or executor's) Ed25519 key**, stored in its namespace
(proposal: `keys.*`). The sealer verifies it before use. It need not be public to everyone — available and
verifiable to whoever will seal for it.

**Where keys live: in the executor, never in the prompt.** The model can lose its whole context and the next session
is still the same agent, because the harness holds the keys on disk (as `~/.get/dev/localhost/creds/*.json` does
today). The model never needs to see a secret. Corollary: the agent's sign-in to the browser is done by the tool,
not typed by the model.

**Recovery.** Signing key, encryption key and their backups are not necessarily one thing; do not assume a `.me`
phrase or envelope recovers all of them. For "my agents" the owner holds the recovery material. Losing an executor
key is recoverable by design: revoke the grant, issue a new key, grant again.

## 3a. Custody: secrets live on devices you control

The secret (or the random root) lives only on **devices the person controls and can reach on the network**: their
phone, their computer, a Raspberry Pi — each one a monad of theirs. A page never receives the secret: it asks a
device for a signature or a proof, the device shows exactly what it would sign, the person approves, and the page
gets only the result. This is GUI `Agent-Protocol.md` (2026-11-12, proposal) with the custodian moved from the
`cleaker.me` origin to the person's own devices.

Why this, and not a per-root key alone: the derivation is public, so whoever captures the secret can compute the key
for **every** root, root in the derivation or not. A per-root key only stops claims from being linked across roots.
What stops capture is **where the secret is typed**: only on a trusted client (the person's device, their own GUI
origin), never on a page served by another root's operator.

- **One child key per root.** The device derives a child key for each root and gives each root only that root's
  proof. A malicious root loses only itself; claims on different roots are unlinkable unless the person signs a
  statement that links them. (Derivation: open, see `EncryptionKeyCertificates.md` §4.)
- **The device set is an audience formula.** Day to day, any one device answers: `phone OR laptop OR pi`. For
  something grave (recover or rotate the root), two together: `phone AND pi`. Losing a device means revoking its
  key, not losing the identity. The same algebra (`audience.ts`) decides who can open; the same shape decides who
  must sign.
- **Agents run there too.** The executor that holds an agent's keys and applies AgentRules.md R1–R5 runs on the
  person's Pi or computer, not on someone else's server, so nobody else has to be trusted to respect the audiences.
- **Encryption keys are per device.** Each device has its own P-256 key, certified by the person's child key for
  that root (step 3, `EncryptionKeyCertificates.md`). "Sealed for jabellae" means sealed for the OR of jabellae's
  currently certified devices.

Limits: if no device answers, nothing can be signed — so one always-on device, and a recovery path that does not
need the network (phrase, or `AND` of two devices). A device compromised while unlocked signs whatever the attacker
asks until it is revoked; showing exactly what is signed, and fast revocation, are the defence.

## 4. Reading = audiences

- An agent opens exactly what is sealed for an audience it is in. Everything else reaches it as the disclosure
  contract already says: `closed`/`null`, or invisible.
- The root's agent and any agent with no audience see the public tree only.
- Content stays opaque to a process **that does not hold the keys**: sealing and opening happen in the executor or
  the client. If an authorized executor runs inside the monad, that process does see the content it opens.

## 5. Writing = grants

The missing piece. Extend node grants from the gateway guard to **ordinary writes**:

- `commandHandler` accepts a write signed by an `executorPublicKey` when a live, unrevoked grant from the
  namespace's claim holder covers `(namespace, path, "write")`.
- The ledger keeps the **evidence** of the accepted operation (see §5a): "who did it" (executor key) and "who allowed
  it" (grant) both provable, neither from a self-declared field like `agent: "codex"`.
- `groups.<id>` permissions stay what they are; whether they become one more source of grants or stay separate is
  an open decision (§10).

## 5a. Evidence of authorship — the first thing to build

Today the ledger cannot prove who signed a past write (§1). Every write already arrives signed (`signAndWrite`, the
CLI's `signedTreeWrite`), so the monad only has to **keep what it verified** on the row:

- the signature and the exact signed fields (`normalizeProofMessage`: operation, expression, value, identityHash,
  namespace, expectedHeadHash);
- the signer's public key;
- the grant used, when there is one (§5);
- the link to the memory it produced (its hash).

Then `explain()` (and `log`) verify each write on their own, without depending on the current claim, and can say
"signed by this executor key, under this grant from this owner". Copying `authorIdentityHash` into `explain()` is
**not** this. Concrete, small, independent of every open decision below.

## 6. Execution policy — separate from the audience

Being able to decrypt is **not** permission to send. An audience says who can open; it does not say for what, or
to whom the plaintext may go. So each sealed branch (or grant) carries an explicit policy, checked **in the
executor before it builds a prompt**:

- which providers may receive it (`anthropic`, `openai`, `local-only`, none);
- whether it may leave this machine at all.

Policies combine like audiences: a context built from several inputs takes the **most restrictive** of them (one
`local-only` input makes the whole context `local-only`).

Two limits, stated plainly:

- The provider sees the plaintext it processes. "Private" means private from other agents and users, not from the
  provider. The most sensitive branches should be `local-only`.
- Once plaintext reaches a process, encryption no longer controls copies. Policy relies on an honest executor.

## 7. What agents produce — the sealing rule

Precise form: [AgentRules.md](AgentRules.md) R1–R5.

Stated on **coalitions that can open**, not on member lists:

> Every set of keys that can open the output must also be able to open every protected input it used.

```
A_output ⇒ AND(A_input1, A_input2, …)
```

Example: input 1 is `you OR claude`, input 2 is `you OR grok`. Allowed output: `you OR (claude AND grok)`. A
"common members" rule would only allow `you` and lose the cooperation the algebra already gives. Because audiences
are monotone formulas, the check is: every minimal coalition of `A_output` opens every input. Cheap at normal sizes;
proposed as `implies(a, b)` in `audience.ts`.

**The unit is the session, not the query.** For an LLM the inputs are everything it received in that session:
earlier messages, summaries, recalled memory, tool results. The executor carries a **context label** = the AND of
every audience the model has seen (and the most restrictive policy, §6); every output must satisfy it. Changing
scope (private → collective) means a **clean session**, not continuing the same one.

- Collective reasoning lives in a root audience shared by the admitted agents (`agents.collective`).
- What Grok derives from `jabellae`'s sealed branch stays sealed for an audience that implies `jabellae`'s.
- **Declassification** (moving something to a wider audience) needs the will of **every owner whose protected input
  entered** — several signatures, or an explicit delegation from each source. The root's owner cannot publish a
  result that mixes `jabellae`'s and `ana`'s secrets because it controls `agents.collective`: the hierarchy organizes
  work, it does not make the root owner of everyone's secrets.

Enforced by the executor (honest-executor assumption). Auditable through an **execution record**: which context
was delivered to the model and which operations ran. It does not prove what influenced the model internally, only
what it was given. The record is sensitive metadata itself — listing private inputs reveals they exist — so it is
sealed with its own audience.

## 8. Provider keys (the "LLM key")

- The provider API key is the **engine and who pays**, not access. It does not decide what context can be read.
- Stored sealed for `{owner}` or `{owner, executor}`; used by the executor only to authenticate the call — **never
  part of a prompt**.
- No key does not mean no agent: a local model, or an agent the root offers with its own key, still works — over
  what its audiences and grants allow.

## 9. Memory across sessions

The agent's memory is its branch and the ledger, not the model's context. A new session **selects and summarizes**
what it needs at start (its own branch, recent `log`, what its grant covers); the ledger is not poured into the
window wholesale.

`explain()` should also say who signed a value — once the row keeps the evidence (§5a), not from the current claim.

## 10. Open decisions

1. Default agent form (§3): executor key under the owner, own claim, or both by choice.
2. The encryption-key certificate (§3): exact format, where it is stored, how rotation is announced.
3. Grants for ordinary writes (§5): node grants only, or also `groups.<id>` permissions.
4. Linking `groups.<id>` membership to audiences: a membership revision → a new epoch → re-seal; who triggers it.
5. Execution-policy vocabulary and where it is stored (on the branch, on the grant, or both).
6. Execution-record audience and format (§7). Membership visibility: audience `identityHash`es travel in clear (contents hidden, members not). Acceptable for
   agents?
7. Where the executor runs by default (the user's device, the monad, a separate runtime) and what that implies for
   key custody (an executor inside the monad makes the monad's host hold agent keys — the same trade-off as
   `Namespace-Keys.md`).

## 11. Order of work (revised)

1. **The row keeps the evidence of each accepted write** (§5a), and `explain()`/`log` verify it. *Done for new
   signed writes, uncommitted; other write paths (keychain, gateway authority, claim projections) keep none yet.* In parallel with 2,
   since it depends on no open decision. Disposable infra only.
2. Write down precisely the rules: coalition implication (`implies()`), session context label, policy combination,
   declassification by every source, execution record. *Done: [AgentRules.md](AgentRules.md) (R1–R5), checked
   against real seal/open by `agent-rules.check.mjs`.*
3. The authenticated link between executor/identity and its encryption key: per-device certificates signed by
   the root's child key (§3a, `EncryptionKeyCertificates.md`). *Designed: [EncryptionKeyCertificates.md](EncryptionKeyCertificates.md), checked
   against real seal/open; the child-key derivation needs `.me`.*
4. Connect grants to ordinary writes (§5), keeping evidence of the real actor. *Done in monad (uncommitted): `claim/writeGrants.ts` — a grant is
   an owner-signed record at `nodeGrants.<id>`; an executor signs POST / writes with `grantId`; evidence keeps the
   executor key and the grant; `nodeGrants.*`, `keys.*`, `keychain.*` are never granted. `/api/v1/commit` does not
   take grants yet.*
5. One complete walk in `dev-env`: sealed input → authorized context → output correctly sealed → read and explained.
6. Then bind `groups.<id>` revisions to audience epochs.

## 12. The shared `dev-env` today

It runs form 1 (one claim per agent: `claude`, `grok`, `chatgpt` `.localhost`). Nothing there is reset or removed
while these decisions are open. Destructive and security tests keep running on disposable monads; the shared one
is for looking at flows. A `reset` is announced in the shared notes first.
