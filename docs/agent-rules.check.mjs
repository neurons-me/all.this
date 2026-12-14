// agent-rules.check.mjs — runnable check of docs/AgentRules.md against this.me's real audience algebra.
//
//   cd all.this && node --import ./dev-env/me-loader.mjs docs/agent-rules.check.mjs
//
// (me-loader maps `this.me` to the this.me 5.1.0 build; any install of this.me >= 5.1.0 works the same.)
// It does not touch any monad, gateway or file: keys are generated in memory.
//
// What it checks:
//   1. implies(A, B) as defined in AgentRules.md R1 agrees with the real crypto: for every set of keys K over the
//      members, "K opens a sealed A" ⇒ "K opens a sealed B" exactly when implies(A, B) says so (sealAudience +
//      openAudience, not a model of them).
//   2. R1's shortcut: A ⇒ AND(B1..Bn) iff A ⇒ Bi for every i (no need to build the AND).
//   3. The examples written in AgentRules.md (Codex's `you OR (claude AND grok)`), the session label (R2),
//      the policy meet (R3) and which sources a widening needs (R4).
import { canonicalize, sealAudience, openAudience } from "this.me";

const { subtle } = globalThis.crypto;
let failures = 0;
const check = (ok, what) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"}  ${what}`); };

// ---------------------------------------------------------------- R1 -------------------------------------------------
/** A label's audience: "public" (opens for anyone) or a canonical audience (antichain of minimal coalitions). */
const coalitions = (a) => (a === "public" ? [[]] : canonicalize(a).coalitions);
/** A ⇒ B: every set of keys that opens A also opens B. Monotone, so checking A's minimal coalitions is enough. */
export function implies(a, b) {
  const bs = coalitions(b);
  return coalitions(a).every((c) => bs.some((d) => d.every((id) => c.includes(id))));
}

// ---------------------------------------------------------------- R2 / R3 / R4 ---------------------------------------
const ALL = "*";
/** R3: a policy is the set of destinations content may reach; combining takes the intersection. */
const meet = (p, q) => (p === ALL ? q : q === ALL ? p : p.filter((x) => q.includes(x)));
/** R2: a session label accumulates every input as a list (an AND we never need to build). */
function newSession(model) { return { model, audiences: [], policy: ALL }; }
function admit(session, item) {
  const policy = meet(session.policy, item.policy ?? ALL);
  if (policy !== ALL && !policy.includes(session.model)) return { ok: false, reason: `policy does not allow ${session.model}` };
  session.policy = policy;
  if (item.audience !== "public") session.audiences.push(item);
  return { ok: true };
}
/** R2 + R4: may an output sealed for `audience` go to `destination`? If not, which sources would have to declassify. */
function mayEmit(session, audience, destination) {
  const needs = session.audiences.filter((src) => !implies(audience, src.audience)).map((src) => src.owner);
  const where = session.policy === ALL || session.policy.includes(destination);
  return { ok: needs.length === 0 && where, declassifyBy: [...new Set(needs)], destinationAllowed: where };
}

// ---------------------------------------------------------------- identities -----------------------------------------
async function identity(name) {
  const pair = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const { kty, crv, x, y } = await subtle.exportKey("jwk", pair.publicKey);
  return { name, pub: { identityHash: name, publicKey: { kty, crv, x, y } }, key: { identityHash: name, privateKey: pair.privateKey } };
}
const [you, claude, grok, ana] = await Promise.all(["you", "claude", "grok", "ana"].map(identity));
const people = [you, claude, grok, ana];
const P = Object.fromEntries(people.map((p) => [p.name, p.pub]));
const and = (...xs) => ({ and: xs });

