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

it("같은 대분류끼리 5개씩 묶고 모르는 대분류는 뺀다", () => {
  const c = load();
  const rows = [..."abcdef"].map((keyword) => ({ keyword, category: "식품" }));
  const chunks = c.chunkByCategory([...rows, { keyword: "의자", category: "가구/인테리어" }, { keyword: "x", category: "없음" }]);
  expect(Array.from(chunks, (x) => x.rows.length)).toEqual([5, 1, 1]);
  const body = c.insightBody(chunks[0], "2026-12-01", "2026-12-30");
  expect(body.category).toBe("50000006");
  expect(Array.from(body.keyword, (k) => k.name)).toEqual([..."abcde"]);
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
            return reply(insightCode, { results: [{ title: "사과", data: [{ ratio: 90 }, { ratio: 10 }] }, { title: "뜻", data: [] }] });
          }),
      },
    });
    return { ctx, saved, calls };
  };

  it("상태만 쓰고 유형·점수·검색량과 끝난 줄은 건드리지 않는다", () => {
    const { ctx, saved, calls } = setup([row("사과"), row("뜻", "쇼핑형"), row("손댄것", "검색형", "눈검수"), row("끝난것", "쇼핑형", "네이버", "어제")]);
    const r = ctx.verifyBlock(ctx.SHEETS.classify, 2, 4, Date.now());
    expect(r).toMatchObject({ done: 2, stopped: "" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).not.toContain("searchad");
    expect(saved[0].col).toBe(6);
    expect(Array.from(saved[0].v, (v) => v.slice(0, 5))).toEqual([
      ["미확인", "불사자", "", "대분류 확인", 1000],
      ["쇼핑형", "불사자", "", "클릭없음", 1000],
      ["검색형", "눈검수", "", "미검증", 1000],
      ["쇼핑형", "네이버", "", "미검증", 1000],
    ]);
    expect(Array.from(saved[0].v, (v) => v[5] !== "")).toEqual([true, true, false, true]);
  });

  it("한도(429)에 걸리면 멈추고 줄을 남겨 둔다", () => {
    const { ctx, saved } = setup([row("사과")], 429);
    const r = ctx.verifyBlock(ctx.SHEETS.classify, 2, 1, Date.now());
    expect(r.done).toBe(0);
    expect(r.stopped).toContain("한도");
    expect(saved[0].v[0][5]).toBe("");
  });
});

it("400은 그 요청만 다시 보내고 끝내 안 되면 null로 둔다", () => {
  const sent = [];
  const ctx = load({
    Utilities: { sleep() {} },
    UrlFetchApp: {
      fetchAll: (reqs) =>
        reqs.map((q) => {
          sent.push(q);
          const ok = q === "a" || (q === "b" && sent.filter((x) => x === "b").length === 2);
          return { getResponseCode: () => (ok ? 200 : 400), getContentText: () => JSON.stringify(q) };
        }),
    },
  });
  expect(Array.from(ctx.dictFetch(["a", "b", "c"], ""))).toEqual(["a", "b", null]);
  expect(sent).toEqual(["a", "b", "c", "b", "c", "c"]);
  expect(() => ctx.dictFetch(["c"], "")).toThrow("모두 거절");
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
    getRange: (row, col, n = 1, w = 1) => ({
      getValue: () => "머리글",
      getValues: () => rows.slice(row - 2, row - 2 + n).map((r) => Array.from({ length: w }, (_, i) => r[i] ?? "")),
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
