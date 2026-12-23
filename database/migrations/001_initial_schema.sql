-- SKYTRACE Unified Aviation Platform - Initial PostgreSQL + pgvector Schema
-- Apply in Supabase SQL Editor. Enable Row Level Security (RLS) policies before production.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  role TEXT DEFAULT 'user' CHECK (role IN ('user', 'researcher', 'editor', 'admin')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  timezone TEXT DEFAULT 'UTC',
  language TEXT DEFAULT 'en',
  notifications_enabled BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS aircraft (
  icao24 TEXT PRIMARY KEY,
  registration TEXT,
  manufacturer TEXT,
  model TEXT,
  operator TEXT,
  aircraft_type TEXT,
  classification TEXT DEFAULT 'unknown',
  classification_source TEXT,
  metadata_verified BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aircraft_positions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  icao24 TEXT REFERENCES aircraft(icao24),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  altitude DOUBLE PRECISION,
  velocity DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  source TEXT,
  observed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS aircraft_positions_time_idx ON aircraft_positions(observed_at DESC);
CREATE INDEX IF NOT EXISTS aircraft_positions_icao_idx ON aircraft_positions(icao24, observed_at DESC);

CREATE TABLE IF NOT EXISTS flights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_number TEXT,
  icao24 TEXT REFERENCES aircraft(icao24),
  departure_airport TEXT,
  arrival_airport TEXT,
  scheduled_departure TIMESTAMPTZ,
  scheduled_arrival TIMESTAMPTZ,
  actual_departure TIMESTAMPTZ,
  actual_arrival TIMESTAMPTZ,
  status TEXT DEFAULT 'unknown',
  source TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_flights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  flight_id UUID REFERENCES flights(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, flight_id)
);

CREATE TABLE IF NOT EXISTS flight_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id UUID REFERENCES flights(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL,
  message TEXT NOT NULL,
  source TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flight_recorders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  aircraft_model TEXT,
  recorder_type TEXT NOT NULL CHECK (recorder_type IN ('FDR', 'CVR', 'QAR', 'SIMULATION')),
  source TEXT,
  data_license TEXT,
  description TEXT,
  is_simulated BOOLEAN DEFAULT FALSE,
  approved_for_publication BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recorder_samples (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recorder_id UUID REFERENCES flight_recorders(id) ON DELETE CASCADE,
  elapsed_seconds DOUBLE PRECISION NOT NULL,
  parameter TEXT NOT NULL,
  value DOUBLE PRECISION,
  unit TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS recorder_samples_lookup_idx ON recorder_samples(recorder_id, elapsed_seconds);

CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  occurrence_type TEXT,
  aircraft_registration TEXT,
  aircraft_model TEXT,
  operator TEXT,
  location TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  occurred_at TIMESTAMPTZ,
  status TEXT DEFAULT 'unverified',
  official_source TEXT NOT NULL,
  source_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(official_source, external_id)
);

CREATE TABLE IF NOT EXISTS investigation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES incidents(id) ON DELETE CASCADE,
  report_type TEXT,
  title TEXT,
  report_url TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  summary TEXT,
  source TEXT NOT NULL,
  verified BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS safety_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES incidents(id) ON DELETE CASCADE,
  recommendation_number TEXT,
  description TEXT NOT NULL,
  issuing_authority TEXT,
  response_status TEXT DEFAULT 'unknown',
  source_url TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS weather_observations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  station_id TEXT NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL,
  raw_report TEXT,
  temperature_c DOUBLE PRECISION,
  wind_speed_kts DOUBLE PRECISION,
  visibility_m DOUBLE PRECISION,
  source TEXT,
  UNIQUE(station_id, observed_at)
);

CREATE TABLE IF NOT EXISTS weather_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT,
  alert_type TEXT NOT NULL,
  title TEXT,
  description TEXT,
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  source TEXT NOT NULL,
  source_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(source, external_id)
);

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  source_url TEXT,
  publisher TEXT,
  license TEXT,
  published_at TIMESTAMPTZ,
  verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  chunk_text TEXT NOT NULL,
  embedding VECTOR(1536),
  page_number INTEGER,
  metadata JSONB DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS document_embedding_idx ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  citations JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  receiver_name TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  approximate_location BOOLEAN DEFAULT TRUE,
  receiver_type TEXT,
  status TEXT DEFAULT 'pending',
  last_seen TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS receiver_observations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  receiver_id UUID REFERENCES receivers(id) ON DELETE CASCADE,
  icao24 TEXT,
  observed_at TIMESTAMPTZ,
  signal_quality DOUBLE PRECISION,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  difficulty TEXT,
  published BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT,
  sequence_number INTEGER
);

CREATE TABLE IF NOT EXISTS quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID REFERENCES lessons(id) ON DELETE CASCADE,
  questions JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE CASCADE,
  score DOUBLE PRECISION,
  completed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT,
  source_url TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION match_document_chunks(
  query_embedding VECTOR(1536),
  match_count INTEGER DEFAULT 5
)
RETURNS TABLE (
  chunk_id UUID,
  document_id UUID,
  chunk_text TEXT,
  similarity FLOAT
)
LANGUAGE SQL STABLE AS $$
  SELECT c.id, c.document_id, c.chunk_text, 1 - (c.embedding <=> query_embedding)
  FROM document_chunks c
  JOIN knowledge_documents d ON d.id = c.document_id
  WHERE d.verified = TRUE
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;
