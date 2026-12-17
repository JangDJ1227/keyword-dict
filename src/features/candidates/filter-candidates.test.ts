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

  it("브랜드 종류를 켜면 그 종류만 보인다", () => {
    const f = { ...defaultFilter, include: { 브랜드명: false, 브랜드상품: false, 품번: true } };
    expect(names(filterCandidates(rows, f))).toContain("의자 NB530");
    expect(names(filterCandidates(rows, f))).not.toContain("헬리녹스체어원");
  });
});

describe("parseNumberInput", () => {
  it("쉼표를 지우고 숫자로 바꾼다", () => {
    expect(parseNumberInput("5,000")).toBe(5000);
    expect(parseNumberInput("")).toBeNull();
    expect(parseNumberInput("abc")).toBeNull();
  });
});
