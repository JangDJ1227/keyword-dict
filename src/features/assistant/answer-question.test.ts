import { expect, it, vi } from "vitest";

import type { VolumeRow } from "@/shared/types";

import { type Backends, type Question, answerQuestion } from "./answer-question";

const row = (keyword: string, mobile: number): VolumeRow => ({ keyword, pc: 0, mobile, competition: "낮음" });
const question: Question = { model: "m", question: "컵 팔아요", history: [], picked: [] };

const setup = (seeds: string[], picks: string[] = []) => {
  const complete = vi.fn((_model: string, _prompt: string, schema: object) =>
    Promise.resolve(
      "picks" in (schema as { properties: object }).properties
        ? { reply: "고른 까닭", picks }
        : { reply: "글 답", seeds },
    ),
  );
  const volumes = vi.fn<Backends["volumes"]>(async () => [row("유리 컵", 10), row("컵 세척", 900), row("머그컵", 50)]);
  const details = vi.fn<Backends["details"]>(async () => ({
    rows: [
      { keyword: "유리컵", type: "쇼핑형", category: "가>나" },
      { keyword: "컵 세척", type: "검색형(불사자)", category: "" },
      { keyword: "머그컵", type: "쇼핑형(불사자)", category: "가>다" },
    ],
    hub: { used: 1, limit: 500 },
    notice: "",
  }));
  return { complete: complete as unknown as Backends["complete"], volumes, details };
};

it("찾을 말이 없으면 네이버를 부르지 않고 글로만 답한다", async () => {
  const b = setup([" "]);
  expect(await answerQuestion(question, b, () => {})).toEqual({ text: "글 답", keywords: [], notice: "" });
  expect(b.complete).toHaveBeenCalledOnce();
  expect(b.volumes).not.toHaveBeenCalled();
});

it("지어낸 말과 겹친 말을 버리고, 쇼핑형 먼저 검색량 순으로 놓는다", async () => {
  const b = setup(["컵", "컵"], ["컵 세척", "유리컵", "유리 컵", "지어낸 컵", "머그컵"]);
  const stages: string[] = [];
  const answer = await answerQuestion(question, b, (s) => stages.push(s));
  expect(b.volumes).toHaveBeenCalledWith(["컵"]);
  expect(answer.keywords.map((k) => [k.keyword, k.type])).toEqual([
    ["머그컵", "쇼핑형(불사자)"],
    ["유리 컵", "쇼핑형"],
    ["컵 세척", "검색형(불사자)"],
  ]);
  expect(stages).toEqual(["seeds", "volumes", "picks", "details"]);
});

it("유형 확인이 실패해도 표는 미확인으로 나오고 까닭이 붙는다", async () => {
  const b = setup(["컵"], ["머그컵"]);
  b.details.mockRejectedValue(new Error("서버가 늦어요."));
  const answer = await answerQuestion(question, b, () => {});
  expect(answer.keywords).toEqual([{ ...row("머그컵", 50), type: "미확인", category: "" }]);
  expect(answer.notice).toContain("서버가 늦어요.");
});

it("멈추면 다음 단계를 부르지 않는다", async () => {
  const b = setup(["컵"], ["머그컵"]);
  const stop = (stage: string) => {
    if (stage === "picks") throw new Error("멈춤");
  };
  await expect(answerQuestion(question, b, stop)).rejects.toThrow("멈춤");
  expect(b.complete).toHaveBeenCalledOnce();
  expect(b.details).not.toHaveBeenCalled();
});

it("대화가 길어도 최근 것만 담아 보낼 글이 한도보다 한참 작다", async () => {
  const b = setup([]);
  const history = Array.from({ length: 200 }, (_, i) => ({
    question: `질문${i}끝`,
    answer: { text: "가".repeat(2000), keywords: [], notice: "" },
  }));
  await answerQuestion({ ...question, history }, b, () => {});
  const prompt = vi.mocked(b.complete).mock.calls[0][1];
  expect(new TextEncoder().encode(prompt).length).toBeLessThan(150_000);
  expect(prompt).toContain("질문199끝");
  expect(prompt).not.toContain("질문0끝");
});
