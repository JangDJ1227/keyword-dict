// 키워드 사전 서버. 구글 시트에 붙은 Apps Script 웹앱(실행: 나 / 액세스: 모든 사용자).
// 설정은 스크립트 속성에만 둔다: GOOGLE_CLIENT_ID, ALLOWED_EMAILS(쉼표로 여러 개), NAVER_API_KEY, NAVER_SECRET, NAVER_CUSTOMER_ID, MOCK(선택, "1"이면 샘플 응답).
// 로그인은 구글 ID 토큰으로 한다. 비밀번호는 이 앱을 지나가지 않는다.
// 화면(src/shared/types/keyword.types.ts)과 주고받는 모양을 바꾸면 양쪽을 같이 고친다.

var SHEETS = {
  category: { name: '카테고리', headers: ['카테고리', '시작키워드', '개수', '추가제외어', '마지막갱신', '상태'] },
  candidate: { name: '후보', headers: ['카테고리', '키워드', 'PC', '모바일', '합계', '경쟁', '브랜드', '선택', '가져온날', '적합'] },
  result: { name: '결과', headers: ['카테고리', '상품명용', '태그용', '개수', '만든날'] },
  child: { name: '제외어', headers: ['단어'] },
  brand: { name: '브랜드', headers: ['단어', '종류'] },
  dict: { name: '사전', headers: ['종류', '카테고리', '키워드', '값', '갱신일'] }, // 기준=카테고리의 쇼핑 분류, 판정=키워드별 적합 여부
  // 분류·시험은 tools/build-dictionary.py가 만든 CSV를 가져온 탭. 서버는 F~K(유형~갱신일)만 고친다.
  classify: { name: '분류', headers: ['키워드', '대분류', '카테고리', '브랜드', '불사자라벨', '유형', '근거', '점수', '카테고리상태', '검색량', '갱신일'] },
  trial: { name: '시험', headers: ['키워드', '대분류', '카테고리', '브랜드', '불사자라벨', '유형', '근거', '점수', '카테고리상태', '검색량', '갱신일', '정답', '확인주소'] },
};

