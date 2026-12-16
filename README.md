# Todo 앱

로그인한 사용자가 자기 할 일을 추가하고, 완료 표시하고, 삭제할 수 있는 앱입니다. 데이터는 클라우드 DB(Supabase)에 저장되어 새로고침하거나 서버를 껐다 켜도 남고, 다른 사용자의 할 일은 보이지 않습니다.

## 기능

- 할 일 추가 / 목록 보기 / 완료 표시 / 삭제
- 체크하면 제목에 빨간 줄(취소선)
- 할 일마다 마감일 표시
- 할 일마다 카테고리 여러 개 (개인 / 강의 / 강의 준비)
- 할 일마다 중요도 3단계 (급함 / 보통 / 나중에)
- 이메일 가입·로그인 (Supabase Auth), 내 할 일만 조회·추가·수정·삭제 (RLS)

## 구조

화면(`public/`) → 백엔드(`server.js`, Express) → Supabase(Postgres, 로그인, RLS)

- 화면은 Supabase에 직접 가지 않고 백엔드 엔드포인트로만 요청합니다.
- 백엔드는 로그인한 사용자의 토큰으로 Supabase를 호출하므로 RLS 규칙이 실제로 적용됩니다. RLS를 건너뛰는 `secret(service_role)` 키는 쓰지 않습니다.
- 입력 검사는 백엔드에서 다시 하고, 값은 파라미터로 따로 전달합니다.

| 엔드포인트 | 하는 일 |
|---|---|
| `POST /auth/signup`, `POST /auth/login` | 가입, 로그인 |
| `GET /categories` | 카테고리 목록 |
| `GET /todos` | 내 할 일 목록 |
| `POST /todos` | 할 일 추가 |
| `PATCH /todos/:id` | 완료·제목·마감일·중요도·카테고리 수정 |
| `DELETE /todos/:id` | 할 일 삭제 |

### DB 구조

표 3개: `todos`, `categories`, `todo_categories`(할 일과 카테고리를 잇는 연결 표, N:M). 표와 RLS 정책은 `supabase/schema.sql`에 있습니다.

```mermaid
erDiagram
  TODOS ||--o{ TODO_CATEGORIES : has
  CATEGORIES ||--o{ TODO_CATEGORIES : used_in
  TODOS {
    bigint id PK
    uuid user_id "누구의 할 일인지"
    text title "1~200자"
    boolean done
    date due "선택"
    text priority "급함 / 보통 / 나중에"
    timestamptz created_at
  }
  CATEGORIES {
    bigint id PK
    text name "UNIQUE: 개인 / 강의 / 강의 준비"
  }
  TODO_CATEGORIES {
    bigint todo_id PK,FK
    bigint category_id PK,FK
  }
```

- `todos`: 할 일 본체. `user_id`로 소유자를 기록하고, RLS 정책으로 로그인한 사용자가 자기 할 일만 조회·추가·수정·삭제합니다.
- `categories`: 카테고리 이름 목록(개인 / 강의 / 강의 준비). 로그인한 사용자는 읽기만 가능합니다.
- `todo_categories`: 할 일 하나에 카테고리 여러 개, 카테고리 하나가 여러 할 일에 붙을 수 있어서 연결 표가 필요합니다. 할 일이나 카테고리가 지워지면 연결 행도 함께 지워집니다.

## 실행 방법

Node.js(LTS)와 Supabase 프로젝트가 필요합니다.

1. `supabase/schema.sql` 전체를 Supabase 대시보드의 SQL Editor에서 실행합니다.
2. `.env.example`을 복사해 `.env`를 만들고 프로젝트 주소와 공개용(publishable) 키를 넣습니다. (secret 키는 넣지 않습니다)
3. 실행합니다.

```
npm install
npm start
```

브라우저에서 `http://localhost:3000`을 엽니다. (`index.html` 파일을 직접 열면 백엔드가 없어 동작하지 않습니다.)

`.env`와 `todo.db`는 Git에 올리지 않습니다.

## 작동 화면

| 화면 | 캡처 |
|---|---|
| 클라우드: 완료 표시(빨간 줄)와 새로고침 후 유지 | ![](screenshots/21-cloud-strikethrough.png) |
| 다른 계정(B)으로 로그인하면 A의 할 일이 보이지 않음 | ![](screenshots/22-rls-b-sees-nothing.png) |
| Supabase의 RLS 정책 8개 | ![](screenshots/12-policies-8-rows.png) |
| B가 자기 할 일을 만든 화면 (B에게는 B의 것만 보임) | ![](screenshots/24-b-adds-todo.png) |
| A로 다시 로그인한 화면 (B의 할 일이 보이지 않음) | ![](screenshots/25-rls-a-relogin-after-b.png) |
| 서버를 끄면 앱이 열리지 않음 (백엔드가 없으면 멈춤) | ![](screenshots/26-server-off-connection-refused.png) |
| 서버를 다시 켜고 새로고침한 화면 (로그인과 할 일이 그대로 남음) | ![](screenshots/27-cloud-after-restart.png) |
| 로컬 SQLite 단계: 완료 표시 | ![](screenshots/02-local-strikethrough.png) |
| 로컬 SQLite 단계: DB 뷰어에서 `todos` 행 확인 | ![](screenshots/04-dbbrowser-todos.png) |
| 로컬 SQLite 단계: 연결 표 `todo_categories` | ![](screenshots/05-dbbrowser-todo-categories.png) |

(3분 시연 영상 대신 위 화면 캡처로 제출합니다. 캡처 파일은 `screenshots` 폴더에 있습니다.)

## 확인 기록

(아래 세 줄은 직접 적은 확인 기록입니다.)

- 로컬 저장(SQLite): 로컬에서 추가하고, 호스트 주소를 크롬에 넣고 시작됨을 확인했고, 새로고침과 서버 재시작 뒤에도 남았고, DB 뷰어에서 행을 봤다. (이 버전은 커밋 `f8ce4f8`에 남아 있습니다.)
- 클라우드 전환(Supabase): 저장 위치를 내 컴퓨터의 SQlite 파일에서 클라우드 DB 인 Supabase 로 바꾼뒤, 계정 a@example.com으로 가입해 로그인했다. 할일을 추가하고 완료 표시를 했으며 새로고침을 눌러도 로그인과 할일이 그대로 남아 있음을 확인 했다.
- RLS 확인: 계정 A로 만든 "가족 여행"은 계정 B로 로그인하면 보이지 않았고, B가 만든 "어머니 요양원 연락하기"도 A로 다시 로그인하면 보이지 않아서 서로의 할 일이 분리되는 것을 확인했다.

## 사용한 도구

Node.js, Express, Supabase(Postgres, Auth, RLS), @supabase/supabase-js, Claude Code
