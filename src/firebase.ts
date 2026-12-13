import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import {
  CACHE_SIZE_UNLIMITED,
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

export function isFirebaseConfigured(): boolean {
  const key = (firebaseConfig.apiKey || '').trim();
  const projectId = (firebaseConfig.projectId || '').trim();
  if (!key || !projectId) return false;
  if (key.startsWith('YOUR_') || projectId.startsWith('YOUR_')) return false;
  return true;
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} {
  if (!isFirebaseConfigured()) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }

  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    void setPersistence(authInstance, browserLocalPersistence).catch(() => {
      // Fallback safely if persistence is restricted in private browsing
    });
    try {
      dbInstance = initializeFirestore(appInstance, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
          cacheSizeBytes: CACHE_SIZE_UNLIMITED,
        }),
      });
    } catch {
      dbInstance = getFirestore(appInstance);
    }
  }

  return {
    app: appInstance,
    auth: authInstance!,
    db: dbInstance!,
  };
}

export function resetFirebaseSingletons(): void {
  appInstance = null;
  authInstance = null;
  dbInstance = null;
}
