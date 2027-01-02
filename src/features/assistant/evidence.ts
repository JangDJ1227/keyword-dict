import { formatNumber } from "@/shared/lib";
import type { AiKeyword, KeywordVerdict } from "@/shared/types";

const score = (n: number) => n.toFixed(2);

/** 유형 옆에 보일 근거. 첫 줄은 점수, 둘째 줄은 언제 확인했고 왜 쇼핑형이 아닌지. */
export function evidenceLines(v: KeywordVerdict): string[] {
  if (!v.source) return [v.reason || "API HUB로 확인하지 못함"];
  const when =
    v.source === "now"
      ? "방금 확인"
      : v.checkedAt
        ? `${new Date(v.checkedAt).toLocaleDateString("ko-KR")} 확인`
        : "전에 확인";
  return [
    v.score === null ? "점수 기록 없음" : `쇼핑 클릭 ${score(v.score)} (기준 ${score(v.min)} 이상)`,
    [when, v.reason].filter(Boolean).join(", "),
  ];
}

const clicks = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 1 });

/** 점수가 어떻게 나왔는지 한 줄. 전에 확인한 것은 그때의 클릭 값을 적어 두지 않아 식을 만들지 않는다. */
export function scoreLine({ calc, score, source, reason, pc, mobile }: AiKeyword): string {
  if (!source || score === null) return reason || "API HUB로 확인하지 못해 점수가 없어요";
  const result = score.toFixed(2);
  if (calc?.clicks === undefined)
    return `${calc ? `기준 키워드(${calc.ref})와 견준 점수 ` : "점수 "}${result}. 전에 확인해 저장해 둔 값이라 그때의 클릭 값은 없어요`;
  return `(쇼핑 클릭 ${clicks(calc.clicks)} ÷ 검색량 ${formatNumber(pc + mobile)}) ÷ (${calc.ref} 쇼핑 클릭 ${clicks(calc.refClicks)} ÷ 검색량 ${formatNumber(calc.refTotal)}) = ${result}`;
}
