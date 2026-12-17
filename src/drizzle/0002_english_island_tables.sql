DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  goal TEXT NOT NULL DEFAULT 'daily',
  daily_new INTEGER NOT NULL DEFAULT 10,
  onboarded INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE word_progress (
  word_id TEXT PRIMARY KEY,
  deck TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'learning',
  ease REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  lapses INTEGER NOT NULL DEFAULT 0,
  last_grade TEXT,
  is_example INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE mistakes (
  word_id TEXT PRIMARY KEY,
  deck TEXT NOT NULL,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  resolved INTEGER NOT NULL DEFAULT 0,
  last_wrong_at INTEGER NOT NULL,
  is_example INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE study_days (
  date TEXT PRIMARY KEY,
  new_count INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  quiz_count INTEGER NOT NULL DEFAULT 0,
  quiz_correct INTEGER NOT NULL DEFAULT 0,
  checked_in INTEGER NOT NULL DEFAULT 0,
  is_example INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deck TEXT NOT NULL,
  total INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  is_example INTEGER NOT NULL DEFAULT 0
);
