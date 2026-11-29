# Run360X Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `users/{userId}` holds private email and biometric data (`age`, `heightCm`, `weightKg`). Only the authenticated verified owner (`request.auth.uid == userId`) may read, create, update, or delete their document. Listing `/users` is globally denied (`allow list: if false`).
2. **Master Gate Relational Sync**: Every document in `users/{userId}/workouts/{workoutId}` MUST belong to an existing (or atomically created via `existsAfter`) parent `users/{userId}` document, and `ownerId` MUST match both `{userId}` and `request.auth.uid`.
3. **Email Verification Mandate**: All write operations require `request.auth.token.email_verified == true`.
4. **Immutable Fields & Terminal Records**: `uid` and `createdAt` on `users/{userId}` are immutable after creation. Completed workouts under `users/{userId}/workouts/{workoutId}` are immutable (`allow update: if false`).
5. **Strict Server Timestamps**: `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
6. **Zero Shadow Fields & Bounded Types**: Every create enforces `keys().hasAll(...)` + `keys().hasOnly(...)`; every update enforces `isValidUserProfile(incoming(), userId)` + `affectedKeys().hasOnly([...])`; every string and numeric field has explicit size/range bounds; all path IDs satisfy `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read**: Anonymous `get /users/uid_alice` -> DENIED.
2. **Cross-User PII Read**: Signed-in Bob attempts `get /users/uid_alice` -> DENIED.
3. **Collection Scraping**: Signed-in Bob attempts `list /users` -> DENIED.
4. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts `create /users/uid_unverified` -> DENIED.
5. **Identity Spoofing on Create**: Alice attempts `create /users/uid_alice` with `uid: "uid_bob"` -> DENIED.
6. **Shadow Field Injection**: Alice attempts `create /users/uid_alice` with extra ghost field `isAdmin: true` -> DENIED.
7. **Timestamp Forgery**: Alice attempts `create /users/uid_alice` with client-forged `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> DENIED.
8. **Immutable Field Tampering**: Alice attempts `update /users/uid_alice` modifying `createdAt` or `uid` -> DENIED.
9. **Value Poisoning on Update**: Alice attempts `update /users/uid_alice` with `name: "A".repeat(500)` (> 80 chars) or `level: 9999` -> DENIED.
10. **Path ID Poisoning**: Alice attempts `create /users/uid_alice/workouts/invalid$id!@#` or 200-char ID -> DENIED.
11. **Orphaned Workout Write**: Alice attempts `create /users/uid_alice/workouts/w1` when parent `/users/uid_alice` does not exist -> DENIED.
12. **Workout Mutation After Completion**: Alice attempts `update /users/uid_alice/workouts/w1` to inflate `xpEarned` -> DENIED.