var WRITE_ACTIONS = { saveCategory: 1, deleteCategory: 1, fetch: 1, saveSelection: 1, saveLists: 1 };
var TIME_BUDGET_MS = 5 * 60 * 1000; // 6분 실행 한도 안쪽

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkAuth(body.idToken);
    out = { ok: true, data: runAction(body) };
  } catch (err) {
    out = { ok: false, code: err.code || 'SERVER', error: err.code ? err.message : '서버 오류: ' + err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function fail(code, message) {
  var err = new Error(message);
  err.code = code;
  throw err;
}

function prop(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

function checkAuth(idToken) {
  var clientId = prop('GOOGLE_CLIENT_ID');
  var allowed = prop('ALLOWED_EMAILS');
  if (!clientId || !allowed) fail('SETUP', '서버에 GOOGLE_CLIENT_ID·ALLOWED_EMAILS가 아직 없습니다. 스크립트 속성에 넣어 주세요.');
  if (!idToken) fail('AUTH', '로그인해 주세요.');
  // 검증한 토큰은 만료 때까지 캐시해 요청마다 구글을 부르지 않는다(원문 대신 해시를 키로).
  var key = 'tok:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken));
  var cache = CacheService.getScriptCache();
  if (cache.get(key)) return;
  // tokeninfo가 서명·만료를 검증한다. 토큰은 URL 대신 본문으로 보낸다.
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', {
    method: 'post',
    payload: { id_token: idToken },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) fail('AUTH', '로그인이 만료됐거나 올바르지 않아요. 다시 로그인해 주세요.');
  var claims = JSON.parse(res.getContentText());
  var nowSec = Math.floor(Date.now() / 1000);
  var err = checkIdTokenClaims(claims, clientId, allowed, nowSec);
  if (err) fail(err[0], err[1]);
  var ttl = Math.min(Number(claims.exp) - nowSec, 21600);
  if (ttl > 0) cache.put(key, '1', ttl);
}

function runAction(body) {
  var handler = ACTIONS[body.action];
  if (!handler) fail('ACTION', '알 수 없는 요청: ' + body.action);
  if (!WRITE_ACTIONS[body.action]) return handler(body);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) fail('BUSY', '다른 작업이 진행 중입니다. 잠시 뒤 다시 해 주세요.');
  try {
    return handler(body);
  } finally {
    lock.releaseLock();
  }
}

var ACTIONS = {
  status: function () {
    return { mock: prop('MOCK') === '1', hasKeys: !!(prop('NAVER_API_KEY') && prop('NAVER_SECRET') && prop('NAVER_CUSTOMER_ID')), hasShopKeys: shopEnabled() };
  },
  categories: function () {
    return readCategories();
  },
  saveCategory: function (b) {
    var c = b.category || {};
    var name = String(c.name || '').trim();
    var seeds = (c.seeds || []).map(String).filter(String);
    if (!name || seeds.length === 0 || seeds.length > 5) fail('INPUT', '이름과 시작 키워드(1~5개)를 확인해 주세요.');
    var prev = b.prevName || name;
    var cats = readCategories();
    if (prev !== name && cats.some(function (x) { return x.name === name; })) fail('INPUT', '같은 이름의 카테고리가 이미 있어요.');
    var found = false;
    cats = cats.map(function (x) {
      if (x.name !== prev) return x;
      found = true;
      return { name: name, seeds: seeds, count: c.count === 20 ? 20 : 10, extraExclude: c.extraExclude || [], updatedAt: x.updatedAt, status: x.status };
    });
    if (!found) cats.push({ name: name, seeds: seeds, count: c.count === 20 ? 20 : 10, extraExclude: c.extraExclude || [], updatedAt: null, status: '' });
    writeCategories(cats);
    if (prev !== name) renameEverywhere(prev, name);
    return null;
  },
  deleteCategory: function (b) {
    writeCategories(readCategories().filter(function (x) { return x.name !== b.name; }));
    replaceRows(SHEETS.candidate, b.name, []);
    replaceRows(SHEETS.result, b.name, []);
    return null;
  },
  fetch: function (b) {
    return fetchCategories(b.name);
  },
  candidates: function (b) {
    return readRows(SHEETS.candidate)
      .filter(function (r) { return r[0] === b.name; })
      .map(function (r) {
        return { keyword: String(r[1]), pc: Number(r[2]), mobile: Number(r[3]), total: Number(r[4]), comp: String(r[5]), brand: String(r[6]), fit: String(r[9] || '미확인'), selected: r[7] === true };
      });
  },
  saveSelection: function (b) {
    var keep = {};
    (b.keywords || []).forEach(function (k) { keep[k] = true; });
    var picked = [];
    var rows = readRows(SHEETS.candidate).filter(function (r) { return r[0] === b.name; });
    rows.forEach(function (r) {
      r[7] = !!keep[String(r[1])];
      if (r[7]) picked.push(String(r[1]));
    });
    replaceRows(SHEETS.candidate, b.name, rows);
    var title = typeof b.title === 'string' && b.title.trim() ? b.title.trim() : picked.join(' ');
    var result = { name: b.name, title: title, tags: picked.join(','), count: picked.length, createdAt: new Date().toISOString() };
    replaceRows(SHEETS.result, b.name, [[b.name, result.title, result.tags, result.count, new Date()]]);
    return result;
  },
  results: function () {
    return readRows(SHEETS.result).map(function (r) {
      return { name: String(r[0]), title: String(r[1]), tags: String(r[2]), count: Number(r[3]), createdAt: toIso(r[4]) };
    });
  },
  lists: function () {
    return readLists();
  },
  saveLists: function (b) {
    var l = b.lists || {};
    writeAll(SHEETS.child, (l.child || []).map(function (w) { return [w]; }));
    writeAll(SHEETS.brand, (l.brand || []).map(function (x) { return [x.word, x.kind]; }));
    return null;
  },
};

function fetchCategories(name) {
  var started = Date.now();
  var cats = readCategories();
  var targets = name === 'all' ? cats : cats.filter(function (c) { return c.name === name; });
  if (targets.length === 0) fail('INPUT', '카테고리를 찾지 못했습니다.');
  var lists = readLists();
  var summary = { count: 0, removedChild: 0, unchecked: 0, shopKeys: shopEnabled(), failed: [] };
  var dict = readDict();
  targets.forEach(function (cat, i) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      summary.failed.push({ name: cat.name, reason: '시간 초과, 다시 실행해 주세요' });
      return;
    }
    if (i > 0) Utilities.sleep(1000); // 카테고리 사이 1초(속도 한도)
    try {
      var list = prop('MOCK') === '1' ? sampleKeywordList(cat.seeds) : naverKeywords(cat.seeds);
      if (summary.shopKeys) lists = prepareReference(cat, dict, lists, started);
      var built = buildCandidates(list, { child: lists.child, extraExclude: cat.extraExclude, brand: lists.brand, count: cat.count, fit: dict.fit[cat.name] || {} });
      if (summary.shopKeys) judgeUnknown(cat, built.rows, dict, started);
      summary.unchecked += built.rows.filter(function (r) { return r.brand === '' && r.fit === '미확인'; }).length;
      var now = new Date();
      replaceRows(SHEETS.candidate, cat.name, built.rows.map(function (r) {
        return [cat.name, r.keyword, r.pc, r.mobile, r.total, r.comp, r.brand, r.selected, now, r.fit];
      }));
      cat.updatedAt = now.toISOString();
      cat.status = '정상';
      summary.count += built.rows.length;
      summary.removedChild += built.removedChild;
    } catch (err) {
      cat.status = err.message;
      summary.failed.push({ name: cat.name, reason: err.message });
    }
  });
  writeCategories(cats);
  if (summary.shopKeys) saveDict(dict);
  return summary;
}

