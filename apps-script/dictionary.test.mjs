// @vitest-environment node
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const load = (extra = {}) => {
  const ctx = { ...extra };
  vm.createContext(ctx);
  for (const f of ["logic.js", "Code.js", "naver.js", "dictionary.js"])
    vm.runInContext(readFileSync(new URL(`./${f}`, import.meta.url), "utf8"), ctx);
  return ctx;
};

describe("분류 판정", () => {
  const c = load();

  it("같은 대분류끼리 4개씩 묶고 기준 키워드를 앞에 둔다", () => {
    const rows = [..."abcde"].map((keyword) => ({ keyword, category: "식품" }));
    const chunks = c.chunkByCategory([...rows, { keyword: "의자", category: "가구/인테리어" }, { keyword: "x", category: "없음" }]);
    expect(Array.from(chunks, (x) => x.rows.length)).toEqual([4, 1, 1]);
    expect(Array.from(c.chunkKeywords(chunks[0]))).toEqual(["반찬", "a", "b", "c", "d"]);
    expect(Array.from(c.chunkKeywords({ category: "식품", rows: [{ keyword: "반찬" }] }))).toEqual(["반찬"]);
  });

  it("검색당 클릭을 기준 키워드와 비교한다", () => {
    const clicks = { 기준: 100, 상품: 50 };
    const volumes = { 기준: 1000, 상품: 500, 정보: 5000, 작음: 10 };
    expect(c.shoppingScore("상품", "기준", clicks, volumes)).toBe(1);
    expect(c.shoppingScore("정보", "기준", clicks, volumes)).toBe(0);
    expect(c.shoppingScore("작음", "기준", clicks, volumes)).toBeNull();
    expect(c.shoppingScore("상품", "기준", {}, volumes)).toBeNull();
  });

  it("점수가 충분한 것만 쇼핑형, 나머지는 미확인", () => {
    expect([0.27, 0.26, 0, null].map((s) => c.classifyType(s))).toEqual(["쇼핑형", "미확인", "미확인", "미확인"]);
  });

  it("60개 이상 판정하고 90% 이상 맞아야 통과", () => {
    const make = (decided, wrong) =>
      Array.from({ length: 100 }, (_, i) => ({ score: i < decided ? 1 : 0.1, answer: i < wrong ? "검색형" : "쇼핑형" }));
    expect(c.gradeTrial(make(60, 6))).toMatchObject({ decided: 60, correct: 54, pass: true });
    expect(c.gradeTrial(make(60, 7)).pass).toBe(false);
    expect(c.gradeTrial(make(59, 0)).pass).toBe(false);
  });
});

describe("시트 검증", () => {
  const row = (k, type = "미확인", basis = "불사자", date = "") => [k, "식품", "식품>과일", "N", "", type, basis, "", "미검증", 1000, date];
  const setup = (rows, insightCode = 200) => {
    const saved = [];
    const sheet = {
      getRange: (r, col, n) => ({ getValue: () => "x", getValues: () => rows.slice(r - 2, r - 2 + n), setValues: (v) => saved.push({ col, v }) }),
    };
    const calls = [];
    const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
    const ctx = load({
      SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: () => "k" }) },
      Utilities: { sleep() {}, formatDate: (d) => d.toISOString().slice(0, 10), base64Encode: () => "s", computeHmacSha256Signature: () => "" },
      UrlFetchApp: {
        fetchAll: (reqs) =>
          reqs.map((q) => {
            calls.push(q);
            if (q.method === "get")
              return reply(200, { keywordList: ["반찬", "사과", "뜻"].map((relKeyword) => ({ relKeyword, monthlyPcQcCnt: 500, monthlyMobileQcCnt: 500 })) });
            return reply(insightCode, { results: [{ title: "반찬", data: [{ ratio: 100 }] }, { title: "사과", data: [{ ratio: 90 }, { ratio: 10 }] }, { title: "뜻", data: [] }] });
          }),
      },
    });
    return { ctx, saved, calls };
  };

  it("판정을 쓰고 눈검수·이미 끝난 줄은 건드리지 않는다", () => {
    const { ctx, saved, calls } = setup([row("사과"), row("뜻", "쇼핑형"), row("손댄것", "검색형", "눈검수"), row("끝난것", "쇼핑형", "네이버", "어제")]);
    const r = ctx.verifyBlock(ctx.SHEETS.classify, 2, 4, Date.now());
    expect(r).toMatchObject({ done: 2, stopped: "" });
    expect(calls).toHaveLength(2);
    expect(saved[0].col).toBe(6);
    expect(Array.from(saved[0].v, (v) => v.slice(0, 4))).toEqual([
      ["쇼핑형", "네이버", 1, "대분류 확인"],
      ["미확인", "네이버", 0, "클릭없음"],
      ["검색형", "눈검수", "", "미검증"],
      ["쇼핑형", "네이버", "", "미검증"],
    ]);
  });

  it("한도(429)에 걸리면 멈추고 줄을 남겨 둔다", () => {
    const { ctx, saved } = setup([row("사과")], 429);
    const r = ctx.verifyBlock(ctx.SHEETS.classify, 2, 1, Date.now());
    expect(r.done).toBe(0);
    expect(r.stopped).toContain("한도");
    expect(saved[0].v[0][5]).toBe("");
  });
});

