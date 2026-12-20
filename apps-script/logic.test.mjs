// @vitest-environment node
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

// Apps Script처럼 전역 범위에서 불러온다.
const ctx = {};
vm.runInNewContext(readFileSync(new URL("./logic.js", import.meta.url), "utf8"), ctx);
const { parseVolume, hasModelCode, classifyBrand, buildCandidates, toHintKeywords, DEFAULT_CHILD_WORDS, checkIdTokenClaims,
  categoryPath, pickReferencePaths, judgeFit, extractBrands, applySelection } =
  ctx;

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

  describe("구글 토큰 확인", () => {
    const ok = {
      aud: "cid",
      iss: "https://accounts.google.com",
      exp: "2000",
      email: "Me@Example.com",
      email_verified: "true",
    };
    const check = (c) => checkIdTokenClaims(c, "cid", "a@b.com, me@example.com", 1000);

    it("허용 메일은 통과(대소문자 무시)", () => {
      expect(check(ok)).toBeNull();
    });
    it("다른 앱·다른 발급자·만료는 AUTH", () => {
      expect(check({ ...ok, aud: "other" })[0]).toBe("AUTH");
      expect(check({ ...ok, iss: "evil.com" })[0]).toBe("AUTH");
      expect(check({ ...ok, exp: "999" })[0]).toBe("AUTH");
      expect(checkIdTokenClaims(ok, "", "me@example.com", 1000)[0]).toBe("AUTH");
    });
    it("다른 메일·미확인 메일·빈 허용 목록은 DENIED", () => {
      expect(check({ ...ok, email: "x@example.com" })[0]).toBe("DENIED");
      expect(check({ ...ok, email_verified: "false" })[0]).toBe("DENIED");
      expect(checkIdTokenClaims(ok, "cid", "", 1000)[0]).toBe("DENIED");
    });
  });
});

const shop = (c3, extra = {}) => ({ category1: "스포츠/레저", category2: "캠핑", category3: c3, category4: "", brand: "", maker: "", ...extra });

describe("카테고리 사전·브랜드 자동 채우기", () => {
  it("쇼핑 카테고리를 한 줄 경로로 만든다", () => {
    expect(categoryPath(shop("캠핑의자"))).toBe("스포츠/레저>캠핑>캠핑의자");
  });

  it("기준 카테고리는 20% 이상 나온 경로 최대 3개, 없으면 1등", () => {
    const items = [
      ...Array(6).fill(0).map(() => shop("캠핑의자")),
      ...Array(3).fill(0).map(() => shop("릴렉스체어")),
      shop("캠핑테이블"),
    ];
    expect(pickReferencePaths(items)).toEqual(["스포츠/레저>캠핑>캠핑의자", "스포츠/레저>캠핑>릴렉스체어"]);
    const spread = Array(10).fill(0).map((_, i) => shop("c" + i));
    expect(pickReferencePaths(spread)).toHaveLength(1);
    expect(pickReferencePaths([])).toEqual([]);
  });

  it("상위 상품 30% 이상이 기준 카테고리면 적합, 아니면 부적합, 근거가 없으면 미확인", () => {
    const refs = ["스포츠/레저>캠핑>캠핑의자"];
    const fit = [shop("캠핑의자"), shop("캠핑의자"), shop("캠핑의자"), shop("캠핑테이블"), shop("캠핑테이블")];
    expect(judgeFit(fit, refs)).toBe("적합");
    expect(judgeFit([shop("캠핑테이블"), shop("캠핑테이블"), shop("캠핑테이블"), shop("캠핑의자")], refs)).toBe("부적합");
    expect(judgeFit([], refs)).toBe("미확인");
    expect(judgeFit(fit, [])).toBe("미확인");
  });

  it("브랜드는 2번 이상 나온 것만, 빈 값·자리표시·시작 키워드 단어는 뺀다", () => {
    const items = [
      shop("캠핑의자", { brand: "헬리녹스" }),
      shop("캠핑의자", { brand: "헬리녹스" }),
      shop("캠핑의자", { brand: "", maker: "코베아" }),
      shop("캠핑의자", { maker: "코베아" }),
      shop("캠핑의자", { brand: "기타" }),
      shop("캠핑의자", { brand: "기타" }),
      shop("캠핑의자", { brand: "캠핑의자" }),
      shop("캠핑의자", { brand: "캠핑의자" }),
      shop("캠핑의자", { brand: "혼자나온브랜드" }),
    ];
    expect(extractBrands(items, ["캠핑의자"])).toEqual(["헬리녹스", "코베아"]);
  });

  it("후보에 판정을 붙이고, 부적합·브랜드는 자동 체크에서 뺀다", () => {
    const list = ["캠핑의자", "캠핑테이블", "릴렉스체어", "캠핑의자 추천"].map((k, i) => ({
      relKeyword: k, monthlyPcQcCnt: 1000 - i * 100, monthlyMobileQcCnt: 0, compIdx: "낮음",
    }));
    const out = buildCandidates(list, {
      child: [], brand: [], count: 2, fit: { 캠핑테이블: "부적합", 캠핑의자: "적합" },
    });
    expect(out.rows.map((r) => r.fit)).toEqual(["적합", "부적합", "미확인", "미확인"]);
    expect(out.rows.filter((r) => r.selected).map((r) => r.keyword)).toEqual(["캠핑의자", "릴렉스체어"]);
    out.rows[2].fit = "부적합";
    applySelection(out.rows, 2);
    expect(out.rows.filter((r) => r.selected).map((r) => r.keyword)).toEqual(["캠핑의자", "캠핑의자 추천"]);
  });
});
