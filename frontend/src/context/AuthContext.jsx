import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { apiFetch, getStoredBusinessId, setStoredBusinessId } from '../lib/api';

/** @type {import('react').Context<any>} */
const AuthContext = createContext(null);
const PROFILE_CACHE_KEY = 'bizora_profile_cache_v1';

function readCachedProfile() {
  try {
    const raw = window.localStorage.getItem(PROFILE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(data) {
  try {
    if (data) window.localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(data));
    else window.localStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {}
}

export function AuthProvider({ children }) {
  const [fbUser, setFbUser] = useState(null);
  const [profile, setProfile] = useState(() => readCachedProfile()); // instant load from cache
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  const loadProfile = useCallback(async ({ forceRefreshToken = false, businessId, silent = false } = {}) => {
    if (!auth?.currentUser) {
      setProfile(null);
      writeCachedProfile(null);
      setProfileError('');
      return null;
    }
    if (!auth.currentUser.emailVerified) {
      setProfile(null);
      writeCachedProfile(null);
      setProfileError('');
      return null;
    }

    if (!silent) setProfileLoading(true);
    setProfileError('');
    try {
      const data = await apiFetch('/api/me', { forceRefreshToken, businessId });
      if (data?.activeMembership?.businessId) {
        setStoredBusinessId(data.activeMembership.businessId);
      }
      setProfile(data);
      writeCachedProfile(data);
      return data;
    } catch (err) {
      // Only clear profile if server explicitly rejects auth/token
      if (err.status === 401 || err.status === 403) {
        setProfile(null);
        writeCachedProfile(null);
      }
      setProfileError(err.message || 'Could not load your business account.');
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return undefined;
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (user && user.emailVerified) {
        // Revalidate silently if we already have a cached profile so UX is instant
        await loadProfile({ silent: Boolean(readCachedProfile()) });
      } else {
        setProfile(null);
        writeCachedProfile(null);
        setProfileError('');
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, [loadProfile]);

  const signInEmail = useCallback(async (email, password) => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    setFbUser(cred.user);
    if (cred.user.emailVerified) {
      await loadProfile({ forceRefreshToken: true });
    }
    return cred.user;
  }, [loadProfile]);

  const signInGoogle = useCallback(async () => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await signInWithPopup(auth, googleProvider);
    setFbUser(cred.user);
    if (cred.user.emailVerified) {
      await loadProfile({ forceRefreshToken: true });
    }
    return cred.user;
  }, [loadProfile]);

  const registerOwner = useCallback(async ({ name, email, password }) => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name?.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    await sendEmailVerification(cred.user);
    setFbUser(cred.user);
    return cred.user;
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth?.currentUser) throw new Error('Sign in first to resend verification email.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    const fresh = auth.currentUser;
    setFbUser({ ...fresh });
    if (fresh.emailVerified) {
      await loadProfile({ forceRefreshToken: true });
      return true;
    }
    return false;
  }, [loadProfile]);

  const sendPasswordReset = useCallback(async (email) => {
    if (!auth) throw new Error('Firebase is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const setupBusiness = useCallback(async ({ businessName, city, ownerName }) => {
    const res = await apiFetch('/api/businesses/setup', {
      method: 'POST',
      body: { businessName, city, ownerName },
    });
    if (res?.business?.id) {
      setStoredBusinessId(res.business.id);
    }
    await loadProfile({ forceRefreshToken: true, businessId: res?.business?.id });
    return res;
  }, [loadProfile]);

  const switchBusiness = useCallback(async (businessId) => {
    setStoredBusinessId(businessId);
    return loadProfile({ businessId });
  }, [loadProfile]);

  // Signs out after 30 minutes without any activity, then returns to the sign-in page with a note.
  useEffect(() => {
    if (!fbUser || !profile) return undefined;
    const LIMIT = 30 * 60_000;
    let timer;
    const expire = () => {
      try { sessionStorage.setItem('bizora_idle', '1'); } catch { /* the note is optional */ }
      firebaseSignOut(auth).finally(() => {
        setStoredBusinessId('');
        writeCachedProfile(null);
        window.location.replace('/login');
      });
    };
    const reset = () => { window.clearTimeout(timer); timer = window.setTimeout(expire, LIMIT); };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'focus'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { window.clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [fbUser, profile]);

  const signOut = useCallback(async () => {
    setStoredBusinessId('');
    writeCachedProfile(null);
    setProfile(null);
    setProfileError('');
    if (auth) await firebaseSignOut(auth);
    setFbUser(null);
  }, []);

  const value = {
    isFirebaseConfigured,
    fbUser,
    profile,
    authReady,
    profileLoading,
    profileError,
    signInEmail,
    signInGoogle,
    registerOwner,
    resendVerification,
    refreshVerificationStatus,
    sendPasswordReset,
    setupBusiness,
    switchBusiness,
    reloadProfile: loadProfile,
    signOut,
    activeBusinessId: profile?.activeMembership?.businessId || getStoredBusinessId() || '',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
