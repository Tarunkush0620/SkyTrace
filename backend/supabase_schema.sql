-- SKYTRACE Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor (Mumbai / South Asia region recommended)

CREATE TABLE IF NOT EXISTS aircraft_metadata (
  icao24 TEXT PRIMARY KEY,
  registration TEXT,
  manufacturer TEXT,
  aircraft_model TEXT,
  operator TEXT,
  operator_type TEXT,
  aircraft_type TEXT,
  verified BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  icao24 TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, icao24)
);

CREATE TABLE IF NOT EXISTS aircraft_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  icao24 TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  altitude DOUBLE PRECISION,
  velocity DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS aircraft_history_icao_idx
  ON aircraft_history(icao24, recorded_at DESC);

CREATE INDEX IF NOT EXISTS aircraft_history_time_idx
  ON aircraft_history(recorded_at DESC);

ALTER TABLE aircraft_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE aircraft_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read verified metadata"
  ON aircraft_metadata
  FOR SELECT
  USING (verified = TRUE);

CREATE POLICY "Users manage own favorites"
  ON user_favorites
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public read aircraft history"
  ON aircraft_history
  FOR SELECT
  USING (TRUE);
