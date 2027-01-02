// @vitest-environment node
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

// Apps Script처럼 전역 범위에서 불러온다.
const ctx = {};
vm.runInNewContext(readFileSync(new URL("./logic.js", import.meta.url), "utf8"), ctx);
const { aiVolumeRows, aiVerdict, aiChunks, aiGroups } = ctx;
const plain = (x) => JSON.parse(JSON.stringify(x));

const entry = (top, type, basis, score = null, status = "대분류 확인", date = "") =>
  ({ top, path: top, type, basis, score, status, date });
const rows = (...list) => list.map(([keyword, pc]) => ({ keyword, pc, mobile: 0 }));

describe("키워드 상담 서버 계산", () => {
  it("시작 키워드를 앞에 두고 아동용을 빼고 많은 순으로 자른다", () => {
    const k = (relKeyword, pc, mobile = "< 10") =>
      ({ relKeyword, monthlyPcQcCnt: pc, monthlyMobileQcCnt: mobile, compIdx: "높음" });
    const list = [k("의자", 900, 10), k("아기의자", 50), k("유아의자", 800), k("의 자", 1), k("캠핑의자", 100, 5)];
    const out = aiVolumeRows(list, ["캠핑 의자", "아기의자"], ["아기", "유아"], 3);
    expect(plain(out).map((r) => r.keyword)).toEqual(["캠핑의자", "아기의자", "의자"]);
  });

  it.each([
    ["방금 확인한 값", undefined, 0.5, 50, ["쇼핑형", "now", 0.5, ""]],
    ["기준보다 낮음", undefined, 0.1, 50, ["미확인", "now", 0.1, "쇼핑 클릭이 적음"]],
    ["기준 바로 아래는 0.27로 올려 적지 않음", undefined, 0.2699, 50, ["미확인", "now", 0.26, "쇼핑 클릭이 적음"]],
    ["클릭 없음", undefined, 0, 50, ["미확인", "now", 0, "쇼핑 클릭 없음"]],
    ["불사자 라벨만 있음", entry("식품", "쇼핑형", "불사자"), undefined, 50, ["미확인", "", null, "API HUB로 확인하지 못함"]],
    ["방금 값이 불사자 라벨보다 우선", entry("식품", "검색형", "불사자"), 0.3, 50, ["쇼핑형", "now", 0.3, ""]],
    ["전에 확인한 값", entry("식품", "쇼핑형", "네이버", 1.234), undefined, 50, ["쇼핑형", "saved", 1.23, ""]],
    ["전에 클릭 없음", entry("식품", "미확인", "네이버", 0, "클릭없음"), undefined, 50, ["미확인", "saved", 0, "쇼핑 클릭 없음"]],
    ["검색량 적음", undefined, null, 10, ["미확인", "", null, "검색량이 너무 적음"]],
  ])("유형과 근거: %s", (_, dict, score, total, want) => {
    const r = aiVerdict({ keyword: "k", total }, dict, score);
    expect([r.type, r.source, r.score, r.reason]).toEqual(want);
  });

  it("이미 네이버로 확인했거나 검색량이 적거나 겹치는 키워드는 다시 조회하지 않는다", () => {
    const dict = {
      a: entry("식품", "쇼핑형", "불사자"),
      b: entry("식품", "쇼핑형", "네이버", 1),
      c: entry("패션잡화", "검색형", "불사자"),
    };
    const groups = aiGroups([rows(["a", 50], ["b", 50], ["x", 50], ["low", 10]), rows(["c", 50], ["y", 50], ["a", 50])], 60);
    const chunks = plain(aiChunks(groups, dict)).map((q) => [q.category, q.rows.map((z) => z.keyword)]);
    expect(chunks).toEqual([["식품", ["a", "x"]], ["패션잡화", ["c", "y"]]]);
  });

  it("대분류를 알 수 없으면 조회하지 않고, 정한 개수까지만 본다", () => {
    expect(plain(aiChunks(aiGroups([rows(["x", 50])], 9), {}))).toEqual([]);
    expect(plain(aiGroups([rows(["a", 1], ["b", 1]), rows(["c", 1])], 2)).map((g) => g.length)).toEqual([2, 0]);
    expect(plain(aiGroups("x", 2))).toEqual([]);
  });
});

describe("상담 조회 횟수", () => {
  const load = (props, fetchAll) => {
    const sheet = { getLastRow: () => 1 };
    const store = { getProperty: (k) => props[k] ?? null, setProperty: (k, v) => void (props[k] = v) };
    const c = vm.createContext({
      PropertiesService: { getScriptProperties: () => store },
      SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
      Utilities: { formatDate: (_d, _z, f) => (f === "yyyy-MM" ? "2027-01" : "2027-01-01"), sleep() {} },
      UrlFetchApp: { fetchAll },
    });
    // 실제 서버처럼 Code.js를 먼저 읽어도 되어야 한다
    for (const f of ["Code.js", "logic.js", "naver.js", "dictionary.js", "assistant.js"])
      vm.runInContext(readFileSync(new URL(`./${f}`, import.meta.url), "utf8"), c);
    return c;
  };

  it("이번 달 몫을 다 썼으면 네이버를 부르지 않고 확인하지 못했다고 알린다", () => {
    let calls = 0;
    const c = load({ "AI_HUB_2027-01": "500" }, () => void calls++);
    c.aiLookup = () => ({ 의자: entry("가구/인테리어", "쇼핑형", "불사자") });
    const out = plain(vm.runInContext("ACTIONS", c).aiDetails({ groups: [rows(["의자", 900])] }));
    expect(calls).toBe(0);
    expect(out.groups[0][0]).toMatchObject({ type: "미확인", source: "", reason: "API HUB로 확인하지 못함" });
    expect(out.notice).toContain("다 써서");
  });

  it("성공한 조회만 세고 그 점수로 유형을 정한다", () => {
    const props = { "AI_HUB_2027-01": "7" };
    const c = load(props, () => [
      {
        getResponseCode: () => 200,
        getContentText: () =>
          JSON.stringify({ results: [{ title: "식탁의자", data: [{ ratio: 50 }] }, { title: "의자", data: [{ ratio: 100 }] }] }),
      },
    ]);
    c.aiLookup = () => ({ 의자: entry("가구/인테리어", "검색형", "불사자") });
    c.naverKeywords = () => [{ relKeyword: "식탁의자", monthlyPcQcCnt: 500, monthlyMobileQcCnt: 500 }];
    c.insightRequest = (x) => x;
    const out = plain(c.aiDetails({ groups: [rows(["의자", 1000])] }));
    expect(out.groups[0][0]).toMatchObject({
      type: "쇼핑형",
      source: "now",
      score: 2,
      calc: { ref: "식탁의자", clicks: 100, refClicks: 50, refTotal: 1000 },
    });
    // 전에 확인한 것은 기준 키워드만 알린다
    c.aiLookup = () => ({ 의자: entry("가구/인테리어", "쇼핑형", "네이버", 0.5) });
    expect(plain(c.aiDetails({ groups: [rows(["의자", 1000])] })).groups[0][0].calc).toEqual({ ref: "식탁의자" });
    expect(out.hub).toEqual({ used: 8, limit: 500 });
    expect(out.notice).toBe("");
  });
});
