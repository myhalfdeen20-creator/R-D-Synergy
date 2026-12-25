-- Cloudflare D1 / SQLite Schema for HokBen R&D Synergy 2.0
-- Covers Authentication, Team Directory, Projects, KPI & Support, Years Metadata, and Activity Logs.
-- Apply manually if desired (tables are also auto-created on first API request):
--   wrangler d1 execute hokben-rnd-synergy-db --remote --file=./cloudflare/schema.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  pic_key TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  section TEXT NOT NULL,
  title TEXT NOT NULL,
  initials TEXT NOT NULL,
  nik TEXT,
  email TEXT,
  whatsapp_number TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  resigned_at TEXT,
  joined_at TEXT,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  window_started_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  kode_project TEXT NOT NULL,
  year TEXT NOT NULL,
  section TEXT NOT NULL,
  pic TEXT NOT NULL,
  pic_keys_json TEXT NOT NULL,
  status TEXT NOT NULL,
  target_penyelesaian TEXT NOT NULL,
  data_json TEXT NOT NULL,
  updated_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_year_section ON projects (year, section);
CREATE INDEX IF NOT EXISTS idx_projects_code ON projects (kode_project, section, year);
CREATE INDEX IF NOT EXISTS idx_projects_year_section_code ON projects (year, section, kode_project COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_projects_year_code_nocase ON projects (year, kode_project COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS kpi_yearly (
  id TEXT PRIMARY KEY,
  pic_key TEXT NOT NULL,
  year TEXT NOT NULL,
  section TEXT NOT NULL,
  months_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kpi_yearly_year_section ON kpi_yearly (year, section);
CREATE INDEX IF NOT EXISTS idx_kpi_yearly_pic_year ON kpi_yearly (pic_key, year);

CREATE TABLE IF NOT EXISTS app_years (
  year TEXT PRIMARY KEY,
  is_custom INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  year TEXT,
  section TEXT,
  summary_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs (created_at DESC);
