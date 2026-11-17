import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import type { User } from '@prisma/client';
import { db } from './db';
import { hashToken } from './crypto';
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function requireOrigin(request: Request) {
  const expected = process.env.APP_URL;
  if (!expected || request.headers.get('origin') !== new URL(expected).origin) throw new HttpError(403, 'Request origin is not allowed');
}
export async function readJson(request: Request) {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new HttpError(415, 'JSON is required');
  const text = await request.text();
  if (Buffer.byteLength(text) > 24_000) throw new HttpError(413, 'Request is too large');
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'Invalid JSON'); }
}
export async function rateLimit(key: string, maximum = 20, windowMs = 15 * 60_000) {
  const id = hashToken(key);
  const expiresAt = new Date(Date.now() + windowMs);
  const result = await db.$queryRaw<{count: number}[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt") VALUES (${id}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" < NOW() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" < NOW() THEN ${expiresAt} ELSE "RateLimit"."expiresAt" END
    RETURNING "count"`;
  if (result[0].count > maximum) throw new HttpError(429, 'Too many attempts. Try again later.');
}
export async function startSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await db.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 8 * 3600_000) } });
  (await cookies()).set('bytebites_session', token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.APP_URL?.startsWith('https://'), path: '/', maxAge: 8 * 3600,
  });
}
export async function currentUser() {
  const token = (await cookies()).get('bytebites_session')?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!session || session.expiresAt <= new Date()) return null;
  return session.user;
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new HttpError(401, 'Please sign in');
  return user;
}
export function requireStaff(user: User) {
  if (user.role !== 'STAFF') throw new HttpError(403, 'Employee access required');
}
export function publicUser(user: User) { return { id: user.id, name: user.name, email: user.email, role: user.role }; }
export async function audit(actorId: string, action: string, targetId: string) {
  await db.auditEvent.create({ data: { actorId, action, targetId } });
}
