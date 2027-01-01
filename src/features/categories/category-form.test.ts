import { describe, expect, it } from "vitest";

import { toCategory } from "./category-form";

const draft = { name: "캠핑의자", seeds: "캠핑의자, 릴렉스체어", count: 10 as const, extraExclude: "" };

describe("toCategory", () => {
  it("쉼표로 나눠 Category를 만든다", () => {
    expect(toCategory(draft, [])).toMatchObject({ name: "캠핑의자", seeds: ["캠핑의자", "릴렉스체어"], count: 10 });
  });

  it("시작 키워드 6개는 막는다", () => {
    expect(toCategory({ ...draft, seeds: "a,b,c,d,e,f" }, [])).toBe("시작 키워드는 5개까지예요(네이버 제한).");
  });

  it("같은 이름은 막는다", () => {
    expect(toCategory(draft, ["캠핑의자"])).toContain("캠핑의자 카테고리가 이미 있어요.");
  });

  it("이름을 비우면 첫 키워드를 이름으로 쓴다", () => {
    expect(toCategory({ ...draft, name: " " }, [])).toMatchObject({ name: "캠핑의자" });
  });
});
