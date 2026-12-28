import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  applySyncPayloadToLocalStorage,
  CLOUD_APPLIED_EVENT,
  CloudDataSummary,
  collectLocalUserSyncData,
  computeSyncContentSignature,
  createClientRevision,
  deleteUserCloudDocs,
  ensureUserProfileDoc,
  mergeLocalAndCloudData,
  pullUserSyncDoc,
  pushUserSyncDoc,
  sanitizePayloadForFirestore,
  summarizeSyncPayload,
  updateUserProfileDisplayName,
  UserProfileDoc,
  UserSyncDoc,
} from './cloudSync';
import { auth, db, googleProvider, handleFirestoreError, mapFirebaseAuthError, OperationType } from './firebase';
import { STORAGE_CHANGED_EVENT } from './storage';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export class RequiresReauthError extends Error {
  public readonly providerType: 'password' | 'google';
  constructor(providerType: 'password' | 'google') {
    super('NEEDS_REAUTH');
    this.providerType = providerType;
  }
}

interface AuthSyncContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfileDoc | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncedDevice: string | null;
  lastSyncError: string | null;
  syncVersion: number;
  cloudSummary: CloudDataSummary;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshUserSession: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  syncNow: () => Promise<void>;
  signOutUser: () => Promise<void>;
  deleteAccount: (reauthPassword?: string) => Promise<void>;
}

const AuthSyncContext = createContext<AuthSyncContextValue | null>(null);

