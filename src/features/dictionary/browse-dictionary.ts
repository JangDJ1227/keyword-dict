import type { DictionaryData, DictionaryRow } from "@/shared/types";

/** 네이버 쇼핑 대분류. 서버(apps-script/logic.js의 INSIGHT_CATEGORIES)와 같은 이름. */
export const TOP_CATEGORIES = [
  "식품",
  "생활/건강",
  "디지털/가전",
  "패션의류",
  "패션잡화",
  "화장품/미용",
  "가구/인테리어",
  "출산/육아",
  "스포츠/레저",
  "여가/생활편의",
];

/** picked: 대분류 아래로 고른 이름들(중 → 소 → 세). */
const isUnder = (path: string, picked: string[]) => {
  const parts = path.split(">").slice(1);
  return picked.every((name, i) => parts[i] === name);
};

/** 고른 카테고리 바로 아래 이름과 키워드 수(많은 순). 더 내려갈 곳이 없으면 빈 목록. */
export function childCategories({ paths, rows }: DictionaryData, picked: string[]) {
  const names = paths.map((p) => (isUnder(p, picked) ? p.split(">")[picked.length + 1] : undefined));
  const counts = new Map<string, number>();
  for (const [, pathIndex] of rows) {
    const name = names[pathIndex];
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

export interface BrowseFilter {
  query: string;
  type: string; // 빈 값이면 전체
  hideBrand: boolean;
}

export function browseRows({ paths, rows }: DictionaryData, picked: string[], filter: BrowseFilter): DictionaryRow[] {
  const inside = paths.map((p) => isUnder(p, picked));
  const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
  const q = norm(filter.query);
  return rows.filter(
    ([keyword, pathIndex, , type, brand]) =>
      inside[pathIndex] &&
      (!filter.type || type === filter.type) &&
      !(filter.hideBrand && brand) &&
      norm(keyword).includes(q),
  );
}
