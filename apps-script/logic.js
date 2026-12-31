// 순수 함수만 둔다(구글 서비스 호출 없음). Apps Script에서는 전역 함수로, 테스트(logic.test.mjs)에서는 vm으로 불러 쓴다.

var DEFAULT_CHILD_WORDS = [
  '어린이', '아동', '아기', '초등학생', '초등', '남아', '여아', '유아', '영아', '신생아',
  '키즈', '베이비', '주니어', '유치원', '아이용', 'kids', 'baby', 'junior',
];

// 숫자 뒤에 붙는 단위는 품번이 아니다(500ml, 2kg, 30cm ...).
var UNIT_RE = /^\d+(ml|l|kg|g|mg|cm|mm|m|p|ea|w|v|a|inch|in|gb|tb|mb|mah|hz|k|t|x)$/i;

function normWord(s) {
  return String(s).replace(/\s/g, '').toLowerCase();
}

/** 네이버 검색량: 숫자 또는 "< 10". "< 10"은 5로 본다. */
function parseVolume(v) {
  if (typeof v === 'number') return v;
  var s = String(v || '').trim();
  if (s.indexOf('<') === 0) return 5;
  var n = Number(s.replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
}

function containsAny(keyword, words) {
  var k = normWord(keyword);
  for (var i = 0; i < words.length; i++) {
    var w = normWord(words[i]);
    if (w && k.indexOf(w) >= 0) return true;
  }
  return false;
}

/** 영문과 숫자가 섞인 3자 이상 덩어리(단위 제외)가 있으면 품번. */
function hasModelCode(keyword) {
  var tokens = String(keyword).match(/[A-Za-z0-9]+/g) || [];
  for (var i = 0; i < tokens.length; i++) {
    var t = tokens[i];
    if (t.length >= 3 && /[A-Za-z]/.test(t) && /\d/.test(t) && !UNIT_RE.test(t)) return true;
  }
  return false;
}

/** '' | '브랜드상품' | '브랜드명' | '품번'(사전 표시인 '브랜드의심'은 buildCandidates가 붙인다). 목록 일치(상품 먼저)가 품번 규칙보다 앞선다. */
function classifyBrand(keyword, brandList) {
  var kinds = ['브랜드상품', '브랜드명'];
  for (var i = 0; i < kinds.length; i++) {
    var words = brandList.filter(function (b) { return b.kind === kinds[i]; }).map(function (b) { return b.word; });
    if (containsAny(keyword, words)) return kinds[i];
  }
  return hasModelCode(keyword) ? '품번' : '';
}

/**
 * 네이버 keywordList → 후보 줄.
 * 어린이 단어·추가 제외어가 든 키워드는 빼고, 브랜드 종류를 붙이고, 합계 순으로 정렬한 뒤
 * 분류 사전(dict)으로 쇼핑 분류·유형·관련 여부를 채워, 적합하고 브랜드가 아닌 상위 count개를 자동 체크한다.
 */
function buildCandidates(keywordList, opts) {
  var exclude = (opts.child || []).concat(opts.extraExclude || []);
  var dict = opts.dict || {};
  var seeds = opts.seeds || [];
  var paths = seedPaths(seeds, dict);
  var seen = {};
  var rows = [];
  var removedChild = 0;
  (keywordList || []).forEach(function (item) {
    var keyword = String(item.relKeyword || '').trim();
    if (!keyword || seen[keyword]) return;
    seen[keyword] = true;
    if (containsAny(keyword, exclude)) {
      removedChild++;
      return;
    }
    var pc = parseVolume(item.monthlyPcQcCnt);
    var mobile = parseVolume(item.monthlyMobileQcCnt);
    var entry = dict[normWord(keyword)];
    rows.push({
      keyword: keyword,
      pc: pc,
      mobile: mobile,
      total: pc + mobile,
      comp: ['낮음', '중간', '높음'].indexOf(item.compIdx) >= 0 ? item.compIdx : '',
      brand: classifyBrand(keyword, opts.brand || []) || (suspectBrand(keyword, entry, seeds) ? '브랜드의심' : ''),
      fit: judgeFit(entry, paths),
      path: entry ? entry.path : '',
      type: entry ? entry.type : '',
      selected: false,
    });
  });
  rows.sort(function (a, b) { return b.total - a.total; });
  applySelection(rows, opts.count);
  return { rows: rows, removedChild: removedChild, hasBase: paths.length > 0 };
}

/** 합계 순으로 정렬된 줄에서 적합하고 브랜드가 아닌 상위 count개를 체크한다. */
function applySelection(rows, count) {
  var picked = 0;
  rows.forEach(function (r) {
    r.selected = r.brand === '' && r.fit === '적합' && picked < count;
    if (r.selected) picked++;
  });
}

// ---- 분류 사전으로 관련 여부·브랜드 판별 ----

/** `분류` 탭의 앞 7칸 → {키워드: {path, brand, type}}. type은 판정 근거를 함께 적는다(예: "쇼핑형(불사자)"). */
function indexDictionary(rows) {
  var out = Object.create(null);
  rows.forEach(function (r) {
    var type = String(r[5] || '미확인');
    out[normWord(r[0])] = { path: String(r[2]), brand: r[3] === 'Y', type: type !== '미확인' && r[6] === '불사자' ? type + '(불사자)' : type };
  });
  return out;
}

/** `분류` 탭의 앞 10칸 → 대분류 하나의 키워드(검색량 많은 순). 줄 모양은 keyword.types.ts의 DictionaryRow. */
function pickDictionary(values, top) {
  var ids = Object.create(null);
  var paths = [];
  var rows = [];
  values.forEach(function (r) {
    if (r[1] !== top) return;
    var path = String(r[2]);
    if (!(path in ids)) ids[path] = paths.push(path) - 1;
    rows.push([String(r[0]), ids[path], Number(r[9]) || 0, String(r[5] || '미확인'), r[3] === 'Y' ? 1 : 0, r[8] === '대분류 확인' ? 1 : 0]);
  });
  rows.sort(function (a, b) { return b[2] - a[2]; });
  return { paths: paths, rows: rows };
}

/** 시작 키워드들의 쇼핑 카테고리 경로. 사전에 없는 것은 빠진다. */
function seedPaths(seeds, dict) {
  return seeds
    .map(function (s) { return (dict[normWord(s)] || {}).path; })
    .filter(function (p) { return p; });
}

/** '적합' | '부적합' | '미확인'(사전에 없거나 시작 키워드의 경로를 모를 때). */
function judgeFit(entry, paths) {
  if (!entry || !entry.path || !paths.length) return '미확인';
  return paths.indexOf(entry.path) >= 0 ? '적합' : '부적합';
}

/** 사전의 브랜드 표시는 틀린 것이 섞여 있다. 카테고리 이름과 같은 말(딸기)과 시작 키워드는 브랜드로 보지 않는다. */
function suspectBrand(keyword, entry, seeds) {
  if (!entry || !entry.brand) return false;
  var k = normWord(keyword);
  return entry.path.split(/[>/]/).concat(seeds).map(normWord).indexOf(k) < 0;
}

/** 시작 키워드를 네이버 hintKeywords 값으로(공백 제거, 최대 5개). */
function toHintKeywords(seeds) {
  return seeds
    .map(function (s) { return String(s).replace(/\s/g, ''); })
    .filter(function (s) { return s; })
    .slice(0, 5)
    .map(encodeURIComponent)
    .join(',');
}

/**
 * 구글 ID 토큰 내용(tokeninfo 응답)을 확인한다. 통과하면 null, 아니면 [code, 메시지].
 * AUTH = 다시 로그인하면 풀림, DENIED = 허용되지 않은 계정.
 */
function checkIdTokenClaims(claims, clientId, allowedEmails, nowSec) {
  var c = claims || {};
  if (!clientId || c.aud !== clientId) return ['AUTH', '이 앱의 로그인이 아닙니다. 다시 로그인해 주세요.'];
  if (c.iss !== 'accounts.google.com' && c.iss !== 'https://accounts.google.com')
    return ['AUTH', '구글 로그인이 아닙니다.'];
  if (!(Number(c.exp) > nowSec)) return ['AUTH', '로그인이 만료됐어요. 다시 로그인해 주세요.'];
  if (String(c.email_verified) !== 'true') return ['DENIED', '확인되지 않은 메일입니다.'];
  var email = String(c.email || '').trim().toLowerCase();
  var allowed = String(allowedEmails || '')
    .split(',')
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(String);
  if (!email || allowed.indexOf(email) < 0) return ['DENIED', '허용되지 않은 계정입니다.'];
  return null;
}

// ---- 분류 사전: 대분류 이름 → 쇼핑인사이트 분야 코드 ----
var INSIGHT_CATEGORIES = {
  '패션의류': '50000000',
  '패션잡화': '50000001',
  '화장품/미용': '50000002',
  '디지털/가전': '50000003',
  '가구/인테리어': '50000004',
  '출산/육아': '50000005',
  '식품': '50000006',
  '스포츠/레저': '50000007',
  '생활/건강': '50000008',
  '여가/생활편의': '50000009',
};

/** 같은 대분류끼리 5개씩 묶는다(호출당 최대 5개). rows: [{keyword, category}] */
function chunkByCategory(rows) {
  var open = {};
  var out = [];
  rows.forEach(function (r) {
    if (!INSIGHT_CATEGORIES[r.category]) return;
    if (!open[r.category] || open[r.category].rows.length === 5) {
      open[r.category] = { category: r.category, rows: [] };
      out.push(open[r.category]);
    }
    open[r.category].rows.push(r);
  });
  return out;
}

function insightBody(chunk, startDate, endDate) {
  return {
    startDate: startDate,
    endDate: endDate,
    timeUnit: 'date',
    category: INSIGHT_CATEGORIES[chunk.category],
    keyword: chunk.rows.map(function (r) { return { name: r.keyword, param: [r.keyword] }; }),
  };
}

/** 쇼핑인사이트 응답 → {키워드: 기간 전체 클릭 합}. 클릭이 없는 날은 응답에서 빠진다. */
function sumClicks(response) {
  var out = {};
  ((response && response.results) || []).forEach(function (r) {
    out[normWord(r.title)] = (r.data || []).reduce(function (s, d) { return s + Number(d.ratio || 0); }, 0);
  });
  return out;
}
