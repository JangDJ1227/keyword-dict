import { expect, it } from "vitest";

import { scoreLine } from "./evidence";
import { row, unverified, verdict } from "./test-data";

it("점수를 낸 값이 있을 때만 식을 적고, 없으면 지어내지 않는다", () => {
  const line = (extra: Parameters<typeof verdict>[1]) =>
    scoreLine({ ...row("삼배체굴", 33_820), ...verdict("삼배체굴", extra) });
  const calc = { ref: "반찬", clicks: 809.7981, refClicks: 1811.81543, refTotal: 45_570 };
  expect(line({ score: 0.6, calc })).toBe(
    "(쇼핑 클릭 809.8 ÷ 검색량 33,820) ÷ (반찬 쇼핑 클릭 1,811.8 ÷ 검색량 45,570) = 0.60",
  );
  expect(line({ source: "saved", score: 0.6, calc: { ref: "반찬" } })).toMatch(/^기준 키워드\(반찬\)와 견준 점수 0.60/);
  expect(line({ source: "saved", score: 0.6 })).toMatch(/^점수 0.60/);
  expect(line(unverified)).toBe("API HUB로 확인하지 못함");
});
