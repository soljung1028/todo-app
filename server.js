// 백엔드: 화면의 요청을 받아 검사하고, Supabase(클라우드 DB)에 읽고 쓰고, 결과를 돌려준다.
// Supabase에 접속하는 코드는 이 파일에만 있다. 화면(public/)은 아래 엔드포인트로만 요청한다.
// 할 일은 항상 "로그인한 사용자의 토큰"으로 요청한다. 그래서 Supabase의 RLS 규칙이 실제로 적용된다.
// RLS를 건너뛰는 secret(service_role) 키는 쓰지 않는다.
const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('.env에 SUPABASE_URL과 SUPABASE_ANON_KEY가 필요합니다. 서버는 `npm start`로 켜 주세요.');
  process.exit(1);
}

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

// 로그인·가입용 (사용자 토큰 없음)
const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, clientOptions);

// 로그인한 사용자 전용 연결: 요청에 담긴 토큰을 그대로 Supabase에 전달한다
function clientFor(token) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    ...clientOptions,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PRIORITIES = ['급함', '보통', '나중에'];
const PRIORITY_RANK = { 급함: 0, 보통: 1, 나중에: 2 };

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

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseCredentials(body) {
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: '이메일 형식이 올바르지 않습니다.' };
  if (password.length < 6 || password.length > 72) return { error: '비밀번호는 6자 이상 72자 이하로 입력해 주세요.' };
  return { email, password };
}

// 화면에 줄 모양으로 바꾸고, 보기 좋은 순서로 정렬한다
function shapeTodo(row) {
  return {
    id: row.id,
    title: row.title,
    done: row.done,
    due: row.due,
    priority: row.priority,
    created_at: row.created_at,
    categories: (row.todo_categories || [])
      .map((link) => link.categories)
      .filter(Boolean)
      .sort((a, b) => a.id - b.id),
  };
}

function sortTodos(todos) {
  return todos.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.priority !== b.priority) return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if ((a.due === null) !== (b.due === null)) return a.due === null ? 1 : -1;
    if (a.due !== b.due) return a.due < b.due ? -1 : 1;
    return b.id - a.id;
  });
}

const TODO_COLUMNS = 'id, title, done, due, priority, created_at, todo_categories(categories(id, name))';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(error) {
  console.error('Supabase 오류:', error.message);
  throw new HttpError(500, '서버에 문제가 생겼습니다.');
}

async function checkCategories(sb, ids) {
  if (ids.length === 0) return;
  const { data, error } = await sb.from('categories').select('id').in('id', ids);
  if (error) fail(error);
  if (data.length !== ids.length) throw new HttpError(400, '없는 카테고리입니다.');
}

function parseCategoryIds(value) {
  if (value === undefined) return { ids: undefined };
  if (!Array.isArray(value)) return { error: '카테고리는 번호 목록이어야 합니다.' };
  const ids = [...new Set(value.map(Number))];
  if (!ids.every((id) => Number.isInteger(id) && id > 0)) return { error: '없는 카테고리입니다.' };
  return { ids };
}

async function loadTodo(sb, id) {
  const { data, error } = await sb.from('todos').select(TODO_COLUMNS).eq('id', id).maybeSingle();
  if (error) fail(error);
  return data ? shapeTodo(data) : null;
}

async function setLinks(sb, todoId, categoryIds) {
  const del = await sb.from('todo_categories').delete().eq('todo_id', todoId);
  if (del.error) fail(del.error);
  if (categoryIds.length > 0) {
    const ins = await sb
      .from('todo_categories')
      .insert(categoryIds.map((category_id) => ({ todo_id: todoId, category_id })));
    if (ins.error) fail(ins.error);
  }
}

// async 핸들러의 오류를 아래 오류 처리기로 넘긴다
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ---------- 로그인 확인: 토큰이 진짜 로그인한 사용자의 것인지 Supabase에 물어본다 ----------
const requireLogin = wrap(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, '로그인이 필요합니다.');
  const sb = clientFor(token);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, '로그인이 만료되었거나 올바르지 않습니다. 다시 로그인해 주세요.');
  req.sb = sb;
  req.user = { id: data.user.id, email: data.user.email };
  next();
});

// ---------- 로그인·가입 (비밀번호는 Supabase Auth가 다룬다) ----------
app.post('/auth/signup', wrap(async (req, res) => {
  const cred = parseCredentials(req.body || {});
  if (cred.error) throw new HttpError(400, cred.error);
  const { data, error } = await authClient.auth.signUp({ email: cred.email, password: cred.password });
  if (error) {
    if (error.status && error.status < 500) throw new HttpError(400, '가입할 수 없습니다: ' + error.message);
    fail(error);
  }
  if (!data.session) {
    return res.status(201).json({ needsConfirm: true, message: '가입 메일을 보냈어요. 메일의 확인 링크를 누른 뒤 로그인해 주세요.' });
  }
  res.status(201).json({ token: data.session.access_token, email: data.user.email });
}));

