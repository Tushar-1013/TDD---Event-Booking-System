-- 001_init: core schema for the Event Ticket Booking System.
-- UUID primary keys use gen_random_uuid() (built in since PostgreSQL 13).

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Emails are unique ignoring case ("Jane@x.com" == "jane@x.com").
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code      VARCHAR(50)   NOT NULL CHECK (btrim(event_code) <> ''),
  name            VARCHAR(200)  NOT NULL CHECK (btrim(name) <> ''),
  venue           VARCHAR(200)  NOT NULL CHECK (btrim(venue) <> ''),
  -- Free text (concert, conference, sports, theatre, ...): new categories need no migration.
  category        VARCHAR(50)   NOT NULL CHECK (btrim(category) <> ''),
  event_date      TIMESTAMPTZ   NOT NULL,
  ticket_price    NUMERIC(10,2) NOT NULL CHECK (ticket_price >= 0),
  -- The >= 0 check makes overselling impossible even if application logic is bypassed.
  seats_available INTEGER       NOT NULL CHECK (seats_available >= 0),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  -- Soft delete: keeps booking history intact and is reversible.
  deleted_at      TIMESTAMPTZ
);

-- Event codes are unique (ignoring case) among live events; a deleted event frees its code.
CREATE UNIQUE INDEX events_code_unique ON events (upper(event_code)) WHERE deleted_at IS NULL;

-- Support listing upcoming events and the search filters (date range, category, price range).
CREATE INDEX events_date_idx     ON events (event_date)   WHERE deleted_at IS NULL;
CREATE INDEX events_category_idx ON events (category)     WHERE deleted_at IS NULL;
CREATE INDEX events_price_idx    ON events (ticket_price) WHERE deleted_at IS NULL;

CREATE TABLE bookings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- RESTRICT: bookings are history and must never vanish with their user or event.
  user_id      UUID          NOT NULL REFERENCES users (id)  ON DELETE RESTRICT,
  event_id     UUID          NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
  tickets      INTEGER       NOT NULL CHECK (tickets >= 1),
  -- Snapshot of ticket price at booking time x tickets; later price edits don't change it.
  total_price  NUMERIC(12,2) NOT NULL CHECK (total_price >= 0),
  booked_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
  status       VARCHAR(10)   NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  cancelled_at TIMESTAMPTZ,
  -- A booking has a cancellation timestamp if and only if it is cancelled.
  CONSTRAINT bookings_cancelled_consistency CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);

CREATE INDEX bookings_user_idx  ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_idx ON bookings (event_id);
