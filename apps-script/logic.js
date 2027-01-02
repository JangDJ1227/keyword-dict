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
 * 분류 사전(dict)으로 쇼핑 분류·유형·관련 여부를 채워, 적합하고 브랜드가 아닌 쇼핑형만 count개까지 자동 체크한다.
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

/** "쇼핑형"과 "쇼핑형(불사자)". src/features/candidates/filter-candidates.ts의 isShopping과 같은 기준. */
function isShoppingType(type) {
  return type.indexOf('쇼핑형') === 0;
}

/** 합계 순으로 정렬된 줄에서 적합하고 브랜드가 아닌 쇼핑형만 count개까지 고른다. 모자라도 다른 유형으로 채우지 않는다. */
function applySelection(rows, count) {
  rows
    .filter(function (r) { return r.brand === '' && r.fit === '적합' && isShoppingType(r.type); })
    .slice(0, count)
    .forEach(function (r) { r.selected = true; });
}

// ---- 분류 사전으로 관련 여부·브랜드 판별 ----

/** `분류` 탭의 앞 7칸과 스마트스토어카테고리 칸(없으면 불사자 것) → {키워드: {path, brand, type}}. type은 판정 근거를 함께 적는다(예: "쇼핑형(불사자)"). */
function indexDictionary(rows, storePaths) {
  var out = Object.create(null);
  rows.forEach(function (r, i) {
    var type = String(r[5] || '미확인');
    out[normWord(r[0])] = { path: String(storePaths[i][0] || r[2]), brand: r[3] === 'Y', type: type !== '미확인' && r[6] === '불사자' ? type + '(불사자)' : type };
  });
  return out;
}

var NO_MID = '(중분류 없음)'; // src/features/dictionary/browse-dictionary.ts와 같은 이름

function midOf(path) {
  return path.split('>')[1] || NO_MID;
}

/** 카테고리 경로 목록(시트 2번째 줄부터) → `목차` 탭 줄. 같은 중분류가 이어진 곳마다 한 줄. */
function indexRuns(paths) {
  var runs = [];
  paths.forEach(function (path, i) {
    var top = path.split('>')[0];
    var mid = midOf(path);
    var last = runs[runs.length - 1];
    if (last && last[0] === top && last[1] === mid) last[3]++;
    else runs.push([top, mid, i + 2, 1]);
  });
  return runs;
}

/** `목차` 탭 → 중분류마다 {top, name, count}(많은 순). 떨어져 있는 같은 중분류는 더한다. */
function countGroups(runs) {
  var byKey = Object.create(null);
  runs.forEach(function (r) {
    var key = r[0] + '>' + r[1];
    byKey[key] = byKey[key] || { top: r[0], name: r[1], count: 0 };
    byKey[key].count += r[3];
  });
  return Object.keys(byKey).map(function (k) { return byKey[k]; }).sort(function (a, b) { return b.count - a.count; });
}

/** `분류` 탭 → 고른 중분류들의 키워드(검색량 많은 순). 경로는 스마트스토어 것, 없으면 불사자 것. codes는 paths와 같은 순서의 카테고리번호. 줄 모양은 keyword.types.ts의 DictionaryRow. */
function pickDictionary(values, top, mids) {
  var ids = Object.create(null);
  var paths = [];
  var codes = [];
  var rows = [];
  values.forEach(function (r) {
    var path = String(r[12] || r[2]);
    if (path.split('>')[0] !== top || mids.indexOf(midOf(path)) < 0) return;
    if (!(path in ids)) {
      ids[path] = paths.push(path) - 1;
      codes.push(String(r[11] || ''));
    }
    rows.push([String(r[0]), ids[path], Number(r[9]) || 0, String(r[5] || '미확인'), r[3] === 'Y' ? 1 : 0, r[8] === '대분류 확인' ? 1 : 0]);
  });
  rows.sort(function (a, b) { return b[2] - a[2]; });
  return { paths: paths, codes: codes, rows: rows };
}

