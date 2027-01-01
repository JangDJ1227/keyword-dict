import { ApiError } from "./api-client";

// 가짜 데이터 모드의 도우미. 실제 도우미(tools/ai-helper.py)는 부르지 않는다.
// [다시 확인]을 누를 때마다 꺼짐 → 프로그램 없음 → 로그인 전으로 넘어가고, 로그인을 누르면 연결돼 모든 안내를 볼 수 있다.

type Reply = { ok: true; data: unknown } | { ok: false; error: string };

const MODELS = [
  { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
  { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
];

let checks = 0;
let checksAfterLogin = -1;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mockHelper(path: string, body: Record<string, unknown>): Promise<Reply> {
  await wait(200);
  if (path === "/login") {
    checksAfterLogin = 0;
    return { ok: true, data: { started: true } };
  }
  if (path === "/status") {
    checks++;
    if (checksAfterLogin >= 0) checksAfterLogin++;
    if (checks === 1) throw new ApiError("HELPER_OFF", "가짜 도우미가 꺼져 있습니다.");
    return { ok: true, data: { installed: checks > 2, connected: checksAfterLogin > 1, models: MODELS } };
  }
  await wait(1000);
  const { properties } = body.schema as { properties: Record<string, unknown> };
  if ("picks" in properties)
    return {
      ok: true,
      data: {
        reply:
          "가짜 답변이에요. 표의 숫자와 카테고리는 모두 지어낸 예시예요.\n\n손잡이와 용량이 드러나는 말을 골랐어요. 상품명에는 검색량이 많은 말을 앞에 두고, 나머지는 태그에 넣어 보세요.",
        picks: [
          "예시텀블러",
          "예시 손잡이텀블러",
          "예시 대용량텀블러",
          "예시 텀블러세척법",
          "예시 차량용텀블러",
          "예시 새로나온컵",
          "예시로만든아주아주긴손잡이달린대용량스테인리스보온보냉텀블러세트",
          "검색 결과에 없는 말", // 화면에 나오면 안 된다
        ],
      },
    };
  // 물음표로 끝나는 말은 찾기 없이 답만 한다(질문은 프롬프트 맨 끝에 온다)
  const asksOnly = String(body.prompt).trimEnd().endsWith('?"');
  return {
    ok: true,
    data: asksOnly
      ? { reply: "가짜 답변이에요. 물음표로 끝나는 말에는 조회 없이 글로만 답해요.", seeds: [] }
      : { reply: "", seeds: ["예시텀블러", "손잡이텀블러"] },
  };
}
