// 화면 코드: Supabase에 직접 가지 않고, 백엔드의 엔드포인트로만 요청한다.
// 로그인하면 백엔드가 준 토큰을 이 브라우저에 보관하고, 요청할 때마다 함께 보낸다.
const TOKEN_KEY = 'todo-token';
const EMAIL_KEY = 'todo-email';

const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const signupButton = document.getElementById('signup-button');
const authMessage = document.getElementById('auth-message');
const userEmail = document.getElementById('user-email');
const logoutButton = document.getElementById('logout-button');

const form = document.getElementById('todo-form');
const titleInput = document.getElementById('title');
const dueInput = document.getElementById('due');
const prioritySelect = document.getElementById('priority');
const categoryBoxes = document.getElementById('category-boxes');
const message = document.getElementById('message');
const list = document.getElementById('todo-list');
const empty = document.getElementById('empty');

class LoginRequired extends Error {}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token) throw new LoginRequired((data && data.error) || '다시 로그인해 주세요.');
  if (!res.ok) throw new Error((data && data.error) || '요청에 실패했습니다.');
  return data;
}

function showMessage(text) {
  message.textContent = text || '';
}

function showLogin(text) {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  appView.hidden = true;
  loginView.hidden = false;
  authMessage.textContent = text || '';
  list.replaceChildren();
}

async function showApp() {
  loginView.hidden = true;
  appView.hidden = false;
  userEmail.textContent = localStorage.getItem(EMAIL_KEY) || '';
  showMessage('');
  await Promise.all([loadCategories(), loadTodos()]);
}

// 오류를 한곳에서 처리: 로그인이 풀렸으면 로그인 화면으로, 아니면 안내 문구
function handleError(err) {
  if (err instanceof LoginRequired) showLogin(err.message);
  else showMessage(err.message);
}

function badge(text, className, priority) {
  const el = document.createElement('span');
  el.className = 'badge' + (className ? ' ' + className : '');
  if (priority) el.dataset.priority = priority;
  el.textContent = text;
  return el;
}

function renderTodo(todo) {
  const li = document.createElement('li');
  li.className = 'todo' + (todo.done ? ' done' : '');

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = todo.done;
  check.setAttribute('aria-label', todo.title + ' 완료 표시');
  check.addEventListener('change', () => changeTodo(todo.id, { done: check.checked }));

  const body = document.createElement('div');
  body.className = 'body';
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = todo.title;
  const meta = document.createElement('div');
  meta.className = 'meta';
  if (todo.due) meta.append(badge('마감 ' + todo.due));
  meta.append(badge(todo.priority, '', todo.priority));
  for (const c of todo.categories) meta.append(badge(c.name, 'category'));
  body.append(title, meta);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'delete';
  del.textContent = '삭제';
  del.addEventListener('click', () => removeTodo(todo.id));

  li.append(check, body, del);
  return li;
}

async function loadTodos() {
  const todos = await api('/todos');
  list.replaceChildren(...todos.map(renderTodo));
  empty.hidden = todos.length > 0;
}

async function loadCategories() {
  const categories = await api('/categories');
  categoryBoxes.replaceChildren(
    ...categories.map((c) => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = String(c.id);
      const name = document.createElement('span');
      name.textContent = c.name;
      label.append(box, name);
      return label;
    })
  );
}

async function changeTodo(id, changes) {
  showMessage('');
  try {
    await api('/todos/' + id, { method: 'PATCH', body: JSON.stringify(changes) });
    await loadTodos();
  } catch (err) {
    handleError(err);
    if (!(err instanceof LoginRequired)) await loadTodos().catch(handleError);
  }
}

async function removeTodo(id) {
  showMessage('');
  try {
    await api('/todos/' + id, { method: 'DELETE' });
    await loadTodos();
  } catch (err) {
    handleError(err);
    if (!(err instanceof LoginRequired)) await loadTodos().catch(handleError);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage('');
  const categoryIds = [...categoryBoxes.querySelectorAll('input:checked')].map((box) => Number(box.value));
  try {
    await api('/todos', {
      method: 'POST',
      body: JSON.stringify({
        title: titleInput.value,
        due: dueInput.value || null,
        priority: prioritySelect.value,
        categoryIds,
      }),
    });
    form.reset();
    await loadTodos();
    titleInput.focus();
  } catch (err) {
    handleError(err);
  }
});

// ---------- 로그인·가입·로그아웃 ----------
async function authenticate(path) {
  authMessage.textContent = '';
  try {
    const result = await api(path, {
      method: 'POST',
      body: JSON.stringify({ email: emailInput.value, password: passwordInput.value }),
    });
    if (result.needsConfirm) {
      authMessage.textContent = result.message;
      return;
    }
    localStorage.setItem(TOKEN_KEY, result.token);
    localStorage.setItem(EMAIL_KEY, result.email);
    passwordInput.value = '';
    await showApp();
  } catch (err) {
    authMessage.textContent = err.message;
  }
}

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  authenticate('/auth/login');
});

signupButton.addEventListener('click', () => {
  if (!loginForm.reportValidity()) return;
  authenticate('/auth/signup');
});

logoutButton.addEventListener('click', () => showLogin('로그아웃했어요.'));

// 처음 열었을 때: 저장된 토큰이 있으면 앱 화면, 없으면 로그인 화면
if (localStorage.getItem(TOKEN_KEY)) {
  showApp().catch(handleError);
} else {
  showLogin('');
}