/** `마켓연결` 탭 → 마켓마다 {name, links}. links는 codes와 같은 순서의 [번호, 카테고리, 방법]. 못 정한 것은 null. */
function pickMarkets(headers, rows, codes) {
  var byCode = Object.create(null);
  rows.forEach(function (r) { byCode[String(r[0])] = r; });
  var out = [];
  for (var c = 2; c < headers.length; c += 3) {
    out.push({
      name: headers[c].replace(/ 번호$/, ''),
      links: codes.map(function (code) {
        var r = code && byCode[code];
        return r && r[c] !== '' ? [String(r[c]), String(r[c + 1]), String(r[c + 2])] : null;
      }),
    });
  }
  return out;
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

// ---- 분류 사전: 네이버 쇼핑 클릭 ÷ 검색량으로 쇼핑형·검색형 판정 ----
// ref는 점수의 기준(=1)이 되는 일반 쇼핑 키워드. 코드가 틀리면 기준 클릭이 0이라 판정하지 않는다.
var INSIGHT_CATEGORIES = {
  '패션의류': { code: '50000000', ref: '원피스' },
  '패션잡화': { code: '50000001', ref: '운동화' },
  '화장품/미용': { code: '50000002', ref: '클렌징오일' },
  '디지털/가전': { code: '50000003', ref: '모니터' },
  '가구/인테리어': { code: '50000004', ref: '식탁의자' },
  '출산/육아': { code: '50000005', ref: '카시트' },
  '식품': { code: '50000006', ref: '반찬' },
  '스포츠/레저': { code: '50000007', ref: '캠핑의자' },
  '생활/건강': { code: '50000008', ref: '섬유유연제' },
  '여가/생활편의': { code: '50000009', ref: '근조화환' },
};
var SHOPPING_MIN = 0.27; // 2026-12-23 1차 시험 100개로 정한 값
var MIN_VOLUME = 11; // PC·모바일이 모두 "< 10"(합 10)이면 나눗셈이 무의미하다
var TRIAL_MIN_DECIDED = 60; // 시험 100개 중 판정해야 하는 최소 개수
var TRIAL_MIN_RATE = 0.9; // 판정한 것 중 일치 비율

/** 같은 대분류끼리 4개씩 묶는다(호출당 5칸 중 1칸은 기준 키워드). rows: [{keyword, category}] */
function chunkByCategory(rows) {
  var open = {};
  var out = [];
  rows.forEach(function (r) {
    if (!INSIGHT_CATEGORIES[r.category]) return;
    if (!open[r.category] || open[r.category].rows.length === 4) {
      open[r.category] = { category: r.category, rows: [] };
      out.push(open[r.category]);
    }
    open[r.category].rows.push(r);
  });
  return out;
}

/** 묶음의 검색어 목록(기준 먼저, 중복 제거). */
function chunkKeywords(chunk) {
  var ref = INSIGHT_CATEGORIES[chunk.category].ref;
  return [ref].concat(chunk.rows.map(function (r) { return r.keyword; }).filter(function (k) { return normWord(k) !== normWord(ref); }));
}

function insightBody(chunk, startDate, endDate) {
  return {
    startDate: startDate,
    endDate: endDate,
    timeUnit: 'date',
    category: INSIGHT_CATEGORIES[chunk.category].code,
    keyword: chunkKeywords(chunk).map(function (k) { return { name: k, param: [k] }; }),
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

/** 검색광고 keywordList → {키워드: PC+모바일 검색량}. */
function sumVolumes(keywordList) {
  var out = {};
  (keywordList || []).forEach(function (k) {
    out[normWord(k.relKeyword)] = parseVolume(k.monthlyPcQcCnt) + parseVolume(k.monthlyMobileQcCnt);
  });
  return out;
}

/** 기준 키워드를 1로 본 "검색당 쇼핑 클릭". 근거가 모자라면 null. */
function shoppingScore(keyword, ref, clicks, volumes) {
  var k = normWord(keyword);
  var r = normWord(ref);
  if (!(clicks[r] > 0) || !(volumes[r] >= MIN_VOLUME) || !(volumes[k] >= MIN_VOLUME)) return null;
  return (clicks[k] || 0) / volumes[k] / (clicks[r] / volumes[r]);
}

/** '쇼핑형' | '미확인'. 클릭이 적다고 검색형으로 보지 않는다(2차 시험에서 13개 중 9개만 맞음). */
function classifyType(score) {
  return score !== null && score >= SHOPPING_MIN ? '쇼핑형' : '미확인';
}

/** 시험 채점. 판정한 것 중 맞은 비율을 본다. samples: [{score, answer}] 100개 */
function gradeTrial(samples) {
  var decided = samples.map(function (s) { return { type: classifyType(s.score), answer: s.answer }; }).filter(function (s) { return s.type !== '미확인'; });
  var correct = decided.filter(function (s) { return s.type === s.answer; }).length;
  return { decided: decided.length, correct: correct, pass: samples.length === 100 && decided.length >= TRIAL_MIN_DECIDED && correct >= decided.length * TRIAL_MIN_RATE };
}

// ---- 키워드 상담(assistant.js) ----

/** 네이버 keywordList → AI에게 보여 줄 줄. 시작 키워드 먼저, 나머지는 검색량 많은 순. */
function aiVolumeRows(list, seeds, exclude, max) {
  var first = seeds.map(normWord);
  var seen = Object.create(null);
  return (list || [])
    .map(function (x) {
      return { keyword: String(x.relKeyword || '').trim(), pc: parseVolume(x.monthlyPcQcCnt), mobile: parseVolume(x.monthlyMobileQcCnt), competition: ['낮음', '중간', '높음'].indexOf(x.compIdx) >= 0 ? x.compIdx : '' };
    })
    .filter(function (r) {
      var k = normWord(r.keyword);
      // 시작 키워드에 직접 넣은 말(예: 아기의자)은 제외어가 있어도 남긴다
      if (!k || seen[k] || (first.indexOf(k) < 0 && containsAny(k, exclude))) return false;
      seen[k] = true;
      return true;
    })
    .sort(function (a, b) {
      return (first.indexOf(normWord(b.keyword)) >= 0) - (first.indexOf(normWord(a.keyword)) >= 0) || b.pc + b.mobile - a.pc - a.mobile;
    })
    .slice(0, max);
}

/** `분류` 탭 한 줄 → 상담에 쓰는 값. */
function aiEntry(r) {
  return { top: String(r[1]), path: String(r[12] || r[2]), type: String(r[5] || '미확인'), basis: String(r[6]), score: r[7] === '' ? null : Number(r[7]), status: String(r[8]), date: r[10] };
}

/** 화면이 보낸 상품별 키워드. 모두 합해 max개까지만 본다. */
function aiGroups(groups, max) {
  return (Array.isArray(groups) ? groups : []).map(function (g) {
    return (Array.isArray(g) ? g : [])
      .filter(function (r) { return r && normWord(r.keyword) && max-- > 0; })
      .map(function (r) { return { keyword: String(r.keyword), total: (Number(r.pc) || 0) + (Number(r.mobile) || 0) }; });
  });
}

/** 네이버로 이미 확인한 것을 빼고 묶는다. 사전에 없는 키워드는 같은 상품의 키워드에 가장 많은 대분류로 본다. */
function aiChunks(groups, dict) {
  var todo = [];
  var seen = Object.create(null);
  groups.forEach(function (rows) {
    var count = {};
    var top = '';
    rows.forEach(function (r) {
      var e = dict[normWord(r.keyword)];
      if (!e || !INSIGHT_CATEGORIES[e.top]) return;
      count[e.top] = (count[e.top] || 0) + 1;
      if (!top || count[e.top] > count[top]) top = e.top;
    });
    rows.forEach(function (r) {
      var k = normWord(r.keyword);
      var e = dict[k];
      if (seen[k] || r.total < MIN_VOLUME || (e && e.basis === '네이버')) return;
      seen[k] = true;
      todo.push({ keyword: r.keyword, category: e ? e.top : top });
    });
  });
  return chunkByCategory(todo);
}

/**
 * 키워드 하나의 유형과 근거. score: 방금 쇼핑인사이트로 낸 점수, null·없음 = 확인 못 함.
 * source: 'now' 방금 확인 | 'saved' 전에 확인해 사전에 적어 둔 값 | '' 확인 못 함. 점수는 기준 키워드를 1로 본 "검색당 쇼핑 클릭".
 */
function aiVerdict(row, entry, score) {
  var now = typeof score === 'number';
  var saved = !now && !!entry && entry.basis === '네이버';
  var value = now ? score : saved ? entry.score : null;
  var type = now ? classifyType(score) : saved ? entry.type : '미확인';
  var reason = '';
  if (type !== '쇼핑형') {
    if (row.total < MIN_VOLUME) reason = '검색량이 너무 적음';
    else if (!now && !saved) reason = 'API HUB로 확인하지 못함';
    else if (value === 0 || (saved && entry.status === '클릭없음')) reason = '쇼핑 클릭 없음';
    else reason = '쇼핑 클릭이 적음';
  }
  return {
    keyword: row.keyword, type: type, category: entry ? entry.path : '', source: now ? 'now' : saved ? 'saved' : '',
    score: value === null ? null : Math.floor(value * 100 + 1e-9) / 100, min: SHOPPING_MIN, reason: reason,
    checkedAt: saved && entry.date ? new Date(entry.date).toISOString() : '',
  };
}
