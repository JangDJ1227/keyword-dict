# 키워드 사전 (keyword-dict)

국내·해외 위탁 상품명과 태그에 넣을 키워드를 카테고리별로 모아 두는 도구. 네이버 검색광고 연관 키워드를 가져와서 어린이 대상 단어를 빼고, 브랜드·품번을 표시한 뒤 10개 또는 20개를 골라 복사한다.

```
브라우저(GitHub Pages)  ──POST text/plain {action, pass}──▶  Apps Script 웹앱(시트에 붙음)
       키 없음                                                  │ 스크립트 속성의 키로 서명
                                                               ├─▶ 네이버 검색광고 API /keywordstool
                                                               └─▶ 구글 시트(카테고리·후보·결과·제외어·브랜드)
```

- API 키는 Apps Script **스크립트 속성**에만 있다. 레포·브라우저·네트워크에는 나오지 않는다.
- 웹앱 주소는 공개돼도 되지만, 접속 비밀번호(`APP_PASS`)가 있어야 쓸 수 있다. 비밀번호는 브라우저에 저장하지 않는다.

## 개발

```bash
pnpm install
pnpm dev          # VITE_API_URL이 없으면 브라우저 안 가짜 데이터로 동작(아무 비밀번호나 열림)
pnpm tsc && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

- 프런트 규칙: `ReadersFarm/frontend-harness`(feature-based: `app → pages → features → shared`), 디자인: [DESIGN.md](DESIGN.md)
- GitHub 규칙: `ReadersFarm/github-convention`(이슈 → 브랜치 → PR → `gh pr merge --merge --delete-branch`, main 직접 push 금지)
- 서버: `apps-script/`(clasp). `logic.js`는 순수 함수라 `pnpm test`로 검사된다.

## 처음 설정 (사람이 직접)

### 1. 구글 시트 + Apps Script
1. 구글 시트를 새로 만든다(이름 예: 키워드 사전).
2. 메뉴 **확장 프로그램 → Apps Script**를 연다.
3. `apps-script/` 의 `Code.js`, `logic.js`, `naver.js` 내용을 같은 이름의 스크립트 파일로 붙여 넣는다. **프로젝트 설정 → "appsscript.json 표시"**를 켜고 `appsscript.json`도 붙여 넣는다.
   - clasp를 쓰면: `npm i -g @google/clasp` → `clasp login` → `apps-script/.clasp.json`을 `.clasp.json.example`처럼 만들고(scriptId는 프로젝트 설정에 있음) `clasp push`.
4. 편집기에서 함수 `setup`을 한 번 실행한다 → 권한 승인 → 시트에 탭 5개가 생긴다.
5. **프로젝트 설정 → 스크립트 속성**에 넣는다(값은 직접 입력, 어디에도 적지 않기):
   | 속성 | 값 | 언제 |
   |---|---|---|
   | `APP_PASS` | 접속 비밀번호(아무 긴 글자) | 지금 |
   | `MOCK` | `1` | 지금(키 넣기 전까지 샘플 응답) |
   | `NAVER_API_KEY` | 검색광고 엑세스라이선스 | 로직 다듬을 때 |
   | `NAVER_SECRET` | 검색광고 비밀키 | 로직 다듬을 때 |
   | `NAVER_CUSTOMER_ID` | 검색광고 CUSTOMER_ID | 로직 다듬을 때 |
6. **배포 → 새 배포 → 웹 앱**: 실행 = 나, 액세스 = 모든 사용자 → 배포 → `/exec`로 끝나는 주소를 복사한다.
   - 코드를 바꾸면 **배포 관리 → 수정 → 새 버전**으로 같은 주소를 유지한다.

### 2. GitHub
1. 저장소 **Settings → Pages → Source = GitHub Actions**.
2. **Settings → Secrets and variables → Actions → Variables**에 `VITE_API_URL` = 위의 `/exec` 주소. (비밀값 아님. 비워 두면 가짜 데이터로 배포된다.)
3. main에 병합되면 `Deploy Pages`가 `https://<계정>.github.io/keyword-dict/`로 배포한다.

### 3. 네이버 키를 넣은 뒤
- 스크립트 속성에 키 3개를 넣고 `MOCK`을 지운다. 화면의 노란 안내가 사라지면 연결된 것이다.
- 속도 한도: 카테고리 사이 1초, 429·5xx면 2·4·8초 쉬고 최대 3번 다시. 그래도 실패하면 그 카테고리만 실패로 남긴다.
