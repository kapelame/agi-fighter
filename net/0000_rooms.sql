CREATE TABLE fight_rooms (
  code TEXT PRIMARY KEY,
  auth0 TEXT NOT NULL,
  auth1 TEXT,
  seen0 INTEGER NOT NULL,
  seen1 INTEGER,
  seq0 INTEGER NOT NULL DEFAULT -1,
  seq1 INTEGER NOT NULL DEFAULT -1,
  data0 TEXT NOT NULL DEFAULT '',
  data1 TEXT NOT NULL DEFAULT '',
  closed INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX fight_rooms_last_active ON fight_rooms (min(seen0, coalesce(seen1, seen0)));
