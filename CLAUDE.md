# keyword-dict 에이전트 규칙

명세는 옵시디언 볼트 `위탁사업/`의 REQ-004, FEAT-003, DATA-002.

## 반드시 따를 스킬
- 프런트엔드(`src/`): `ReadersFarm/frontend-harness`. feature-based(`app → pages → features → shared`), 고정 스택, `pnpm tsc && pnpm lint && pnpm format:check && pnpm test` 후 완료 보고.
- 디자인: `DESIGN.md`(leaders-farm-web 기준을 가져옴).
- GitHub: `ReadersFarm/github-convention`. 한국어, 이슈 → 브랜치 → PR, main 직접 push 금지, `gh pr merge --merge --delete-branch`만.

## 하네스와 다른 점 ([Conflict], 기존 결정 유지)
- `DQ-04`: 서버가 Apps Script라 쿠키·CSRF·401 흐름이 없다. 접속 비밀번호를 요청 본문에 싣고 메모리에만 둔다(Web Storage 금지는 지킴).
- `FB-06`: CORS 사전 요청을 피하려 `text/plain` POST. axios는 `src/shared/api/api-client.ts` 한 곳.
- `apps-script/`는 하네스 범위 밖(ESLint·Prettier 제외). 순수 로직은 `logic.js`에 두고 `logic.test.mjs`로 검사.

## 비밀정보
- 키·비밀번호는 Apps Script 스크립트 속성에만. 레포·볼트·채팅에 쓰지 않는다.
