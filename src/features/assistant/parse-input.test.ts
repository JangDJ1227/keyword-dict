import { expect, it } from "vitest";

import { evidenceLines } from "./evidence";
import { findLink, parseProducts } from "./parse-input";
import { unverified, verdict } from "./test-data";

it("쉼표와 줄바꿈으로 나누고, 빈 칸과 겹친 이름을 뺀다", () => {
  expect(parseProducts(" 캠핑가방, 빨래건조대\n\n캠핑 가방,,접이식 의자 ")).toEqual([
    "캠핑가방",
    "빨래건조대",
    "접이식 의자",
  ]);
  expect(parseProducts(" ,\n")).toEqual([]);
});

it("글에서 첫 주소와 개수를 찾는다", () => {
  expect(findLink("이거 (https://a.example/1?x=2). 그리고 http://b.example/2, 봐 줘")).toEqual({
    link: "https://a.example/1?x=2",
    count: 2,
  });
  expect(findLink("텀블러").link).toBeUndefined();
});

it("근거마다 확인한 때와 까닭을 적는다", () => {
  expect(evidenceLines(verdict("가"))).toEqual(["쇼핑 클릭 1.62 (기준 0.27 이상)", "방금 확인"]);
  expect(evidenceLines(verdict("가", { source: "saved", checkedAt: "2026-12-20T03:00:00.000Z" }))[1]).toBe(
    "2026. 12. 20. 확인",
  );
  expect(evidenceLines(verdict("가", { type: "미확인", score: 0, reason: "쇼핑 클릭 없음" }))).toEqual([
    "쇼핑 클릭 0.00 (기준 0.27 이상)",
    "방금 확인, 쇼핑 클릭 없음",
  ]);
  expect(evidenceLines(verdict("가", unverified))).toEqual(["API HUB로 확인하지 못함"]);
});
