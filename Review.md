# AIFFEL Campus Agent Code Review Templete
- 개발자 : 정솔
- 리뷰어 : 김대영

# ART(Agent Review Template)
[x]  **1. 원하는 기능이 의도한 대로 동작하나요?**
- 요청(프롬프트)한 기능이 정상적으로 구현되었는지?
- 실제 실행 화면/결과물을 캡처하여 근거로 첨부

**요청 기능** (`PRD.md`): 로그인한 사용자가 자기 할 일을 추가·조회·완료·삭제하고 데이터가 Supabase에 남는 Todo 앱, 그리고 직접 정한 기능 4가지(빨간 취소선, 마감일, 카테고리 여러 개, 중요도 3단계)

**확인 결과**: ✅ 요청한 기능이 모두 구현되어 있음 (코드 확인, 개발자 제출 캡처, 리뷰어 직접 실행으로 확인)

| 기능 | 결과 | 확인 근거 |
|------|------|-----------|
| 할 일 추가 / 목록 / 완료 표시 / 삭제 | ✅ | `server.js` 엔드포인트 5개, 캡처 02 |
| 체크하면 빨간 줄(취소선) | ✅ | `style.css` 76~82번째 줄, 캡처 02 |
| 마감일 입력·표시 | ✅ | `index.html` 36번째 줄, `app.js` 91번째 줄, `server.js`의 `parseDue` |
| 카테고리 여러 개 (개인/강의/강의 준비, N:M) | ✅ | `schema.sql`의 `todo_categories` 연결 표, `app.js` 93번째 줄 |
| 중요도 3단계 (급함/보통/나중에) | ✅ | `schema.sql` 17번째 줄 `check`, `server.js` 33번째 줄, 중요도순 정렬 |
| 서버를 껐다 켜도 데이터 유지 | ✅ | 개발자 캡처 03 (Supabase에 저장) |
| 이메일 가입·로그인 (Supabase Auth) | ✅ | `server.js`의 `/auth/signup`, `/auth/login` |
| 로그인 없이 API 호출 차단 | ✅ | 직접 확인: 토큰 없는 `GET /todos`, `DELETE /todos/1` → 401 |
| 입력 검사 (이메일 형식, 비밀번호 길이, 깨진 JSON) | ✅ | 직접 확인: 모두 400과 한글 안내 문구 |
| 사용자 간 데이터 분리 (RLS) | ✅ | 개발자 캡처 04, 05 (B에게 A의 할 일이 안 보임, 정책 8개) |

> **리뷰어가 직접 실행한 범위**: 로그인 화면, 로그인 없는 요청 차단, 입력 검사. 로그인 이후의 추가·삭제와 RLS 동작은 Supabase 프로젝트가 있어야 해서 직접 재현하지 못했고, `schema.sql`·코드를 읽은 결과와 개발자가 제출한 캡처로 확인했습니다.

**실행 화면 캡처**

> 로그인 화면 (리뷰어가 앱을 직접 실행해 캡처)

![로그인 화면](Review_fig/01_login_screen.jpg)

> 완료 표시 시 빨간 취소선, 마감일·중요도·카테고리 표시 (개발자 제출 캡처)

![빨간 취소선](Review_fig/02_dev_strikethrough.png)

> 서버를 껐다 켠 뒤에도 로그인과 할 일이 남아 있음 (개발자 제출 캡처)

![재시작 후](Review_fig/03_dev_after_restart.png)

> 다른 계정(B)으로 로그인하면 A의 할 일이 보이지 않음 (개발자 제출 캡처)

![B에게 A의 할 일이 안 보임](Review_fig/04_dev_rls_b_empty.png)

> Supabase RLS 정책 8개 (개발자 제출 캡처)

![RLS 정책 8개](Review_fig/05_dev_rls_policies.png)

---

[x]  **2. 보안 검토를 수행했나요?**
- API 키, 비밀번호 등 민감 정보가 코드에 하드코딩되지 않았는지
- 사용자 입력값 검증 등 기본 보안 사항 확인
- 외부 데이터/의존성 사용 시 출처와 위험 검토했는지

