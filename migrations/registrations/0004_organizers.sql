CREATE TABLE organizers (
  github_id INTEGER PRIMARY KEY CHECK (github_id > 0),
  github_login TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'organizer')),
  revision TEXT NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE organizer_events (
  github_id INTEGER NOT NULL REFERENCES organizers(github_id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  PRIMARY KEY (github_id, event_id)
);

CREATE TABLE organizer_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  github_id INTEGER NOT NULL REFERENCES organizers(github_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX organizer_session_owner ON organizer_sessions(github_id);
CREATE INDEX organizer_session_expiry ON organizer_sessions(expires_at);
