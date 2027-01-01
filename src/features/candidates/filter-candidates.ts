import type { BrandKind, Candidate, Comp } from "@/shared/types";

export type VolumeBasis = "total" | "pc" | "mobile";
export const BASIS_LABEL: Record<VolumeBasis, string> = { total: "합계", pc: "PC", mobile: "모바일" };

export interface CandidateFilter {
  query: string;
  basis: VolumeBasis; // 최소·최대를 어느 검색량에 적용할지
  min: number | null;
  max: number | null;
  comp: Comp; // "" = 전체
  shoppingFirst: boolean; // 켜면 쇼핑형을 위로 모은다
  showMisfit: boolean; // 켜면 관련 없는 키워드(부적합)도 보인다
  showUnlisted: boolean; // 끄면 분류 사전에 없는 키워드를 숨긴다
  include: Record<Exclude<BrandKind, "">, boolean>; // 켜면 그 브랜드 종류도 보인다
}

export const defaultFilter: CandidateFilter = {
  query: "",
  basis: "total",
  min: null,
  max: null,
  comp: "",
  shoppingFirst: true,
  showMisfit: false,
  showUnlisted: true,
  include: { 브랜드명: false, 브랜드상품: false, 품번: false, 브랜드의심: true },
};

const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();

/** "쇼핑형"과 "쇼핑형(불사자)". apps-script/logic.js의 isShoppingType과 같은 기준. */
export const isShopping = (r: Candidate) => r.type.startsWith("쇼핑형");

/** 분류 사전에 없어 분류도 유형도 못 붙인 키워드. */
export const isUnlisted = (r: Candidate) => r.type === "" && r.path === "";

/** 표에 보일 줄만 고른다. 선택 상태는 건드리지 않는다. */
export function filterCandidates(rows: Candidate[], f: CandidateFilter): Candidate[] {
  const q = norm(f.query);
  const visible = rows.filter(
    (r) =>
      (q === "" || norm(r.keyword).includes(q)) &&
      (f.min === null || r[f.basis] >= f.min) &&
      (f.max === null || r[f.basis] <= f.max) &&
      (f.showMisfit || r.fit !== "부적합") &&
      (f.showUnlisted || !isUnlisted(r)) &&
      (f.comp === "" || r.comp === f.comp) &&
      (r.brand === "" || f.include[r.brand]),
  );
  return f.shoppingFirst ? visible.sort((a, b) => Number(isShopping(b)) - Number(isShopping(a))) : visible;
}

/** "5,000" 같은 입력을 숫자로. 비었거나 숫자가 아니면 null. */
export function parseNumberInput(text: string): number | null {
  const n = Number(text.replace(/[,\s]/g, ""));
  return text.trim() === "" || Number.isNaN(n) ? null : n;
}
