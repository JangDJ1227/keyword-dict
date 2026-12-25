// Apps Script 서버(apps-script/Code.js)와 주고받는 모양. 서버 쪽을 바꾸면 여기도 같이 바꾼다.
export type Count = 10 | 20;

export interface Category {
  name: string;
  seeds: string[]; // 최대 5개
  count: Count;
  extraExclude: string[];
  updatedAt: string | null;
  status: string;
}

export type BrandKind = "" | "브랜드명" | "브랜드상품" | "품번" | "브랜드의심";
export type Fit = "적합" | "부적합" | "미확인";
export type Comp = "" | "낮음" | "중간" | "높음";

export interface Candidate {
  keyword: string;
  pc: number;
  mobile: number;
  total: number;
  comp: Comp;
  brand: BrandKind;
  fit: Fit; // 시작 키워드와 같은 상품 종류인지(분류 사전의 쇼핑 분류로 판별)
  path: string; // 쇼핑 분류 경로. 사전에 없으면 빈 값
  type: string; // 쇼핑형·검색형·미확인, 불사자 값이면 "(불사자)"가 붙는다. 사전에 없으면 빈 값
  selected: boolean;
}

export interface KeywordResult {
  name: string;
  title: string; // 띄어쓰기로 이음
  tags: string; // 쉼표로 이음
  count: number;
  createdAt: string;
}

export interface BrandWord {
  word: string;
  kind: "브랜드명" | "브랜드상품";
}

export interface WordLists {
  child: string[];
  brand: BrandWord[];
}

export interface FetchSummary {
  count: number;
  removedChild: number;
  unchecked: number; // 사전으로 관련 여부를 알 수 없는 키워드 수
  noBase: string[]; // 시작 키워드가 사전에 없어 자동 선택을 못 한 카테고리
  failed: { name: string; reason: string }[];
}

export interface Status {
  mock: boolean;
  hasKeys: boolean;
}
