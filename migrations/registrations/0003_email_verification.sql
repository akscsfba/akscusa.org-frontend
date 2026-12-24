-- Keep only keyed digests until verification, not unconfirmed attendee details.
CREATE TABLE registration_codes (
  id INTEGER PRIMARY KEY,
  program TEXT NOT NULL,
  recipient TEXT NOT NULL,
  network TEXT NOT NULL,
  digest TEXT NOT NULL,
  sent_at INTEGER NOT NULL DEFAULT (unixepoch()),
  attempts INTEGER NOT NULL DEFAULT 0,
  receipt TEXT UNIQUE
);

CREATE INDEX registration_code_recipient ON registration_codes(recipient, sent_at);
CREATE INDEX registration_code_network ON registration_codes(network, sent_at);
CREATE INDEX registration_code_time ON registration_codes(sent_at);
