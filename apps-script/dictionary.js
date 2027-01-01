// 분류 사전 검증. 시트 메뉴 "분류 사전"에서 실행한다.
// 검색광고 API(현재 검색량)와 쇼핑인사이트(같은 30일의 쇼핑 클릭)를 비교한다.
// 스크립트 속성: NAVER_SEARCH_ID·NAVER_SEARCH_SECRET(개발자센터) 또는 API_HUB_ID·API_HUB_SECRET(있으면 먼저 씀), DICT_PASS·DICT_CURSOR(코드가 기록).

var HUB_URL = 'https://naverapihub.apigw.ntruss.com/shopping/v1/category/keywords';
var DATALAB_URL = 'https://openapi.naver.com/v1/datalab/shopping/category/keywords';
var DICT_PARALLEL = 5; // 한 번에 보내는 요청 수
var DICT_PAUSE_MS = 700; // 묶음 사이 대기(초당 8회 이하)
var DICT_BLOCK = 500; // 이만큼 처리할 때마다 시트에 저장한다
var DICT_FIRST_OUT = 6; // F열(유형)부터가 서버가 쓰는 칸

function onOpen() {
  SpreadsheetApp.getActiveSpreadsheet().addMenu('분류 사전', [
    { name: '1. 시험 100개 조회', functionName: 'dictTrial' },
    { name: '2. 시험 채점', functionName: 'dictCalibrate' },
    { name: '3. 전체 검증 이어하기', functionName: 'dictVerify' },
    { name: '4. 정렬하고 목차 만들기', functionName: 'dictSort' },
  ]);
}

function dictTrial() {
  dictRun(function () {
    var started = Date.now();
    var last = sheetOf(SHEETS.trial).getLastRow();
    if (last < 2) fail('INPUT', '시험.csv를 "시험" 탭으로 먼저 가져와 주세요');
    var r = verifyBlock(SHEETS.trial, 2, last - 1, started);
    return r.done + '개 조회' + (r.stopped ? ' 후 멈춤: ' + r.stopped : ' 완료. 정답 칸을 채운 뒤 채점하세요');
  });
}

function dictCalibrate() {
  dictRun(function () {
    var samples = readRows(SHEETS.trial).map(function (r) {
      return { score: r[7] === '' ? null : Number(r[7]), answer: String(r[11]).trim() };
    });
    var ready = samples.length === 100 && samples.every(function (s) { return s.answer === '쇼핑형' || s.answer === '검색형'; });
    if (!ready) fail('INPUT', '시험 100개의 정답을 모두 "쇼핑형" 또는 "검색형"으로 채워 주세요');
    var c = gradeTrial(samples);
    var props = PropertiesService.getScriptProperties();
    if (c.pass) props.setProperty('DICT_PASS', 'Y');
    else props.deleteProperty('DICT_PASS');
    return '100개 중 ' + c.decided + '개 판정, ' + c.correct + '개 일치: ' + (c.pass ? '통과. 전체 검증을 시작할 수 있어요' : '기준(' + TRIAL_MIN_DECIDED + '개 이상 판정, ' + TRIAL_MIN_RATE * 100 + '% 일치) 미달. 전체 검증은 잠겨 있어요');
  });
}

function dictVerify() {
  dictRun(function () {
    if (prop('DICT_PASS') !== 'Y') fail('INPUT', '시험 채점을 먼저 통과해야 합니다');
    var started = Date.now();
    var last = sheetOf(SHEETS.classify).getLastRow();
    if (last < 2) fail('INPUT', '분류.csv를 "분류" 탭으로 먼저 가져와 주세요');
    var row = Number(prop('DICT_CURSOR')) || 2;
    var done = 0;
    var stopped = '';
    while (row <= last && !stopped) {
      var r = verifyBlock(SHEETS.classify, row, Math.min(DICT_BLOCK, last - row + 1), started);
      done += r.done;
      stopped = r.stopped;
      if (stopped) break; // 남은 줄은 갱신일이 비어 있어 다음에 이 블록부터 다시 본다
      row += DICT_BLOCK;
      PropertiesService.getScriptProperties().setProperty('DICT_CURSOR', String(row));
    }
    return '이번에 ' + done + '개, ' + Math.min(row - 1, last) + '/' + last + '줄까지. ' + (stopped || '모두 끝났어요');
  });
}

