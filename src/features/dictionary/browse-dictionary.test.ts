import { describe, expect, it } from "vitest";

import type { DictionaryData } from "@/shared/types";

import { type BrowseFilter, browseRows, childCategories } from "./browse-dictionary";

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
