import type { BrandKind, Candidate, Comp } from "@/shared/types";

export type VolumeBasis = "total" | "pc" | "mobile";
export const BASIS_LABEL: Record<VolumeBasis, string> = { total: "합계", pc: "PC", mobile: "모바일" };

export interface CandidateFilter {
  query: string;
  basis: VolumeBasis; // 최소·최대를 어느 검색량에 적용할지
  min: number | null;
  max: number | null;
  comp: Comp; // "" = 전체
  showMisfit: boolean; // 켜면 관련 없는 키워드(부적합)도 보인다
  include: Record<Exclude<BrandKind, "">, boolean>; // 켜면 그 브랜드 종류도 보인다
}

export const defaultFilter: CandidateFilter = {
  query: "",
  basis: "total",
  min: null,
  max: null,
  comp: "",
  showMisfit: false,
  include: { 브랜드명: false, 브랜드상품: false, 품번: false, 브랜드의심: true },
};

const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();

/** 표에 보일 줄만 고른다. 선택 상태는 건드리지 않는다. */
export function filterCandidates(rows: Candidate[], f: CandidateFilter): Candidate[] {
  const q = norm(f.query);
  return rows.filter(
    (r) =>
      (q === "" || norm(r.keyword).includes(q)) &&
      (f.min === null || r[f.basis] >= f.min) &&
      (f.max === null || r[f.basis] <= f.max) &&
      (f.showMisfit || r.fit !== "부적합") &&
      (f.comp === "" || r.comp === f.comp) &&
      (r.brand === "" || f.include[r.brand]),
  );
}

/** "5,000" 같은 입력을 숫자로. 비었거나 숫자가 아니면 null. */
export function parseNumberInput(text: string): number | null {
  const n = Number(text.replace(/[,\s]/g, ""));
  return text.trim() === "" || Number.isNaN(n) ? null : n;
}
