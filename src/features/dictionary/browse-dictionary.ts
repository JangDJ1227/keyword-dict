import type { DictionaryData, DictionaryGroup, DictionaryRow } from "@/shared/types";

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

const BATCH_ROWS = 20_000; // 한 번에 받는 키워드 수. 작으면 요청이 늘어 전체가 늦어지고, 크면 첫 화면이 늦다
const NO_MID = "(중분류 없음)"; // apps-script/logic.js와 같은 이름

/** 중분류들을 한 번에 받을 묶음으로 나눈다. */
export function toBatches(groups: DictionaryGroup[]): string[][] {
  const batches: string[][] = [];
  let size = Infinity;
  for (const { name, count } of groups) {
    if (size + count > BATCH_ROWS) {
      batches.push([]);
      size = 0;
    }
    batches[batches.length - 1].push(name);
    size += count;
  }
  return batches;
}

/** 차례대로 받은 묶음을 하나로 합친다. 검색량 많은 순은 그대로 지킨다. */
export function mergeData(pages: DictionaryData[]): DictionaryData {
  if (pages.length === 1) return pages[0];
  let offset = 0;
  const rows = pages.flatMap((page) => {
    const from = offset;
    offset += page.paths.length;
    return page.rows.map((r): DictionaryRow => [r[0], r[1] + from, r[2], r[3], r[4], r[5]]);
  });
  return {
    paths: pages.flatMap((p) => p.paths),
    codes: pages.flatMap((p) => p.codes),
    markets: pages[0].markets.map(({ name }, i) => ({ name, links: pages.flatMap((p) => p.markets[i].links) })),
    rows: rows.sort((a, b) => b[2] - a[2]),
  };
}

/** picked: 대분류 아래로 고른 이름들(중 → 소 → 세). */
const isUnder = (path: string, picked: string[]) => {
  const parts = path.split(">").slice(1);
  return picked.every((name, i) => (parts[i] || NO_MID) === name);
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
