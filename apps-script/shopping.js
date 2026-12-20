// 네이버 쇼핑 검색 API(개발자센터). 키워드가 시작 키워드와 같은 상품 종류인지, 어떤 브랜드가 있는지 보는 데 쓴다.
// 키는 스크립트 속성 NAVER_SEARCH_ID·NAVER_SEARCH_SECRET에서만 읽는다.

var SHOP_URL = 'https://openapi.naver.com/v1/search/shop.json';
var SHOP_BATCH = 5; // 한 번에 보내는 요청 수(속도 한도를 피하려고 작게)
var SHOP_LIMIT = 150; // 한 번 가져올 때 새로 판별할 키워드 수(검색량 순)

function shopEnabled() {
  return prop('MOCK') === '1' || !!(prop('NAVER_SEARCH_ID') && prop('NAVER_SEARCH_SECRET'));
}

function shopRequest(query, display) {
  return {
    url: SHOP_URL + '?query=' + encodeURIComponent(query) + '&display=' + display + '&sort=sim',
    method: 'get',
    muteHttpExceptions: true,
    headers: { 'X-Naver-Client-Id': prop('NAVER_SEARCH_ID'), 'X-Naver-Client-Secret': prop('NAVER_SEARCH_SECRET') },
  };
}

/** 응답 → 상품 목록. 한도(429)에 걸리면 null(판별 보류), 키가 틀리면 멈춘다. */
function parseShop(res) {
  var code = res.getResponseCode();
  if (code === 200) return JSON.parse(res.getContentText()).items || [];
  if (code === 401 || code === 403) fail('SHOP_AUTH', '네이버 검색(개발자센터) 키가 틀렸거나 검색 API 권한이 없습니다');
  return null;
}

/** 검색어 여러 개 → 상품 목록 여러 개(같은 순서). 못 받은 것은 null. */
function shopSearchMany(queries, display, started) {
  var out = [];
  for (var i = 0; i < queries.length; i += SHOP_BATCH) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      for (var k = i; k < queries.length; k++) out.push(null);
      break;
    }
    var chunk = queries.slice(i, i + SHOP_BATCH);
    if (prop('MOCK') === '1') {
      chunk.forEach(function (q) { out.push(sampleShoppingItems(q, display)); });
      continue;
    }
    UrlFetchApp.fetchAll(chunk.map(function (q) { return shopRequest(q, display); })).forEach(function (res) {
      out.push(parseShop(res));
    });
    Utilities.sleep(300);
  }
  return out;
}

/** MOCK=1일 때 쓰는 샘플 상품. 시작 키워드는 캠핑의자 쪽, '500ml'가 든 키워드는 주방 쪽으로 돌려준다. */
function sampleShoppingItems(query, display) {
  var kitchen = String(query).indexOf('500ml') >= 0;
  var brands = ['헬리녹스', '코베아', '스노우피크', ''];
  var items = [];
  for (var i = 0; i < display; i++) {
    var other = kitchen || i % 10 >= 7;
    items.push({
      category1: other ? '생활/건강' : '스포츠/레저',
      category2: other ? '주방용품' : '캠핑',
      category3: other ? '텀블러' : '캠핑의자',
      category4: '',
      brand: brands[i % 4],
      maker: '',
    });
  }
  return items;
}