**확인 결과**: ✅ 기본 보안은 잘 갖춰져 있음, ⚠️ 로그인 토큰 보관 방식은 개선 여지가 있음

**민감 정보 하드코딩 여부** ✅
- 키와 주소는 `.env`에서 읽고(`SUPABASE_URL`, `SUPABASE_ANON_KEY`), `.env`는 `.gitignore`에 있음. `.env.example`에는 자리 표시 값만 있고 Git 이력에도 키가 없음
- RLS를 우회하는 `secret(service_role)` 키를 쓰지 않고, 백엔드가 로그인한 사용자의 토큰으로 Supabase를 호출해서 RLS가 실제로 적용됨
- 화면 코드(`app.js`)에는 Supabase 주소나 키가 없고 백엔드 엔드포인트만 호출함

**사용자 입력 검증과 기본 보안** ✅
- 입력 검사(제목 길이, 날짜 형식, 중요도 목록, 카테고리 번호, 이메일·비밀번호 형식)를 백엔드에서 다시 함. 직접 요청해 보니 잘못된 값은 모두 400과 한글 안내로 거절됨
- 사용자 입력을 `textContent`로 출력해서 XSS(악성 스크립트 삽입) 경로가 없고, 쿼리는 supabase-js의 파라미터로 전달해 SQL 인젝션 경로가 없음
- 표 3개 모두 RLS를 켰고 `anon` 권한을 회수함. 연결 표(`todo_categories`)의 정책도 "내 할 일인지"를 확인함
- 서버를 `127.0.0.1`에만 열어 같은 와이파이의 다른 기기가 접근할 수 없음 (`server.js` 303번째 줄)

**외부 의존성 검토** ✅
- 의존성은 `express`, `@supabase/supabase-js`(Supabase 공식 SDK), `better-sqlite3` 3개. `npm audit`(`package-lock.json` 기준) 결과 알려진 취약점 0건
- 다만 `better-sqlite3`는 전환 뒤 쓰지 않는 의존성이라 정리가 필요함 (아래 개선 제안 1)

**보완할 점** ⚠️
- 로그인 토큰을 `localStorage`에 저장함 (`app.js` 3번째, 184번째 줄). 나중에 XSS가 생기면 토큰이 탈취될 수 있음
- 로그아웃이 브라우저의 토큰만 지우고 Supabase 세션은 종료하지 않음
- refresh 토큰을 쓰지 않아서 access 토큰이 만료되면 다시 로그인해야 함

---

[x]  **3. 에러가 난 부분을 디버깅하여 "문제를 해결한 기록"을 남겼나요?**
- 에이전트가 만든 코드의 오류를 어떻게 발견하고 수정했는지
- 새로운 시도 및 추가 실험이 기록되어 있는지

**확인 결과**: ⚠️ 새로운 시도와 확인 기록은 잘 남아 있으나, 오류를 발견하고 고친 과정의 기록은 부족

**남아 있는 기록**
- 커밋 7개가 단계별로 나뉘어 있음: 표 만들기 → 서버와 화면 → Supabase 전환 → 확인 기록·캡처 (`git log`). 로컬 SQLite 단계의 코드는 커밋 `f8ce4f8`에 보존되어 있음
- README의 "확인 기록"에 로컬 저장, 클라우드 전환, RLS 확인을 직접 적음. 특히 RLS를 A→B뿐 아니라 B→A 방향으로도 확인한 것은 의미 있는 추가 실험임
- `server.js` 231번째 줄에서 카테고리 연결이 실패하면 할 일도 취소하는 롤백 처리를 하고, 오류를 한곳에서 처리함. 오류 상황을 예상해서 대응한 흔적임

**부족한 점**
- 에이전트가 만든 코드에서 무슨 오류가 났고 어떻게 발견해서 고쳤는지 적은 기록이 없음
- SQLite 시절의 `db.js`와 `better-sqlite3`가 Supabase 전환 뒤에도 남아 있는데, 남겨 둔 이유가 어디에도 적혀 있지 않음

---

# 참고 링크 및 코드 개선

