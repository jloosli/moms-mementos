# Firebase security-rule patterns for per-Estate membership

Research for [#7](https://github.com/jloosli/moms-mementos/issues/7) (map: [#6](https://github.com/jloosli/moms-mementos/issues/6)). Sources read 2026-12-19. Claims marked **(inference)** are reasoned from the cited docs rather than stated in them.

## Question

Estates must be isolated in `firestore.rules` and `storage.rules`, keyed on per-Estate roles (Member, Estate Admin). Which ways of expressing membership work, and what does each cost?

## Today

`firestore.rules` already uses the document-lookup pattern: every admin check is `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.isAdmin == true`. `storage.rules` allows any signed-in user to read `/items/**` and nobody to write.

## Pattern A: membership documents read with `get()` / `exists()`

Shape (illustrative): `/estates/{estateId}/members/{uid}` with a `role` field (`member` | `estateAdmin`). Rules for anything under an Estate call `exists()` / `get()` on that path using the `estateId` wildcard and `request.auth.uid`.

- **Limits.** At most 10 `exists()`/`get()`/`getAfter()` calls for single-document requests and queries; 20 for multi-document reads, transactions and batched writes (shared across the operations in the batch). Exceeding either is a permission-denied error. Cached calls don't count. Also: max function call depth 20, max 1,000 expressions evaluated per request.
  [rules-conditions](https://firebase.google.com/docs/firestore/security/rules-conditions), [rules-structure](https://firebase.google.com/docs/firestore/security/rules-structure)
- **Billing.** Each lookup is a billed document read, "even if your rules reject the request". You pay one read per dependent document per request even if rules reference it several times. For snapshot listeners, rule evaluation is re-charged on the initial query, each result update, reconnects, rule deploys, and changes to the dependent documents.
  [rules-conditions](https://firebase.google.com/docs/firestore/security/rules-conditions), [pricing](https://firebase.google.com/docs/firestore/pricing)
- **Freshness.** Takes effect on the next request after the membership document changes: no token refresh involved. Adding or removing a Member, or changing a role, is immediate.
- **Latency.** The docs don't quantify it; it is one extra document read per distinct lookup in the request.
- **Fit.** Firebase's own role-based-access guide uses this pattern (roles stored in Firestore, checked with `get()`), and suggests putting roles "in their own collection" when groups get large or complex.
  [role-based-access](https://firebase.google.com/docs/firestore/solutions/role-based-access)

## Pattern B: custom auth claims listing Estates and roles

Shape (illustrative): `{ estates: { "<estateId>": "member" | "estateAdmin" } }` set by the Admin SDK (a Cloud Function or the Operator script), checked as `request.auth.token.estates[estateId]`.

- **Size.** The claims payload "must not exceed 1000 bytes", and must not use OIDC or Firebase reserved names. Firebase says to use claims "for controlling user access only".
  [custom-claims](https://firebase.google.com/docs/auth/admin/custom-claims)
- **Propagation.** New claims reach the client only when a new ID token is issued: on sign-in or re-authentication, when an expired token is refreshed, or on `currentUser.getIdToken(true)`. ID tokens "last for an hour", so a removed Member can keep access for up to an hour unless you also revoke refresh tokens and check `auth_time` against a stored revocation time in rules (which brings back a `get()`).
  [custom-claims](https://firebase.google.com/docs/auth/admin/custom-claims), [manage-sessions](https://firebase.google.com/docs/auth/admin/manage-sessions)
- **Billing.** No document reads: the claims are in the token.
  [rules-and-auth](https://firebase.google.com/docs/rules/rules-and-auth)
- **Cost elsewhere.** Claims are not a source of truth you can query. You still need membership records for the admin UI ("who is in this Estate?") and a server-side writer that keeps claims in step with them. Adding a Member needs a client-side forced refresh before the new Estate shows up.
- **Size in practice (inference).** A 20-character Firestore auto-ID plus a short role code is about 30 bytes of JSON per Estate, so roughly 25-30 Estates per person before the 1000-byte limit. That is ample for this app, but the limit is hard.

## Pattern C: Storage rules reading Firestore (`firestore.get()` / `firestore.exists()`)

- **Availability.** Supported in Cloud Storage rules with fully specified paths, e.g. `firestore.get(/databases/(default)/documents/estates/$(estateId)/members/$(request.auth.uid))`. Only the **(default)** database can be read. This project uses `default`, so that's fine. The docs' own example is a membership check (`club in firestore.get(...).data.memberships`).
- **Limit.** "No more than two Firestore documents may be accessed in a single Rules evaluation."
- **Billing.** These reads count against Firestore quota and billing like any other read.
- **Setup.** The first deploy of Storage rules that use these functions prompts (console or CLI) to grant the IAM permission linking the two products. Removing that IAM role disables the feature.
  [storage rules-conditions](https://firebase.google.com/docs/storage/security/rules-conditions)
- **Alternative.** Storage rules also see `request.auth.token`, so Pattern B claims work there with no Firestore read. The same page also describes group IDs in custom file metadata (`resource.metadata`).

## Effect on queries ("rules are not filters")

Firestore checks a query against its *possible* result set: "If a query could potentially return documents that the client does not have permission to read, the entire request fails." Single-document gets are checked against the actual document. `in`/OR queries are checked one comparison value at a time ("Each comparison value must meet the security rule constraints").
[rules-query](https://firebase.google.com/docs/firestore/security/rules-query)

| Query shape | Pattern A (membership doc) | Pattern B (claims) |
|---|---|---|
| Everything in one Estate: `estates/{id}/items` | Works: `estateId` is bound by the path, so `exists(.../members/$(request.auth.uid))` is decidable for the whole query **(inference from path-wildcard rules)** | Works: `request.auth.token.estates[estateId] != null` |
| My Interests in one Estate | Works: membership check plus `where('userId','==',uid)` matching `resource.data.userId == request.auth.uid` | Same |
| Collection-group query across Estates, e.g. all my Interests | Rules can't look up membership per result, since the Estate is not bound by a path. Allow only by a field the query constrains, e.g. `resource.data.userId == request.auth.uid` with `where('userId','==',uid)`. Needs `rules_version = '2'` and a `match /{path=**}/interests/{id}` rule. | Works with a denormalised `estateId` field: `resource.data.estateId in request.auth.token.estates.keys()` and a query `where('estateId','in',[...my estates])`, since each `in` value is checked separately **(inference)** |
| "Which Estates am I in?" | Collection-group query on `members` with `where('uid','==',me)`, allowed by `resource.data.uid == request.auth.uid` (store `uid` as a field, not only as the doc ID) | Read the claims from the ID token on the client |

[rules-query](https://firebase.google.com/docs/firestore/security/rules-query), [rules-structure](https://firebase.google.com/docs/firestore/security/rules-structure)

## Testing with the emulator (`@firebase/rules-unit-testing` v2+)

- `initializeTestEnvironment({ projectId, firestore: { rules }, storage: { rules } })`; `withSecurityRulesDisabled(ctx => ...)` to seed membership docs; `assertSucceeds` / `assertFails`; `clearFirestore()` / `clearStorage()` between tests.
- **Pattern A:** seed `estates/{id}/members/{uid}`, then act as `testEnv.authenticatedContext(uid)`. You can test role changes by rewriting the doc between assertions.
- **Pattern B:** pass claims as token options: `authenticatedContext(uid, { estates: { e1: 'member' } })`. The docs say token options carry "custom claims or overrides". Note that the emulator does **not** model token-refresh lag: a test with new claims sees them at once.
  [unit-tests](https://firebase.google.com/docs/rules/unit-tests)
- **Pattern C:** the unit-testing doc is silent on cross-service rules. The Storage emulator's rules runtime does evaluate cross-service `firestore.get()` against the Firestore emulator: firebase-tools v11.19.0 shipped "Fixed bug with Cross-Service Rules integration for Firestore documents containing nulls" by bumping the storage rules emulator ([release](https://github.com/firebase/firebase-tools/releases/tag/v11.19.0), [PR #5342](https://github.com/firebase/firebase-tools/pull/5342)). Run both emulators together, seed Firestore, then exercise `ctx.storage()`. The general note that "emulators do not currently have working interactions with other Firebase products" ([unit-tests](https://firebase.google.com/docs/rules/unit-tests)) concerns triggers and products, not this rules path. Verify it with a smoke test early.

## Comparison

| | A: membership docs + `get()` | B: custom claims | C: Storage `firestore.get()` |
|---|---|---|---|
| Source of truth | Yes (queryable) | No; mirror of A | Reads A |
| Revocation / role change | Immediate | Up to 1 h, or forced refresh / revoke | Immediate |
| Per-request cost | 1 billed read per distinct doc | None | 1 billed Firestore read per doc |
| Hard limit | 10 lookups (20 batch) per request | 1000-byte payload | 2 docs per evaluation |
| Cross-Estate collection-group queries | Only via per-user fields | Yes, with `estateId` field + `in` | n/a |
| Extra moving parts | None | Function to sync claims; client refresh | One-time IAM grant |
| Emulator testing | Straightforward | Straightforward (no refresh lag modelled) | Works with both emulators running |

## Recommendation

Use **Pattern A** as the model: membership documents at `estates/{estateId}/members/{uid}` (field `role`, plus `uid` for collection-group lookups). Check them with `exists()`/`get()` in `firestore.rules`. This continues today's `users.isAdmin` lookup style, gives immediate removal (which matters for invite-only Estates), and costs one cached read per request. At this app's scale that is negligible. Mirror it in **Storage with Pattern C**: put files under `items/{estateId}/...` and gate them with one `firestore.exists()`/`get()` on the same member doc, which is well inside the 2-document limit.

Keep every Estate-scoped query inside one Estate's path. Allow cross-Estate collection-group queries only on per-user fields (`interests.userId`, `members.uid`). Hold **custom claims (B)** in reserve as an optimisation layered on top of A, if read cost or cross-Estate queries ever demand it. Adopting B means accepting the token-refresh lag and building the sync function.
