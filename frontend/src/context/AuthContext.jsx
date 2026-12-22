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

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [fbUser, setFbUser] = useState(null);
  const [profile, setProfile] = useState(null); // response from GET /api/me
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  const loadProfile = useCallback(async ({ forceRefreshToken = false, businessId } = {}) => {
    if (!auth?.currentUser) {
      setProfile(null);
      setProfileError('');
      return null;
    }
    if (!auth.currentUser.emailVerified) {
      setProfile(null);
      setProfileError('');
      return null;
    }

    setProfileLoading(true);
    setProfileError('');
    try {
      const data = await apiFetch('/api/me', { forceRefreshToken, businessId });
      if (data?.activeMembership?.businessId) {
        setStoredBusinessId(data.activeMembership.businessId);
      }
      setProfile(data);
      return data;
    } catch (err) {
      setProfileError(err.message || 'Could not load your business account.');
      setProfile(null);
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
        await loadProfile();
      } else {
        setProfile(null);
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

  const signOut = useCallback(async () => {
    setStoredBusinessId('');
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
