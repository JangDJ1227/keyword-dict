import { useMemo, useState } from "react";

import { toast } from "sonner";

import { ApiError } from "@/shared/api";
import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/components/ui/native-select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatNumber } from "@/shared/lib";
import type { DictionaryData, DictionaryGroup, DictionaryRow, MarketLink } from "@/shared/types";

import { type BrowseFilter, TOP_CATEGORIES, browseRows, childCategories } from "./browse-dictionary";
import { useDictionary, useDictionaryIndex } from "./useDictionary";

const TYPES = ["쇼핑형", "검색형", "미확인"];
const LEVELS = ["중분류", "소분류", "세분류"];

/** 카테고리를 고르면 분류 사전에서 그 아래 키워드를 보여 준다. */
export const DictionaryBrowser = () => {
  const [top, setTop] = useState("");
  const { data: index, isPending, error, refetch } = useDictionaryIndex();
  const groups = useMemo(() => index?.filter((g) => g.top === top) ?? [], [index, top]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="대분류">
        {TOP_CATEGORIES.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={name === top ? "default" : "outline"}
            aria-pressed={name === top}
            onClick={() => setTop(name)}
          >
            {name}
          </Button>
        ))}
      </div>
      {error ? (
        <LoadError error={error} retry={() => void refetch()} />
      ) : top === "" ? (
        <StateBox>위에서 대분류를 골라 주세요.</StateBox>
      ) : isPending ? (
        <StateBox>카테고리 목록을 불러오는 중이에요.</StateBox>
      ) : groups.length === 0 ? (
        <StateBox>{top}에 저장된 키워드가 없어요. 다른 대분류를 골라 주세요.</StateBox>
      ) : (
        <CategoryKeywords key={top} top={top} groups={groups} />
      )}
    </div>
  );
};

const LoadError = ({ error, retry }: { error: Error | null; retry: () => void }) => (
  <StateBox tone="error">
    {error instanceof ApiError ? error.message : "키워드를 불러오지 못했습니다."}{" "}
    <Button variant="link" onClick={retry}>
      다시 시도
    </Button>
  </StateBox>
);

