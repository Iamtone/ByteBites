import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// pg returns DATE columns as JS Dates by default; keep them as plain "YYYY-MM-DD" strings.
pg.types.setTypeParser(1082, (v) => v);

const connectionString = process.env.DATABASE_URL || 'postgres://postgres@localhost:5432/candi';
const needsSsl = /sslmode=require/.test(connectionString) || process.env.DATABASE_SSL === 'true';

export const pool = new pg.Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
});

// A dropped idle connection should not crash the whole site.
pool.on('error', (err) => console.error('[db] idle client error', err.message));

export const query = (text, params) => pool.query(text, params);

export async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);

  // Create Candi's staff account the first time the app starts.
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM staff');
  if (rows[0].n === 0) {
    const email = (process.env.STAFF_EMAIL || 'candi@example.com').toLowerCase();
    const password = process.env.STAFF_PASSWORD || 'changeme123';
    if (process.env.NODE_ENV === 'production' && (!process.env.STAFF_PASSWORD || password.length < 10)) {
      throw new Error('Set STAFF_EMAIL and a STAFF_PASSWORD of at least 10 characters before the first production start');
    }
    if (!process.env.STAFF_PASSWORD) {
      console.warn(`[db] STAFF_PASSWORD not set: created staff login ${email} / ${password}. Set STAFF_EMAIL and STAFF_PASSWORD in production.`);
    }
    await pool.query('INSERT INTO staff (name, email, password_hash) VALUES ($1, $2, $3)', [
      process.env.STAFF_NAME || 'Candi',
      email,
      await bcrypt.hash(password, 12),
    ]);
    console.log(`[db] Staff account created for ${email}`);
  }
}
