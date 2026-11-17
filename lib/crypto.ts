import { createCipheriv, createDecipheriv, randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
const scrypt = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) => {
  scryptCallback(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, key) => {
    if (error) reject(error); else resolve(key);
  });
});
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt);
  return `scrypt-131072:${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, salt, hash] = encoded.split(':');
  if (algorithm !== 'scrypt-131072' || !salt || !hash || hash.length !== 128) return false;
  const key = await scrypt(password, salt);
  return timingSafeEqual(Buffer.from(hash, 'hex'), key);
}
function encryptionKey() {
  const key = Buffer.from(process.env.DATA_ENCRYPTION_KEY || '', 'base64');
  if (key.length !== 32) throw new Error('DATA_ENCRYPTION_KEY must contain a base64 encoded 32-byte key');
  return key;
}
export function encrypt(value: unknown, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}
export function decrypt<T>(value: string, context: string): T {
  const [version, iv, tag, data] = value.split('.');
  if (version !== 'v1') throw new Error('Unsupported encryption version');
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64'));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(Buffer.from(tag, 'base64'));
  return JSON.parse(Buffer.concat([cipher.update(Buffer.from(data, 'base64')), cipher.final()]).toString());
}
