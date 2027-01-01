import type { ProductInfo } from "@/shared/types";

import { ApiError } from "./api-client";
import { mockKeywords } from "./mock-server";

// 가짜 데이터 모드의 도우미. 실제 도우미(tools/ai-helper.py)는 부르지 않는다.
// [다시 확인]을 누를 때마다 꺼짐 → 프로그램 없음 → 로그인 전으로 넘어가고, 로그인을 누르면 연결돼 모든 안내를 볼 수 있다.

type Reply = { ok: true; data: unknown } | { ok: false; error: string };

const PRODUCT: ProductInfo = {
  name: "예시 손잡이 텀블러 1리터",
  kind: "텀블러",
  summary: "가짜로 읽은 내용이에요. 옆에 손잡이가 달린 1리터 보온 텀블러이고, 뚜껑을 돌려 열어요.",
  materials: ["스테인리스(예시)"],
  sizes: ["1리터(예시)", "높이 25cm(예시)"],
  features: ["옆 손잡이", "돌려 여는 뚜껑", "빨대 구멍"],
  uses: ["사무실", "차 안"],
  audience: ["직장인"],
  sections: ["손잡이를 잡은 모습", "보온 시험 결과", "색상 세 가지", "씻는 방법"],
  unclear: ["식기세척기에 넣어도 되는지 적혀 있지 않음"],
  image_count: 9,
};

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
  // 쿠팡 주소는 실제처럼 막힌 모습을 보여 준다
  if (path === "/product")
    return String(body.url ?? "").includes("coupang.com")
      ? {
          ok: false,
          error:
            "이 사이트가 프로그램으로 여는 것을 막았습니다. 상세페이지를 캡처한 이미지나 설명 글을 붙여 넣어 주세요",
        }
      : { ok: true, data: PRODUCT };

  const schema = JSON.stringify(body.schema);
  const reply =
    "가짜 답변이에요. 표의 숫자와 카테고리는 모두 지어낸 예시예요.\n손잡이와 용량이 드러나는 말을 골랐어요. 상품명에는 검색량이 많은 말을 앞에 두고, 나머지는 태그에 넣어 보세요.";
  const picks = (base: string) => [...mockKeywords(base), "검색 결과에 없는 말"]; // 마지막 말은 화면에 나오면 안 된다
  const names = (body.schema as { properties: { products?: { items: { properties: { name: { enum: string[] } } } } } })
    .properties.products?.items.properties.name.enum;
  if (names)
    return {
      ok: true,
      data: {
        products: names.map((name) =>
          schema.includes('"picks"') ? { name, reply, picks: picks(name) } : { name, seeds: [name] },
        ),
      },
    };
  if (schema.includes('"picks"')) return { ok: true, data: { reply, picks: picks("텀블러") } };
  // 물음표로 끝나는 말은 찾기 없이 답만 한다(질문은 프롬프트 맨 끝에 온다)
  const asksOnly = String(body.prompt).trimEnd().endsWith('?"');
  return {
    ok: true,
    data: asksOnly
      ? { reply: "가짜 답변이에요. 물음표로 끝나는 말에는 조회 없이 글로만 답해요.", seeds: [] }
      : { reply: "", seeds: ["텀블러", "손잡이텀블러"] },
  };
}
