/**
 * Run360X Firestore Security Rules Verification Suite (Phase 0 TDD)
 *
 * Defines the "Dirty Dozen" adversarial payloads and expected PERMISSION_DENIED assertions
 * against firestore.rules for /users/{userId} and /users/{userId}/workouts/{workoutId}.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: {
    uid: string | null;
    emailVerified: boolean;
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read is denied',
    actor: { uid: null, emailVerified: false },
    operation: 'get',
    path: '/users/uid_alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user PII read is denied',
    actor: { uid: 'uid_bob', emailVerified: true },
    operation: 'get',
    path: '/users/uid_alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Global users collection listing is denied',
    actor: { uid: 'uid_bob', emailVerified: true },
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email user cannot create profile',
    actor: { uid: 'uid_unverified', emailVerified: false },
    operation: 'create',
    path: '/users/uid_unverified',
    payload: { uid: 'uid_unverified', name: 'Unverified' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing in profile uid field is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'create',
    path: '/users/uid_alice',
    payload: { uid: 'uid_bob', name: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field injection (isAdmin: true) is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'create',
    path: '/users/uid_alice',
    payload: { uid: 'uid_alice', name: 'Alice', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client-forged createdAt timestamp is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'create',
    path: '/users/uid_alice',
    payload: { uid: 'uid_alice', name: 'Alice', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Modifying immutable uid or createdAt on update is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'update',
    path: '/users/uid_alice',
    payload: { uid: 'uid_other', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value poisoning oversized name (>80 chars) on update is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'update',
    path: '/users/uid_alice',
    payload: { name: 'A'.repeat(250), level: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path variable ID poisoning on workout create is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'create',
    path: '/users/uid_alice/workouts/bad$id!@#',
    payload: { ownerId: 'uid_alice', levelId: 'nivel-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned workout without parent user profile is denied',
    actor: { uid: 'uid_orphan', emailVerified: true },
    operation: 'create',
    path: '/users/uid_orphan/workouts/workout_001',
    payload: { ownerId: 'uid_orphan', levelId: 'nivel-1', levelTitle: 'Missão 1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Updating immutable completed workout record is denied',
    actor: { uid: 'uid_alice', emailVerified: true },
    operation: 'update',
    path: '/users/uid_alice/workouts/workout_001',
    payload: { xpEarned: 999999 },
    expected: 'PERMISSION_DENIED',
  },
];