// ---------------------------------------------------------------- 1. implies vs real crypto ---------------------------
const formulas = {
  "you": [P.you],
  "you|claude": [P.you, P.claude],
  "you|grok": [P.you, P.grok],
  "you|(claude&grok)": [P.you, and(P.claude, P.grok)],
  "claude&grok": and(P.claude, P.grok),
  "you&ana": and(P.you, P.ana),
  "you|claude|grok|ana": [P.you, P.claude, P.grok, P.ana],
  "(you&ana)|(claude&grok)": [and(P.you, P.ana), and(P.claude, P.grok)],
};
const subsets = [];
for (let mask = 0; mask < 1 << people.length; mask++) subsets.push(people.filter((_, i) => mask & (1 << i)));
const sealed = {};
for (const [name, f] of Object.entries(formulas)) sealed[name] = await sealAudience({ secret: name }, f);
async function opens(name, holders) {
  try { await openAudience(sealed[name], holders.map((h) => h.key)); return true; } catch { return false; }
}
const opensTable = {};
for (const name of Object.keys(formulas)) opensTable[name] = await Promise.all(subsets.map((s) => opens(name, s)));

let agree = 0, pairs = 0;
for (const a of Object.keys(formulas)) for (const b of Object.keys(formulas)) {
  pairs++;
  const byCrypto = subsets.every((_, i) => !opensTable[a][i] || opensTable[b][i]);
  if (byCrypto === implies(formulas[a], formulas[b])) agree++;
  else console.log(`     disagree: ${a} ⇒ ${b} crypto=${byCrypto} implies=${!byCrypto}`);
}
check(agree === pairs, `R1 implies() matches real seal/open on all ${pairs} pairs × ${subsets.length} key sets`);

// ---------------------------------------------------------------- 2. the AND shortcut ----------------------------------
let shortcut = true;
for (const a of Object.keys(formulas)) for (const b1 of Object.keys(formulas)) for (const b2 of Object.keys(formulas)) {
  const direct = implies(formulas[a], and(formulas[b1], formulas[b2]));
  if (direct !== (implies(formulas[a], formulas[b1]) && implies(formulas[a], formulas[b2]))) shortcut = false;
}
check(shortcut, "R1 A ⇒ AND(B1,B2) iff A ⇒ B1 and A ⇒ B2 (all triples)");

// ---------------------------------------------------------------- 3. the written examples ----------------------------
const in1 = formulas["you|claude"], in2 = formulas["you|grok"];
check(implies(formulas["you|(claude&grok)"], in1) && implies(formulas["you|(claude&grok)"], in2),
  "R1 example: you|(claude&grok) may carry a result of (you|claude) and (you|grok)");
check(!implies(formulas["you|claude"], in2), "R1 example: you|claude may not (claude alone cannot open you|grok)");
check(implies(formulas["you"], in1) && implies(formulas["you"], in2), "R1 example: you alone is always allowed (narrower)");
check(implies(formulas["you"], "public") && !implies("public", formulas["you"]), "R1 public: anything ⇒ public; public ⇒ only public");

{ // R2/R3: a session that read two private branches, then tries to publish
  const s = newSession("anthropic");
  check(admit(s, { audience: in1, owner: "you", policy: ["anthropic", "local"] }).ok, "R3 input admitted: its policy allows the session's provider");
  check(!admit(s, { audience: formulas["you&ana"], owner: "ana", policy: ["local"] }).ok, "R3 input refused at intake: local-only content never enters an anthropic session");
  check(admit(s, { audience: in2, owner: "you" }).ok && admit(s, { audience: "public" }).ok, "R2 more inputs admitted (one private, one public)");
  const toSelf = mayEmit(s, formulas["you"], "anthropic");
  check(toSelf.ok, "R2 output sealed for you: allowed");
  const toAll = mayEmit(s, "public", "anthropic");
  check(!toAll.ok && toAll.declassifyBy.join() === "you", "R4 publishing needs a declassification from every source owner (here: you)");
  check(!mayEmit(s, formulas["you"], "openai").ok, "R3 output to a provider outside the session policy: refused");
}
{ // R4: several owners
  const s = newSession("local");
  admit(s, { audience: formulas["you"], owner: "you" });
  admit(s, { audience: [P.ana], owner: "ana" });
  const r = mayEmit(s, formulas["you|claude|grok|ana"], "local");
  check(!r.ok && r.declassifyBy.sort().join() === "ana,you", "R4 a result mixing you's and ana's secrets needs both, not the root's owner");
}

console.log(failures ? `\n${failures} FAILED` : "\nall rules check out");
process.exit(failures ? 1 : 0);
