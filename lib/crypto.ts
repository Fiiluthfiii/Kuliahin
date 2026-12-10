import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

// Enkripsi rahasia pengguna (link Moodle, token Google) sebelum disimpan: AES-256-GCM,
// dengan kunci turunan NEXTAUTH_SECRET yang berbeda untuk tiap `purpose`.
function encryptionKey(purpose: string): Buffer {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET belum diatur');
  return Buffer.from(hkdfSync('sha256', secret, '', purpose, 32));
}

export function encrypt(text: string, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(purpose), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

// null bila data rusak atau NEXTAUTH_SECRET sudah diganti
export function decrypt(value: string, purpose: string): string | null {
  const key = encryptionKey(purpose);
  try {
    const bytes = Buffer.from(value, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
