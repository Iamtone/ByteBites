# Candi Tattoo

Website, booking system and 3D design placement for Candi, tattoo artist.

- **Frontend:** React (Vite) + three.js for the 3D body
- **Backend:** Node.js + Express API (`server/`)
- **Database:** PostgreSQL (tables are created automatically on startup, see `server/schema.sql`)

## Features
- Customer accounts. Each customer gets a customer ID (e.g. `CT-48213`).
- Booking: logged-in customers book with their ID automatically; anyone can also book by entering their customer ID + email.
- 3D body: upload a design (or choose a flash design), click the body to place it, resize, rotate and add notes. Saved with the booking.
- Separate staff login for Candi (`/staff/login`): dashboard, review/confirm/decline/complete bookings, reschedule, private notes, customer lookup by ID, and a 3D view of every placement.
- Candi can leave a message the customer sees (e.g. deposit details), keep private notes they don't, and give a customer a temporary password if they forget theirs.
- "Or place it on" spot list so the 3D tool also works by keyboard or for anyone who finds clicking the body fiddly.
- Studio hours and time slots live in `server/config.js`.

## Security notes
- Passwords hashed with bcrypt; sessions are signed, httpOnly cookies (secure in production). Changing a password signs out other devices.
- Customers can only see their own bookings; staff routes require the staff login.
- JSON-only API with an Origin check (CSRF protection), Helmet security headers, rate limits on login/sign-up/booking.
- Uploaded designs must be PNG/JPEG/WEBP data, max ~2 MB each (the browser shrinks them first), max 4 uploads and 15 placements per booking.
- A database rule makes double-booking a slot impossible, even with simultaneous requests.

## Run locally
1. Install Node 20+ and PostgreSQL. Create a database: `createdb candi`
2. `cp .env.example .env` and adjust.
3. `npm install`
4. `npm run build && npm start` and open http://localhost:3000
   (or `npm run dev` for hot reload on http://localhost:5173)

Candi's staff account is created on first start from `STAFF_EMAIL` / `STAFF_PASSWORD` (in production the password must be at least 10 characters, and `JWT_SECRET` must be set).

## Tests
`TEST_DATABASE_URL=postgres://localhost/candi_test npm test` starts the real server against an empty test database and checks sign-up, booking by ID, double-booking, validation, access control, staff actions and password changes. **The test database is wiped each run, never point it at real data.**

## Deploy (Render)
`render.yaml` is a Render Blueprint. In Render choose **New > Blueprint**, select this repo, enter `STAFF_EMAIL` and `STAFF_PASSWORD`, and apply.
Note: Render's free Postgres expires after 30 days. Upgrade the database to a paid plan, or point `DATABASE_URL` at another Postgres host (add `?sslmode=require` for hosted providers such as Neon).
