# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any path outside `/users/{userId}` and `/users/{userId}/sync/{docId}` is denied (`allow read, write: if false;`).
2. **Owner-Only PII Isolation**: `/users/{userId}` stores account email/displayName/photoURL and is strictly readable, writable, and deletable ONLY by `request.auth.uid == userId`. Collection listing (`allow list`) is denied (`false`).
3. **Master Gate on Subcollection**: `/users/{userId}/sync/{docId}` requires `docId == 'main'`, strict path ID validation, parent `/users/{userId}` existence (`exists(...)` + `get(...).data.uid == request.auth.uid`), and `data.ownerUid == request.auth.uid`.
4. **Strict Payload Blueprint & Anti-Update-Gap**: Every `create` enforces exact `hasAll` + `hasOnly` keys and type/bounds checks; every `update` validates `isValid[Entity](incoming())`, uses explicit action branches with `affectedKeys().hasOnly(...)`, protects immutable fields (`uid`, `ownerUid`, `createdAt`), and requires server timestamps (`request.time`).
5. **Bounded Arrays & Strings**: Every string checks `.size() <= MAX` and every array checks `.size() <= MAX` (plus first-element type check when non-empty).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read on `/users/uidA`: `{ auth: null, op: "get", path: "/users/uidA" }`
2. Cross-user PII read on `/users/uidB` as `uidA`: `{ auth: "uidA", op: "get", path: "/users/uidB" }`
3. Collection list scraping on `/users`: `{ auth: "uidA", op: "list", path: "/users" }`
4. Cross-user sync write on `/users/uidB/sync/main` as `uidA`: `{ auth: "uidA", op: "create", path: "/users/uidB/sync/main", data: { ownerUid: "uidB" } }`
5. Identity spoofing (`uid` mismatch) on create `/users/uidA`: `{ auth: "uidA", op: "create", data: { uid: "uidB", displayName: "x", email: "a@b.c", photoURL: "", providerId: "password", createdAt: serverTimestamp, updatedAt: serverTimestamp } }`
6. Shadow/Ghost field (`isAdmin: true` or `role: "admin"`) on create `/users/uidA`: `{ auth: "uidA", op: "create", data: { ...validProfile, isAdmin: true } }`
7. Client-forged `createdAt` timestamp on create `/users/uidA`: `{ auth: "uidA", op: "create", data: { ...validProfile, createdAt: "2020-01-01T00:00:00Z" } }`
8. Path ID poisoning on `/users/invalid$id/sync/main`: `{ auth: "invalid$id", op: "create", path: "/users/invalid$id/sync/main" }`
9. Orphan sync doc `/users/uidA/sync/main` when parent `/users/uidA` does not exist.
10. Invalid subcollection docId `/users/uidA/sync/other`: `{ auth: "uidA", op: "create", path: "/users/uidA/sync/other" }`
11. Value poisoning on update `/users/uidA/sync/main` with `lastPage: 999` (out of `1..604` range) or `mushafMode: "hacked"`.
12. Mutating immutable `createdAt` or `ownerUid` during update on `/users/uidA/sync/main`.
