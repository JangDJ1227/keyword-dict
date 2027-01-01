import { describe, expect, it } from "vitest";

import type { Candidate } from "@/shared/types";

import { defaultFilter, filterCandidates, parseNumberInput } from "./filter-candidates";

const row = (keyword: string, total: number, extra: Partial<Candidate> = {}): Candidate => ({
  keyword,
  pc: 0,
  mobile: total,
  total,
  comp: "중간",
  brand: "",
  fit: "적합",
  path: "",
  type: "",
  selected: false,
  ...extra,
});

const rows = [
  row("캠핑의자", 114600, { comp: "높음" }),
  row("경량 의자", 17100),
  row("릴렉스체어", 45000),
  row("헬리녹스체어원", 26300, { brand: "브랜드명" }),
  row("의자 NB530", 9000, { brand: "품번" }),
];
const names = (r: Candidate[]) => r.map((x) => x.keyword);

describe("filterCandidates", () => {
  it("기본값은 브랜드 줄을 숨긴다", () => {
    expect(names(filterCandidates(rows, defaultFilter))).toEqual(["캠핑의자", "경량 의자", "릴렉스체어"]);
  });

  it("검색어는 공백을 무시하고 포함 여부로 거른다", () => {
    expect(names(filterCandidates(rows, { ...defaultFilter, query: "경량의자" }))).toEqual(["경량 의자"]);
  });

  it("합계 최소~최대와 경쟁으로 거른다", () => {
    expect(names(filterCandidates(rows, { ...defaultFilter, min: 20000, max: 50000 }))).toEqual(["릴렉스체어"]);
    expect(names(filterCandidates(rows, { ...defaultFilter, comp: "높음" }))).toEqual(["캠핑의자"]);
  });

  it("쇼핑형을 먼저 두고, 그 안에서는 받은 순서를 지킨다. 끄면 원래 순서", () => {
    const mixed = [
      row("검색", 300, { type: "검색형" }),
      row("쇼핑1", 200, { type: "쇼핑형(불사자)" }),
      row("모름", 150),
      row("쇼핑2", 100, { type: "쇼핑형" }),
    ];
    expect(names(filterCandidates(mixed, defaultFilter))).toEqual(["쇼핑1", "쇼핑2", "검색", "모름"]);
    expect(names(filterCandidates(mixed, { ...defaultFilter, shoppingFirst: false }))).toEqual(names(mixed));
  });

  it("브랜드 종류를 켜면 그 종류만 보인다", () => {
    const f = {
      ...defaultFilter,
      include: { ...defaultFilter.include, 브랜드명: false, 브랜드상품: false, 품번: true },
    };
    expect(names(filterCandidates(rows, f))).toContain("의자 NB530");
    expect(names(filterCandidates(rows, f))).not.toContain("헬리녹스체어원");
  });

  it("사전에 없는 키워드는 기본으로 보이고, 끄면 숨긴다. 유형이 미확인인 것은 남긴다", () => {
    const mixed = [
      row("캠핑의자", 300, { type: "쇼핑형", path: "캠핑>캠핑의자" }),
      row("부산놀거리", 200, { fit: "미확인" }),
      row("경량의자", 100, { type: "미확인", path: "캠핑>캠핑의자" }),
    ];
    expect(names(filterCandidates(mixed, defaultFilter))).toContain("부산놀거리");
    expect(names(filterCandidates(mixed, { ...defaultFilter, showUnlisted: false }))).toEqual(["캠핑의자", "경량의자"]);
  });
});

describe("parseNumberInput", () => {
  it("쉼표를 지우고 숫자로 바꾼다", () => {
    expect(parseNumberInput("5,000")).toBe(5000);
    expect(parseNumberInput("")).toBeNull();
    expect(parseNumberInput("abc")).toBeNull();
  });
});

describe("검색량 기준·관련 여부", () => {
  const pcMobile = [
    row("A", 0, { pc: 900, mobile: 100, total: 1000 }),
    row("B", 0, { pc: 100, mobile: 1900, total: 2000 }),
  ];

  it("최소·최대를 합계·PC·모바일 중 고른 기준에 적용한다", () => {
    expect(names(filterCandidates(pcMobile, { ...defaultFilter, min: 1500 }))).toEqual(["B"]);
    expect(names(filterCandidates(pcMobile, { ...defaultFilter, basis: "pc", min: 500 }))).toEqual(["A"]);
    expect(names(filterCandidates(pcMobile, { ...defaultFilter, basis: "mobile", min: 500 }))).toEqual(["B"]);
  });

  it("관련 없는 키워드는 기본으로 숨기고, 켜면 보인다", () => {
    const mixed = [row("의자", 100), row("텀블러", 90, { fit: "부적합" }), row("모름", 80, { fit: "미확인" })];
    expect(names(filterCandidates(mixed, defaultFilter))).toEqual(["의자", "모름"]);
    expect(names(filterCandidates(mixed, { ...defaultFilter, showMisfit: true }))).toEqual(["의자", "텀블러", "모름"]);
  });
});
