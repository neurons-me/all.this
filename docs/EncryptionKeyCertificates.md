# Encryption-key certificates — who a sealer may seal for

Status: design, 2026-12-13. Step 3 of [AgentsInTheTree.md](AgentsInTheTree.md) §11, built on device custody (§3a
there). Nothing is implemented in `.me`, the monad or the GUI. Checked with this.me's real `sealAudience` /
`openAudience` by [`encryption-key-certs.check.mjs`](encryption-key-certs.check.mjs) (13/13):

```bash
cd all.this && node --import ./dev-env/me-loader.mjs docs/encryption-key-certs.check.mjs
```

## 1. The problem

`sealAudience` takes `(identityHash, P-256 public key)` pairs from its caller and does not discover or authenticate
them (`me/Typescript/src/audience.ts` header). A sealer that takes a key from the wrong place seals for the wrong
reader. And a key that is published but not bound to anyone proves nothing. So every encryption key travels as a
**certificate**, signed by the key that speaks for the identity on that root.

## 2. The format

```
me-enc-cert/1 {
  subject:       "jabellae.localhost"       the namespace (on one root)
  device:        "phone"                    a label; one current key per label
  generation:    2                          increasing per device
  encryptionKey: { kty, crv: "P-256", x, y }  what sealAudience wraps for
  signerKey:     <Ed25519 public key>       the subject's child key for this root (§4)
  issuedAt:      <ms>
} + signature (Ed25519 over the stable JSON of the body)

me-enc-revoke/1 { subject, certId, signerKey, revokedAt } + signature
```

- `certId = sha256(stable JSON of the cert body)`. It is the member id used in audiences, so it is unique per key
  and links nothing across roots.
- Stored in the subject's own tree, written with the owner's signature (keys.* is reserved; writes keep their
  evidence, monad `claim/writeEvidence.ts`):
  `keys.encryption.<certId>` = the cert, `keys.revoked.<certId>` = the revocation.
- Agents: an agent with its own claim certifies its keys like anyone (`subject` = its namespace). An executor key
  without a claim (AgentsInTheTree.md §3, form 2) signs its own cert, and the sealer additionally checks the grant
  that names that executor key (node grants).
- A server's key (monad `typedocs/Namespace-Keys.md` step 4) is the same thing with `device: "server:<id>"`. Note:
  that document says X25519; `sealAudience` wraps with **P-256** ECDH, so the server key should be P-256.

## 3. What a sealer does

1. Gets the **anchor**: the subject's child public key for this root. From the claim on the root's monad (with the
   write evidence of the cert), or out of band by scanning the person's QR (the "Scan" of Sync/Scan/Recover). With
   neither, it does not seal.
2. Reads `keys.encryption.*` and `keys.revoked.*` under the subject.
3. Keeps a cert only if: its signature verifies with the anchor, `signerKey` is the anchor, `subject` is the
   namespace it asked for, and no revocation **signed by the anchor** names its `certId`.
4. Per device label, keeps only the highest generation (rotation works even if a revocation was lost).
5. "Sealed for jabellae" = `OR` of the remaining certs: `{ identityHash: certId, publicKey: encryptionKey }`.

Refused, checked: a key swapped after signing, a cert signed by another key, a cert that names the anchor without
its signature, the anchor's cert for another subject, a revocation signed by someone else.

## 4. One child key per root (proposal — needs `.me`)

```
childSeed(root) = HKDF-SHA256(ikm = identity's random root, salt = "this.me/root-child/v1", info = rootNamespace)
```

An Ed25519 key from that seed signs the claim and the certificates on that root. The random root never leaves the
person's devices; each root sees only its child key. Two roots of the same person get unrelated keys (checked), so
their claims are not linkable unless the person signs a statement that links them.

Not decided here: the exact name and placement in `.me`, what happens to existing name+secret (v1) claims, and
whether the identityHash also becomes per root. A per-root key does **not** protect a captured secret (the
derivation is public); typing the secret only on a trusted device does (AgentsInTheTree.md §3a).

## 5. Rotation, revocation, limits

- **Rotation**: a new cert with `generation + 1` for the same device label. Sealers drop the older one at once.
- **Revocation** (a lost device): a signed `me-enc-revoke/1`. New seals use the new set, with a higher epoch.
- **Limit, checked**: what was sealed before still opens for the revoked key. Revocation stops future opens; it
  does not take back what was already readable.
- **Membership is visible**: an envelope carries its members' `certId`s in clear. Per-root, per-device ids limit
  what that reveals: nothing links them to other roots.
- **Who may revoke**: today the same child key that certifies. Requiring two devices (`phone AND pi`) for grave
  operations (rotating the child key itself) is device custody's rule; its signing protocol is not designed yet.

## 6. Open

1. Where the child-key derivation lives in `.me`, and the v1 migration.
2. Whether `GET /` keeps publishing claim keys (the anchor could come from a scan instead).
3. Device enrolment: how a new device gets its cert signed (it needs a device that holds the child key to approve).
4. The multi-device signing protocol for grave operations.