// ---- 사전(기준 카테고리·판정) ----

function readDict() {
  var dict = { ref: {}, fit: {} };
  readRows(SHEETS.dict).forEach(function (r) {
    if (r[0] === '기준') dict.ref[String(r[1])] = String(r[3]).split('|').filter(String);
    else if (r[0] === '판정') (dict.fit[String(r[1])] = dict.fit[String(r[1])] || {})[String(r[2])] = String(r[3]);
  });
  return dict;
}

function saveDict(dict) {
  var now = new Date();
  var rows = [];
  Object.keys(dict.ref).forEach(function (c) { rows.push(['기준', c, '', dict.ref[c].join('|'), now]); });
  Object.keys(dict.fit).forEach(function (c) {
    Object.keys(dict.fit[c]).forEach(function (k) { rows.push(['판정', c, k, dict.fit[c][k], now]); });
  });
  writeAll(SHEETS.dict, rows);
}

/** 카테고리의 기준(쇼핑 분류)이 없으면 시작 키워드 상위 100개 상품으로 정하고, 거기서 나온 브랜드를 브랜드 탭에 쌓는다. */
function prepareReference(cat, dict, lists, started) {
  if ((dict.ref[cat.name] || []).length) return lists;
  var items = shopSearchMany([cat.seeds[0]], 100, started)[0];
  if (!items) return lists; // 한도에 걸림: 다음에 다시 시도
  dict.ref[cat.name] = pickReferencePaths(items);
  var known = lists.brand.map(function (b) { return normWord(b.word); });
  var fresh = extractBrands(items, cat.seeds).filter(function (w) { return known.indexOf(normWord(w)) < 0; });
  if (fresh.length) {
    var all = readRows(SHEETS.brand).concat(fresh.map(function (w) { return [w, '브랜드명']; }));
    writeAll(SHEETS.brand, all);
    lists.brand = lists.brand.concat(fresh.map(function (w) { return { word: w, kind: '브랜드명' }; }));
  }
  return lists;
}

