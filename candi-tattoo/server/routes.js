import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { pool, query } from './db.js';
import { setSession, clearSession, requireRole, sessionStillValid } from './auth.js';
import { WORK_DAYS, SLOT_TIMES, MAX_DAYS_AHEAD } from './config.js';

const router = Router();
const STUDIO_TZ = process.env.STUDIO_TIMEZONE || 'America/New_York';
const STATUSES = ['pending', 'confirmed', 'declined', 'completed', 'cancelled'];

// ---------- helpers ----------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new HttpError(400, msg);

const str = (v, { max = 200, required = false, name = 'Field' } = {}) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw bad(`${name} is required`);
  if (s.length > max) throw bad(`${name} is too long (max ${max} characters)`);
  return s || null;
};
const emailOf = (v) => {
  const e = str(v, { max: 200, required: true, name: 'Email' }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw bad('Please enter a valid email');
  return e;
};
const passwordOf = (v, name = 'Password') => {
  const p = typeof v === 'string' ? v : '';
  if (p.length < 8) throw bad(`${name} must be at least 8 characters`);
  if (p.length > 128) throw bad(`${name} is too long (max 128 characters)`);
  return p;
};
// Used when an account isn't found, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);
const isRealDate = (d) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return false;
  const x = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d;
};
const MAX_ACTIVE_REQUESTS = 3;
const normCode = (v) => (typeof v === 'string' ? v.trim().toUpperCase().replace(/\s+/g, '') : '');

function todayInStudio() {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: STUDIO_TZ }).format(new Date());
}
function checkBookableDate(date) {
  if (!date) throw bad('Pick a date');
  if (!isRealDate(date)) throw bad('That is not a valid date');
  const d = new Date(`${date}T12:00:00Z`);
  const today = new Date(`${todayInStudio()}T12:00:00Z`);
  const diffDays = Math.round((d - today) / 86400000);
  if (diffDays < 1) throw bad('Appointments must be booked at least one day ahead');
  if (diffDays > MAX_DAYS_AHEAD) throw bad(`Appointments can be booked up to ${MAX_DAYS_AHEAD} days ahead`);
  if (!WORK_DAYS.includes(d.getUTCDay())) throw bad('Candi is not tattooing on that day');
}

const customerPublic = (c) => ({
  id: c.id,
  customerCode: c.customer_code,
  firstName: c.first_name,
  lastName: c.last_name,
  email: c.email,
  phone: c.phone,
  createdAt: c.created_at,
});

const bookingPublic = (b, { includeDesign = false, staffView = false } = {}) => ({
  id: b.id,
  date: b.appt_date,
  time: b.appt_time,
  description: b.description,
  size: b.size,
  colorStyle: b.color_style,
  budget: b.budget,
  status: b.status,
  ...(staffView ? { staffNotes: b.staff_notes } : {}),
  customerMessage: b.customer_message ?? null,
  createdAt: b.created_at,
  updatedAt: b.updated_at,
  placementCount: b.design_data?.placements?.length ?? b.placement_count ?? 0,
  ...(includeDesign ? { designData: b.design_data } : {}),
  ...(b.customer_code
    ? { customer: { customerCode: b.customer_code, firstName: b.first_name, lastName: b.last_name, email: b.email, phone: b.phone } }
    : {}),
});

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const isVec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n) && Math.abs(n) < 10);