const CategoryKeywords = ({ top, groups }: { top: string; groups: DictionaryGroup[] }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<BrowseFilter>({ query: "", type: "", hideBrand: false });
  const mid = picked[0];
  const wanted = useMemo(() => (all ? groups : groups.filter((g) => g.name === mid)), [all, groups, mid]);
  const { data, isPartial, isError, error, retry } = useDictionary(top, wanted);
  const total = groups.reduce((sum, g) => sum + g.count, 0);
  const rows = useMemo(() => (data ? browseRows(data, picked, filter) : []), [data, picked, filter]);
  const selects = useMemo(
    () => [groups, ...picked.slice(0, 2).map((_, i) => (data ? childCategories(data, picked.slice(0, i + 1)) : []))],
    [groups, data, picked],
  );

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(rows.map((r) => r[0]).join("\n"));
      toast.success(`키워드 ${formatNumber(rows.length)}개 복사됨`);
    } catch {
      toast.error("복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.");
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {selects.map(
            (options, i) =>
              options.length > 0 && (
                <NativeSelect
                  key={LEVELS[i]}
                  aria-label={LEVELS[i]}
                  value={picked[i] ?? ""}
                  onChange={(e) => setPicked([...picked.slice(0, i), ...(e.target.value ? [e.target.value] : [])])}
                >
                  <NativeSelectOption value="">
                    {i === 0 && !all ? "중분류를 골라 주세요" : `${LEVELS[i]} 전체`}
                  </NativeSelectOption>
                  {options.map((o) => (
                    <NativeSelectOption key={o.name} value={o.name}>
                      {o.name} ({formatNumber(o.count)})
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ),
          )}
          {!all && (
            <Button variant="outline" size="sm" onClick={() => setAll(true)}>
              {top} 전체 불러오기 ({formatNumber(total)}개)
            </Button>
          )}
          <Input
            aria-label="키워드 검색"
            placeholder="이 안에서 검색"
            className="w-48"
            value={filter.query}
            onChange={(e) => setFilter({ ...filter, query: e.target.value })}
          />
          <NativeSelect
            aria-label="유형"
            value={filter.type}
            onChange={(e) => setFilter({ ...filter, type: e.target.value })}
          >
            <NativeSelectOption value="">유형 전체</NativeSelectOption>
            {TYPES.map((t) => (
              <NativeSelectOption key={t} value={t}>
                {t}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={filter.hideBrand}
              onChange={(e) => setFilter({ ...filter, hideBrand: e.target.checked })}
            />
            브랜드 빼기
          </label>
          <span className="ml-auto text-sm text-muted-foreground tabular-nums" aria-live="polite">
            {formatNumber(rows.length)}개
          </span>
          <Button variant="outline" size="sm" disabled={rows.length === 0 || isPartial} onClick={() => void copyAll()}>
            모두 복사
          </Button>
        </div>
        {isPartial && !isError && (
          <p className="text-sm text-muted-foreground" role="status">
            {formatNumber(total)}개 중 {formatNumber(data?.rows.length ?? 0)}개를 받았어요. 나머지를 차례대로 받는
            중이라 개수와 검색 결과가 늘어날 수 있어요.
          </p>
        )}
        {isError && <LoadError error={error} retry={retry} />}
        {wanted.length === 0 ? (
          <StateBox>중분류를 고르면 그 키워드만 바로 나와요. 전체가 필요하면 [전체 불러오기]를 눌러 주세요.</StateBox>
        ) : !data ? (
          !isError && <StateBox>{all ? top : mid} 키워드를 불러오는 중이에요.</StateBox>
        ) : rows.length === 0 && isPartial ? (
          <StateBox>받은 키워드 중에는 아직 없어요. 나머지를 받는 중이에요.</StateBox>
        ) : rows.length === 0 ? (
          <StateBox>조건에 맞는 키워드가 없어요. 검색어·유형·카테고리를 바꿔 주세요.</StateBox>
        ) : (
          // 고른 것이 바뀌면 맨 위부터 다시 본다
          <KeywordTable key={JSON.stringify([picked, filter])} rows={rows} data={data} />
        )}
        <details className="text-sm text-muted-foreground" open>
          <summary className="cursor-pointer font-medium text-foreground">표 읽는 법</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              유형: 찾는 사람의 목적이에요. 쇼핑형은 물건을 사려는 검색, 검색형은 정보를 찾는 검색, 미확인은 아직
              판단하지 못한 키워드예요.
            </li>
            <li>
              쇼핑 클릭: 최근 30일 동안 이 대분류의 네이버 쇼핑 상품이 클릭된 적이 있는지 네이버로 확인한 값이에요.
            </li>
            <li>
              카테고리: 스마트스토어 카테고리가 기준이고, 마켓 6곳은 그 카테고리에서 연결했어요. 키워드 100개 중 3~4개는
              정확한 끝 카테고리를 몰라 가장 가까운 곳으로 추정했어요.
            </li>
            <li>
              마켓 번호 옆 표시: 표시가 없으면 이름이 같거나 직접 연결한 것, (비슷함)은 이름이 비슷해 연결한 것,
              (추정)은 꼭 맞는 곳이 없어 가장 가까운 곳으로 채운 것이에요. (비슷함)과 (추정)은 상품을 등록하기 전에
              확인해 주세요.
            </li>
            <li>검색량이 많은 순서예요. 검색량(30일)·유형·브랜드는 불사자 자료라 틀릴 수 있어요.</li>
          </ul>
        </details>
      </CardContent>
    </Card>
  );
};

/** 번호 아래에 끝 두 단계 이름. 전체 경로는 마우스를 올리면 나온다. 줄 높이(ROW_PX)를 넘지 않게 두 줄만 쓴다. */
const MarketCell = ({ link }: { link: MarketLink }) => {
  if (!link) return <TableCell className="py-0">-</TableCell>;
  const [code, path, method] = link;
  return (
    <TableCell className="py-0 text-xs leading-4 whitespace-nowrap" title={path.split(">").join(" > ")}>
      <div className="tabular-nums">
        {code}
        {(method === "비슷함" || method === "추정") && ` (${method})`}
      </div>
      <div className="text-muted-foreground">{path.split(">").slice(-2).join(" > ")}</div>
    </TableCell>
  );
};

const ROW_PX = 36;
const WINDOW = 80; // 한 번에 그리는 줄 수(표 높이보다 넉넉하게)

/** 4만 줄도 멈추지 않게 보이는 부분만 그린다. 스크롤로 끝까지 볼 수 있다. */
const KeywordTable = ({ rows, data }: { rows: DictionaryRow[]; data: DictionaryData }) => {
  const { paths, codes, markets } = data;
  const [first, setFirst] = useState(0);
  const start = Math.max(0, Math.min(first - 20, rows.length - WINDOW));
  const shown = rows.slice(start, start + WINDOW);
  const after = rows.length - start - shown.length;

  return (
    <div
      role="region"
      aria-label="키워드 목록"
      tabIndex={0}
      className="max-h-[70vh] overflow-auto rounded-md border"
      onScroll={(e) => setFirst(Math.floor(e.currentTarget.scrollTop / ROW_PX / 10) * 10)}
    >
      <table className="w-full text-sm" aria-rowcount={rows.length + 1}>
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            <TableHead className="sticky left-0 bg-card">키워드</TableHead>
            <TableHead className="text-right">검색량</TableHead>
            <TableHead>유형</TableHead>
            <TableHead>브랜드</TableHead>
            <TableHead>쇼핑 클릭</TableHead>
            <TableHead>카테고리번호</TableHead>
            <TableHead>스마트스토어 카테고리</TableHead>
            {markets.map((m) => (
              <TableHead key={m.name}>{m.name}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {start > 0 && <tr aria-hidden="true" style={{ height: start * ROW_PX }} />}
          {shown.map(([keyword, pathIndex, volume, type, brand, clicked], i) => (
            <TableRow key={start + i} aria-rowindex={start + i + 2} style={{ height: ROW_PX }}>
              <TableCell className="sticky left-0 bg-card py-0 whitespace-nowrap">{keyword}</TableCell>
              <TableCell className="py-0 text-right tabular-nums">{formatNumber(volume)}</TableCell>
              <TableCell className="py-0 whitespace-nowrap">{type}</TableCell>
              <TableCell className="py-0 whitespace-nowrap">{brand ? "브랜드" : "-"}</TableCell>
              <TableCell className="py-0 whitespace-nowrap">{clicked ? "있음" : "없음"}</TableCell>
              <TableCell className="py-0 whitespace-nowrap tabular-nums">{codes[pathIndex] || "-"}</TableCell>
              <TableCell className="py-0 whitespace-nowrap">
                {paths[pathIndex].split(">").slice(1).join(" > ")}
              </TableCell>
              {markets.map((m) => (
                <MarketCell key={m.name} link={m.links[pathIndex]} />
              ))}
            </TableRow>
          ))}
          {after > 0 && <tr aria-hidden="true" style={{ height: after * ROW_PX }} />}
        </TableBody>
      </table>
    </div>
  );
};
