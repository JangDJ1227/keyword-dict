# 키워드 사전 (keyword-dict)

국내·해외 위탁 상품명과 태그에 넣을 키워드를 카테고리별로 모아 두는 도구. 네이버 검색광고 연관 키워드를 가져와서 어린이 대상 단어를 빼고, 브랜드·품번을 표시한 뒤 10개 또는 20개를 골라 복사한다.

```
브라우저(GitHub Pages)  ──POST text/plain {action, idToken}──▶  Apps Script 웹앱(시트에 붙음)
       키 없음                                                  │ 스크립트 속성의 키로 서명
                                                               ├─▶ 네이버 검색광고 API /keywordstool
                                                               └─▶ 구글 시트(카테고리·후보·결과·제외어·브랜드)
```

- API 키는 Apps Script **스크립트 속성**에만 있다. 레포·브라우저·네트워크에는 나오지 않는다.
- 로그인은 구글 계정으로 한다. 비밀번호는 이 앱을 지나가지 않는다(구글 2단계 인증도 그대로).
- 서버는 구글 ID 토큰을 검증(서명·만료·클라이언트 ID)하고 `ALLOWED_EMAILS`에 있는 메일만 통과시킨다. 토큰은 브라우저 메모리에만 있다.

## 개발

```bash
pnpm install
pnpm dev          # VITE_API_URL이 없으면 브라우저 안 가짜 데이터로 동작(로그인 없이 열림)
pnpm tsc && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

- 프런트 규칙: `ReadersFarm/frontend-harness`(feature-based: `app → pages → features → shared`), 디자인: [DESIGN.md](DESIGN.md)
- GitHub 규칙: `ReadersFarm/github-convention`(이슈 → 브랜치 → PR → `gh pr merge --merge --delete-branch`, main 직접 push 금지)
- 서버: `apps-script/`(clasp). `logic.js`는 순수 함수라 `pnpm test`로 검사된다.

## 처음 설정 (사람이 직접)

### 0. 구글 로그인용 클라이언트 ID (한 번만)
1. https://console.cloud.google.com → 프로젝트 만들기(이름 예: keyword-dict).
2. **API 및 서비스 → OAuth 동의 화면**: 사용자 유형 = 외부, 앱 이름·지원 메일 입력. 테스트 사용자에 내 구글 메일 추가(게시 안 해도 됨).
3. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**: 유형 = 웹 애플리케이션.
   - 승인된 JavaScript 원본: `https://jangdj1227.github.io`, `http://localhost:5173` (리디렉션 URI는 비워 둠)
4. 나온 **클라이언트 ID**(`…apps.googleusercontent.com`)를 복사한다. 공개값이라 비밀이 아니다. 클라이언트 보안 비밀번호는 쓰지 않는다.

### 1. 구글 시트 + Apps Script
1. 구글 시트를 새로 만든다(이름 예: 키워드 사전).
2. 메뉴 **확장 프로그램 → Apps Script**를 연다.
3. `apps-script/` 의 `Code.js`, `logic.js`, `naver.js`, `dictionary.js`, `assistant.js` 내용을 같은 이름의 스크립트 파일로 붙여 넣는다. **프로젝트 설정 → "appsscript.json 표시"**를 켜고 `appsscript.json`도 붙여 넣는다.
   - clasp를 쓰면: `npm i -g @google/clasp` → `clasp login` → `apps-script/.clasp.json`을 `.clasp.json.example`처럼 만들고(scriptId는 프로젝트 설정에 있음) `clasp push`.
4. 편집기에서 함수 `setup`을 한 번 실행한다 → 권한 승인 → 시트에 탭이 생긴다.
5. **프로젝트 설정 → 스크립트 속성**에 넣는다(값은 직접 입력, 어디에도 적지 않기):
   | 속성 | 값 | 언제 |
   |---|---|---|
   | `GOOGLE_CLIENT_ID` | 0단계의 클라이언트 ID | 지금 |
   | `ALLOWED_EMAILS` | 들어올 구글 메일(여러 개면 쉼표) | 지금 |
   | `MOCK` | `1` | 지금(키 넣기 전까지 샘플 응답) |
   | `NAVER_API_KEY` | 검색광고 엑세스라이선스 | 로직 다듬을 때 |
   | `NAVER_SECRET` | 검색광고 비밀키 | 로직 다듬을 때 |
   | `NAVER_CUSTOMER_ID` | 검색광고 CUSTOMER_ID | 로직 다듬을 때 |
6. **배포 → 새 배포 → 웹 앱**: 실행 = 나, 액세스 = 모든 사용자 → 배포 → `/exec`로 끝나는 주소를 복사한다.
   - 코드를 바꾸면 **배포 관리 → 수정 → 새 버전**으로 같은 주소를 유지한다.

### 2. GitHub
1. 저장소 **Settings → Pages → Source = GitHub Actions**.
2. **Settings → Secrets and variables → Actions → Variables**에 `VITE_API_URL` = 위의 `/exec` 주소, `VITE_GOOGLE_CLIENT_ID` = 0단계의 클라이언트 ID. (둘 다 비밀값 아님. 주소를 비워 두면 가짜 데이터로 배포된다.)
3. main에 병합되면 `Deploy Pages`가 `https://<계정>.github.io/keyword-dict/`로 배포한다.

### 3. 네이버 키를 넣은 뒤
- 스크립트 속성에 키 3개를 넣고 `MOCK`을 지운다. 화면의 노란 안내가 사라지면 연결된 것이다.
- 속도 한도: 카테고리 사이 1초, 429·5xx면 2·4·8초 쉬고 최대 3번 다시. 그래도 실패하면 그 카테고리만 실패로 남긴다.

