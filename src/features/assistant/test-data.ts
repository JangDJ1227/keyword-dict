import type { KeywordVerdict, ProductInfo, VolumeRow } from "@/shared/types";

export const row = (keyword: string, mobile: number): VolumeRow => ({ keyword, pc: 0, mobile, competition: "낮음" });

export const verdict = (keyword: string, extra: Partial<KeywordVerdict> = {}): KeywordVerdict => ({
  keyword,
  type: "쇼핑형",
  category: "가>나",
  source: "now",
  score: 1.62,
  min: 0.27,
  reason: "",
  checkedAt: "",
  ...extra,
});

export const unverified = { type: "미확인", source: "", score: null, reason: "API HUB로 확인하지 못함" } as const;

export const product: ProductInfo = {
  name: "읽은 텀블러",
  kind: "텀블러",
  summary: "손잡이가 달렸다",
  materials: ["스테인리스"],
  sizes: [],
  features: [],
  uses: [],
  audience: [],
  sections: [],
  unclear: ["용량"],
  image_count: 3,
};
