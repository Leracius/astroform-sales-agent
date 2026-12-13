# Security Specification — Astroform Sales Agent

## 1. Data Invariants
1. Every commercial record (`prospects`, `knowledge`, `campaigns`, `conversations`, `settings`) MUST carry an immutable `ownerId` matching `request.auth.uid`.
2. Users MUST have `request.auth.token.email_verified == true` for any write or read of commercial data.
3. Subcollection `/prospects/{prospectId}/activities/{activityId}` MUST validate parent ownership via `get(/databases/$(database)/documents/prospects/$(prospectId)).data.ownerId == request.auth.uid`.
4. User profile documents `/users/{userId}` isolate operator PII (`email`) so only the owner (`userId == request.auth.uid`) or bootstrapped admin (`lucasaxelqg15@gmail.com` with `email_verified == true`) can read or write them.
5. `list` queries MUST enforce `resource.data.ownerId == request.auth.uid` (or `isAdmin()`) at the rule level rather than delegating filtering to the client.
6. All timestamps (`createdAt`, `updatedAt`) MUST match `request.time` via `serverTimestamp()` on creation and update.
7. Once a prospect enters terminal status (`No contactar`), non-admin updates cannot bypass `doNotContact == true` without explicit owner/admin unlock, and `ownerId`/`createdAt` remain strictly immutable.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated read on `/prospects/p1` -> `PERMISSION_DENIED`.
2. Unverified email token (`email_verified: false`) pretending to be admin email `lucasaxelqg15@gmail.com` -> `PERMISSION_DENIED`.
3. Cross-tenant `get` on `/prospects/other_user_prospect` -> `PERMISSION_DENIED`.
4. Unbounded `list` query on `/prospects` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
5. Shadow field injection (`isAdmin: true` or `extraGhostField: "x"`) on `create` or `update` -> `PERMISSION_DENIED`.
6. Owner spoofing on create (`ownerId: "victim_uid"`) -> `PERMISSION_DENIED`.
7. Owner mutation on update (`ownerId` changed from creator to someone else) -> `PERMISSION_DENIED`.
8. Resource exhaustion ID poisoning (`prospectId` length > 128 or containing `../$`) -> `PERMISSION_DENIED`.
9. Oversized string payload (`businessName` > 180 chars or `notes` > 4000 chars) -> `PERMISSION_DENIED`.
10. Client-forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`.
11. Orphaned activity created under `/prospects/nonexistent_or_foreign/activities/a1` -> `PERMISSION_DENIED`.
12. Cross-user PII read on `/users/other_uid` -> `PERMISSION_DENIED`.