## 1.리뷰 시 참고한 링크가 있다면 링크와 간략한 설명을 첨부합니다.

| 링크 | 설명 |
|------|------|
| [Supabase: Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) | `schema.sql`의 RLS 정책(`using`, `with check`, `(select auth.uid())`)이 권장 방식인지 비교한 문서 |
| [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys) | publishable(anon) 키와 secret(service_role) 키의 차이. RLS를 우회하는 키를 쓰지 않는 설계의 근거 |
| [Supabase: User sessions](https://supabase.com/docs/guides/auth/sessions) | access 토큰과 refresh 토큰의 수명과 갱신 방식. 토큰 만료 시 재로그인 문제 검토에 사용 |
| [Supabase JS: rpc()](https://supabase.com/docs/reference/javascript/rpc) | DB 함수를 호출해 여러 쿼리를 한 번에(원자적으로) 처리하는 방법. 개선 제안 3의 근거 |
| [OWASP: HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) | `localStorage`에 토큰을 두면 XSS 때 위험하다는 설명(Local Storage 항목). 개선 제안 2의 근거 |
| [OWASP: Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) | 세션 토큰 보관과 로그아웃 시 세션 종료에 대한 권장 사항 |
| [MDN: HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies) | `HttpOnly`, `SameSite` 쿠키 속성 설명. 토큰을 쿠키로 옮기는 방법 |
| [MDN: Node.textContent](https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent) | `app.js`가 입력값을 `textContent`로 출력해 XSS를 막는 이유 |
| [Express: Error handling](https://expressjs.com/en/guide/error-handling.html) | 정솔님이 `wrap`과 공통 오류 처리기로 구현한 방식과 Express 5의 비동기 오류 처리 비교 |

## 2.리뷰를 통해 개선을 제안할 부분이 있다면 내용과 간략한 설명을 첨부합니다.

### 제안 1 — SQLite 시절 코드와 의존성 정리

**현재**: `server.js`는 Supabase만 쓰는데, `db.js`(SQLite)와 `package.json`의 `better-sqlite3`가 남아 있고 `db.js`의 주석("DB에 접속하는 코드는 이 파일과 server.js에만")도 지금 구조와 맞지 않음. 쓰지 않는 네이티브 모듈이라 설치가 느리고 환경에 따라 빌드 오류가 날 수 있음.

**개선**: 쓰지 않는 파일과 의존성을 지우고, 로컬 단계 코드는 이미 있는 커밋 `f8ce4f8`(태그를 붙이면 더 찾기 쉬움)에 맡김.

```diff
 "dependencies": {
   "@supabase/supabase-js": "^2.120.0",
-  "better-sqlite3": "^13.2.0",
   "express": "^5.3.0"
 }
```

```bash
git rm db.js
npm uninstall better-sqlite3
```

### 제안 2 — 토큰을 httpOnly 쿠키로 보관하고 로그아웃 때 세션 종료

**현재**: 토큰을 `localStorage`에 저장하고(`app.js` 3, 184번째 줄), 로그아웃은 브라우저의 값만 지움. refresh 토큰이 없어 access 토큰이 만료되면 다시 로그인해야 함.

**개선**: 로그인 응답에서 토큰을 JSON으로 주는 대신 `httpOnly` 쿠키로 심으면, 화면의 JS는 토큰을 읽을 수 없어서 XSS가 생겨도 탈취가 어렵고 `localStorage` 코드도 사라짐. refresh 토큰도 쿠키에 두고 만료 시 서버가 갱신하면 재로그인이 줄어듦.

```js
// server.js — 로그인 성공 시 (cookie-parser 필요)
res.cookie('sb-access-token', data.session.access_token, {
  httpOnly: true,       // 화면 JS가 읽을 수 없음
  sameSite: 'strict',   // 다른 사이트에서 보낸 요청에는 쿠키를 안 보냄
  secure: process.env.NODE_ENV === 'production',
  maxAge: data.session.expires_in * 1000,
});
res.json({ email: data.user.email });

// requireLogin — 헤더 대신 쿠키에서 토큰을 읽음
const token = req.cookies['sb-access-token'] || '';
```

### 제안 3 — 카테고리 교체를 DB 함수 하나로 (원자적으로)

**현재**: `PATCH /todos/:id`의 `setLinks`가 연결을 지우고(`delete`) 다시 넣는(`insert`) 두 번의 요청으로 이루어져서, 그 사이에 실패하면 카테고리가 사라진 채로 남음. `POST`에는 롤백이 있는데 `PATCH`에는 없음.

**개선**: 두 동작을 DB 함수 하나로 묶으면 한 트랜잭션이라 전부 성공하거나 전부 취소됨. `security invoker`라서 RLS도 그대로 적용됨.

```sql
create or replace function public.set_todo_categories(p_todo_id bigint, p_category_ids bigint[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.todo_categories where todo_id = p_todo_id;
  insert into public.todo_categories (todo_id, category_id)
  select p_todo_id, unnest(p_category_ids);
end;
$$;

revoke execute on function public.set_todo_categories(bigint, bigint[]) from public, anon;
grant  execute on function public.set_todo_categories(bigint, bigint[]) to authenticated;
```

```js
// server.js — setLinks 대신 한 번만 호출
const { error } = await sb.rpc('set_todo_categories', { p_todo_id: todoId, p_category_ids: categoryIds });
if (error) fail(error);
```

### 제안 4 — "문제를 해결한 기록"을 README에 남기기

**현재**: 확인 기록은 있지만, 에이전트와 작업하며 만난 오류와 해결 과정이 문서에 없음.

**개선**: 오류가 났을 때 세 줄만 적어도 ART 3번이 충족되고, 나중에 같은 문제를 만났을 때 바로 참고할 수 있음.

```markdown
## 문제 해결 기록

| 증상 | 원인 | 해결 |
|---|---|---|
| (예) 가입 후 확인 메일이 안 옴 | 무료 플랜의 메일 발송 횟수 제한 | 개발 중에는 "Confirm email"을 끔 |
| (예) 로그인 후 `table not found` 오류 | `schema.sql`을 아직 실행하지 않음 | SQL Editor에서 `schema.sql` 실행 |
```

# 총평

**잘된 점**

요구사항을 빠짐없이 충실하게 구현한 프로젝트입니다. `PRD.md`에 적은 기능 4가지(취소선, 마감일, 카테고리 여러 개, 중요도)가 모두 동작하고, 카테고리를 연결 표로 나눈 N:M 설계도 정확합니다. 특히 보안 구조가 인상적입니다. 화면은 Supabase를 모르고, 백엔드가 로그인한 사용자의 토큰으로 호출하며, RLS를 우회하는 secret 키를 쓰지 않고, 정책을 표마다 꼼꼼히 걸었습니다. 입력 검사를 백엔드에서 다시 하고 오류를 한곳에서 처리하며 `POST` 실패 시 롤백까지 넣은 점에서 "잘못될 수 있는 경우"를 미리 생각한 것이 보입니다. 커밋을 단계별로 나누고 README의 확인 기록과 캡처를 정리해 둔 덕분에 리뷰하기도 쉬웠습니다. RLS를 A→B, B→A 양방향으로 확인한 점도 좋았습니다.

**보완할 점**

첫째, 전환 과정에서 남은 SQLite 코드(`db.js`, `better-sqlite3`)를 정리하면 구조가 더 깔끔해집니다. 둘째, 로그인 토큰을 `localStorage` 대신 httpOnly 쿠키로 옮기면 보안이 한 단계 올라가고 refresh 토큰으로 재로그인도 줄일 수 있습니다. 셋째, `PATCH`의 카테고리 교체를 DB 함수로 묶어 원자적으로 만들면 안전합니다. 마지막으로, 오류를 만나고 해결한 과정을 README에 짧게라도 남기면 ART 3번의 "문제를 해결한 기록"이 완성되고 학습 효과도 커집니다. 기능과 보안의 기본기가 탄탄해서, 위 개선만 반영하면 완성도가 매우 높은 프로젝트가 될 것입니다.
