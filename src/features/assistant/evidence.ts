import type { KeywordVerdict } from "@/shared/types";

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
