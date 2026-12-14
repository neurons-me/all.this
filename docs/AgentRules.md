# Agent rules — sealing, session label, policy, declassification, execution record

Status: rules, 2026-12-13. Step 2 of [AgentsInTheTree.md](AgentsInTheTree.md) §11. Nothing here is enforced by a
monad or an executor yet; these are the rules the executor (step 5) implements. Checked against this.me's real
`sealAudience`/`openAudience` by [`agent-rules.check.mjs`](agent-rules.check.mjs):

```bash
cd all.this && node --import ./dev-env/me-loader.mjs docs/agent-rules.check.mjs
```

Terms. An **item** is anything that can enter a model's context: a message, a tool result, a recalled memory, a
summary, a file. Its **label** is `(audience, policy, owner)`: who can open it, where it may go, and who may
declassify it. Public items have audience `public` and policy `*`.

## R1 — Audience implication

An audience, in canonical form (`canonicalize` in `me/Typescript/src/audience.ts`), is an antichain of minimal
coalitions; a set of keys `K` opens `A` iff some coalition of `A` is a subset of `K`. `public` is the audience
`{∅}` (opens for anyone). An audience with no coalitions opens for no one; `sealAudience` refuses it.

```
A ⇒ B   iff   for every coalition C of A there is a coalition D of B with D ⊆ C
```

Read: every set of keys that can open `A` can also open `B`. Because audiences are monotone, checking `A`'s minimal
coalitions is enough. Cost: |A| × |B| subset checks.

Consequences, all checked:

- `A ⇒ AND(B1, …, Bn)` iff `A ⇒ Bi` for every `i`. The AND is never built (it can blow up); each input is checked
  on its own.
- Anything `⇒ public`; `public ⇒ B` only for `B = public`.
- Narrower is always allowed: `{you} ⇒ (you OR claude)`.
- Cooperation is kept: from inputs `you OR claude` and `you OR grok`, the output may be sealed for
  `you OR (claude AND grok)`; `you OR claude` alone is not allowed (claude cannot open the second input).

Proposed API: `implies(a, b)` in `audience.ts`, the five lines in the check script. Not added to `.me` yet.

## R2 — The session label

The unit is the **session**: everything one model instance has received since it started, not the last query.

```
start:       label = { audiences: [], policy: * }
admit item:  policy   := policy ⊓ item.policy             (R3; refused if the session's model is no longer allowed)
             audiences := audiences + [item]                (public items add nothing)
emit:        allowed iff  A_out ⇒ item.audience  for every item in audiences   (R1)
                     and  destination ∈ policy                                  (R3)
```

- **Every output counts**: a write to the tree, a message to a person, a tool call that carries content out
  (a web search query, an HTTP request, a file written outside the tree). A tool call is an output first.
- **Showing a result to a person** is emitting for `{that person}`: allowed iff that person's keys alone open every
  input. A result built from `claude AND grok` content cannot be shown to `claude` alone.
- **The label only narrows.** To work in a wider scope (private → collective), the executor starts a **clean
  session**: a new model context with none of the previous items. A summary carried over is an item: it re-enters
  with the label it was sealed under.
- The label is kept by the **executor**, not the model. The model is never asked what it has seen.

## R3 — Execution policy

A policy is the set of destinations an item may reach: provider names (`anthropic`, `openai`, …), `local` (a model
on this machine), or `*`. Combining takes the **intersection** (`⊓`); `local-only` is `{local}`.

- **Checked at intake, not only at output.** Putting an item in the context *is* sending it to the session's model
  provider. An item whose policy excludes the session's provider is refused before it enters.
- Sealed content with no declared policy is `{local}` (fail closed). Public content is `*`.
- Being in an audience is not this permission (AgentsInTheTree.md §6): the audience says who can open, the policy
  says where the plaintext may go.

## R4 — Declassification

Emitting for an audience that does not satisfy R2 is a **widening**. It is allowed only with a **declassification**
for every offending source:

```
needs(A_out) = { owner(item) : item in session.audiences, not (A_out ⇒ item.audience) }
```

- Each owner in `needs` signs (their namespace's claim key, or a key holding an explicit `declassify` grant on that
  node) a statement binding: the output's content hash, the target `audienceId`, the source reference (namespace,
  path, memory hash) and the source's audience epoch.
- `owner(item)` is the claim holder of the namespace the item lives in (for a group's content: the group's owner).
  Never the root's owner because the item sits under the root, never the executor, never the model.
- All or nothing: with some signatures missing, the output stays sealed for an audience that satisfies R2.
- A declassification widens **one output**, not the source: the source keeps its audience.

## R5 — The execution record

For every session the executor writes a record, signed with its own key (kept as write evidence, monad
`claim/writeEvidence.ts`):

- **public part**: session id, executor key, model and provider, start/end, and the references of public outputs;
- **sealed part**: the references of every item admitted (namespace, path, memory hash, audience id — never the
  content), the label after each admission, every output (reference + audience + destination), and the
  declassifications used.

The sealed part is itself an output of the session: it is sealed under R2 (its audience must imply every admitted
item's audience), because listing a private input reveals that it exists.

What the record proves, and what it does not: it proves what the executor **gave** the model and what it
**emitted**. It does not prove what influenced the model internally. With the evidence of step 1, `explain()` can
show who wrote a value and, through the record, from which (referenced) inputs.

## Limits, stated

- Everything above assumes an **honest executor**. Once plaintext is in a process, encryption no longer controls
  copies; these rules decide what a correct executor does, and the record makes a wrong one detectable afterwards.
- The provider sees the plaintext it processes. "Private" means private from other agents and people, not from the
  provider; R3's `local` is the answer for what must not reach one.
- `minus()` and a new epoch stop **future** opens. They do not take back what an agent already opened.