/** `분류` 탭을 카테고리순으로 정렬하고 `목차` 탭을 새로 쓴다. 줄을 붙이거나 카테고리를 고친 뒤에 실행한다. */
function dictSort() {
  dictRun(function () {
    var sh = sheetOf(SHEETS.classify);
    var n = sh.getLastRow() - 1;
    if (n < 1) fail('INPUT', '"분류" 탭이 비어 있어요');
    var width = SHEETS.classify.headers.length;
    var column = function (c, skip) { return n > skip ? sh.getRange(2 + skip, c, n - skip, 1).getValues().map(function (r) { return String(r[0]); }) : []; };
    sh.getRange(2, 1, n, width).sort([width, 3]);
    // 스마트스토어카테고리가 빈 줄은 맨 아래로 모인다. 그 줄만 불사자 카테고리로 본다(pickDictionary와 같은 규칙)
    var stores = column(width, 0).filter(String);
    writeAll(SHEETS.index, indexRuns(stores.concat(column(3, stores.length))));
    // 아직 확인 안 한 줄이 커서 앞으로 옮겨졌을 수 있어 처음부터 다시 훑게 한다
    if (column(11, 0).indexOf('') >= 0) PropertiesService.getScriptProperties().setProperty('DICT_CURSOR', '2');
    return n + '줄을 정렬하고 목차를 만들었어요';
  });
}

/** 겹쳐 실행되지 않게 잠그고 결과를 시트 알림으로 보여 준다. 웹 요청 잠금(스크립트 잠금)과는 따로 둔다. */
function dictRun(work) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(1000)) return ss.toast('이미 실행 중입니다', '분류 사전');
  try {
    ss.toast(work(), '분류 사전', -1);
  } finally {
    lock.releaseLock();
  }
}

/** 갱신일이 빈 줄만 판정해 F~K열에 쓴다. 중간에 멈춰도 끝난 줄은 저장한다. */
function verifyBlock(def, firstRow, count, started) {
  var sh = sheetOf(def);
  var values = sh.getRange(firstRow, 1, count, 11).getValues();
  var todo = [];
  values.forEach(function (v) {
    if (v[10] === '' && v[6] !== '눈검수') todo.push({ keyword: String(v[0]), category: String(v[1]), cells: v });
  });
  var chunks = chunkByCategory(todo);
  var out = { done: 0, stopped: '' };
  try {
    for (var i = 0; i < chunks.length; i += DICT_PARALLEL) {
      if (Date.now() - started > TIME_BUDGET_MS) {
        out.stopped = '시간이 다 됐어요. 이어하기를 다시 눌러 주세요';
        break;
      }
      out.done += verifyChunks(chunks.slice(i, i + DICT_PARALLEL));
    }
  } catch (err) {
    out.stopped = err.message;
  }
  sh.getRange(firstRow, DICT_FIRST_OUT, count, 6).setValues(values.map(function (v) { return v.slice(5, 11); }));
  return out;
}

