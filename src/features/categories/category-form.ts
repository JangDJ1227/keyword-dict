import type { Category, Count } from "@/shared/types";

export interface CategoryDraft {
  name: string;
  seeds: string;
  count: Count;
  extraExclude: string;
}

const splitWords = (text: string) =>
  text
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);

/** 입력값을 검사해 Category로 바꾼다. 문제가 있으면 오류 문장을 돌려준다. */
export function toCategory(draft: CategoryDraft, existingNames: string[]): Category | string {
  const seeds = splitWords(draft.seeds);
  const name = draft.name.trim() || seeds[0];
  if (seeds.length === 0) return "시작 키워드를 1개 이상 넣어 주세요.";
  if (seeds.length > 5) return "시작 키워드는 5개까지예요(네이버 제한).";
  if (existingNames.includes(name))
    return `${name} 카테고리가 이미 있어요. 아래에서 골라 쓰거나 [이름·추가 제외어]에서 다른 이름을 넣어 주세요.`;
  return { name, seeds, count: draft.count, extraExclude: splitWords(draft.extraExclude), updatedAt: null, status: "" };
}

export const toDraft = (c?: Category): CategoryDraft => ({
  name: c?.name ?? "",
  seeds: c?.seeds.join(", ") ?? "",
  count: c?.count ?? 10,
  extraExclude: c?.extraExclude.join(", ") ?? "",
});
