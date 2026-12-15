// DB 파일(todo.db)을 열고, 표가 없으면 만든다. DB에 접속하는 코드는 이 파일과 server.js에만 둔다.
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'todo.db'));
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS todos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT NOT NULL,
    done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
    due        TEXT,
    priority   TEXT NOT NULL DEFAULT '보통' CHECK (priority IN ('급함', '보통', '나중에')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS todo_categories (
    todo_id     INTEGER NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (todo_id, category_id)
  );
`);

// 처음 한 번만 카테고리 3개를 넣는다 (이미 있으면 건너뜀)
const insertCategory = db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)');
for (const name of ['개인', '강의', '강의 준비']) {
  insertCategory.run(name);
}

module.exports = db;
