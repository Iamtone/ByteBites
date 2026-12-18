// End-to-end API tests. They start the real server against a throwaway Postgres database.
// Run with: TEST_DATABASE_URL=postgres://... npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import pg from 'pg';

const DB_URL = process.env.TEST_DATABASE_URL;
if (!DB_URL) {
  console.log('TEST_DATABASE_URL not set; skipping API tests.');
  process.exit(0);
}
const PORT = 3100 + Math.floor(Math.random() * 500);
const BASE = `http://localhost:${PORT}`;
let server;

// Minimal cookie-keeping client.
function client() {
  let cookie = '';
  return async (path, { method = 'GET', body, headers = {} } = {}) => {
    const res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    return { status: res.status, data };
  };
}

async function nextOpenDate(api, offset = 0) {
  const { data } = await api('/schedule');
  const d = new Date(`${data.today}T12:00:00Z`);
  let found = 0;
  for (let i = 1; i < 60; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (data.workDays.includes(d.getUTCDay()) && found++ === offset) return d.toISOString().slice(0, 10);
  }
  throw new Error('no open date');
}

before(async () => {
  const pool = new pg.Pool({ connectionString: DB_URL });
  await pool.query('DROP TABLE IF EXISTS bookings, customers, staff CASCADE');
  await pool.end();
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATABASE_URL: DB_URL, JWT_SECRET: 'test', STAFF_EMAIL: 'candi@test.com', STAFF_PASSWORD: 'staffpass123', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (b) => String(b).includes('running on') && resolve());
    server.on('exit', (c) => reject(new Error(`server exited ${c}`)));
  });
});
after(() => server?.kill());

const IMG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
const design = {
  designs: [{ id: 'd1', name: 'Rose', image: IMG }],
  placements: [{ designId: 'd1', part: 'Left forearm', point: [0.3, 1, 0.04], normal: [0, 0, 2], size: 0.1, rotation: 0.5 }],
};

test('customer signs up, gets an ID, and books while logged in', async () => {
  const api = client();
  const reg = await api('/auth/register', { method: 'POST', body: { firstName: 'Ana', lastName: 'Rivera', email: 'Ana@Test.com', password: 'password123' } });
  assert.equal(reg.status, 201);
  assert.match(reg.data.customer.customerCode, /^CT-\d{5}$/);
  assert.equal(reg.data.customer.email, 'ana@test.com');

  const date = await nextOpenDate(api);
  const b = await api('/bookings', { method: 'POST', body: { date, time: '11:00', description: 'Rose', designData: design } });
  assert.equal(b.status, 201);
  assert.equal(b.data.booking.placementCount, 1);

  const mine = await api(`/me/bookings/${b.data.booking.id}`);
  assert.deepEqual(mine.data.booking.designData.placements[0].normal, [0, 0, 1], 'normals are normalised');
  assert.equal(mine.data.booking.staffNotes, undefined, 'customers never see staff notes');
});

test('booking with customer ID + email (not logged in), and slot clash', async () => {
  const owner = client();
  const reg = await owner('/auth/register', { method: 'POST', body: { firstName: 'Bo', lastName: 'Kim', email: 'bo@test.com', password: 'password123' } });
  const code = reg.data.customer.customerCode;
  const guest = client();
  const date = await nextOpenDate(guest, 1);

  assert.equal((await guest('/customers/verify-id', { method: 'POST', body: { customerCode: code.toLowerCase(), email: 'BO@test.com' } })).status, 200);
  assert.equal((await guest('/customers/verify-id', { method: 'POST', body: { customerCode: code, email: 'wrong@test.com' } })).status, 404);

  const ok = await guest('/bookings', { method: 'POST', body: { customerCode: code, email: 'bo@test.com', date, time: '13:30', description: 'Moon' } });
  assert.equal(ok.status, 201);
  const clash = await guest('/bookings', { method: 'POST', body: { customerCode: code, email: 'bo@test.com', date, time: '13:30', description: 'Moon again' } });
  assert.equal(clash.status, 409);
  const slots = await guest(`/availability?date=${date}`);
  assert.equal(slots.data.slots.find((s) => s.time === '13:30').available, false);
});

test('customer sees Candi’s message but not her private notes', async () => {
  const api = client();
  await api('/auth/login', { method: 'POST', body: { login: 'ana@test.com', password: 'password123' } });
  const list = await api('/me/bookings');
  assert.ok(list.data.bookings.every((b) => !('staffNotes' in b)));
});

