// @vitest-environment node
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

// Apps Script처럼 전역 범위에서 불러온다.
const ctx = {};
vm.runInNewContext(readFileSync(new URL("./logic.js", import.meta.url), "utf8"), ctx);
const { parseVolume, hasModelCode, classifyBrand, buildCandidates, toHintKeywords, DEFAULT_CHILD_WORDS } = ctx;

describe("Apps Script logic", () => {
  it("'< 10'은 5로 본다", () => {
    expect(parseVolume("< 10")).toBe(5);
    expect(parseVolume(1200)).toBe(1200);
  });

  it("품번은 영문+숫자 3자 이상, 단위는 제외", () => {
    expect(hasModelCode("나이키 DQ4542")).toBe(true);
    expect(hasModelCode("뉴발란스NB530")).toBe(true);
    expect(hasModelCode("텀블러 500ml")).toBe(false);
    expect(hasModelCode("4인용 텐트")).toBe(false);
  });

  it("브랜드 목록이 품번보다 먼저, 상품이 브랜드명보다 먼저", () => {
    const list = [
      { word: "헬리녹스", kind: "브랜드명" },
      { word: "체어원", kind: "브랜드상품" },
    ];
    expect(classifyBrand("헬리녹스 체어원", list)).toBe("브랜드상품");
    expect(classifyBrand("헬리녹스의자", list)).toBe("브랜드명");
    expect(classifyBrand("캠핑의자", list)).toBe("");
  });

  it("어린이 단어를 빼고, 브랜드 아닌 상위 N개를 체크한다", () => {
    const list = [
      { relKeyword: "캠핑의자", monthlyPcQcCnt: 100, monthlyMobileQcCnt: 900, compIdx: "높음" },
      { relKeyword: "키즈캠핑의자", monthlyPcQcCnt: 50, monthlyMobileQcCnt: 500, compIdx: "중간" },
      { relKeyword: "헬리녹스의자", monthlyPcQcCnt: 80, monthlyMobileQcCnt: 800, compIdx: "높음" },
      { relKeyword: "경량의자", monthlyPcQcCnt: "< 10", monthlyMobileQcCnt: 20, compIdx: "낮음" },
      { relKeyword: "릴렉스체어", monthlyPcQcCnt: 10, monthlyMobileQcCnt: 30, compIdx: "낮음" },
    ];
    const out = buildCandidates(list, {
      child: DEFAULT_CHILD_WORDS,
      extraExclude: [],
      brand: [{ word: "헬리녹스", kind: "브랜드명" }],
      count: 2,
    });
    expect(out.removedChild).toBe(1);
    expect(out.rows.map((r) => r.keyword)).toEqual(["캠핑의자", "헬리녹스의자", "릴렉스체어", "경량의자"]);
    expect(out.rows.filter((r) => r.selected).map((r) => r.keyword)).toEqual(["캠핑의자", "릴렉스체어"]);
    expect(out.rows[3].total).toBe(25);
  });

  it("hintKeywords는 공백을 빼고 5개까지", () => {
    expect(toHintKeywords(["캠핑 의자", "a", "b", "c", "d", "e"])).toBe(
      `${encodeURIComponent("캠핑의자")},a,b,c,d`,
    );
  });
});