app.post('/auth/login', wrap(async (req, res) => {
  const cred = parseCredentials(req.body || {});
  if (cred.error) throw new HttpError(400, cred.error);
  const { data, error } = await authClient.auth.signInWithPassword({ email: cred.email, password: cred.password });
  if (error) {
    if (error.status && error.status < 500) throw new HttpError(401, '이메일 또는 비밀번호가 올바르지 않습니다.');
    fail(error);
  }
  res.json({ token: data.session.access_token, email: data.user.email });
}));

app.get('/auth/me', requireLogin, (req, res) => {
  res.json(req.user);
});

// ---------- 엔드포인트 5개 (모두 로그인 필요) ----------

// 읽기: 카테고리 목록
app.get('/categories', requireLogin, wrap(async (req, res) => {
  const { data, error } = await req.sb.from('categories').select('id, name').order('id');
  if (error) fail(error);
  res.json(data);
}));

// 읽기: 내 할 일 목록 (RLS 덕분에 내 것만 온다)
app.get('/todos', requireLogin, wrap(async (req, res) => {
  const { data, error } = await req.sb.from('todos').select(TODO_COLUMNS);
  if (error) fail(error);
  res.json(sortTodos(data.map(shapeTodo)));
}));

// 만들기: 할 일 추가 (user_id는 DB가 로그인한 사용자 번호로 자동 기록)
app.post('/todos', requireLogin, wrap(async (req, res) => {
  const body = req.body || {};
  const title = parseTitle(body.title);
  if (title.error) throw new HttpError(400, title.error);
  const due = parseDue(body.due === undefined ? null : body.due);
  if (due.error) throw new HttpError(400, due.error);
  const priority = parsePriority(body.priority === undefined ? '보통' : body.priority);
  if (priority.error) throw new HttpError(400, priority.error);
  const cats = parseCategoryIds(body.categoryIds);
  if (cats.error) throw new HttpError(400, cats.error);
  await checkCategories(req.sb, cats.ids || []);

  const { data, error } = await req.sb
    .from('todos')
    .insert({ title: title.value, due: due.value, priority: priority.value })
    .select('id')
    .single();
  if (error) fail(error);
  try {
    await setLinks(req.sb, data.id, cats.ids || []);
  } catch (err) {
    await req.sb.from('todos').delete().eq('id', data.id); // 카테고리 연결이 실패하면 할 일도 취소
    throw err;
  }
  res.status(201).json(await loadTodo(req.sb, data.id));
}));

// 고치기: 완료 표시·제목·마감일·중요도·카테고리 중 보낸 것만 바꾼다
app.patch('/todos/:id', requireLogin, wrap(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) throw new HttpError(400, '할 일 번호가 올바르지 않습니다.');

  const body = req.body || {};
  const changes = {};
  if (body.done !== undefined) {
    if (typeof body.done !== 'boolean') throw new HttpError(400, '완료 여부는 true 또는 false여야 합니다.');
    changes.done = body.done;
  }
  if (body.title !== undefined) {
    const title = parseTitle(body.title);
    if (title.error) throw new HttpError(400, title.error);
    changes.title = title.value;
  }
  if (body.due !== undefined) {
    const due = parseDue(body.due);
    if (due.error) throw new HttpError(400, due.error);
    changes.due = due.value;
  }
  if (body.priority !== undefined) {
    const priority = parsePriority(body.priority);
    if (priority.error) throw new HttpError(400, priority.error);
    changes.priority = priority.value;
  }
  const cats = parseCategoryIds(body.categoryIds);
  if (cats.error) throw new HttpError(400, cats.error);
  if (Object.keys(changes).length === 0 && cats.ids === undefined) {
    throw new HttpError(400, '바꿀 내용이 없습니다.');
  }
  await checkCategories(req.sb, cats.ids || []);

  // 내 할 일인지 먼저 확인 (남의 것이거나 없으면 RLS 때문에 보이지 않아 404)
  if (!(await loadTodo(req.sb, id))) throw new HttpError(404, '그런 할 일이 없습니다.');

  if (Object.keys(changes).length > 0) {
    const { error } = await req.sb.from('todos').update(changes).eq('id', id);
    if (error) fail(error);
  }
  if (cats.ids !== undefined) await setLinks(req.sb, id, cats.ids);
  res.json(await loadTodo(req.sb, id));
}));

// 지우기: 내 할 일 삭제 (연결 표의 줄도 함께 지워진다)
app.delete('/todos/:id', requireLogin, wrap(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) throw new HttpError(400, '할 일 번호가 올바르지 않습니다.');
  const { data, error } = await req.sb.from('todos').delete().eq('id', id).select('id');
  if (error) fail(error);
  if (data.length === 0) throw new HttpError(404, '그런 할 일이 없습니다.');
  res.status(204).end();
}));

// ---------- 오류 처리 ----------
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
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
