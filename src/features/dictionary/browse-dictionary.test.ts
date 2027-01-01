import { describe, expect, it } from "vitest";

import type { DictionaryData } from "@/shared/types";

import { type BrowseFilter, browseRows, childCategories, mergeData, toBatches } from "./browse-dictionary";

const data: DictionaryData = {
  paths: ["식품>농산물>과일>귤", "식품>농산물>과일>사과", "식품>농산물>쌀", "식품>과자/베이커리>강정"],
  codes: ["50002163", "50002165", "50002200", "50002300"],
  markets: [],
  rows: [
    ["감귤", 0, 900, "쇼핑형", 0, 1],
    ["사과", 1, 800, "미확인", 0, 1],
    ["햅쌀", 2, 700, "쇼핑형", 1, 1],
    ["타이벡 감귤", 0, 600, "쇼핑형", 0, 0],
    ["한과", 3, 500, "검색형", 0, 1],
  ],
};
const names = (picked: string[], filter: Partial<BrowseFilter> = {}) =>
  browseRows(data, picked, { query: "", type: "", hideBrand: false, ...filter }).map((r) => r[0]);

describe("카테고리별 키워드", () => {
  it("고른 카테고리와 그 아래 키워드를 모두 보여 준다", () => {
    expect(names([])).toHaveLength(5);
    expect(names(["농산물"])).toEqual(["감귤", "사과", "햅쌀", "타이벡 감귤"]);
    expect(names(["농산물", "과일", "귤"])).toEqual(["감귤", "타이벡 감귤"]);
  });

  it("중분류를 20,000개 안쪽 묶음으로 나누고, 혼자 큰 것은 따로 받는다", () => {
    const g = (name: string, count: number) => ({ top: "식품", name, count });
    expect(toBatches([g("가", 25_000), g("나", 12_000), g("다", 8_000), g("라", 1)])).toEqual([
      ["가"],
      ["나", "다"],
      ["라"],
    ]);
    expect(toBatches([])).toEqual([]);
  });

  it("나눠 받은 것을 합쳐도 카테고리·번호·마켓이 맞고 검색량 순이다", () => {
    const page = (path: string, code: string, volume: number): DictionaryData => ({
      paths: [path],
      codes: [code],
      markets: [{ name: "쿠팡", links: [[code, path, "이름 같음"]] }],
      rows: [[path, 0, volume, "쇼핑형", 0, 1]],
    });
    const merged = mergeData([page("식품>쌀", "1", 10), page("식품>귤", "2", 30)]);
    expect(
      merged.rows.map((r) => [r[0], merged.paths[r[1]], merged.codes[r[1]], merged.markets[0].links[r[1]]?.[0]]),
    ).toEqual([
      ["식품>귤", "식품>귤", "2", "2"],
      ["식품>쌀", "식품>쌀", "1", "1"],
    ]);
  });

  it("검색은 띄어쓰기를 무시한다", () => {
    expect(names(["농산물"], { query: "타이벡감귤" })).toEqual(["타이벡 감귤"]);
  });

  it("유형과 브랜드로 거른다", () => {
    expect(names(["농산물"], { type: "쇼핑형" })).toEqual(["감귤", "햅쌀", "타이벡 감귤"]);
    expect(names(["농산물"], { type: "쇼핑형", hideBrand: true })).toEqual(["감귤", "타이벡 감귤"]);
  });

  it("바로 아래 카테고리를 많은 순으로 세고, 끝이면 빈 목록", () => {
    expect(childCategories(data, [])).toEqual([
      { name: "농산물", count: 4 },
      { name: "과자/베이커리", count: 1 },
    ]);
    expect(childCategories(data, ["농산물", "과일"])).toEqual([
      { name: "귤", count: 2 },
      { name: "사과", count: 1 },
    ]);
    expect(childCategories(data, ["농산물", "쌀"])).toEqual([]);
  });
});
