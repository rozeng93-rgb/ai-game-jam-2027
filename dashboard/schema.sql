-- The dashboard's own storage. Nothing in it is ever sent to GitHub, except a to-do somebody turns into a game task.
CREATE TABLE IF NOT EXISTS todos (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
-- Which design note a game task came from. Kept here so the task on GitHub does not mention it.
CREATE TABLE IF NOT EXISTS links (n INTEGER PRIMARY KEY, design INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, n INTEGER NOT NULL, login TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sprints (n INTEGER PRIMARY KEY, name TEXT NOT NULL, goal TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS checkins (login TEXT NOT NULL, date TEXT NOT NULL, did TEXT NOT NULL, next TEXT NOT NULL, block TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (login, date));
