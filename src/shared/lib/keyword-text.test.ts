import { describe, expect, it } from "vitest";

import { formatNumber, toTagText, toTitleText } from "./keyword-text";

describe("keyword-text", () => {
  it("상품명용은 띄어쓰기, 태그용은 공백 없는 쉼표로 잇는다", () => {
    expect(toTitleText(["캠핑의자", "경량의자"])).toBe("캠핑의자 경량의자");
    expect(toTagText(["캠핑의자", "경량의자"])).toBe("캠핑의자,경량의자");
  });

  it("숫자는 전체 쉼표로 쓴다", () => {
    expect(formatNumber(114600)).toBe("114,600");
  });
});