### 4. 분류 사전 (쇼핑형·검색형)
판정은 코드가 한다: `쇼핑인사이트 클릭 ÷ 검색광고 검색량`을 대분류별 기준 키워드와 비교(`logic.js`, `dictionary.js`).
1. `python tools/build-dictionary.py <불사자 엑셀 폴더> <출력 폴더>` → `분류사전.sqlite`(전체), `분류.csv`(검증 대상), `시험.csv`(100개). 불사자 자료는 재배포 금지이므로 저장소에 넣지 않는다.
2. 시트에서 **파일 → 가져오기 → 새 시트 삽입**으로 두 CSV를 넣는다. **"텍스트를 숫자, 날짜, 수식으로 변환"은 끈다.** 탭 이름은 `분류`, `시험`.
   - `분류` 탭의 끝 두 칸(카테고리번호·스마트스토어카테고리)은 스마트스토어 카테고리 파일에 맞춰 PC에서 채운다. 비어 있어도 화면은 불사자 카테고리로 나온다.
   - `분류` 탭에 줄을 붙이거나 카테고리를 고친 뒤에는 시트 메뉴 **분류 사전 → 정렬하고 목차 만들기**를 누른다. 카테고리순으로 정렬하고 `목차` 탭을 새로 쓴다. 웹은 이 목차로 고른 중분류의 줄만 읽으며, 목차가 맞지 않으면 안내를 띄운다.
   - `마켓연결` 탭(스마트스토어 카테고리번호마다 마켓 6곳의 번호·카테고리·방법)도 PC에서 채운다. 틀린 연결은 이 탭에서 고치고 웹을 새로고침하면 바뀐다.
3. 쇼핑인사이트 키: 개발자센터 키(`NAVER_SEARCH_ID`, `NAVER_SEARCH_SECRET`)를 쓴다. NAVER API HUB 키를 `API_HUB_ID`, `API_HUB_SECRET`에 넣으면 그쪽을 먼저 쓴다. 편집기에서 `dictPing`을 실행하면 접속을 확인한다. `NAVER_API_KEY` 등 검색광고 키 3개도 필요하다.
4. 시트를 새로 고치면 생기는 메뉴 **분류 사전**에서 `1. 시험 100개 조회` → `시험` 탭의 정답을 `쇼핑형`/`검색형`으로 채움 → `2. 시험 채점`(60개 이상 판정하고 그중 90% 이상 맞으면 통과) → `3. 전체 검증 이어하기`.
   - 점수 0.27 이상만 쇼핑형, 나머지는 미확인. 점수·검색량은 저장하므로 검색형 규칙은 나중에 정한다.
   - 매일 자동으로 돌리려면 Apps Script 왼쪽 **트리거**에서 `dictVerify`를 시간 기반(일 단위)으로 추가한다.
   - 웹의 [가져오기]는 `분류` 탭에서 쇼핑 분류·브랜드·유형을 찾아 후보에 붙인다. 시작 키워드와 분류 경로가 같은 것만 자동 선택하며, 그중 쇼핑형만 고른다(모자라도 다른 유형으로 채우지 않는다).
   - 3번은 한 번에 5분 안쪽으로 돌고 멈춘 곳부터 이어진다. 손으로 고친 줄은 근거를 `눈검수`로 두면 덮지 않는다.

### 5. 키워드 상담 (이 PC의 ChatGPT 로그인)
`#/chat` 화면은 API 키 없이 이 PC에 로그인된 ChatGPT를 쓴다. 지금은 GPT만 된다.
1. OpenAI 공식 프로그램 `codex`와 파이썬 이미지 라이브러리(`pip install pillow`, 상세 이미지를 자를 때 쓴다)를 설치한다.
2. `python tools/ai-helper.py`를 켠다(쓰는 동안 계속 켜 둔다). 주소는 `http://127.0.0.1:8765`이고 이 PC 밖에서는 열리지 않는다. 배포된 화면과 `http://localhost:5173`, `:5198`의 요청만 받는다.
3. 화면에서 **ChatGPT 로그인**을 누른다. 로그인은 OpenAI 창에서 하며 비밀번호와 토큰은 이 앱을 지나가지 않는다. 브라우저가 이 기기의 앱에 접근해도 되는지 물으면 허용한다.

- **상품 1개**: 설명이나 상품 링크를 넣는다. 링크는 도우미(`tools/product_page.py`)가 이 PC에서 한 번 열어 글과 상세 이미지를 읽는다. 쿠팡처럼 막는 사이트는 피해 가지 않고, 설명 글이나 캡처를 붙여 넣게 한다.
- **여러 상품**: 이름을 쉼표나 줄바꿈으로 5개까지 넣으면 상품마다 표가 나온다.
- 질문 내용, 읽은 상세페이지의 글과 이미지, 상품명, 키워드와 검색량은 OpenAI로 보내지고 ChatGPT 요금제의 사용량을 쓴다. 구글 로그인 토큰은 도우미에 보내지 않는다.
- AI는 키워드를 고르고 설명만 한다. 검색량·유형·카테고리는 서버(`aiVolumes`, `aiDetails`)가 준 값이다. 유형은 API HUB로 확인한 것만 쇼핑형으로 적고, 점수와 확인한 때를 표에 보여 준다.
- 대화는 브라우저 메모리에만 있어 새로고침하거나 로그아웃하면 지워진다.
