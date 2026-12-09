-- CLIF Consortium Turso Database Schema
-- Run via: turso db shell clif-consortium < schema.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email TEXT NOT NULL UNIQUE,
  google_id TEXT UNIQUE,
  full_name TEXT,
  institution TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'member',
  is_approved INTEGER NOT NULL DEFAULT 0,
  work_email TEXT,
  degrees TEXT,
  orcid TEXT,
  github_username TEXT,
  gmail_personal TEXT,
  affiliation TEXT,
  funding TEXT,
  conflicts_of_interest TEXT,
  member_status TEXT,
  is_site_pi INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title TEXT NOT NULL,
  description TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open',
  deadline TEXT,
  is_meeting_vote INTEGER NOT NULL DEFAULT 0,
  is_anonymous INTEGER NOT NULL DEFAULT 1,
  steering_only INTEGER NOT NULL DEFAULT 0,
  meeting_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS votes (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK (vote IN ('yes', 'no', 'abstain')),
  was_present INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(proposal_id, user_id)
);

CREATE TABLE IF NOT EXISTS site_details (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  site_name TEXT NOT NULL,
  institution TEXT,
  hospital_type TEXT,
  num_hospitals INTEGER,
  icu_beds INTEGER,
  data_source TEXT,
  source_data_date_range TEXT,
  clifed_date_range TEXT,
  notes TEXT,
  has_er_data INTEGER NOT NULL DEFAULT 0,
  has_icu_data INTEGER NOT NULL DEFAULT 0,
  has_ward_data INTEGER NOT NULL DEFAULT 0,
  irb_name TEXT,
  irb_number TEXT,
  irb_approval_date TEXT,
  irb_approval_type TEXT,
  cohort_inclusion_criteria TEXT,
  pulled_notes TEXT,
  death_dttm_source TEXT,
  updated_at TEXT,
  updated_by TEXT REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_site_details_name ON site_details(site_name);

CREATE TABLE IF NOT EXISTS site_editors (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  site_id TEXT NOT NULL REFERENCES site_details(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by TEXT NOT NULL REFERENCES users(id),
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  notified_at TEXT,
  UNIQUE(site_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_site_editors_site ON site_editors(site_id);
CREATE INDEX IF NOT EXISTS idx_site_editors_user ON site_editors(user_id);

-- DEPRECATED: generic per-site task tracker. No longer read by the app — the
-- /portal/status page now renders the `manuscripts` table below. Kept to avoid
-- dropping any existing rows.
CREATE TABLE IF NOT EXISTS status_tracker (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  site_name TEXT NOT NULL,
  task_name TEXT,
  status TEXT,
  assigned_to TEXT,
  due_date TEXT,
  notes TEXT
);

-- Manuscript tracker shown at /portal/status. `status` holds comma-separated
-- canonical tag slugs (see src/lib/manuscript-status.ts). Seeded/refreshed via
-- scripts/import-manuscripts-csv.mjs; edited in-portal by admins.
CREATE TABLE IF NOT EXISTS manuscripts (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title TEXT NOT NULL,
  clif_version TEXT,
  ats TEXT,
  status TEXT,
  github_repo TEXT,
  manuscript_link TEXT,
  lead_authors TEXT,
  journal TEXT,
  cite TEXT,
  contributing_sites TEXT,
  lead_site TEXT,
  lead_author TEXT,
  lead_data_scientist TEXT,
  validation_buddy TEXT,
  -- Single canonical slug from src/lib/manuscript-priority.js, or NULL when
  -- the manuscript has not been triaged.
  priority TEXT,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  updated_by TEXT REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_manuscripts_title ON manuscripts(title);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  event_time TEXT,
  event_type TEXT,
  is_recurring INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  location TEXT,
  meeting_link TEXT,
  slides_link TEXT,
  start_time TEXT,
  duration_minutes INTEGER
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_votes_proposal ON votes(proposal_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id);

-- Per-user proposal deadline reminders (one row = one member reminded once
-- for a given proposal). Written by the /api/proposals/remind cron job.
CREATE TABLE IF NOT EXISTS proposal_reminders (
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (proposal_id, user_id)
);

-- ============================================================
-- Deterministic Additive Masking (Cryptography Tool)
-- ============================================================

CREATE TABLE IF NOT EXISTS crypto_projects (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name TEXT NOT NULL,
  description TEXT,
  year_start INTEGER NOT NULL,
  year_end INTEGER NOT NULL,
  strata_config TEXT NOT NULL,
  num_sites INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL REFERENCES users(id),
  key_assigner_id TEXT REFERENCES users(id),
  result_data TEXT,
  master_key_authorized TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Multiple independent dimension configs per project.
-- A project owns the site roster + master-key access; each key_set owns
-- its own strata_config, offset range, fragments, and lifecycle.
CREATE TABLE IF NOT EXISTS crypto_key_sets (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id TEXT NOT NULL REFERENCES crypto_projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  strata_config TEXT NOT NULL,
  min_offset INTEGER NOT NULL DEFAULT 0,
  max_offset INTEGER NOT NULL DEFAULT 40,
  status TEXT NOT NULL DEFAULT 'keys_assigned',
  result_data TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crypto_master_keys (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id TEXT NOT NULL REFERENCES crypto_projects(id) ON DELETE CASCADE,
  key_set_id TEXT REFERENCES crypto_key_sets(id) ON DELETE CASCADE,
  key_data TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crypto_site_keys (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id TEXT NOT NULL REFERENCES crypto_projects(id) ON DELETE CASCADE,
  key_set_id TEXT REFERENCES crypto_key_sets(id) ON DELETE CASCADE,
  key_index INTEGER NOT NULL,
  label TEXT,
  assigned_to TEXT REFERENCES users(id),
  assigned_at TEXT,
  key_data TEXT NOT NULL,
  downloaded_at TEXT,
  is_dropped INTEGER NOT NULL DEFAULT 0,
  site_name TEXT,
  authorized_users TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crypto_submissions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id TEXT NOT NULL REFERENCES crypto_projects(id) ON DELETE CASCADE,
  key_set_id TEXT REFERENCES crypto_key_sets(id) ON DELETE CASCADE,
  submitted_by TEXT NOT NULL REFERENCES users(id),
  submission_data TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_crypto_key_sets_project ON crypto_key_sets(project_id);
CREATE INDEX IF NOT EXISTS idx_crypto_site_keys_project ON crypto_site_keys(project_id);
CREATE INDEX IF NOT EXISTS idx_crypto_site_keys_key_set ON crypto_site_keys(key_set_id);
CREATE INDEX IF NOT EXISTS idx_crypto_site_keys_assigned ON crypto_site_keys(assigned_to);
CREATE INDEX IF NOT EXISTS idx_crypto_master_keys_key_set ON crypto_master_keys(key_set_id);
CREATE INDEX IF NOT EXISTS idx_crypto_submissions_project ON crypto_submissions(project_id);
CREATE INDEX IF NOT EXISTS idx_crypto_submissions_key_set ON crypto_submissions(key_set_id);

-- Project Run Request tracker (/portal/project-runs). See migrations/007-project-runs.sql.
CREATE TABLE IF NOT EXISTS project_runs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title TEXT NOT NULL,
  repo_url TEXT,
  box_folder_url TEXT,
  prelim_shared INTEGER NOT NULL DEFAULT 0,
  prelim_link TEXT,
  description TEXT,
  instructions TEXT,
  purpose TEXT,
  purpose_detail TEXT,
  results_deadline TEXT,
  conference TEXT,
  status TEXT NOT NULL DEFAULT 'open', -- upcoming | open | closed
  -- A project is identified by project_number; each run of it is one row.
  -- run_number is 1 for the original run, 2 for the first rerun, and so on
  -- (see migrations/013-project-number.sql and 025-project-runs-rerun.sql).
  project_number INTEGER,
  run_number INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_project_runs_number ON project_runs(project_number, run_number);

CREATE TABLE IF NOT EXISTS project_run_sites (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id TEXT NOT NULL REFERENCES project_runs(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES site_details(id) ON DELETE CASCADE,
  has_run INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  updated_by TEXT REFERENCES users(id),
  UNIQUE(project_id, site_id)
);

CREATE INDEX IF NOT EXISTS idx_project_run_sites_project ON project_run_sites(project_id);

-- Authors a site names when it marks a run as run. See migrations/030-project-run-site-authors.sql.
CREATE TABLE IF NOT EXISTS project_run_site_authors (
  project_id TEXT NOT NULL REFERENCES project_runs(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES site_details(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_by TEXT REFERENCES users(id),
  added_at TEXT NOT NULL,
  PRIMARY KEY (project_id, site_id, user_id)
);

-- Letter of Support (LOS) request tracker (/portal/los-requests). See migrations/009-los-requests.sql.
CREATE TABLE IF NOT EXISTS los_requests (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  grant_title TEXT NOT NULL,
  grant_type TEXT,
  grant_deadline TEXT,
  aims_link TEXT,
  los_link TEXT,
  -- Blanks in the fixed letter paragraph; the letter is generated from these. See migrations/028.
  applicant_pi TEXT,
  applicant_institution TEXT,
  funding_agency TEXT,
  extra_paragraph TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A site PI's signature image (PNG or JPEG bytes) for generated letters. See migrations/028.
CREATE TABLE IF NOT EXISTS pi_signatures (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Shared documents stored as files (admin upload, member download), with free-form tags
-- (JSON array of lowercase strings). See migrations/031, 032 and 033.
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  thumb BLOB,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per (request, site PI): created when the request is filed, decided
-- on the tracker after sign-in. token is reserved (never emailed). See migrations/027.
CREATE TABLE IF NOT EXISTS los_approvals (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  request_id TEXT NOT NULL REFERENCES los_requests(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id),
  token TEXT NOT NULL UNIQUE,
  decision TEXT CHECK (decision IN ('approved', 'declined')),
  decided_at TEXT,
  decided_via TEXT,
  emailed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (request_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_los_approvals_request ON los_approvals(request_id);
CREATE INDEX IF NOT EXISTS idx_los_approvals_user ON los_approvals(user_id);


-- Hospital-level details from the internal tracker "Hospital Details" tab.
-- Backs the Hospitals view on /portal/site-details. See migrations/017-hospitals.sql.
CREATE TABLE IF NOT EXISTS hospitals (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  site_id TEXT REFERENCES site_details(id) ON DELETE SET NULL,
  site_key TEXT NOT NULL,              -- health-system name from the site's config.json (e.g. "NU", "Penn")
  hospital_id_name TEXT NOT NULL,      -- e.g. "Emory University - EUH"
  hospital_full_name TEXT,
  hospital_id TEXT,                    -- hospital_id from the ADT table
  hospital_number INTEGER,
  ccn TEXT,                            -- CMS Certification Number
  zipcode TEXT,                        -- TEXT to keep leading zeros
  hospital_type TEXT,                  -- Academic | Community
  rt_vent_protocol TEXT,               -- respiratory-therapy-driven ventilator protocol (free text)
  num_icus INTEGER,
  icu_beds TEXT,                       -- TEXT: source has values like "84 adult, 155 total"
  region TEXT,
  lttv_proportion REAL,                -- proportion of patients receiving LTTV
  vent_patient_hours INTEGER,
  vent_patients INTEGER,
  vent_encounters INTEGER,
  updated_at TEXT,
  updated_by TEXT REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hospitals_site_name ON hospitals(site_key, hospital_id_name);
CREATE INDEX IF NOT EXISTS idx_hospitals_site_id ON hospitals(site_id);

-- mCIDE Surveyor (migrations/023). Loaded from the TableOne Box export by
-- scripts/build-mcide-mappings.mjs; the repo is public, so this data lives only
-- here. doc = gzipped MappingDoc JSON (src/utils/mcideMappings.ts); summary =
-- the per-site scorecard the landing page renders.
CREATE TABLE IF NOT EXISTS mcide_mapping_docs (
  field_key TEXT PRIMARY KEY,          -- e.g. respiratory_support.device_category
  table_name TEXT NOT NULL,
  run_label TEXT NOT NULL,             -- e.g. 'CLIF TableOne, Sep 2026'
  summary TEXT NOT NULL,               -- JSON FieldSummary
  doc BLOB NOT NULL,                   -- gzipped JSON MappingDoc
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per (field, raw name, category) for the server-side name lookup.
CREATE TABLE IF NOT EXISTS mcide_mapping_names (
  id INTEGER PRIMARY KEY,
  field_key TEXT NOT NULL,
  name TEXT NOT NULL,                  -- raw, as exported
  norm TEXT NOT NULL,                  -- lower-cased, punctuation collapsed
  category TEXT NOT NULL,
  status TEXT NOT NULL,                -- valid | case_variant | off_schema | unmapped
  sites TEXT NOT NULL,                 -- JSON {site: records}
  n_all INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mcide_names_norm ON mcide_mapping_names(norm);
CREATE INDEX IF NOT EXISTS idx_mcide_names_field_cat ON mcide_mapping_names(field_key, category);
CREATE VIRTUAL TABLE IF NOT EXISTS mcide_mapping_names_fts
  USING fts5(name, content='mcide_mapping_names', content_rowid='id', tokenize='trigram');

-- Deadline reminders for project runs (migrations/026). One row per
-- (run, deadline, window) once the "deadline in a week" / "deadline tomorrow"
-- Slack post has gone out, so the daily /api/project-runs/deadline-reminder
-- job never repeats itself; a moved deadline gets its own reminders.
CREATE TABLE IF NOT EXISTS project_run_reminders (
  project_id TEXT NOT NULL REFERENCES project_runs(id) ON DELETE CASCADE,
  deadline TEXT NOT NULL,
  days_before INTEGER NOT NULL,  -- the reminder window this row satisfies: 7 or 1
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (project_id, deadline, days_before)
);
