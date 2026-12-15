-- Supabase(Postgres)용 표와 RLS 규칙. 대시보드의 SQL Editor에 붙여 넣어 실행한다.
-- 로컬 SQLite 구조(db.js)와 같은 모양에, 할 일마다 "누구 것인지"(user_id)가 추가됐다.

-- 1) 표 3개 -------------------------------------------------------------

create table if not exists public.categories (
  id   bigint generated always as identity primary key,
  name text not null unique
);

create table if not exists public.todos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  done       boolean not null default false,
  due        date,
  priority   text not null default '보통' check (priority in ('급함', '보통', '나중에')),
  created_at timestamptz not null default now()
);

create table if not exists public.todo_categories (
  todo_id     bigint not null references public.todos(id) on delete cascade,
  category_id bigint not null references public.categories(id) on delete cascade,
  primary key (todo_id, category_id)
);

insert into public.categories (name)
values ('개인'), ('강의'), ('강의 준비')
on conflict (name) do nothing;

-- 2) RLS 켜기 (행마다 누가 읽고 바꿀 수 있는지 제한하는 규칙) -----------------

alter table public.categories      enable row level security;
alter table public.todos           enable row level security;
alter table public.todo_categories enable row level security;

-- 3) 접근 권한: 로그인한 사용자(authenticated)만. 로그인 안 한 사용자(anon)는 아무것도 못 한다.

revoke all on public.categories, public.todos, public.todo_categories from anon;
grant select on public.categories to authenticated;
grant select, insert, update, delete on public.todos to authenticated;
grant select, insert, delete on public.todo_categories to authenticated;

-- 4) 규칙(정책) ------------------------------------------------------------

-- 카테고리: 로그인한 사용자는 읽기만 가능
create policy "카테고리는 로그인한 사용자가 읽는다"
  on public.categories for select to authenticated
  using (true);

-- 할 일: 내 것만 조회·추가·수정·삭제
create policy "내 할 일만 조회"
  on public.todos for select to authenticated
  using (user_id = (select auth.uid()));

create policy "내 할 일만 추가"
  on public.todos for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "내 할 일만 수정"
  on public.todos for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "내 할 일만 삭제"
  on public.todos for delete to authenticated
  using (user_id = (select auth.uid()));

-- 연결 표: 내 할 일에 붙은 카테고리만 조회·추가·삭제
create policy "내 할 일의 카테고리만 조회"
  on public.todo_categories for select to authenticated
  using (exists (select 1 from public.todos t
                 where t.id = todo_id and t.user_id = (select auth.uid())));

create policy "내 할 일에만 카테고리 추가"
  on public.todo_categories for insert to authenticated
  with check (exists (select 1 from public.todos t
                      where t.id = todo_id and t.user_id = (select auth.uid())));

create policy "내 할 일의 카테고리만 삭제"
  on public.todo_categories for delete to authenticated
  using (exists (select 1 from public.todos t
                 where t.id = todo_id and t.user_id = (select auth.uid())));
