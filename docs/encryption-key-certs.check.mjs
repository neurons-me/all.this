// encryption-key-certs.check.mjs — runnable check of docs/EncryptionKeyCertificates.md.
//
//   cd all.this && node --import ./dev-env/me-loader.mjs docs/encryption-key-certs.check.mjs
//
// Keys are generated in memory; no monad, gateway or file is touched. Sealing and opening are this.me's real
// sealAudience / openAudience (>= 5.1.0); signatures are WebCrypto Ed25519.
import { sealAudience, openAudience } from "this.me";

const { subtle } = globalThis.crypto;
const enc = new TextEncoder();
let failures = 0;
const check = (ok, what) => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"}  ${what}`); };

// ---------------------------------------------------------------- helpers -------------------------------------------
const stable = (v) => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(stable).join(",")}]`
  : `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const sha256 = async (s) => b64u(await subtle.digest("SHA-256", enc.encode(s)));

/** §4 (proposal): a root's child signing key, from the identity's random root and the root's name. */
async function childKey(identityRoot, rootNamespace) {
  const ikm = await subtle.importKey("raw", identityRoot, "HKDF", false, ["deriveBits"]);
  const seed = new Uint8Array(await subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode("this.me/root-child/v1"), info: enc.encode(rootNamespace) }, ikm, 256));
  // Ed25519 from a 32-byte seed: PKCS#8 = fixed prefix + seed.
  const pkcs8 = Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), Buffer.from(seed)]);
  const privateKey = await subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
  const jwk = await subtle.exportKey("jwk", privateKey);
  return { privateKey, publicKey: jwk.x }; // jwk.x = raw public key, base64url
}
async function signWith(key, body) { return b64u(await subtle.sign("Ed25519", key.privateKey, enc.encode(stable(body)))); }
async function verifyWith(publicKey, body, signature) {
  try {
    const k = await subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x: publicKey }, { name: "Ed25519" }, false, ["verify"]);
    return await subtle.verify("Ed25519", k, Buffer.from(signature, "base64url"), enc.encode(stable(body)));
  } catch { return false; }
}
async function device(label) {
  const pair = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const { kty, crv, x, y } = await subtle.exportKey("jwk", pair.publicKey);
  return { label, publicKey: { kty, crv, x, y }, privateKey: pair.privateKey };
}

// ---------------------------------------------------------------- the format (§2) -----------------------------------
async function issueCert(signer, subject, dev, generation, issuedAt = Date.now()) {
  const body = { type: "me-enc-cert/1", subject, device: dev.label, generation, encryptionKey: dev.publicKey, signerKey: signer.publicKey, issuedAt };
  return { body, signature: await signWith(signer, body) };
}
async function issueRevocation(signer, subject, certId, revokedAt = Date.now()) {
  const body = { type: "me-enc-revoke/1", subject, certId, signerKey: signer.publicKey, revokedAt };
  return { body, signature: await signWith(signer, body) };
}
const certIdOf = (cert) => sha256(stable(cert.body));

/** §3: what a sealer does with what it read under the subject's keys.encryption / keys.revoked, given the anchor. */
async function resolveAudience(subject, anchor, certs, revocations) {
  const revoked = new Set();
  for (const r of revocations) {
    if (r.body.type === "me-enc-revoke/1" && r.body.subject === subject && r.body.signerKey === anchor && await verifyWith(anchor, r.body, r.signature)) {
      revoked.add(r.body.certId);
    }
  }
  const valid = [];
  for (const c of certs) {
    const b = c.body;
    if (b.type !== "me-enc-cert/1" || b.subject !== subject || b.signerKey !== anchor) continue;
    if (!(await verifyWith(anchor, b, c.signature))) continue;
    const id = await certIdOf(c);
    if (!revoked.has(id)) valid.push({ id, b });
  }
  // A newer generation for the same device supersedes older ones, revocation or not.
  const newest = new Map();
  for (const v of valid) if (!newest.has(v.b.device) || newest.get(v.b.device).b.generation < v.b.generation) newest.set(v.b.device, v);
  return [...newest.values()].map((v) => ({ identityHash: v.id, publicKey: v.b.encryptionKey, device: v.b.device }));
}
/** Tries the device's private key under EVERY member id of the envelope, so a refusal comes from the crypto (the key
 *  does not unwrap), not from a missing id. */
