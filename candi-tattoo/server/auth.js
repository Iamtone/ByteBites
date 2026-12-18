import jwt from 'jsonwebtoken';
import { query } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set in production');
}
const COOKIE = 'ct_session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

export function setSession(res, payload) {
  // iat (issued-at, seconds) is added by jsonwebtoken and compared with password_changed_at.
  const token = jwt.sign(payload, SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: MAX_AGE_MS });
}

export function clearSession(res) {
  res.clearCookie(COOKIE, cookieOptions());
}

// Reads the session cookie (if any) and puts { role, id, iat } on req.user.
export function readSession(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  req.user = null;
  if (token) {
    try {
      req.user = jwt.verify(token, SECRET);
    } catch {
      req.user = null;
    }
  }
  next();
}

// Checks the session still belongs to an existing account whose password hasn't changed since login.
export async function sessionStillValid(user) {
  if (!user || !['staff', 'customer'].includes(user.role)) return false;
  const table = user.role === 'staff' ? 'staff' : 'customers';
  const { rows } = await query(`SELECT password_changed_at FROM ${table} WHERE id = $1`, [user.id]);
  if (!rows[0]) return false;
  // 1s grace: iat has second precision.
  return user.iat * 1000 >= new Date(rows[0].password_changed_at).getTime() - 1000;
}

export const requireRole = (role) => async (req, res, next) => {
  const valid = req.user && (await sessionStillValid(req.user));
  // Only clear the cookie when the session itself is stale, not when e.g. a customer opens a staff URL.
  if (req.user && !valid) clearSession(res);
  if (!valid || req.user.role !== role) {
    return res.status(401).json({ error: role === 'staff' ? 'Staff login required' : 'Please log in' });
  }
  next();
};