/** 사전에 없는 키워드(검색량 순 SHOP_LIMIT개)만 쇼핑 검색으로 판별해 사전에 쌓고, 자동 체크를 다시 정한다. */
function judgeUnknown(cat, rows, dict, started) {
  var refs = dict.ref[cat.name] || [];
  var todo = rows.filter(function (r) { return r.brand === '' && r.fit === '미확인'; }).slice(0, SHOP_LIMIT);
  var found = shopSearchMany(todo.map(function (r) { return r.keyword; }), 10, started);
  var book = (dict.fit[cat.name] = dict.fit[cat.name] || {});
  todo.forEach(function (r, i) {
    var verdict = judgeFit(found[i], refs);
    if (verdict === '미확인') return;
    r.fit = verdict;
    book[r.keyword] = verdict;
  });
  applySelection(rows, cat.count);
}

// ---- 시트 읽기·쓰기 ----

function sheetOf(def) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (def === SHEETS.child) writeAll(def, DEFAULT_CHILD_WORDS.map(function (w) { return [w]; }));
  } else if (sh.getRange(1, def.headers.length).getValue() === '') {
    // 새 열이 생긴 뒤 처음 열 때 머리글을 채운다
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
  }
  return sh;
}

function readRows(def) {
  var sh = sheetOf(def);
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, def.headers.length).getValues() : [];
}

function writeAll(def, rows) {
  var sh = sheetOf(def);
  var n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 1, n, def.headers.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, def.headers.length).setValues(rows.map(safeRow));
}

/** 첫 칸이 name인 줄만 바꾼다. */
function replaceRows(def, name, rows) {
  writeAll(def, readRows(def).filter(function (r) { return r[0] !== name; }).concat(rows));
}

function renameEverywhere(prev, name) {
  [SHEETS.candidate, SHEETS.result].forEach(function (def) {
    writeAll(def, readRows(def).map(function (r) { if (r[0] === prev) r[0] = name; return r; }));
  });
}

// "=", "+" 로 시작하는 키워드가 수식으로 바뀌지 않게 막는다.
function safeRow(row) {
  return row.map(function (v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; });
}

function splitWords(v) {
  return String(v || '').split(',').map(function (s) { return s.trim(); }).filter(String);
}

function toIso(v) {
  return v instanceof Date ? v.toISOString() : v ? String(v) : null;
}

function readCategories() {
  return readRows(SHEETS.category).map(function (r) {
    return { name: String(r[0]), seeds: splitWords(r[1]), count: Number(r[2]) === 20 ? 20 : 10, extraExclude: splitWords(r[3]), updatedAt: toIso(r[4]), status: String(r[5] || '') };
  });
}

function writeCategories(cats) {
  writeAll(SHEETS.category, cats.map(function (c) {
    return [c.name, c.seeds.join(', '), c.count, c.extraExclude.join(', '), c.updatedAt ? new Date(c.updatedAt) : '', c.status || ''];
  }));
}

function readLists() {
  return {
    child: readRows(SHEETS.child).map(function (r) { return String(r[0]).trim(); }).filter(String),
    brand: readRows(SHEETS.brand)
      .filter(function (r) { return String(r[0]).trim() && (r[1] === '브랜드명' || r[1] === '브랜드상품'); })
      .map(function (r) { return { word: String(r[0]).trim(), kind: r[1] }; }),
  };
}

/** 시트 메뉴에서 한 번 실행하면 탭을 만든다(없어도 첫 요청 때 자동으로 생김). */
function setup() {
  Object.keys(SHEETS).forEach(function (k) { sheetOf(SHEETS[k]); });
}
