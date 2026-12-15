// 백엔드: 화면의 요청을 받아 검사하고, DB에 읽고 쓰고, 결과를 돌려준다.
// DB에 접속하는 코드는 db.js와 이 파일에만 있다. 화면(public/)은 아래 엔드포인트로만 요청한다.
const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PRIORITIES = ['급함', '보통', '나중에'];

// ---------- 검사 도우미 (백엔드에서 다시 확인한다) ----------
function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title) return { error: '제목을 입력해 주세요.' };
  if (title.length > 200) return { error: '제목은 200자 이내로 입력해 주세요.' };
  return { value: title };
}

function parseDue(value) {
  if (value === null || value === '') return { value: null };
  if (!isValidDate(value)) return { error: '마감일은 YYYY-MM-DD 형식의 올바른 날짜여야 합니다.' };
  return { value };
}

function parsePriority(value) {
  if (!PRIORITIES.includes(value)) return { error: '중요도는 급함 / 보통 / 나중에 중 하나여야 합니다.' };
  return { value };
}

// 값은 항상 ? 자리에 따로 넣는다 (파라미터화 쿼리)
const getTodoRow = db.prepare('SELECT id FROM todos WHERE id = ?');
const categoryExists = db.prepare('SELECT 1 FROM categories WHERE id = ?');
const addLink = db.prepare('INSERT INTO todo_categories (todo_id, category_id) VALUES (?, ?)');
const deleteLinks = db.prepare('DELETE FROM todo_categories WHERE todo_id = ?');
const insertTodo = db.prepare('INSERT INTO todos (title, due, priority) VALUES (?, ?, ?)');
const deleteTodo = db.prepare('DELETE FROM todos WHERE id = ?');
const listCategories = db.prepare('SELECT id, name FROM categories ORDER BY id');
const listTodos = db.prepare(`
  SELECT id, title, done, due, priority, created_at
  FROM todos
  ORDER BY done,
           CASE priority WHEN '급함' THEN 0 WHEN '보통' THEN 1 ELSE 2 END,
           due IS NULL, due, id DESC
`);
const listLinks = db.prepare(`
  SELECT tc.todo_id, c.id, c.name
  FROM todo_categories tc
  JOIN categories c ON c.id = tc.category_id
  ORDER BY c.id
`);

function parseCategoryIds(value) {
  if (value === undefined) return { ids: undefined };
  if (!Array.isArray(value)) return { error: '카테고리는 번호 목록이어야 합니다.' };
  const ids = [...new Set(value.map(Number))];
  for (const id of ids) {
    if (!Number.isInteger(id) || !categoryExists.get(id)) return { error: '없는 카테고리입니다.' };
  }
  return { ids };
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function loadTodos() {
  const byTodo = new Map();
  for (const row of listLinks.all()) {
    if (!byTodo.has(row.todo_id)) byTodo.set(row.todo_id, []);
    byTodo.get(row.todo_id).push({ id: row.id, name: row.name });
  }
  return listTodos.all().map((t) => ({
    ...t,
    done: t.done === 1,
    categories: byTodo.get(t.id) || [],
  }));
}

function loadTodo(id) {
  return loadTodos().find((t) => t.id === id);
}

// ---------- 엔드포인트 5개 ----------

// 읽기: 카테고리 목록
app.get('/categories', (req, res) => {
  res.json(listCategories.all());
});

// 읽기: 할 일 목록
app.get('/todos', (req, res) => {
  res.json(loadTodos());
});

// 만들기: 할 일 추가
app.post('/todos', (req, res) => {
  const body = req.body || {};
  const title = parseTitle(body.title);
  if (title.error) return res.status(400).json({ error: title.error });
  const due = parseDue(body.due === undefined ? null : body.due);
  if (due.error) return res.status(400).json({ error: due.error });
  const priority = parsePriority(body.priority === undefined ? '보통' : body.priority);
  if (priority.error) return res.status(400).json({ error: priority.error });
  const cats = parseCategoryIds(body.categoryIds);
  if (cats.error) return res.status(400).json({ error: cats.error });

  const create = db.transaction(() => {
    const info = insertTodo.run(title.value, due.value, priority.value);
    const id = Number(info.lastInsertRowid);
    for (const categoryId of cats.ids || []) addLink.run(id, categoryId);
    return id;
  });
  res.status(201).json(loadTodo(create()));
});

// 고치기: 완료 표시·제목·마감일·중요도·카테고리 중 보낸 것만 바꾼다
app.patch('/todos/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: '할 일 번호가 올바르지 않습니다.' });
  if (!getTodoRow.get(id)) return res.status(404).json({ error: '그런 할 일이 없습니다.' });

  const body = req.body || {};
  // SET 문장 조각은 아래 코드에 적어 둔 고정 문자열만 쓴다. 사용자 입력은 값(?)으로만 들어간다.
  const sets = [];
  const values = [];

  if (body.done !== undefined) {
    if (typeof body.done !== 'boolean') return res.status(400).json({ error: '완료 여부는 true 또는 false여야 합니다.' });
    sets.push('done = ?');
    values.push(body.done ? 1 : 0);
  }
  if (body.title !== undefined) {
    const title = parseTitle(body.title);
    if (title.error) return res.status(400).json({ error: title.error });
    sets.push('title = ?');
    values.push(title.value);
  }
  if (body.due !== undefined) {
    const due = parseDue(body.due);
    if (due.error) return res.status(400).json({ error: due.error });
    sets.push('due = ?');
    values.push(due.value);
  }
  if (body.priority !== undefined) {
    const priority = parsePriority(body.priority);
    if (priority.error) return res.status(400).json({ error: priority.error });
    sets.push('priority = ?');
    values.push(priority.value);
  }
  const cats = parseCategoryIds(body.categoryIds);
  if (cats.error) return res.status(400).json({ error: cats.error });

  if (sets.length === 0 && cats.ids === undefined) {
    return res.status(400).json({ error: '바꿀 내용이 없습니다.' });
  }

  const update = db.transaction(() => {
    if (sets.length > 0) db.prepare(`UPDATE todos SET ${sets.join(', ')} WHERE id = ?`).run(...values, id);
    if (cats.ids !== undefined) {
      deleteLinks.run(id);
      for (const categoryId of cats.ids) addLink.run(id, categoryId);
    }
  });
  update();
  res.json(loadTodo(id));
});

// 지우기: 할 일 삭제 (연결 표의 줄도 함께 지워진다)
app.delete('/todos/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: '할 일 번호가 올바르지 않습니다.' });
  const info = deleteTodo.run(id);
  if (info.changes === 0) return res.status(404).json({ error: '그런 할 일이 없습니다.' });
  res.status(204).end();
});

// ---------- 오류 처리 ----------
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: '요청 형식(JSON)이 올바르지 않습니다.' });
  }
  console.error(err);
  res.status(500).json({ error: '서버에 문제가 생겼습니다.' });
});

const PORT = process.env.PORT || 3000;
// 내 컴퓨터에서만 접속되게 127.0.0.1에 연다 (같은 와이파이의 다른 기기는 접근 불가)
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Todo 앱 서버가 켜졌습니다: http://localhost:${PORT}`);
});
