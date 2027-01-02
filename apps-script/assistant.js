// 키워드 상담. AI가 고른 말로 네이버 검색량을 찾고(aiVolumes), 추린 키워드의 카테고리와 유형을 확인한다(aiDetails).
// 숫자와 유형은 여기서만 만든다. AI는 키워드를 고르고 설명만 한다.

var AI_HUB_LIMIT = 500; // 쇼핑인사이트 월 50,000회 = 사용자 몫 500 + PC 수집 49,000 + 상담 500 (FEAT-007)
var AI_MAX_VOLUMES = 150; // AI에게 보여 줄 연관 키워드 수
var AI_MAX_DETAILS = 60; // 한 번에 확인할 키워드 수(쇼핑인사이트 약 15회)

function aiHubKey() {
  return 'AI_HUB_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM');
}

function aiHub() {
  return { used: Number(prop(aiHubKey())) || 0, limit: AI_HUB_LIMIT };
}

/** 시작 키워드(1~5개) → 연관 키워드와 검색량. 시작 키워드를 맨 앞에, 나머지는 많은 순으로. */
function aiVolumes(b) {
  var seeds = (b.seeds || []).map(String).filter(String).slice(0, 5);
  if (!seeds.length) fail('INPUT', '찾을 키워드가 없어요.');
  var list = prop('MOCK') === '1' ? sampleKeywordList(seeds) : naverKeywords(seeds);
  return { rows: aiVolumeRows(list, seeds, readLists().child, AI_MAX_VOLUMES) };
}

/** 상품마다 고른 키워드 → 카테고리, 유형, 그 근거. 유형은 쇼핑인사이트(API HUB)로 확인한 것만 적는다. */
function aiDetails(b) {
  var groups = aiGroups(b.groups, AI_MAX_DETAILS);
  var all = groups.reduce(function (sum, g) { return sum.concat(g); }, []);
  if (!all.length) fail('INPUT', '확인할 키워드가 없어요.');
  var dict = aiLookup(all.map(function (r) { return r.keyword; }));
  var chunks = aiChunks(groups, dict);
  var hub = aiHub();
  var judged = {};
  var calcs = {};
  var notice = '';
  var allowed = chunks.slice(0, Math.max(0, hub.limit - hub.used));
  if (allowed.length < chunks.length) notice = '이번 달 상담 몫 조회를 다 써서 일부 키워드는 확인하지 못했어요.';
  if (allowed.length) {
    try {
      aiJudge(allowed, all, judged, calcs);
    } catch (err) {
      notice = 'API HUB 확인을 끝내지 못했어요. ' + (err.code ? err.message : '네이버 응답 오류');
    }
  }
  return {
    groups: groups.map(function (g) {
      return g.map(function (r) {
        var k = normWord(r.keyword);
        var v = aiVerdict(r, dict[k], judged[k]);
        var top = v.source === 'saved' && INSIGHT_CATEGORIES[dict[k].top];
        v.calc = v.source === 'now' ? calcs[k] : top ? { ref: top.ref } : null;
        return v;
      });
    }),
    hub: aiHub(),
    notice: notice,
  };
}

/** `분류` 탭에서 필요한 줄만 읽는다. 전체를 읽으면 30초가 넘어 키워드 칸만 훑고 찾은 줄만 가져온다. */
function aiLookup(keywords) {
  var out = Object.create(null);
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.classify.name);
  var n = sh ? sh.getLastRow() - 1 : 0;
  if (n < 1) return out;
  var want = Object.create(null);
  keywords.forEach(function (k) { want[normWord(k)] = true; });
  sh.getRange(2, 1, n, 1).getValues().forEach(function (v, i) {
    var k = normWord(v[0]);
    if (want[k] && !out[k]) out[k] = aiEntry(sh.getRange(i + 2, 1, 1, SHEETS.classify.headers.length).getValues()[0]);
  });
  return out;
}

/** 묶음마다 쇼핑인사이트를 불러 out에 {키워드: 점수}를, calcs에 점수를 낸 값을 채운다. 중간에 멈춰도 확인한 것은 남는다. 성공한 조회만 이번 달 횟수에 더한다. */
function aiJudge(chunks, rows, out, calcs) {
  var volumes = {};
  rows.forEach(function (r) { volumes[normWord(r.keyword)] = r.total; });
  var refs = [];
  chunks.forEach(function (c) {
    var ref = INSIGHT_CATEGORIES[c.category].ref;
    if (refs.indexOf(ref) < 0) refs.push(ref);
  });
  for (var i = 0; i < refs.length; i += 5) {
    var found = sumVolumes(naverKeywords(refs.slice(i, i + 5)));
    refs.forEach(function (ref) { if (found[normWord(ref)] !== undefined) volumes[normWord(ref)] = found[normWord(ref)]; });
  }
  var day = function (n) { return Utilities.formatDate(new Date(Date.now() - n * 86400000), 'Asia/Seoul', 'yyyy-MM-dd'); };
  for (var j = 0; j < chunks.length; j += DICT_PARALLEL) {
    var part = chunks.slice(j, j + DICT_PARALLEL);
    var clicks = dictFetch(part.map(function (c) { return insightRequest(insightBody(c, day(30), day(1))); }), '쇼핑인사이트');
    var ok = clicks.filter(function (c) { return c; }).length;
    PropertiesService.getScriptProperties().setProperty(aiHubKey(), String(aiHub().used + ok));
    part.forEach(function (c, k) {
      if (!clicks[k]) return;
      var clk = sumClicks(clicks[k]);
      var ref = INSIGHT_CATEGORIES[c.category].ref;
      c.rows.forEach(function (r) {
        var key = normWord(r.keyword);
        out[key] = shoppingScore(r.keyword, ref, clk, volumes);
        calcs[key] = { ref: ref, clicks: clk[key] || 0, refClicks: clk[normWord(ref)] || 0, refTotal: volumes[normWord(ref)] || 0 };
      });
    });
  }
}
