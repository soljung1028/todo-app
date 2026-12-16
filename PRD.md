# PRD — Todo 앱

[무엇] 내 컴퓨터에서 도는 Todo(할 일) 앱.

[기본 기능(CRUD)] 할 일 추가 / 목록 보기 / 완료 표시 / 삭제

[저장] 데이터는 내 컴퓨터의 무료 DB에 저장(껐다 켜도 남기)

[내가 넣고 싶은 기능]
1. 체크박스를 체크하면 할 일에 빨간 줄(취소선)이 그어진다
2. 할 일마다 마감일을 입력하고 목록에 표시한다
3. 할 일마다 카테고리를 여러 개 붙일 수 있다 (할 일 1개에 카테고리 여러 개, 카테고리 1개도 여러 할 일에 붙을 수 있다)
   - 카테고리 종류: 개인 / 강의 / 강의 준비
4. 할 일마다 중요도를 정한다 (3단계: 급함 / 보통 / 나중에)

[규칙] 무료 도구만. 비밀값은 .env로.
(로그인 같은 걸 넣는다면 직접 만들지 말고 검증된 라이브러리로.)

## DB 구조 (Supabase Postgres, `supabase/schema.sql`)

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

- `todos`: 할 일 본체. `user_id`로 소유자를 기록하고, RLS 정책으로 로그인한 사용자가 자기 할 일만 조회·추가·수정·삭제한다.
- `categories`: 카테고리 이름 목록(개인 / 강의 / 강의 준비). 로그인한 사용자는 읽기만 가능하다.
- `todo_categories`: 할 일과 카테고리를 잇는 연결 표(N:M). 할 일 하나에 카테고리 여러 개, 카테고리 하나가 여러 할 일에 붙을 수 있다. 할 일이나 카테고리가 지워지면 연결 행도 함께 지워진다.