// Validates what the 3D body designer sends: the design images and where each is placed.
function cleanDesignData(dd) {
  if (dd == null) return null;
  if (typeof dd !== 'object') throw bad('Invalid design data');
  const designs = Array.isArray(dd.designs) ? dd.designs : [];
  const placements = Array.isArray(dd.placements) ? dd.placements : [];
  if (designs.length > 6) throw bad('Up to 6 designs per booking');
  if (placements.length > 15) throw bad('Up to 15 placements per booking');
  const ids = new Set();
  const cleanDesigns = designs.map((d) => {
    const id = String(d.id || '').slice(0, 40);
    if (!id || !DATA_URL.test(d.image || '') || d.image.length > 2_000_000) throw bad('One of the design images is invalid or too large');
    ids.add(id);
    return { id, name: String(d.name || 'Design').slice(0, 80), image: d.image };
  });
  const cleanPlacements = placements.map((p) => {
    if (!ids.has(String(p.designId)) || !isVec3(p.point) || !isVec3(p.normal)) throw bad('Invalid design placement');
    const size = Number(p.size);
    const rotation = Number(p.rotation) || 0;
    if (!(size > 0.01 && size < 1)) throw bad('Invalid design size');
    const len = Math.hypot(...p.normal);
    if (len < 0.01) throw bad('Invalid design placement');
    return {
      designId: String(p.designId),
      part: String(p.part || '').slice(0, 40),
      point: p.point,
      normal: p.normal.map((n) => Math.round((n / len) * 10000) / 10000),
      size,
      rotation,
      note: String(p.note || '').slice(0, 200),
    };
  });
  if (!cleanPlacements.length && !cleanDesigns.length) return null;
  return { designs: cleanDesigns, placements: cleanPlacements };
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

// ---------- auth ----------
router.post('/auth/register', authLimiter, async (req, res) => {
  const firstName = str(req.body.firstName, { max: 60, required: true, name: 'First name' });
  const lastName = str(req.body.lastName, { max: 60, required: true, name: 'Last name' });
  const email = emailOf(req.body.email);
  const phone = str(req.body.phone, { max: 30, name: 'Phone' });
  const password = passwordOf(req.body.password);

  const exists = await query('SELECT 1 FROM customers WHERE email = $1', [email]);
  if (exists.rowCount) throw new HttpError(409, 'An account with that email already exists. Try logging in.');

  const hash = await bcrypt.hash(password, 12);
  // Customer IDs look like CT-48213. Retry in the rare case of a collision.
  for (let i = 0; i < 10; i++) {
    const code = `CT-${Math.floor(10000 + Math.random() * 90000)}`;
    try {
      const { rows } = await query(
        `INSERT INTO customers (customer_code, first_name, last_name, email, phone, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [code, firstName, lastName, email, phone, hash]
      );
      setSession(res, { role: 'customer', id: rows[0].id });
      return res.status(201).json({ role: 'customer', customer: customerPublic(rows[0]) });
    } catch (e) {
      if (e.code !== '23505' || !String(e.constraint).includes('customer_code')) throw e;
    }
  }
  throw new Error('Could not generate a customer ID');
});

router.post('/auth/login', authLimiter, async (req, res) => {
  // Customers can log in with their email OR their customer ID.
  const login = String(req.body.login || '').trim();
  const password = String(req.body.password || '');
  const { rows } = await query('SELECT * FROM customers WHERE lower(email) = lower($1) OR customer_code = $2', [login, normCode(login)]);
  const c = rows[0];
  const ok = await bcrypt.compare(password, c ? c.password_hash : DUMMY_HASH);
  if (!c || !ok) throw new HttpError(401, 'Wrong email/ID or password');
  setSession(res, { role: 'customer', id: c.id });
  res.json({ role: 'customer', customer: customerPublic(c) });
});

router.post('/auth/staff/login', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const { rows } = await query('SELECT * FROM staff WHERE email = $1', [email]);
  const s = rows[0];
  const ok = await bcrypt.compare(password, s ? s.password_hash : DUMMY_HASH);
  if (!s || !ok) throw new HttpError(401, 'Wrong email or password');
  setSession(res, { role: 'staff', id: s.id });
  res.json({ role: 'staff', staff: { id: s.id, name: s.name, email: s.email } });
});

router.post('/auth/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get('/auth/me', async (req, res) => {
  if (req.user && !(await sessionStillValid(req.user))) {
    clearSession(res);
    return res.json({ role: null });
  }
  if (req.user?.role === 'customer') {
    const { rows } = await query('SELECT * FROM customers WHERE id = $1', [req.user.id]);
    if (rows[0]) return res.json({ role: 'customer', customer: customerPublic(rows[0]) });
  }
  if (req.user?.role === 'staff') {
    const { rows } = await query('SELECT id, name, email FROM staff WHERE id = $1', [req.user.id]);
    if (rows[0]) return res.json({ role: 'staff', staff: rows[0] });
  }
  res.json({ role: null });
});

// ---------- public: availability + customer ID check ----------
router.get('/availability', async (req, res) => {
  const date = String(req.query.date || '');
  try {
    checkBookableDate(date);
  } catch (e) {
    return res.json({ date, open: false, reason: e.message, slots: [] });
  }
  const { rows } = await query(
    `SELECT appt_time FROM bookings WHERE appt_date = $1 AND status IN ('pending','confirmed')`,
    [date]
  );
  const taken = new Set(rows.map((r) => r.appt_time));
  res.json({ date, open: true, slots: SLOT_TIMES.map((t) => ({ time: t, available: !taken.has(t) })) });
});

// The next open days that still have at least one free slot (for quick picking in the booking form).
router.get('/availability/next', async (req, res) => {
  const count = Math.min(Number(req.query.count) || 8, 20);
  const today = new Date(`${todayInStudio()}T12:00:00Z`);
  const end = new Date(today);
  end.setUTCDate(end.getUTCDate() + MAX_DAYS_AHEAD);
  const { rows } = await query(
    `SELECT appt_date, count(*)::int AS n FROM bookings
      WHERE appt_date > $1 AND appt_date <= $2 AND status IN ('pending','confirmed') GROUP BY appt_date`,
    [today.toISOString().slice(0, 10), end.toISOString().slice(0, 10)]
  );
  const taken = Object.fromEntries(rows.map((r) => [r.appt_date, r.n]));
  const days = [];
  const d = new Date(today);
  for (let i = 1; i <= MAX_DAYS_AHEAD && days.length < count; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    const free = SLOT_TIMES.length - (taken[iso] || 0);
    if (WORK_DAYS.includes(d.getUTCDay()) && free > 0) days.push({ date: iso, free });
  }
  res.json({ days });
});

router.get('/schedule', (_req, res) => {
  res.json({ workDays: WORK_DAYS, slotTimes: SLOT_TIMES, maxDaysAhead: MAX_DAYS_AHEAD, today: todayInStudio() });
});

// Booking with a customer ID: confirm the ID + email belong together before the form continues.
const idLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });
router.post('/customers/verify-id', idLimiter, async (req, res) => {
  const code = normCode(req.body.customerCode);
  const email = String(req.body.email || '').trim().toLowerCase();
  const { rows } = await query('SELECT * FROM customers WHERE customer_code = $1 AND email = $2', [code, email]);
  if (!rows[0]) throw new HttpError(404, "We couldn't find that customer ID with that email");
  res.json({ customerCode: rows[0].customer_code, firstName: rows[0].first_name });
});

// ---------- bookings (customers) ----------
router.post('/bookings', idLimiter, async (req, res) => {
  let customerId;
  if (req.user?.role === 'customer') {
    customerId = req.user.id;
  } else {
    // Not logged in: the customer ID + email identify who is booking.
    const code = normCode(req.body.customerCode);
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!code) throw bad('Enter your customer ID, or log in');
    const { rows } = await query('SELECT id FROM customers WHERE customer_code = $1 AND email = $2', [code, email]);
    if (!rows[0]) throw new HttpError(404, "We couldn't find that customer ID with that email");
    customerId = rows[0].id;
  }

  const date = String(req.body.date || '');
  checkBookableDate(date);
  const time = String(req.body.time || '');
  if (!SLOT_TIMES.includes(time)) throw bad('Pick an appointment time');
  const description = str(req.body.description, { max: 2000, required: true, name: 'Tattoo description' });
  const size = str(req.body.size, { max: 60, name: 'Size' });
  const colorStyle = str(req.body.colorStyle, { max: 60, name: 'Color style' });
  const budget = str(req.body.budget, { max: 60, name: 'Budget' });
  const designData = cleanDesignData(req.body.designData);

  const active = await query(
    `SELECT count(*)::int AS n FROM bookings WHERE customer_id = $1 AND status = 'pending' AND appt_date >= $2`,
    [customerId, todayInStudio()]
  );
  if (active.rows[0].n >= MAX_ACTIVE_REQUESTS) {
    throw new HttpError(429, `You already have ${MAX_ACTIVE_REQUESTS} requests waiting for Candi. Please wait for her to reply, or cancel one from your account.`);
  }

  try {
    const { rows } = await query(
      `INSERT INTO bookings (customer_id, appt_date, appt_time, description, size, color_style, budget, design_data)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [customerId, date, time, description, size, colorStyle, budget, designData]
    );
    res.status(201).json({ booking: bookingPublic(rows[0]) });
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Sorry, that time was just taken. Please pick another.');
    throw e;
  }
});

router.get('/me/bookings', requireRole('customer'), async (req, res) => {
  const { rows } = await query(
    `SELECT id, appt_date, appt_time, description, size, color_style, budget, status, customer_message, created_at, updated_at,
            jsonb_array_length(COALESCE(design_data->'placements','[]'::jsonb)) AS placement_count
       FROM bookings WHERE customer_id = $1 ORDER BY appt_date DESC, appt_time DESC`,
    [req.user.id]
  );
  res.json({ bookings: rows.map((b) => bookingPublic(b)) });
});

router.get('/me/bookings/:id', requireRole('customer'), async (req, res) => {
  const { rows } = await query('SELECT * FROM bookings WHERE id = $1 AND customer_id = $2', [Number(req.params.id) || 0, req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'Booking not found');
  res.json({ booking: bookingPublic(rows[0], { includeDesign: true }) });
});

router.post('/me/bookings/:id/cancel', requireRole('customer'), async (req, res) => {
  const { rows } = await query(
    `UPDATE bookings SET status = 'cancelled', updated_at = now()
      WHERE id = $1 AND customer_id = $2 AND status IN ('pending','confirmed') RETURNING *`,
    [Number(req.params.id) || 0, req.user.id]
  );
  if (!rows[0]) throw new HttpError(404, 'That booking cannot be cancelled');
  res.json({ booking: bookingPublic(rows[0]) });
});

router.patch('/me', requireRole('customer'), async (req, res) => {
  const firstName = str(req.body.firstName, { max: 60, required: true, name: 'First name' });
  const lastName = str(req.body.lastName, { max: 60, required: true, name: 'Last name' });
  const phone = str(req.body.phone, { max: 30, name: 'Phone' });
  const { rows } = await query(
    'UPDATE customers SET first_name = $1, last_name = $2, phone = $3 WHERE id = $4 RETURNING *',
    [firstName, lastName, phone, req.user.id]
  );
  res.json({ customer: customerPublic(rows[0]) });
});

// Change password (customers and staff). Signs out other devices, keeps this one logged in.
async function changePassword(req, res, table) {
  const current = String(req.body.currentPassword || '');
  const next = passwordOf(req.body.newPassword, 'New password');
  const { rows } = await query(`SELECT password_hash FROM ${table} WHERE id = $1`, [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(current, rows[0].password_hash))) throw bad('Your current password is not right');
  await query(`UPDATE ${table} SET password_hash = $1, password_changed_at = now() WHERE id = $2`, [
    await bcrypt.hash(next, 12),
    req.user.id,
  ]);
  setSession(res, { role: req.user.role, id: req.user.id });
  res.json({ ok: true });
}
router.post('/me/password', authLimiter, requireRole('customer'), (req, res) => changePassword(req, res, 'customers'));

// ---------- staff (Candi) ----------
const staff = Router();
staff.use(requireRole('staff'));

const BOOKING_LIST_SQL = `
  SELECT b.id, b.appt_date, b.appt_time, b.description, b.size, b.color_style, b.budget, b.status, b.staff_notes, b.customer_message,
         b.created_at, b.updated_at,
         jsonb_array_length(COALESCE(b.design_data->'placements','[]'::jsonb)) AS placement_count,
         c.customer_code, c.first_name, c.last_name, c.email, c.phone
    FROM bookings b JOIN customers c ON c.id = b.customer_id`;

staff.post('/password', authLimiter, (req, res) => changePassword(req, res, 'staff'));

// Change the name shown on the dashboard ("Hi ...").
staff.patch('/me', async (req, res) => {
  const name = str(req.body.name, { max: 60, required: true, name: 'Name' });
  const { rows } = await query('UPDATE staff SET name = $1 WHERE id = $2 RETURNING id, name, email', [name, req.user.id]);
  res.json({ staff: rows[0] });
});

staff.get('/stats', async (_req, res) => {
  const today = todayInStudio();
  const { rows } = await query(
    `SELECT
       count(*) FILTER (WHERE status = 'pending')::int AS pending,
       count(*) FILTER (WHERE status = 'confirmed' AND appt_date >= $1)::int AS upcoming,
       count(*) FILTER (WHERE status = 'confirmed' AND appt_date = $1)::int AS today,
       (SELECT count(*)::int FROM customers) AS customers
     FROM bookings`,
    [today]
  );
  res.json({ ...rows[0], todayDate: today });
});

staff.get('/bookings', async (req, res) => {
  const params = [];
  const where = [];
  if (STATUSES.includes(req.query.status)) {
    params.push(req.query.status);
    where.push(`b.status = $${params.length}`);
  }
  if (req.query.when === 'upcoming') {
    params.push(todayInStudio());
    where.push(`b.appt_date >= $${params.length}`);
  }
  if (req.query.when === 'today') {
    params.push(todayInStudio());
    where.push(`b.appt_date = $${params.length}`);
  }
  const q = String(req.query.q || '').trim();
  if (q) {
    params.push(`%${q}%`);
    const p = `$${params.length}`;
    where.push(`(c.customer_code ILIKE ${p} OR c.first_name ILIKE ${p} OR c.last_name ILIKE ${p} OR c.email ILIKE ${p} OR b.description ILIKE ${p})`);
  }
  const sql = `${BOOKING_LIST_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY b.appt_date ${req.query.status || req.query.when ? 'ASC' : 'DESC'}, b.appt_time ASC LIMIT 300`;
  const { rows } = await query(sql, params);
  res.json({ bookings: rows.map((b) => bookingPublic(b, { staffView: true })) });
});

staff.get('/bookings/:id', async (req, res) => {
  const { rows } = await query(
    `SELECT b.*, c.customer_code, c.first_name, c.last_name, c.email, c.phone
       FROM bookings b JOIN customers c ON c.id = b.customer_id WHERE b.id = $1`,
    [Number(req.params.id) || 0]
  );
  if (!rows[0]) throw new HttpError(404, 'Booking not found');
  res.json({ booking: bookingPublic(rows[0], { includeDesign: true, staffView: true }) });
});

staff.patch('/bookings/:id', async (req, res) => {
  const sets = [];
  const params = [];
  if (req.body.status !== undefined) {
    if (!STATUSES.includes(req.body.status)) throw bad('Invalid status');
    params.push(req.body.status);
    sets.push(`status = $${params.length}`);
  }
  if (req.body.staffNotes !== undefined) {
    params.push(str(req.body.staffNotes, { max: 4000, name: 'Notes' }));
    sets.push(`staff_notes = $${params.length}`);
  }
  if (req.body.customerMessage !== undefined) {
    params.push(str(req.body.customerMessage, { max: 1000, name: 'Message' }));
    sets.push(`customer_message = $${params.length}`);
  }
  if (req.body.date !== undefined || req.body.time !== undefined) {
    if (!isRealDate(req.body.date) || !SLOT_TIMES.includes(req.body.time)) throw bad('Pick a valid date and time');
    params.push(req.body.date, req.body.time);
    sets.push(`appt_date = $${params.length - 1}`, `appt_time = $${params.length}`);
  }
  if (!sets.length) throw bad('Nothing to update');
  params.push(Number(req.params.id) || 0);
  try {
    const { rows } = await query(
      `UPDATE bookings SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING id`,
      params
    );
    if (!rows[0]) throw new HttpError(404, 'Booking not found');
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Another active booking already holds that date and time');
    throw e;
  }
  const { rows } = await query(`${BOOKING_LIST_SQL} WHERE b.id = $1`, [Number(req.params.id)]);
  res.json({ booking: bookingPublic(rows[0], { staffView: true }) });
});

staff.get('/customers', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const { rows } = await query(
    `SELECT c.*, count(b.id)::int AS booking_count, max(b.appt_date) AS last_booking
       FROM customers c LEFT JOIN bookings b ON b.customer_id = c.id
      WHERE $1 = '' OR c.customer_code ILIKE $2 OR c.first_name ILIKE $2 OR c.last_name ILIKE $2 OR c.email ILIKE $2
      GROUP BY c.id ORDER BY c.created_at DESC LIMIT 300`,
    [q, `%${q}%`]
  );
  res.json({
    customers: rows.map((c) => ({ ...customerPublic(c), bookingCount: c.booking_count, lastBooking: c.last_booking })),
  });
});

staff.get('/customers/:code', async (req, res) => {
  const { rows } = await query('SELECT * FROM customers WHERE customer_code = $1', [normCode(req.params.code)]);
  if (!rows[0]) throw new HttpError(404, 'No customer with that ID');
  const bookings = await query(`${BOOKING_LIST_SQL} WHERE c.id = $1 ORDER BY b.appt_date DESC`, [rows[0].id]);
  res.json({ customer: customerPublic(rows[0]), bookings: bookings.rows.map((b) => bookingPublic(b, { staffView: true })) });
});

// Candi can give a customer a temporary password if they forget theirs (there is no email service yet).
staff.post('/customers/:code/reset-password', async (req, res) => {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const temp = Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => alphabet[n % alphabet.length]).join('');
  const { rowCount } = await query(
    'UPDATE customers SET password_hash = $1, password_changed_at = now() WHERE customer_code = $2',
    [await bcrypt.hash(temp, 12), normCode(req.params.code)]
  );
  if (!rowCount) throw new HttpError(404, 'No customer with that ID');
  res.json({ temporaryPassword: temp });
});

router.use('/staff', staff);

router.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
router.use((err, _req, res, _next) => {
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Upload too large. Try smaller design images.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

export default router;
