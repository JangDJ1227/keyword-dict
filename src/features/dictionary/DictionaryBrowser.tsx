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
import type { DictionaryData, DictionaryRow, MarketLink } from "@/shared/types";

import { type BrowseFilter, TOP_CATEGORIES, browseRows, childCategories } from "./browse-dictionary";
import { useDictionary } from "./useDictionary";

const TYPES = ["쇼핑형", "검색형", "미확인"];
const LEVELS = ["중분류", "소분류", "세분류"];

/** 카테고리를 고르면 분류 사전에서 그 아래 키워드를 모두 보여 준다. */
export const DictionaryBrowser = () => {
  const [top, setTop] = useState("");
  const { data, isPending, isError, error, refetch } = useDictionary(top);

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
      {top === "" ? (
        <StateBox>위에서 대분류를 고르면 그 카테고리의 키워드가 모두 나와요.</StateBox>
      ) : isPending ? (
        <StateBox>{top} 키워드를 불러오는 중이에요. 처음 한 번은 30초쯤 걸려요.</StateBox>
      ) : isError ? (
        <StateBox tone="error">
          {error instanceof ApiError ? error.message : "키워드를 불러오지 못했습니다."}{" "}
          <Button variant="link" onClick={() => void refetch()}>
            다시 시도
          </Button>
        </StateBox>
      ) : data.rows.length === 0 ? (
        <StateBox>{top}에 저장된 키워드가 없어요. 다른 대분류를 골라 주세요.</StateBox>
      ) : (
        <CategoryKeywords key={top} data={data} />
      )}
    </div>
  );
};

const CategoryKeywords = ({ data }: { data: DictionaryData }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState<BrowseFilter>({ query: "", type: "", hideBrand: false });
  const rows = useMemo(() => browseRows(data, picked, filter), [data, picked, filter]);
  const selects = useMemo(
    () => LEVELS.slice(0, picked.length + 1).map((_, i) => childCategories(data, picked.slice(0, i))),
    [data, picked],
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
                  <NativeSelectOption value="">{LEVELS[i]} 전체</NativeSelectOption>
                  {options.map((o) => (
                    <NativeSelectOption key={o.name} value={o.name}>
                      {o.name} ({formatNumber(o.count)})
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ),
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
          <Button variant="outline" size="sm" disabled={rows.length === 0} onClick={() => void copyAll()}>
            모두 복사
          </Button>
        </div>
        {rows.length === 0 ? (
          <StateBox>조건에 맞는 키워드가 없어요. 검색어·유형·카테고리를 바꿔 주세요.</StateBox>
        ) : (
          // 고른 것이 바뀌면 맨 위부터 다시 본다
          <KeywordTable key={JSON.stringify([picked, filter])} rows={rows} data={data} />
        )}
        <p className="text-xs text-muted-foreground">
          검색량이 많은 순서예요. 검색량(30일)·세부 카테고리·유형·브랜드는 불사자 자료라 틀릴 수 있어요. 쇼핑 클릭은
          대분류 안에서 최근 30일 클릭이 있었는지 네이버로 확인한 값이에요. 카테고리번호가 -이면 끝 카테고리를 정하지
          못한 키워드예요. 마켓 번호 옆의 (확인)은 이름이 비슷해서 연결한 것이라 10개 중 1개쯤 틀릴 수 있어요. 상품을
          등록하기 전에 카테고리 이름이 맞는지 확인해 주세요.
        </p>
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
        {method === "비슷함" && " (확인)"}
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