async function opens(envelope, dev) {
  const ids = [];
  const walk = (n) => { if (n.leaf) ids.push(n.leaf); for (const c of n.or ?? n.and ?? []) walk(c); };
  walk(envelope.tree);
  for (const id of ids) {
    try { await openAudience(envelope, [{ identityHash: id, privateKey: dev.privateKey }]); return true; } catch { /* next */ }
  }
  return false;
}

// ---------------------------------------------------------------- the walk ------------------------------------------
const SUBJECT = "jabellae.localhost";
const identityRoot = crypto.getRandomValues(new Uint8Array(32));
const anchor = await childKey(identityRoot, "localhost");
const other = await childKey(identityRoot, "cleaker.me");
check(anchor.publicKey !== other.publicKey, "§4 one identity, two roots -> two unrelated child keys (claims not linkable)");

const [phone, laptop, pi] = await Promise.all(["phone", "laptop", "pi"].map(device));
const certs = [await issueCert(anchor, SUBJECT, phone, 1), await issueCert(anchor, SUBJECT, laptop, 1), await issueCert(anchor, SUBJECT, pi, 1)];
const revocations = [];

let members = await resolveAudience(SUBJECT, anchor.publicKey, certs, revocations);
check(members.length === 3, "§3 three certified devices resolve to an audience of three");
let env1 = await sealAudience({ note: "for jabellae" }, members.map(({ identityHash, publicKey }) => ({ identityHash, publicKey })));
check(await opens(env1, phone) && await opens(env1, laptop) && await opens(env1, pi),
  "§3 sealed for jabellae = OR(devices): each device opens alone");
const stranger = await device("phone");
check(!(await opens(env1, stranger)), "§3 a device that is not certified cannot open");

// Revocation: the laptop is lost.
revocations.push(await issueRevocation(anchor, SUBJECT, await certIdOf(certs[1])));
members = await resolveAudience(SUBJECT, anchor.publicKey, certs, revocations);
check(members.length === 2 && !members.some((m) => m.device === "laptop"), "§5 signed revocation removes the laptop");
const env2 = await sealAudience({ note: "after revocation" }, members.map(({ identityHash, publicKey }) => ({ identityHash, publicKey })), { epoch: 2 });
check(!(await opens(env2, laptop)) && await opens(env2, pi), "§5 new seals (epoch 2) no longer open for the laptop");
check(await opens(env1, laptop), "§5 limit, stated: what was sealed before still opens for the laptop");

// Rotation: the phone gets a new key (generation 2) without a revocation of generation 1.
const phone2 = await device("phone");
certs.push(await issueCert(anchor, SUBJECT, phone2, 2));
members = await resolveAudience(SUBJECT, anchor.publicKey, certs, revocations);
check(members.filter((m) => m.device === "phone").length === 1 && members.some((m) => m.publicKey.x === phone2.publicKey.x),
  "§5 rotation: generation 2 supersedes generation 1 of the same device");

// What a sealer must refuse.
const attacker = await childKey(crypto.getRandomValues(new Uint8Array(32)), "localhost");
const evil = await device("pi");
const forged = [
  { ...certs[2], body: { ...certs[2].body, encryptionKey: evil.publicKey } },          // key swapped after signing
  await issueCert(attacker, SUBJECT, evil, 9),                                          // signed by someone else
  { ...(await issueCert(attacker, SUBJECT, evil, 9)), body: { ...(await issueCert(attacker, SUBJECT, evil, 9)).body, signerKey: anchor.publicKey } }, // claims the anchor
  await issueCert(anchor, "ana.localhost", evil, 9),                                    // the anchor's cert for another subject
];
for (const [i, f] of forged.entries()) {
  const got = await resolveAudience(SUBJECT, anchor.publicKey, [...certs, f], revocations);
  check(!got.some((m) => m.publicKey.x === evil.publicKey.x), `§3 refused: ${["key swapped after signing", "cert signed by another key", "cert claiming the anchor without its signature", "cert for another subject"][i]}`);
}
const forgedRevoke = await issueRevocation(attacker, SUBJECT, await certIdOf(certs[2]));
members = await resolveAudience(SUBJECT, anchor.publicKey, certs, [...revocations, forgedRevoke]);
check(members.some((m) => m.device === "pi"), "§3 a revocation signed by someone else is ignored");

console.log(failures ? `\n${failures} FAILED` : "\nall certificate rules check out");
process.exit(failures ? 1 : 0);
