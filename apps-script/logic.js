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

/** '' | '브랜드상품' | '브랜드명' | '품번'. 목록 일치(상품 먼저)가 품번 규칙보다 앞선다. */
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
 * 브랜드가 아닌 것 중 상위 count개를 자동 체크한다.
 */
function buildCandidates(keywordList, opts) {
  var exclude = (opts.child || []).concat(opts.extraExclude || []);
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
    rows.push({
      keyword: keyword,
      pc: pc,
      mobile: mobile,
      total: pc + mobile,
      comp: ['낮음', '중간', '높음'].indexOf(item.compIdx) >= 0 ? item.compIdx : '',
      brand: classifyBrand(keyword, opts.brand || []),
      selected: false,
    });
  });
  rows.sort(function (a, b) { return b.total - a.total; });
  var picked = 0;
  rows.forEach(function (r) {
    if (r.brand === '' && picked < opts.count) {
      r.selected = true;
      picked++;
    }
  });
  return { rows: rows, removedChild: removedChild };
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
