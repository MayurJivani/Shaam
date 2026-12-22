-- Reverie schema. Run by the server on boot (idempotent) and by the postgres container on first start.
CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  touched TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS decks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cards JSONB NOT NULL,
  created TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  card JSONB NOT NULL,
  created TIMESTAMPTZ NOT NULL DEFAULT now()
);
