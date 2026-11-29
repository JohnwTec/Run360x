import { User } from 'firebase/auth';
import {
  doc,
  collection,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { AthleteGender, UserProfile, WorkoutStats } from '../types';

export interface CloudAthleteProfileDoc {
  uid: string;
  name: string;
  email?: string;
  age: number;
  heightCm: number;
  weightKg: number;
  gender: AthleteGender;
  level: number;
  xp: number;
  totalDistanceKm: number;
  weeklyTargetKm: number;
  weeklyTargetSessions: number;
  conqueredSectorsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CloudWorkoutRecordDoc {
  id: string;
  ownerId: string;
  levelId: string;
  levelTitle: string;
  distanceMeters: number;
  elapsedSeconds: number;
  avgPaceMinKm: number;
  maxSpeedKmh: number;
  xpEarned: number;
  caloriesBurned: number;
  orbsCollected: number;
  createdAt?: Timestamp;
}

// Blueprint-synchronized validation helpers (verbatim bounds from firebase-blueprint.json)
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_GENDERS: AthleteGender[] = ['masculino', 'feminino'];

function clampNum(value: number, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeId(raw: string, fallbackPrefix: string, maxLen = 64): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  if (cleaned && ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function buildSanitizedProfileFields(user: User, profile: UserProfile) {
  const safeName = (profile.name || user.displayName || 'Atleta RUN360X').trim().slice(0, 80) || 'Atleta RUN360X';
  const safeEmail = (profile.email || user.email || '').trim().slice(0, 160);
  const safeGender: AthleteGender = VALID_GENDERS.includes(profile.gender) ? profile.gender : 'masculino';

  const base: Record<string, unknown> = {
    name: safeName,
    age: Math.round(clampNum(profile.age, 10, 110, 28)),
    heightCm: Math.round(clampNum(profile.heightCm, 100, 250, 175)),
    weightKg: Number(clampNum(profile.weightKg, 30, 250, 70).toFixed(1)),
    gender: safeGender,
    level: Math.round(clampNum(profile.level, 1, 100, 1)),
    xp: Math.round(clampNum(profile.xp, 0, 10000000, 0)),
    totalDistanceKm: Number(clampNum(profile.totalDistanceKm, 0, 1000000, 0).toFixed(2)),
    weeklyTargetKm: Math.round(clampNum(profile.weeklyGoals?.targetKm ?? 25, 1, 500, 25)),
    weeklyTargetSessions: Math.round(clampNum(profile.weeklyGoals?.targetSessions ?? 4, 1, 21, 4)),
    conqueredSectorsCount: Math.round(clampNum(profile.conqueredSectors?.length ?? 0, 0, 10000, 0)),
  };

  if (safeEmail) {
    base.email = safeEmail;
  }

  return base;
}

export async function syncUserProfileToCloud(user: User, profile: UserProfile): Promise<void> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const sanitized = buildSanitizedProfileFields(user, profile);

  let exists = false;
  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (exists) {
    try {
      await updateDoc(userRef, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function saveWorkoutToCloud(
  user: User,
  profile: UserProfile,
  workout: WorkoutStats,
  levelTitle: string
): Promise<string> {
  const workoutId = sanitizeId(`run_${Date.now()}`, 'run', 64);
  const userPath = `users/${user.uid}`;
  const workoutPath = `users/${user.uid}/workouts/${workoutId}`;
  const userRef = doc(db, 'users', user.uid);
  const workoutRef = doc(db, 'users', user.uid, 'workouts', workoutId);

  let userExists = false;
  try {
    const snap = await getDoc(userRef);
    userExists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const sanitizedProfile = buildSanitizedProfileFields(user, profile);
  const safeWorkout = {
    ownerId: user.uid,
    levelId: sanitizeId(workout.levelId || 'nivel-1', 'nivel', 64),
    levelTitle: (levelTitle || workout.workoutTitle || 'Treino RUN360X').trim().slice(0, 120) || 'Treino RUN360X',
    distanceMeters: Math.round(clampNum(workout.totalDistanceMeters, 0, 500000, 0)),
    elapsedSeconds: Math.round(clampNum(workout.durationSeconds, 0, 172800, 0)),
    avgPaceMinKm: Number(clampNum(workout.avgPaceMinKm, 0, 60, 0).toFixed(2)),
    maxSpeedKmh: Number(clampNum(workout.maxSpeedKmh, 0, 60, 0).toFixed(2)),
    xpEarned: Math.round(clampNum(workout.xpGained, 0, 100000, 0)),
    caloriesBurned: Math.round(clampNum(workout.caloriesKcal, 0, 50000, 0)),
    orbsCollected: Math.round(clampNum(workout.orbsCollectedCount, 0, 1000, 0)),
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (userExists) {
      batch.update(userRef, {
        ...sanitizedProfile,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        uid: user.uid,
        ...sanitizedProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(workoutRef, safeWorkout);
    await batch.commit();
    return workoutId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workoutPath);
  }
}

export async function deleteCloudWorkout(uid: string, workoutId: string): Promise<void> {
  const safeId = sanitizeId(workoutId, 'run', 128);
  const path = `users/${uid}/workouts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserCloudProfile(
  uid: string,
  onData: (docData: CloudAthleteProfileDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as CloudAthleteProfileDoc);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeCloudWorkouts(
  uid: string,
  onData: (workouts: CloudWorkoutRecordDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/workouts`;
  const workoutsQuery = query(
    collection(db, 'users', uid, 'workouts'),
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(25)
  );

  return onSnapshot(
    workoutsQuery,
    (snapshot) => {
      const records: CloudWorkoutRecordDoc[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<CloudWorkoutRecordDoc, 'id'>),
      }));
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}
