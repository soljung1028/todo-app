// 화면 코드: DB에 직접 가지 않고, 백엔드의 엔드포인트로만 요청한다.
const form = document.getElementById('todo-form');
const titleInput = document.getElementById('title');
const dueInput = document.getElementById('due');
const prioritySelect = document.getElementById('priority');
const categoryBoxes = document.getElementById('category-boxes');
const message = document.getElementById('message');
const list = document.getElementById('todo-list');
const empty = document.getElementById('empty');

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || '요청에 실패했습니다.');
  return data;
}

function showMessage(text) {
  message.textContent = text || '';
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
  } catch (err) {
    showMessage(err.message);
  }
  await loadTodos();
}

async function removeTodo(id) {
  showMessage('');
  try {
    await api('/todos/' + id, { method: 'DELETE' });
  } catch (err) {
    showMessage(err.message);
  }
  await loadTodos();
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
    showMessage(err.message);
  }
});

Promise.all([loadCategories(), loadTodos()]).catch((err) => showMessage(err.message));