function verifyChunks(chunks) {
  var volumes = dictFetch(chunks.map(function (c) { return adRequest(chunkKeywords(c)); }), '검색광고');
  var end = new Date(Date.now() - 86400000);
  var start = new Date(end.getTime() - 29 * 86400000);
  var day = function (d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd'); };
  var clicks = dictFetch(chunks.map(function (c) { return insightRequest(insightBody(c, day(start), day(end))); }), '쇼핑인사이트');
  var now = new Date();
  var done = 0;
  chunks.forEach(function (c, i) {
    var ok = volumes[i] && clicks[i];
    var vol = ok ? sumVolumes(volumes[i].keywordList) : {};
    var clk = ok ? sumClicks(clicks[i]) : {};
    var ref = INSIGHT_CATEGORIES[c.category].ref;
    if (ok && !(clk[normWord(ref)] > 0)) fail('REF', c.category + ' 기준 키워드 "' + ref + '"의 클릭이 없습니다. 카테고리 코드를 확인해 주세요');
    c.rows.forEach(function (r) {
      var k = normWord(r.keyword);
      var score = ok ? shoppingScore(r.keyword, ref, clk, vol) : null;
      // 조회에 실패한 줄은 불사자 값을 덮지 않는다
      if (ok) {
        r.cells[5] = classifyType(score);
        r.cells[6] = '네이버';
        r.cells[7] = score === null ? '' : score;
      }
      r.cells[8] = !ok ? '조회실패' : clk[k] > 0 ? '대분류 확인' : '클릭없음';
      if (vol[k] !== undefined) r.cells[9] = vol[k];
      r.cells[10] = now;
      done++;
    });
  });
  return done;
}

function insightRequest(body) {
  var hub = !!(prop('API_HUB_ID') && prop('API_HUB_SECRET'));
  var id = prop(hub ? 'API_HUB_ID' : 'NAVER_SEARCH_ID');
  var secret = prop(hub ? 'API_HUB_SECRET' : 'NAVER_SEARCH_SECRET');
  if (!id || !secret) fail('NO_KEYS', '스크립트 속성에 NAVER_SEARCH_ID·NAVER_SEARCH_SECRET을 넣어 주세요');
  return {
    url: hub ? HUB_URL : DATALAB_URL,
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
    headers: hub ? { 'X-NCP-APIGW-API-KEY-ID': id, 'X-NCP-APIGW-API-KEY': secret } : { 'X-Naver-Client-Id': id, 'X-Naver-Client-Secret': secret },
  };
}

/** 응답 목록(같은 순서). 400은 그 묶음만 null, 전부 400이거나 다른 오류면 멈춘다. */
function dictFetch(requests, label) {
  var out = UrlFetchApp.fetchAll(requests).map(function (res) {
    var code = res.getResponseCode();
    if (code === 200) return JSON.parse(res.getContentText());
    if (code === 400) return null;
    if (code === 429) fail('RATE', label + ' 호출 한도에 걸려 멈췄어요. 나중에 이어하기를 눌러 주세요');
    if (code === 401 || code === 403) fail('KEY', label + ' 키가 틀렸거나 권한이 없습니다');
    fail('NAVER', label + ' 응답 오류 ' + code);
  });
  if (out.every(function (o) { return o === null; })) fail('NAVER_INPUT', label + ' 요청이 모두 거절됐습니다(400)');
  Utilities.sleep(DICT_PAUSE_MS);
  return out;
}

/** 편집기에서 실행하는 접속 확인. 대분류 10개의 기준 키워드로 두 API를 부르고 로그에만 남긴다(시트는 안 고침). */
function dictPing() {
  var end = Utilities.formatDate(new Date(Date.now() - 86400000), 'Asia/Seoul', 'yyyy-MM-dd');
  var start = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), 'Asia/Seoul', 'yyyy-MM-dd');
  Object.keys(INSIGHT_CATEGORIES).forEach(function (name) {
    var chunk = { category: name, rows: [{ keyword: '리플' }] };
    var ref = INSIGHT_CATEGORIES[name].ref;
    [['검색광고', adRequest([ref])], ['쇼핑인사이트', insightRequest(insightBody(chunk, start, end))]].forEach(function (x) {
      var res = UrlFetchApp.fetchAll([x[1]])[0];
      var code = res.getResponseCode();
      var body = code === 200 ? JSON.parse(res.getContentText()) : null;
      var got = !body ? res.getContentText().slice(0, 200) : body.keywordList ? ref + ' 검색량 ' + sumVolumes(body.keywordList)[normWord(ref)] : JSON.stringify(sumClicks(body));
      console.log(name + ' | ' + x[0] + ' ' + code + ' | ' + got);
    });
    Utilities.sleep(DICT_PAUSE_MS);
  });
}
