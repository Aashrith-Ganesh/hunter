CREATE TABLE IF NOT EXISTS leaderboard (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  score      INTEGER NOT NULL,
  theme      TEXT    NOT NULL DEFAULT 'ocean',
  difficulty TEXT    NOT NULL DEFAULT 'normal',
  platform   TEXT    NOT NULL,
  pursuit    INTEGER NOT NULL DEFAULT 0,
  client_id  TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_board
  ON leaderboard (difficulty, platform, score DESC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_client
  ON leaderboard (difficulty, platform, client_id);