export const AuthSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncedDevice, setLastSyncedDevice] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);
  const [cloudSummary, setCloudSummary] = useState<CloudDataSummary>(() =>
    summarizeSyncPayload(collectLocalUserSyncData('init'))
  );

  const cloudExistsRef = useRef(false);
  const initialSyncDoneRef = useRef(false);
  const lastWrittenRevRef = useRef<string | null>(null);
  const lastSyncedSigRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const activeUidRef = useRef<string | null>(null);

  const refreshSummaryFromLocal = useCallback(() => {
    const local = collectLocalUserSyncData('summary');
    setCloudSummary(summarizeSyncPayload(local));
  }, []);

  // Refresh local summary whenever local storage changes
  useEffect(() => {
    const onLocalChange = () => {
      refreshSummaryFromLocal();
    };
    const onCloudApplied = () => {
      refreshSummaryFromLocal();
    };
    window.addEventListener(STORAGE_CHANGED_EVENT, onLocalChange);
    window.addEventListener(CLOUD_APPLIED_EVENT, onCloudApplied);
    return () => {
      window.removeEventListener(STORAGE_CHANGED_EVENT, onLocalChange);
      window.removeEventListener(CLOUD_APPLIED_EVENT, onCloudApplied);
    };
  }, [refreshSummaryFromLocal]);

  // Listen to Firebase Auth state (non-blocking for guests)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        activeUidRef.current = null;
        cloudExistsRef.current = false;
        initialSyncDoneRef.current = false;
        lastWrittenRevRef.current = null;
        lastSyncedSigRef.current = null;
        setProfile(null);
        setSyncStatus('idle');
        setLastSyncedAt(null);
        setLastSyncedDevice(null);
        setLastSyncError(null);
      }
    });
    return unsubscribe;
  }, []);

  // Bootstrap initial cloud merge & attach real-time onSnapshot listener when signed in
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid || !user) return;

    let cancelled = false;
    let unsubscribeSnapshot: (() => void) | null = null;
    activeUidRef.current = uid;
    initialSyncDoneRef.current = false;
    setSyncStatus('syncing');
    setLastSyncError(null);

    const bootstrapSync = async () => {
      try {
        // 1. Ensure parent /users/{uid} exists BEFORE any /users/{uid}/sync/main access (Master Gate)
        const prof = await ensureUserProfileDoc(user);
        if (cancelled) return;
        setProfile(prof);

        // 2. Pull existing cloud state if present
        const cloudDoc = await pullUserSyncDoc(uid);
        if (cancelled) return;

        const rev = createClientRevision();
        const localPayload = collectLocalUserSyncData(rev);

        if (!cloudDoc) {
          cloudExistsRef.current = false;
          lastWrittenRevRef.current = rev;
          await pushUserSyncDoc(uid, localPayload, false);
          if (cancelled) return;
          cloudExistsRef.current = true;
          lastSyncedSigRef.current = computeSyncContentSignature(localPayload);
          setLastSyncedAt(new Date().toISOString());
          setLastSyncedDevice(localPayload.deviceLabel);
        } else {
          cloudExistsRef.current = true;
          const cleanCloud = sanitizePayloadForFirestore(cloudDoc, cloudDoc.clientRevision);
          const merged = mergeLocalAndCloudData(localPayload, cleanCloud, rev);
          const cloudSig = computeSyncContentSignature(cleanCloud);
          const mergedSig = computeSyncContentSignature(merged);
          const localSig = computeSyncContentSignature(localPayload);

          // Apply merged state locally if anything came from cloud
          if (mergedSig !== localSig) {
            applySyncPayloadToLocalStorage(merged);
            setSyncVersion((v) => v + 1);
          }

          // Push back to cloud only if local added or updated something
          if (mergedSig !== cloudSig) {
            lastWrittenRevRef.current = rev;
            await pushUserSyncDoc(uid, merged, true);
            if (cancelled) return;
            setLastSyncedAt(new Date().toISOString());
            setLastSyncedDevice(merged.deviceLabel);
          } else {
            const remoteTime = cloudDoc.updatedAt?.toDate?.();
            setLastSyncedAt(remoteTime ? remoteTime.toISOString() : new Date().toISOString());
            setLastSyncedDevice(cleanCloud.deviceLabel);
          }
          lastSyncedSigRef.current = mergedSig;
        }

        if (cancelled) return;
        initialSyncDoneRef.current = true;
        setSyncStatus('synced');
        refreshSummaryFromLocal();

        // 3. Attach real-time cross-device sync listener
        const syncRef = doc(db, 'users', uid, 'sync', 'main');
        const syncPath = `users/${uid}/sync/main`;
        unsubscribeSnapshot = onSnapshot(
          syncRef,
          (snapshot) => {
            if (cancelled || !snapshot.exists()) return;
            const remote = snapshot.data() as UserSyncDoc;
            cloudExistsRef.current = true;

            if (remote.clientRevision && remote.clientRevision === lastWrittenRevRef.current) {
              return;
            }

            const cleanRemote = sanitizePayloadForFirestore(remote, remote.clientRevision);
            const remoteSig = computeSyncContentSignature(cleanRemote);
            const currentLocal = collectLocalUserSyncData(cleanRemote.clientRevision);
            const currentSig = computeSyncContentSignature(currentLocal);

            const remoteDate = remote.updatedAt?.toDate?.();
            setLastSyncedAt(remoteDate ? remoteDate.toISOString() : new Date().toISOString());
            setLastSyncedDevice(cleanRemote.deviceLabel);
            lastSyncedSigRef.current = remoteSig;

            if (remoteSig !== currentSig) {
              applySyncPayloadToLocalStorage(cleanRemote);
              setSyncVersion((v) => v + 1);
            }
            setSyncStatus('synced');
          },
          (error) => {
            setSyncStatus('error');
            setLastSyncError('تعذر الاتصال بالمزامنة المباشرة.');
            handleFirestoreError(error, OperationType.GET, syncPath);
          }
        );
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('offline') || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          setSyncStatus('offline');
          setLastSyncError('أنت غير متصل حاليًا؛ ستتم المزامنة تلقائيًا فور عودة الإنترنت.');
        } else {
          setSyncStatus('error');
          setLastSyncError('تعذرت مزامنة البيانات حاليًا.');
        }
      }
    };

    void bootstrapSync();

    return () => {
      cancelled = true;
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
      }
    };
  }, [authReady, user, refreshSummaryFromLocal]);

  const flushLocalToCloud = useCallback(async () => {
    const uid = activeUidRef.current;
    if (!uid || !initialSyncDoneRef.current) return;

    const rev = createClientRevision();
    const payload = collectLocalUserSyncData(rev);
    const sig = computeSyncContentSignature(payload);

    if (sig === lastSyncedSigRef.current) {
      return;
    }

    setSyncStatus('syncing');
    setLastSyncError(null);
    lastWrittenRevRef.current = rev;

    try {
      await pushUserSyncDoc(uid, payload, cloudExistsRef.current);
      cloudExistsRef.current = true;
      lastSyncedSigRef.current = sig;
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
      setLastSyncedDevice(payload.deviceLabel);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('offline') || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setSyncStatus('offline');
        setLastSyncError('بانتظار عودة الاتصال لإتمام الحفظ السحابي.');
      } else {
        setSyncStatus('error');
        setLastSyncError('تعذر حفظ التغييرات على السحابة.');
      }
    }
  }, []);

  // Debounced auto-sync (>= 1.5s) on any local storage write while signed in
  useEffect(() => {
    if (!authReady || !user) return;

    const scheduleSync = () => {
      if (!initialSyncDoneRef.current) return;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void flushLocalToCloud();
      }, 1500);
    };

    const onOnline = () => {
      if (initialSyncDoneRef.current) {
        void flushLocalToCloud();
      }
    };

    window.addEventListener(STORAGE_CHANGED_EVENT, scheduleSync);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener(STORAGE_CHANGED_EVENT, scheduleSync);
      window.removeEventListener('online', onOnline);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [authReady, user, flushLocalToCloud]);

  const signUpEmail = useCallback(async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = name.trim().slice(0, 120);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }
      await ensureUserProfileDoc(cred.user);
      setProfile({
        uid: cred.user.uid,
        displayName: cleanName || cred.user.displayName || '',
        email: cred.user.email || email.trim(),
        photoURL: cred.user.photoURL || '',
        providerId: 'password',
      });
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      auth.languageCode = 'ar';
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const resendVerification = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      auth.languageCode = 'ar';
      await sendEmailVerification(current);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const refreshUserSession = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await current.reload();
      setUser(auth.currentUser);
      setSyncVersion((v) => v + 1);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const updateDisplayName = useCallback(async (name: string) => {
    const current = auth.currentUser;
    if (!current) return;
    const trimmed = name.trim().slice(0, 120);
    try {
      await updateProfile(current, { displayName: trimmed });
      await updateUserProfileDisplayName(current.uid, trimmed);
      setProfile((prev) =>
        prev
          ? { ...prev, displayName: trimmed }
          : {
              uid: current.uid,
              displayName: trimmed,
              email: current.email || '',
              photoURL: current.photoURL || '',
              providerId: current.providerData[0]?.providerId || 'password',
            }
      );
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }, []);

  const syncNow = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    setSyncStatus('syncing');
    setLastSyncError(null);
    try {
      await ensureUserProfileDoc(current);
      const cloudDoc = await pullUserSyncDoc(current.uid);
      const rev = createClientRevision();
      const localPayload = collectLocalUserSyncData(rev);

      if (!cloudDoc) {
        lastWrittenRevRef.current = rev;
        await pushUserSyncDoc(current.uid, localPayload, false);
        cloudExistsRef.current = true;
        lastSyncedSigRef.current = computeSyncContentSignature(localPayload);
        setLastSyncedAt(new Date().toISOString());
        setLastSyncedDevice(localPayload.deviceLabel);
      } else {
        cloudExistsRef.current = true;
        const cleanCloud = sanitizePayloadForFirestore(cloudDoc, cloudDoc.clientRevision);
        const merged = mergeLocalAndCloudData(localPayload, cleanCloud, rev);
        const localSig = computeSyncContentSignature(localPayload);
        const mergedSig = computeSyncContentSignature(merged);
        const cloudSig = computeSyncContentSignature(cleanCloud);

        if (mergedSig !== localSig) {
          applySyncPayloadToLocalStorage(merged);
          setSyncVersion((v) => v + 1);
        }
        if (mergedSig !== cloudSig) {
          lastWrittenRevRef.current = rev;
          await pushUserSyncDoc(current.uid, merged, true);
        }
        lastSyncedSigRef.current = mergedSig;
        setLastSyncedAt(new Date().toISOString());
        setLastSyncedDevice(merged.deviceLabel);
      }
      setSyncStatus('synced');
      refreshSummaryFromLocal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('offline') || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setSyncStatus('offline');
        setLastSyncError('أنت غير متصل بالإنترنت.');
      } else {
        setSyncStatus('error');
        setLastSyncError('تعذرت المزامنة اليدوية. حاول مجددًا.');
      }
    }
  }, [refreshSummaryFromLocal]);

  const signOutUser = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    try {
      if (activeUidRef.current && initialSyncDoneRef.current) {
        await flushLocalToCloud();
      }
    } catch {
      // Proceed with sign out even if offline
    }
    await signOut(auth);
  }, [flushLocalToCloud]);

  const deleteAccount = useCallback(async (reauthPassword?: string) => {
    const current = auth.currentUser;
    if (!current) return;

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const isGoogle = current.providerData.some((p) => p.providerId === 'google.com');
    const lastSignInMs = current.metadata.lastSignInTime
      ? Date.parse(current.metadata.lastSignInTime)
      : 0;
    const isStaleSession = !lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000;

    if (reauthPassword && current.email) {
      try {
        const cred = EmailAuthProvider.credential(current.email, reauthPassword);
        await reauthenticateWithCredential(current, cred);
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err));
      }
    } else if (isStaleSession) {
      if (isGoogle) {
        try {
          await reauthenticateWithPopup(current, googleProvider);
        } catch (err) {
          throw new Error(mapFirebaseAuthError(err));
        }
      } else {
        throw new RequiresReauthError('password');
      }
    }

    const uid = current.uid;
    try {
      // Delete Firestore data first while auth & Master Gate are valid
      await deleteUserCloudDocs(uid);
      await deleteUser(current);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/requires-recent-login') {
        throw new RequiresReauthError(isGoogle ? 'google' : 'password');
      }
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const value = useMemo<AuthSyncContextValue>(
    () => ({
      authReady,
      user,
      profile,
      syncStatus,
      lastSyncedAt,
      lastSyncedDevice,
      lastSyncError,
      syncVersion,
      cloudSummary,
      signUpEmail,
      signInEmail,
      signInGoogle,
      sendPasswordReset,
      resendVerification,
      refreshUserSession,
      updateDisplayName,
      syncNow,
      signOutUser,
      deleteAccount,
    }),
    [
      authReady,
      user,
      profile,
      syncStatus,
      lastSyncedAt,
      lastSyncedDevice,
      lastSyncError,
      syncVersion,
      cloudSummary,
      signUpEmail,
      signInEmail,
      signInGoogle,
      sendPasswordReset,
      resendVerification,
      refreshUserSession,
      updateDisplayName,
      syncNow,
      signOutUser,
      deleteAccount,
    ]
  );

  return <AuthSyncContext.Provider value={value}>{children}</AuthSyncContext.Provider>;
};

export function useAuthSync(): AuthSyncContextValue {
  const ctx = useContext(AuthSyncContext);
  if (!ctx) {
    throw new Error('useAuthSync must be used inside AuthSyncProvider');
  }
  return ctx;
}
