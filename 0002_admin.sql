CREATE TABLE IF NOT EXISTS hero_users (owner TEXT PRIMARY KEY NOT NULL, joined INTEGER, email TEXT);
CREATE TABLE IF NOT EXISTS hero_activity (day TEXT NOT NULL, owner TEXT NOT NULL, seen INTEGER NOT NULL, logins INTEGER NOT NULL DEFAULT 0, saves INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,owner)) WITHOUT ROWID;
CREATE VIEW IF NOT EXISTS hero_goals AS SELECT s.owner, json_extract(g.value,'$.id') AS goal_id, json_extract(g.value,'$.parent') AS parent_id, json_extract(g.value,'$.skill') AS skill, json_extract(g.value,'$.log') AS progress FROM hero_state s, json_each(s.payload,'$.goals') g;
CREATE VIEW IF NOT EXISTS hero_progress AS SELECT g.owner,g.goal_id,json_extract(e.value,'$.date') AS day,json_extract(e.value,'$.amount') AS amount FROM hero_goals g,json_each(g.progress) e;
CREATE VIEW IF NOT EXISTS hero_skills AS SELECT DISTINCT owner,skill FROM hero_goals WHERE parent_id=0;
INSERT OR IGNORE INTO hero_users(owner) SELECT owner FROM hero_state UNION SELECT owner FROM hero_google UNION SELECT owner FROM hero_sessions;