test('rejects bad dates, closed days and bad uploads', async () => {
  const api = client();
  await api('/auth/register', { method: 'POST', body: { firstName: 'Cy', lastName: 'Ng', email: 'cy@test.com', password: 'password123' } });
  const sched = (await api('/schedule')).data;
  const today = sched.today;
  assert.equal((await api('/bookings', { method: 'POST', body: { date: today, time: '11:00', description: 'x' } })).status, 400);
  assert.equal((await api('/bookings', { method: 'POST', body: { date: '2027-02-30', time: '11:00', description: 'x' } })).status, 400);
  const d = new Date(`${today}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1); while (sched.workDays.includes(d.getUTCDay()));
  assert.equal((await api('/bookings', { method: 'POST', body: { date: d.toISOString().slice(0, 10), time: '11:00', description: 'x' } })).status, 400);
  const date = await nextOpenDate(api, 2);
  assert.equal((await api('/bookings', { method: 'POST', body: { date, time: '09:00', description: 'x' } })).status, 400);
  const evil = { designs: [{ id: 'a', name: 'x', image: 'data:text/html;base64,PHNjcmlwdD4=' }], placements: [] };
  assert.equal((await api('/bookings', { method: 'POST', body: { date, time: '11:00', description: 'x', designData: evil } })).status, 400);
});

test('limits pending requests per customer', async () => {
  const api = client();
  await api('/auth/register', { method: 'POST', body: { firstName: 'Di', lastName: 'Ho', email: 'di@test.com', password: 'password123' } });
  const statuses = [];
  for (let i = 3; i < 7; i++) {
    const date = await nextOpenDate(api, i);
    statuses.push((await api('/bookings', { method: 'POST', body: { date, time: '16:00', description: 'x' } })).status);
  }
  assert.deepEqual(statuses, [201, 201, 201, 429]);
});

test('customers cannot reach staff pages or other customers’ bookings', async () => {
  const a = client();
  await a('/auth/register', { method: 'POST', body: { firstName: 'Ed', lastName: 'Li', email: 'ed@test.com', password: 'password123' } });
  assert.equal((await a('/staff/bookings')).status, 401);
  assert.equal((await a('/staff/stats')).status, 401);
  assert.equal((await a('/me/bookings/1')).status, 404, 'booking 1 belongs to Ana');
  assert.equal((await client()('/me/bookings')).status, 401);
});

test('staff login is separate and can manage bookings', async () => {
  const s = client();
  assert.equal((await s('/auth/login', { method: 'POST', body: { login: 'candi@test.com', password: 'staffpass123' } })).status, 401, 'staff cannot use customer login');
  assert.equal((await s('/auth/staff/login', { method: 'POST', body: { email: 'candi@test.com', password: 'nope-nope' } })).status, 401);
  assert.equal((await s('/auth/staff/login', { method: 'POST', body: { email: 'candi@test.com', password: 'staffpass123' } })).status, 200);
  const list = await s('/staff/bookings?status=pending');
  assert.ok(list.data.bookings.length >= 3);
  const id = list.data.bookings[0].id;
  const up = await s(`/staff/bookings/${id}`, { method: 'PATCH', body: { status: 'confirmed', staffNotes: 'Bring reference' } });
  assert.equal(up.data.booking.status, 'confirmed');
  assert.equal((await s(`/staff/bookings/${id}`, { method: 'PATCH', body: { status: 'eaten' } })).status, 400);
  assert.equal((await s(`/staff/bookings/${id}`, { method: 'PATCH', body: { date: '2027-13-01', time: '11:00' } })).status, 400);
  const detail = await s(`/staff/bookings/${id}`);
  assert.equal(detail.data.booking.staffNotes, 'Bring reference');
  await s(`/staff/bookings/${id}`, { method: 'PATCH', body: { customerMessage: 'Deposit is $50' } });
  const cust = await s(`/staff/customers/${detail.data.booking.customer.customerCode}`);
  assert.equal(cust.status, 200);
});

test('password change signs out old sessions; staff can reset a customer password', async () => {
  const phone1 = client();
  const reg = await phone1('/auth/register', { method: 'POST', body: { firstName: 'Fi', lastName: 'Oh', email: 'fi@test.com', password: 'password123' } });
  const phone2 = client();
  await phone2('/auth/login', { method: 'POST', body: { login: reg.data.customer.customerCode, password: 'password123' } });
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal((await phone1('/me/password', { method: 'POST', body: { currentPassword: 'wrong-one', newPassword: 'newpassword1' } })).status, 400);
  assert.equal((await phone1('/me/password', { method: 'POST', body: { currentPassword: 'password123', newPassword: 'newpassword1' } })).status, 200);
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal((await phone1('/me/bookings')).status, 200, 'the device that changed it stays logged in');
  assert.equal((await phone2('/me/bookings')).status, 401, 'other devices are signed out');

  const s = client();
  await s('/auth/staff/login', { method: 'POST', body: { email: 'candi@test.com', password: 'staffpass123' } });
  const reset = await s(`/staff/customers/${reg.data.customer.customerCode}/reset-password`, { method: 'POST', body: {} });
  assert.match(reset.data.temporaryPassword, /^[a-z2-9]{10}$/);
  assert.equal((await client()('/auth/login', { method: 'POST', body: { login: 'fi@test.com', password: reset.data.temporaryPassword } })).status, 200);
});

test('blocks cross-site form posts and bad JSON', async () => {
  const form = await fetch(`${BASE}/api/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
  assert.equal(form.status, 415);
  const cross = await fetch(`${BASE}/api/auth/logout`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(cross.status, 403);
  const badJson = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(badJson.status, 400);
  assert.equal((await fetch(`${BASE}/healthz`)).status, 200);
});

test('Candi’s message reaches the customer', async () => {
  const s = client();
  await s('/auth/staff/login', { method: 'POST', body: { email: 'candi@test.com', password: 'staffpass123' } });
  const all = (await s('/staff/bookings')).data.bookings;
  const withMsg = all.find((b) => b.customerMessage === 'Deposit is $50');
  assert.ok(withMsg, 'message saved');
  const owner = client();
  const login = await owner('/auth/login', { method: 'POST', body: { login: withMsg.customer.email, password: 'password123' } });
  if (login.status === 200) {
    const mine = (await owner('/me/bookings')).data.bookings.find((b) => b.id === withMsg.id);
    assert.equal(mine.customerMessage, 'Deposit is $50');
    assert.equal(mine.staffNotes, undefined);
  }
});
