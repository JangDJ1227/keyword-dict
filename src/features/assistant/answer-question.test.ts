import { expect, it, vi } from "vitest";

import { type Backends, type Question, answerQuestion } from "./answer-question";
import { searchProducts } from "./search-products";
import { product, row, unverified, verdict } from "./test-data";

const question: Question = { model: "m", question: "컵 팔아요", history: [], picked: [] };
const textAnswer = (text: string) => ({ sections: [{ name: "", text, keywords: [] }], notice: "" });
const ignore = () => {};

/** complete는 준 답을 차례로 돌려준다. */
const setup = (...replies: object[]) => {
  const complete = vi.fn<(model: string, prompt: string, schema: object) => Promise<unknown>>(async () =>
    replies.shift(),
  );
  return {
    complete: complete as unknown as Backends["complete"],
    prompt: (call: number) => complete.mock.calls[call][1],
    product: vi.fn<Backends["product"]>(async () => product),
    volumes: vi.fn<Backends["volumes"]>(async () => [row("유리 컵", 10), row("컵 세척", 900), row("머그컵", 50)]),
    details: vi.fn<Backends["details"]>(async (groups) => ({
      groups: groups.map((g) =>
        g.map((r) =>
          verdict(r.keyword.replace(" ", ""), r.keyword === "컵 세척" ? { ...unverified, type: "쇼핑형" } : {}),
        ),
      ),
      hub: { used: 1, limit: 500 },
      notice: "",
    })),
  };
};
const seeds = { reply: "", seeds: ["컵", "컵"] };

it("찾을 말이 없으면 네이버를 부르지 않고 글로만 답한다", async () => {
  const b = setup({ reply: "글 답", seeds: [" "] });
  expect(await answerQuestion(question, b, ignore)).toEqual(textAnswer("글 답"));
  expect(b.volumes).not.toHaveBeenCalled();
});

it("지어낸 말과 겹친 말을 버리고, 쇼핑형 먼저 검색량 순으로 놓는다. 근거가 없으면 쇼핑형이 아니다", async () => {
  const b = setup(seeds, { reply: "까닭", picks: ["컵 세척", "유리컵", "유리 컵", "지어낸 컵", "머그컵"] });
  const { sections } = await answerQuestion(question, b, ignore);
  expect(b.volumes).toHaveBeenCalledWith(["컵"]);
  expect(sections[0].steps).toEqual({ seeds: ["컵"], found: 3 });
  expect(sections[0].keywords.map((k) => [k.keyword, k.type])).toEqual([
    ["머그컵", "쇼핑형"],
    ["유리 컵", "쇼핑형"],
    ["컵 세척", "미확인"],
  ]);
});

it("유형 확인이 실패해도 표는 미확인으로 나오고 까닭이 붙는다", async () => {
  const b = setup(seeds, { reply: "까닭", picks: ["머그컵"] });
  b.details.mockRejectedValue(new Error("서버가 늦어요."));
  const answer = await answerQuestion(question, b, ignore);
  expect(answer.sections[0].keywords[0]).toMatchObject({ keyword: "머그컵", mobile: 50, type: "미확인", source: "" });
  expect(answer.notice).toContain("서버가 늦어요.");
});

it("멈추면 다음 단계를 부르지 않는다", async () => {
  const b = setup(seeds);
  const stop = (stage: string) => {
    if (stage === "고르는 중") throw new Error("멈춤");
  };
  await expect(answerQuestion(question, b, stop)).rejects.toThrow("멈춤");
  expect(b.complete).toHaveBeenCalledOnce();
});

it("링크를 먼저 읽어 알리고, 읽은 내용을 두 질문에 모두 넣는다", async () => {
  const b = setup(seeds, { reply: "까닭", picks: [] });
  const onRead = vi.fn();
  await answerQuestion({ ...question, source: { url: "https://a.example/1" } }, b, ignore, onRead);
  expect(b.product).toHaveBeenCalledWith("m", { url: "https://a.example/1" });
  expect(onRead).toHaveBeenCalledWith(product);
  expect(b.prompt(0)).toContain("손잡이가 달렸다");
  expect(b.prompt(1)).toContain("손잡이가 달렸다");
});

it("대화가 길어도 최근 것만 담아 보낼 글이 한도보다 한참 작다", async () => {
  const b = setup({ reply: "글", seeds: [] });
  const history = Array.from({ length: 200 }, (_, i) => ({
    question: `질문${i}끝`,
    answer: textAnswer("가".repeat(2000)),
  }));
  await answerQuestion({ ...question, history }, b, ignore);
  expect(new TextEncoder().encode(b.prompt(0)).length).toBeLessThan(150_000);
  expect(b.prompt(0)).toContain("질문199끝");
  expect(b.prompt(0)).not.toContain("질문0끝");
});

it("여러 상품: AI가 순서를 바꾸거나 빠뜨려도 다른 상품의 키워드가 섞이지 않는다", async () => {
  const b = setup(
    {
      products: [
        { name: "나", seeds: ["나말"] },
        { name: "가", seeds: ["가말"] },
      ],
    }, // '다'는 빠짐
    {
      products: [
        { name: "나", reply: "나 답", picks: ["나키", "가키"] },
        { name: "가", reply: "가 답", picks: ["가키"] },
      ],
    },
  );
  b.volumes.mockImplementation(async ([seed]) => [row(`${seed[0]}키`, 10)]);
  const { sections } = await searchProducts("m", ["가", "나", "다"], b, ignore);
  expect(b.volumes.mock.calls.map(([s]) => s)).toEqual([["가말"], ["나말"], ["다"]]); // 빠진 상품은 이름으로 찾는다
  expect(sections.map((s) => [s.name, s.text, s.keywords.map((k) => k.keyword)])).toEqual([
    ["가", "가 답", ["가키"]],
    ["나", "나 답", ["나키"]],
    ["다", "", []],
  ]);
  expect(sections[2].error).toContain("빠뜨렸어요");
  expect(b.details).toHaveBeenCalledOnce();
});

it("여러 상품: 한 상품의 검색이 실패해도 나머지는 나오고, 모두 실패하면 오류가 된다", async () => {
  const replies = () => [{ products: [] }, { products: [{ name: "나", reply: "나 답", picks: ["나키"] }] }];
  const b = setup(...replies());
  b.volumes.mockImplementation(async ([seed]) => {
    if (seed === "가") throw new Error("가만 실패");
    return [row("나키", 10)];
  });
  const { sections } = await searchProducts("m", ["가", "나"], b, ignore);
  expect(sections[0].error).toBe("가만 실패");
  expect(sections[1].keywords[0]).toMatchObject({ keyword: "나키", type: "쇼핑형" });

  const all = setup(...replies());
  all.volumes.mockRejectedValue(new Error("모두 실패"));
  await expect(searchProducts("m", ["가", "나"], all, ignore)).rejects.toThrow("모두 실패");
});
