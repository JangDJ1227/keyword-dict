// @vitest-environment node
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

// Apps Script처럼 전역 범위에서 불러온다.
const ctx = {};
vm.runInNewContext(readFileSync(new URL("./logic.js", import.meta.url), "utf8"), ctx);
const { parseVolume, hasModelCode, classifyBrand, buildCandidates, toHintKeywords, DEFAULT_CHILD_WORDS, checkIdTokenClaims,
  indexDictionary, pickDictionary, pickMarkets, indexRuns, countGroups } =
  ctx;

describe("Apps Script logic", () => {
  it("'< 10'은 5로 본다", () => {
    expect(parseVolume("< 10")).toBe(5);
    expect(parseVolume(1200)).toBe(1200);
  });

  it("고른 중분류만 골라 검색량 순으로 돌려준다", () => {
    const row = (k, top, path, volume, brand, status, code = "", store = "") =>
      [k, top, path, brand, "", "쇼핑형", "불사자", "", status, volume, "", code, store];
    const out = pickDictionary(
      [
        row("한과", "식품", "식품>과자", 500, "N", "클릭없음", "50000001", "식품>전통과자>한과"),
        row("비데", "생활/건강", "생활/건강>비데", 700, "N", "대분류 확인", 50000002, "식품>옮긴곳"),
        row("손소독제", "식품", "식품>소독제", 600, "N", "대분류 확인", "50000003", "화장품/미용>손소독제"),
        row("의자", "가구/인테리어", "가구/인테리어>의자", 9000, "N", "대분류 확인"),
        row(1004, "식품", "식품>과일", 800, "Y", "대분류 확인"),
        row("쌀", "식품", "식품>농산물>쌀", 900, "N", "대분류 확인"),
      ],
      "식품",
      ["전통과자", "옮긴곳", "과일"],
    );
    expect(JSON.parse(JSON.stringify(out))).toEqual({
      paths: ["식품>전통과자>한과", "식품>옮긴곳", "식품>과일"],
      codes: ["50000001", "50000002", ""],
      rows: [
        ["1004", 2, 800, "쇼핑형", 1, 1],
        ["비데", 1, 700, "쇼핑형", 0, 1],
        ["한과", 0, 500, "미확인", 0, 0],
      ],
    });
  });

  it("이어진 중분류마다 목차 한 줄, 떨어진 같은 중분류는 개수를 더한다", () => {
    const runs = indexRuns(["식품>과일>귤", "식품>과일>감", "식품>쌀", "식품", "식품>과일>배", "패션의류>과일"]);
    expect(JSON.parse(JSON.stringify(runs))).toEqual([
      ["식품", "과일", 2, 2],
      ["식품", "쌀", 4, 1],
      ["식품", "(중분류 없음)", 5, 1],
      ["식품", "과일", 6, 1],
      ["패션의류", "과일", 7, 1],
    ]);
    expect(JSON.parse(JSON.stringify(countGroups(runs)))).toEqual([
      { top: "식품", name: "과일", count: 3 },
      { top: "식품", name: "쌀", count: 1 },
      { top: "식품", name: "(중분류 없음)", count: 1 },
      { top: "패션의류", name: "과일", count: 1 },
    ]);
  });

  it("카테고리번호로 마켓별 카테고리를 찾고, 없으면 null", () => {
    const headers = ["카테고리번호", "스마트스토어카테고리", "쿠팡 번호", "쿠팡 카테고리", "쿠팡 방법", "옥션 번호", "옥션 카테고리", "옥션 방법"];
    const out = pickMarkets(
      headers,
      [
        [50000001, "식품>귤", 59359, "식품>과일>귤", "이름 같음", "", "", "확인 필요"],
        ["", "", "1", "번호 없는 줄", "비슷함", "1", "x", "비슷함"],
      ],
      ["50000009", "50000001", ""],
    );
    expect(JSON.parse(JSON.stringify(out))).toEqual([
      { name: "쿠팡", links: [null, ["59359", "식품>과일>귤", "이름 같음"], null] },
      { name: "옥션", links: [null, null, null] },
    ]);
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

  it("어린이 단어를 빼고, 브랜드 아닌 쇼핑형 상위 N개를 체크한다", () => {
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
      seeds: ["캠핑의자"],
      dict: indexDictionary(["캠핑의자", "헬리녹스의자", "경량의자", "릴렉스체어"].map((k) => [k, "", "캠핑의자", "N", "", "쇼핑형"]), [[""], [""], [""], [""]]),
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

describe("분류 사전으로 후보 거르기", () => {
  const chair = "스포츠/레저>캠핑>캠핑가구>캠핑의자";
  const dict = indexDictionary([
    ["캠핑의자", "스포츠/레저", chair, "N", "", "쇼핑형", "네이버"],
    ["릴렉스 체어", "스포츠/레저", chair, "N", "", "쇼핑형", "불사자"],
    ["헬리녹스선셋체어", "스포츠/레저", chair, "Y", "", "", ""],
    ["화목난로", "디지털/가전", "디지털/가전>계절가전>히터>연탄/화목난로", "N", "", "쇼핑형", "네이버"],
    ["딸기", "식품", "식품>농산물>과일>딸기", "Y", "", "쇼핑형", "네이버"],
    ["설향딸기", "식품", "식품>농산물>과일>딸기", "Y", "", "쇼핑형", "네이버"],
  ], Array(6).fill([""]));
  it("카테고리는 스마트스토어 것을 먼저 쓴다", () => {
    const d = indexDictionary([["니트", "", "옛 분류"], ["조끼", "", "옛 분류"]], [["스마트스토어 분류"], [""]]);
    expect([d["니트"].path, d["조끼"].path]).toEqual(["스마트스토어 분류", "옛 분류"]);
  });
  it("쇼핑 클릭이 없던 쇼핑형만 미확인으로 본다. 상태가 비었거나 검색형이면 그대로", () => {
    const cells = [["가", "쇼핑형", "클릭없음"], ["나", "쇼핑형", "대분류 확인"], ["다", "쇼핑형", ""], ["라", "검색형", "클릭없음"], ["마", "", ""]];
    const values = cells.map(([k, type, status]) => [k, "식품", "식품>과일", "N", "", type, "불사자", "", status, 1, "", "", ""]);
    const d = indexDictionary(values, cells.map(() => [""]));
    const types = ["미확인", "쇼핑형", "쇼핑형", "검색형", "미확인"];
    expect(cells.map(([k]) => d[k].type)).toEqual(types.map((t) => (t === "미확인" ? t : `${t}(불사자)`)));
    expect(Array.from(pickDictionary(values, "식품", ["과일"]).rows, (r) => r[3])).toEqual(types);
  });
  const build = (keywords, seeds) =>
    buildCandidates(
      keywords.map((k, i) => ({ relKeyword: k, monthlyPcQcCnt: 1000 - i, monthlyMobileQcCnt: 0, compIdx: "낮음" })),
      { child: [], brand: [], count: 10, seeds, dict },
    );
  const pick = (out) => Array.from(out.rows.filter((r) => r.selected), (r) => r.keyword);

  it("시작 키워드와 분류가 같고 브랜드가 아닌 것만 자동 체크한다", () => {
    const out = build(["화목난로", "부산놀거리", "캠핑의자", "헬리녹스선셋체어", "릴렉스체어"], ["캠핑 의자"]);
    expect(Array.from(out.rows, (r) => r.fit)).toEqual(["부적합", "미확인", "적합", "적합", "적합"]);
    expect(out.rows[3].brand).toBe("브랜드의심");
    expect(out.rows[4].type).toBe("쇼핑형(불사자)");
    expect(pick(out)).toEqual(["캠핑의자", "릴렉스체어"]);
    expect(out.hasBase).toBe(true);
  });

  it("쇼핑형만 정한 개수까지 체크하고, 모자라도 다른 유형으로 채우지 않는다", () => {
    const words = [["큰검색", "검색형"], ["중간", "미확인"], ["쇼핑", "쇼핑형"], ["작은쇼핑", "쇼핑형"]];
    const mixed = indexDictionary(words.map(([k, type]) => [k, "", chair, "N", "", type, "불사자"]), words.map(() => [""]));
    const run = (count) =>
      pick(
        buildCandidates(
          words.map(([k], i) => ({ relKeyword: k, monthlyPcQcCnt: 1000 - i, monthlyMobileQcCnt: 0 })),
          { child: [], brand: [], count, seeds: ["쇼핑"], dict: mixed },
        ),
      );
    expect(run(1)).toEqual(["쇼핑"]);
    expect(run(3)).toEqual(["쇼핑", "작은쇼핑"]);
  });

  it("카테고리 이름과 같은 말과 시작 키워드는 브랜드로 의심하지 않는다", () => {
    expect(pick(build(["딸기", "설향딸기"], ["딸기"]))).toEqual(["딸기"]);
    expect(pick(build(["딸기", "설향딸기"], ["설향딸기"]))).toEqual(["딸기", "설향딸기"]);
  });

  it("시작 키워드가 사전에 없으면 아무것도 고르지 않고 알린다", () => {
    const out = build(["캠핑의자", "constructor"], ["없는말"]);
    expect(out.hasBase).toBe(false);
    expect(pick(out)).toEqual([]);
  });
});
