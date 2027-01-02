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

/** [키워드, paths 번호, 검색량(30일), 유형, 브랜드 1/0, 쇼핑 클릭 있음 1/0]. 수만 줄이라 이름 없이 주고받는다. */
export type DictionaryRow = [string, number, number, string, 0 | 1, 0 | 1];

/** [번호, 카테고리 경로, 연결 방법]. 맞는 카테고리를 못 정했으면 null. */
export type MarketLink = [string, string, string] | null;

/** 중분류 하나와 그 키워드 수. */
export interface DictionaryGroup {
  top: string;
  name: string;
  count: number;
}

export interface DictionaryData {
  paths: string[]; // 스마트스토어 카테고리 경로(예: 식품>농산물>과일>감귤)
  codes: string[]; // paths와 같은 순서의 카테고리번호. 끝 카테고리를 못 정했으면 빈 값
  markets: { name: string; links: MarketLink[] }[]; // links는 paths와 같은 순서
  rows: DictionaryRow[]; // 검색량 많은 순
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

/** 이번 달 상담 몫의 네이버 조회 수와 한도. */
export interface HubUsage {
  used: number;
  limit: number;
}

export interface VolumeRow {
  keyword: string;
  pc: number;
  mobile: number;
  competition: string;
}

/** 유형과 그 근거. 쇼핑인사이트(API HUB)로 확인한 것만 쇼핑형·검색형이 된다. */
export interface KeywordVerdict {
  keyword: string;
  type: string; // 쇼핑형·검색형·미확인
  category: string; // 사전에 없으면 빈 값
  source: "now" | "saved" | ""; // 방금 확인, 전에 확인해 둠, 확인 못 함
  score: number | null; // 검색당 쇼핑 클릭. 그 분야의 기준 키워드가 1
  min: number; // 이 점수부터 쇼핑형
  reason: string; // 쇼핑형이 아닌 까닭
  checkedAt: string; // source가 saved일 때 확인한 날(ISO)
  calc?: ScoreCalc | null; // 점수를 낸 값
}

/** 점수 = (clicks ÷ 검색량) ÷ (refClicks ÷ refTotal). 전에 확인한 키워드는 기준 키워드(ref)만 안다. */
export type ScoreCalc =
  { ref: string; clicks: number; refClicks: number; refTotal: number } | { ref: string; clicks?: undefined };

export interface KeywordDetails {
  groups: KeywordVerdict[][]; // 보낸 상품 순서 그대로
  hub: HubUsage;
  notice: string; // 일부를 확인하지 못했을 때의 까닭
}

/** 상담 표 한 줄. */
export type AiKeyword = VolumeRow & KeywordVerdict;

/** 도우미가 상세페이지에서 읽은 상품 내용. */
export interface ProductInfo {
  name: string;
  kind: string;
  summary: string;
  materials: string[];
  sizes: string[];
  features: string[];
  uses: string[];
  audience: string[];
  sections: string[]; // 상세페이지에 나온 순서
  unclear: string[]; // 적혀 있지 않거나 서로 어긋나는 것
  image_count: number;
}

export interface AiModel {
  id: string;
  label: string;
}

/** 이 PC 도우미(tools/ai-helper.py)의 상태. */
export interface HelperStatus {
  installed: boolean;
  connected: boolean;
  models: AiModel[];
}