it("API HUB 키가 없으면 개발자센터 주소와 키를 쓴다", () => {
  const ask = (props) => {
    const ctx = load({ PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] }) } });
    return ctx.insightRequest({});
  };
  const old = ask({ NAVER_SEARCH_ID: "a", NAVER_SEARCH_SECRET: "b" });
  expect(old.url).toContain("openapi.naver.com");
  expect(old.headers["X-Naver-Client-Id"]).toBe("a");
  const hub = ask({ NAVER_SEARCH_ID: "a", NAVER_SEARCH_SECRET: "b", API_HUB_ID: "c", API_HUB_SECRET: "d" });
  expect(hub.url).toContain("naverapihub");
  expect(hub.headers["X-NCP-APIGW-API-KEY"]).toBe("d");
});

it("시트 줄이 모자라면 지우기 전에 늘린다", () => {
  const log = [];
  const ctx = load({});
  ctx.sheetOf = () => ({
    getLastRow: () => 2,
    getMaxRows: () => 3,
    insertRowsAfter: (at, n) => log.push(`${at} 뒤에 ${n}줄`),
    getRange: () => ({ clearContent: () => log.push("지움"), setValues: () => log.push("씀") }),
  });
  ctx.writeAll({ headers: ["a"] }, [["1"], ["2"], ["3"], ["4"]]);
  expect(log).toEqual(["3 뒤에 2줄", "지움", "씀"]);
});

it("가져오기가 분류 탭의 값을 후보 탭에 쓰고 화면으로 그대로 돌려준다", () => {
  const tabs = {
    카테고리: [["캠핑의자", "캠핑의자", 10, "", "", ""], ["없는것", "없는말", 10, "", "", ""]],
    후보: [], 제외어: [], 브랜드: [],
    분류: [
      ["캠핑의자", "스포츠/레저", "캠핑>캠핑의자", "N", "", "쇼핑형", "네이버", 1, "", 10, ""],
      ["화목난로", "디지털/가전", "계절가전>난로", "N", "", "쇼핑형", "불사자", 1, "", 10, ""],
    ],
  };
  const sheet = (rows) => ({
    getLastRow: () => rows.length + 1,
    getMaxRows: () => 1000,
    getRange: (row, col, n = 1, w = 1) => ({
      getValue: () => "머리글",
      getValues: () => rows.slice(row - 2, row - 2 + n).map((r) => Array.from({ length: w }, (_, i) => r[col - 1 + i] ?? "")),
      clearContent: () => rows.splice(0),
      setValues: (v) => v.forEach((r, i) => (rows[row - 2 + i] = [...r])),
    }),
  });
  const ctx = load({
    Utilities: { sleep: () => {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => "" }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => tabs[n] && sheet(tabs[n]) }) },
  });
  ctx.naverKeywords = () => ["화목난로", "캠핑의자"].map((k) => ({ relKeyword: k, monthlyPcQcCnt: 1, monthlyMobileQcCnt: 1 }));
  const summary = ctx.fetchCategories("all");
  expect(Array.from(summary.failed)).toEqual([]);
  expect(Array.from(summary.noBase)).toEqual(["없는것"]);
  const rows = ctx.ACTIONS.candidates({ name: "캠핑의자" });
  expect(Array.from(rows, (r) => [r.keyword, r.fit, r.path, r.type, r.selected])).toEqual([
    ["화목난로", "부적합", "계절가전>난로", "쇼핑형(불사자)", false],
    ["캠핑의자", "적합", "캠핑>캠핑의자", "쇼핑형", true],
  ]);
});
