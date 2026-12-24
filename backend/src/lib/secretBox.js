// AES-256-GCM encryption for integration keys saved from the frontend.
import crypto from 'node:crypto';

function masterKey() {
  const explicit = process.env.APP_ENCRYPTION_KEY;
  // Without a dedicated key, derive one from the Firebase service key so saving works out of the box.
  // Rotating that Firebase key then makes saved integration keys unreadable, so APP_ENCRYPTION_KEY is preferred.
  const material = explicit || process.env.FIREBASE_PRIVATE_KEY;
  if (!material) return null;
  return Buffer.from(crypto.hkdfSync('sha256', material, 'bizora-integrations', 'secret-box-v1', 32));
}

export const canEncrypt = () => Boolean(masterKey());
export const usesDedicatedKey = () => Boolean(process.env.APP_ENCRYPTION_KEY);

/** context (business + key name) is authenticated, so a cipher text cannot be moved to another tenant. */
export function encryptSecret(plain, context) {
  const key = masterKey();
  if (!key) throw Object.assign(new Error('Set APP_ENCRYPTION_KEY on the server before saving secret keys.'), { status: 503 });
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}

/** Returns null when the value cannot be read (wrong key, tampering), so the UI asks for it again. */
export function decryptSecret(boxed, context) {
  try {
    const [version, iv, tag, data] = String(boxed).split('.');
    const key = masterKey();
    if (version !== 'v1' || !key) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
    d.setAAD(Buffer.from(context));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
