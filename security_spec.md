# NEXORA Firestore Security Specification

## Data Invariants
1. Global custom names (`/customNames/{nameKey}`) are readable by all players worldwide (`visibility == 'global'`) so AI Studio and Vercel share one catalog.
2. Only verified Google-authenticated users (`request.auth.token.email_verified == true`) may create or re-classify custom names.
3. On `/customNames/{nameKey}` updates, `nameKey`, `name`, `bangla`, `pop`, `era`, `themes`, `nick`, `formal`, `visibility`, `createdByUid`, and `createdAt` are strictly immutable; only `gender`, `origin`, and `updatedAt` may change.
4. User profiles (`/users/{uid}`) hold PII (`email`) and are strictly owner-only with `allow list: if false`.
5. Game history (`/users/{uid}/gameHistory/{recordId}`) requires parent `/users/{uid}` existence and restricts all reads, queries, creates, updates, and deletes strictly to `uid == request.auth.uid`.
6. All creation/update timestamps must equal `request.time` (server timestamps only).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/customNames/ali_m`.
2. Verified user spoofing `createdByUid` as another user on `/customNames/ali_m` create.
3. Injecting ghost field `isAdmin: true` into `/customNames/ali_m` create.
4. Invalid ID poisoning: `/customNames/bad$id%20with!symbols`.
5. Oversized `name` (200 chars) on `/customNames/longname_m`.
6. Client-spoofed `createdAt` timestamp not equal to `request.time`.
7. Updating immutable `name` or `createdByUid` on `/customNames/ali_m`.
8. Non-verified email (`email_verified: false`) writing to `/customNames/ali_m`.
9. Non-owner reading `/users/otherUid` PII document.
10. Listing `/users` collection to scrape emails.
11. Creating `/users/myUid/gameHistory/r1` without parent `/users/myUid` existing.
12. Mutating `outcome` or `questionsAsked` on an existing `/users/myUid/gameHistory/r1` document.
