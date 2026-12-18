-- Candi Tattoo database schema. Safe to run repeatedly.
CREATE TABLE IF NOT EXISTS staff (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id            SERIAL PRIMARY KEY,
  customer_code TEXT NOT NULL UNIQUE,          -- the ID customers use when booking, e.g. CT-4821
  first_name    TEXT NOT NULL,
  last_name     TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id             SERIAL PRIMARY KEY,
  customer_id    INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  appt_date      DATE NOT NULL,
  appt_time      TEXT NOT NULL,                -- slot start, "HH:MM"
  description    TEXT NOT NULL,
  size           TEXT,
  color_style    TEXT,
  budget         TEXT,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','confirmed','declined','completed','cancelled')),
  staff_notes    TEXT,
  design_data    JSONB,                        -- uploaded designs + where they sit on the 3D body
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bookings_customer_idx ON bookings(customer_id);
CREATE INDEX IF NOT EXISTS bookings_date_idx ON bookings(appt_date);
-- No two active bookings may hold the same slot.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_slot_unique
  ON bookings(appt_date, appt_time) WHERE status IN ('pending','confirmed');

-- Added in quality pass: lets a password change sign out older sessions.
ALTER TABLE staff     ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE customers ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now();
-- A message from Candi that the customer can see (e.g. deposit details, what to bring).
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_message TEXT;

-- One-time rename (2026-12): the artist's display name changed from Chrissy to Candi.
UPDATE staff SET name = 'Candi' WHERE name = 'Chrissy';
