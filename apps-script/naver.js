// 네이버 검색광고 API(/keywordstool). 키는 스크립트 속성에서만 읽는다.

var NAVER_BASE = 'https://api.searchad.naver.com';
var MAX_RETRY = 3; // 429·5xx일 때 2·4·8초 쉬고 다시

/** 서명한 요청 하나. 서명에 시각이 들어가므로 보내기 직전에 만든다. */
function adRequest(seeds) {
  var apiKey = prop('NAVER_API_KEY');
  var secret = prop('NAVER_SECRET');
  var customerId = prop('NAVER_CUSTOMER_ID');
  if (!apiKey || !secret || !customerId) fail('NO_KEYS', '네이버 API 키가 설정되지 않았습니다');
  var uri = '/keywordstool';
  var ts = String(Date.now());
  var signature = Utilities.base64Encode(Utilities.computeHmacSha256Signature(ts + '.GET.' + uri, secret));
  return {
    url: NAVER_BASE + uri + '?hintKeywords=' + toHintKeywords(seeds) + '&showDetail=1',
    method: 'get',
    muteHttpExceptions: true,
    headers: { 'X-Timestamp': ts, 'X-API-KEY': apiKey, 'X-Customer': customerId, 'X-Signature': signature },
  };
}

function naverKeywords(seeds) {
  for (var attempt = 0; ; attempt++) {
    var res = UrlFetchApp.fetchAll([adRequest(seeds)])[0];
    var code = res.getResponseCode();
    if (code === 200) return JSON.parse(res.getContentText()).keywordList || [];
    if ((code === 429 || code >= 500) && attempt < MAX_RETRY) {
      Utilities.sleep(2000 * Math.pow(2, attempt));
      continue;
    }
    if (code === 401 || code === 403) fail('NAVER_AUTH', '네이버 키가 틀렸거나 권한이 없습니다');
    if (code === 400) fail('NAVER_INPUT', '시작 키워드를 확인해 주세요(네이버 400)');
    if (code === 429) fail('NAVER_RATE', '네이버 요청 한도에 걸렸습니다. 잠시 뒤 다시 해 주세요');
    fail('NAVER', '네이버 응답 오류 ' + code);
  }
}

/** MOCK=1일 때 쓰는 샘플 응답(네이버와 같은 모양). 디자인·연결 확인용. */
function sampleKeywordList(seeds) {
  var suffix = ['', '추천', '경량', '접이식', '대형', '1인용', '키즈', '휴대용', '세트', ' NB530', ' 500ml', '가성비'];
  var out = [];
  seeds.forEach(function (seed) {
    suffix.forEach(function (s, i) {
      var kw = s.charAt(0) === ' ' ? seed + s : s + seed;
      out.push({ relKeyword: kw, monthlyPcQcCnt: i === 11 ? '< 10' : (12 - i) * 310, monthlyMobileQcCnt: (12 - i) * 1730, compIdx: ['낮음', '중간', '높음'][i % 3] });
    });
  });
  return out;
}
