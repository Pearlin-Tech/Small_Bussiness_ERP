import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

function normalizePrivateKey(raw) {
  if (!raw) return undefined;
  let key = raw.trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n');
  if (!key.includes('BEGIN PRIVATE KEY')) {
    key = `-----BEGIN PRIVATE KEY-----\n${key.replace(/^\n+|\n+$/g, '')}\n-----END PRIVATE KEY-----\n`;
  }
  return key;
}

const privateKey = normalizePrivateKey(rawPrivateKey);

export const isFirebaseAdminConfigured = Boolean(projectId && clientEmail && privateKey);

if (isFirebaseAdminConfigured && !getApps().length) {
  initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
}

export const firebaseAuth = isFirebaseAdminConfigured ? getAuth() : null;
