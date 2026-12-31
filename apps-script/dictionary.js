// 분류 사전 검증. 시트 메뉴 "분류 사전"에서 실행한다.
// 저장된 대분류에서 최근 30일 쇼핑 클릭이 나오는지 쇼핑인사이트로 확인한다. 검색광고 API는 광고 관리에만 쓸 수 있어 부르지 않는다.
// 스크립트 속성: NAVER_SEARCH_ID·NAVER_SEARCH_SECRET(개발자센터) 또는 API_HUB_ID·API_HUB_SECRET(있으면 먼저 씀), DICT_CURSOR(코드가 기록).

var HUB_URL = 'https://naverapihub.apigw.ntruss.com/shopping/v1/category/keywords';
var DATALAB_URL = 'https://openapi.naver.com/v1/datalab/shopping/category/keywords';
var DICT_PARALLEL = 5; // 한 번에 보내는 요청 수. 20개는 네이버 쪽 오류(400)가 잦았다(2026-12-30)
var DICT_PAUSE_MS = 700; // 묶음 사이 대기
var DICT_BLOCK = 500; // 이만큼 처리할 때마다 시트에 저장한다
var DICT_FIRST_OUT = 6; // F열(유형)부터가 서버가 쓰는 칸

function onOpen() {
  SpreadsheetApp.getActiveSpreadsheet().addMenu('분류 사전', [
    { name: '대분류 확인 이어하기', functionName: 'dictVerify' },
  ]);
}

function dictVerify() {
  dictRun(function () {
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

/** 겹쳐 실행되지 않게 잠그고 결과를 시트 알림으로 보여 준다. 웹 요청 잠금(스크립트 잠금)과는 따로 둔다. */
function dictRun(work) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(1000)) return ss.toast('이미 실행 중입니다', '분류 사전');
  try {
    var message = work();
    console.log(message); // 타이머 실행은 시트 알림이 안 보여 실행 기록에 남긴다
    ss.toast(message, '분류 사전', -1);
  } finally {
    lock.releaseLock();
  }
}

/** 갱신일이 빈 줄만 확인해 카테고리상태·갱신일을 채운다(유형·점수·검색량은 그대로). 중간에 멈춰도 끝난 줄은 저장한다. */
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
  var end = new Date(Date.now() - 86400000);
  var start = new Date(end.getTime() - 29 * 86400000);
  var day = function (d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd'); };
  var clicks = dictFetch(chunks.map(function (c) { return insightRequest(insightBody(c, day(start), day(end))); }), '쇼핑인사이트');
  var now = new Date();
  var done = 0;
  chunks.forEach(function (c, i) {
    var clk = sumClicks(clicks[i]);
    c.rows.forEach(function (r) {
      r.cells[8] = !clicks[i] ? '조회실패' : clk[normWord(r.keyword)] > 0 ? '대분류 확인' : '클릭없음';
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

/** 응답 목록(같은 순서). 가끔 나는 400은 그 요청만 두 번 더 보낸다. 끝내 400이면 그 묶음만 null, 전부 400이거나 다른 오류면 멈춘다. */
function dictFetch(requests, label) {
  var out = requests.map(function () { return null; });
  var left = requests.map(function (_, i) { return i; });
  for (var attempt = 0; attempt < 3 && left.length; attempt++) {
    left = UrlFetchApp.fetchAll(left.map(function (i) { return requests[i]; })).map(function (res, n) {
      var code = res.getResponseCode();
      if (code === 200) out[left[n]] = JSON.parse(res.getContentText());
      else if (code === 429) fail('RATE', label + ' 호출 한도에 걸려 멈췄어요. 나중에 이어하기를 눌러 주세요');
      else if (code === 401 || code === 403) fail('KEY', label + ' 키가 틀렸거나 권한이 없습니다');
      else if (code !== 400) fail('NAVER', label + ' 응답 오류 ' + code);
      return code === 400 ? left[n] : -1;
    }).filter(function (i) { return i >= 0; });
    Utilities.sleep(left.length ? 3000 * (attempt + 1) : DICT_PAUSE_MS); // 거절이 있으면 더 쉰다
  }
  if (left.length === requests.length) fail('NAVER_INPUT', label + ' 요청이 모두 거절됐습니다(400)');
  return out;
}
