import { useEffect, useState } from "react";

import { toast } from "sonner";

import { ApiError } from "@/shared/api";
import { CopyButtons } from "@/shared/components/CopyButtons";
import { StateBox } from "@/shared/components/StateBox";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatNumber, toTitleText } from "@/shared/lib";
import type { Candidate, Comp } from "@/shared/types";

import {
  BASIS_LABEL,
  type CandidateFilter,
  type VolumeBasis,
  defaultFilter,
  filterCandidates,
  isShopping,
  isUnlisted,
  parseNumberInput,
} from "./filter-candidates";
import { useCandidates, useSaveSelection } from "./useCandidates";

const BRAND_KINDS = ["브랜드명", "브랜드상품", "품번", "브랜드의심"] as const;
const BRAND_LABEL = { 브랜드명: "브랜드명", 브랜드상품: "브랜드 상품", 품번: "품번", 브랜드의심: "브랜드 의심" };

interface Props {
  name: string;
  target: number;
  onDirtyChange: (dirty: boolean) => void; // 저장 안 한 체크가 생기거나 없어질 때
}

/** 한 카테고리의 후보를 거르고 체크한다. */
export const CandidatePicker = ({ name, target, onDirtyChange }: Props) => {
  const { data, isPending, isError, error, refetch, dataUpdatedAt } = useCandidates(name);

  if (isPending) return <StateBox>{name} 후보를 불러오는 중이에요.</StateBox>;
  if (isError)
    return (
      <StateBox tone="error">
        {error instanceof ApiError ? error.message : "후보를 불러오지 못했습니다."}{" "}
        <Button variant="link" onClick={() => void refetch()}>
          다시 시도
        </Button>
      </StateBox>
    );
  if (data.length === 0) return <StateBox>아직 후보가 없어요. 위에서 {name}의 [다시 가져오기]를 눌러 주세요.</StateBox>;
  // 새로 가져오면 체크 상태를 서버 값으로 다시 시작한다
  return <CandidateBoard key={dataUpdatedAt} name={name} rows={data} target={target} onDirtyChange={onDirtyChange} />;
};

const CandidateBoard = ({ name, rows, target, onDirtyChange }: Props & { rows: Candidate[] }) => {
  const [picked, setPicked] = useState(() => new Set(rows.filter((r) => r.selected).map((r) => r.keyword)));
  const [filter, setFilter] = useState<CandidateFilter>(defaultFilter);
  const [minText, setMinText] = useState("");
  const [maxText, setMaxText] = useState("");
  const [titleEdit, setTitleEdit] = useState<string | null>(null); // null이면 고른 키워드로 자동 채움
  const save = useSaveSelection();

  const visible = filterCandidates(rows, filter);
  const pickedKeywords = rows.filter((r) => picked.has(r.keyword)).map((r) => r.keyword); // 합계 순
  const over = picked.size > target;
  const title = titleEdit ?? toTitleText(pickedKeywords);
  const basisLabel = BASIS_LABEL[filter.basis];
  const dirty = titleEdit !== null || rows.some((r) => r.selected !== picked.has(r.keyword));

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const toggle = (keyword: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(keyword)) next.delete(keyword);
      else next.add(keyword);
      return next;
    });

  const reset = () => {
    setFilter(defaultFilter);
    setMinText("");
    setMaxText("");
  };

  const submit = () =>
    save.mutate(
      { name, keywords: pickedKeywords, title: titleEdit ?? undefined },
      {
        onSuccess: () => toast.success(`${name} ${pickedKeywords.length}개 저장됨`),
        onError: (err) => toast.error(err instanceof ApiError ? err.message : "저장하지 못했습니다."),
      },
    );

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_24rem]">
      <Card className="min-w-0">
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {BRAND_KINDS.map((kind) => (
              <label key={kind} className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={filter.include[kind]}
                  onChange={(e) => setFilter({ ...filter, include: { ...filter.include, [kind]: e.target.checked } })}
                />
                {BRAND_LABEL[kind]} 포함
              </label>
            ))}
            <label className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={filter.showMisfit}
                onChange={(e) => setFilter({ ...filter, showMisfit: e.target.checked })}
              />
              관련 없는 키워드 포함
            </label>
            <label className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={filter.showUnlisted}
                onChange={(e) => setFilter({ ...filter, showUnlisted: e.target.checked })}
              />
              사전에 없는 키워드 포함
            </label>
            <label className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={filter.shoppingFirst}
                onChange={(e) => setFilter({ ...filter, shoppingFirst: e.target.checked })}
              />
              쇼핑형 먼저
            </label>
            <span className="ml-auto text-sm text-muted-foreground tabular-nums" aria-live="polite">
              표시 {formatNumber(visible.length)}개 · 고른 개수{" "}
              <b className={over ? "text-warning" : "text-foreground"}>{picked.size}</b> / {target}
            </span>
          </div>
          <div className="flex flex-col gap-2 border-t pt-3">
            <Input
              aria-label="키워드 검색"
              placeholder="키워드 검색 (예: 의자)"
              value={filter.query}
              onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <NativeSelect
                aria-label="검색량 기준"
                value={filter.basis}
                onChange={(e) => setFilter({ ...filter, basis: e.target.value as VolumeBasis })}
              >
                {(Object.keys(BASIS_LABEL) as VolumeBasis[]).map((b) => (
                  <NativeSelectOption key={b} value={b}>
                    {BASIS_LABEL[b]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <span className="text-muted-foreground">검색량</span>
              <Input
                aria-label={`${basisLabel} 검색량 최소`}
                inputMode="numeric"
                placeholder="최소"
                className="w-28 text-right tabular-nums"
                value={minText}
                onChange={(e) => {
                  setMinText(e.target.value);
                  setFilter({ ...filter, min: parseNumberInput(e.target.value) });
                }}
              />
              <span className="text-muted-foreground">~</span>
              <Input
                aria-label={`${basisLabel} 검색량 최대`}
                inputMode="numeric"
                placeholder="최대"
                className="w-28 text-right tabular-nums"
                value={maxText}
                onChange={(e) => {
                  setMaxText(e.target.value);
                  setFilter({ ...filter, max: parseNumberInput(e.target.value) });
                }}
              />
              <span className="text-muted-foreground">경쟁</span>
              <NativeSelect
                aria-label="경쟁"
                value={filter.comp}
                onChange={(e) => setFilter({ ...filter, comp: e.target.value as Comp })}
              >
                <NativeSelectOption value="">전체</NativeSelectOption>
                <NativeSelectOption value="낮음">낮음</NativeSelectOption>
                <NativeSelectOption value="중간">중간</NativeSelectOption>
                <NativeSelectOption value="높음">높음</NativeSelectOption>
              </NativeSelect>
              <Button variant="outline" size="sm" onClick={reset}>
                초기화
              </Button>
            </div>
          </div>
          {visible.length === 0 ? (
            <StateBox>조건에 맞는 키워드가 없어요. 검색어나 숫자 필터를 바꾸거나 [초기화]를 눌러 주세요.</StateBox>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <span className="sr-only">선택</span>
                  </TableHead>
                  <TableHead>키워드</TableHead>
                  <TableHead className="text-right">PC</TableHead>
                  <TableHead className="text-right">모바일</TableHead>
                  <TableHead className="text-right">합계</TableHead>
                  <TableHead>경쟁</TableHead>
                  <TableHead>브랜드</TableHead>
                  <TableHead>관련</TableHead>
                  <TableHead>쇼핑 분류</TableHead>
                  <TableHead>유형</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((r) => (
                  <TableRow key={r.keyword} data-state={picked.has(r.keyword) ? "selected" : undefined}>
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`${r.keyword} 선택`}
                        checked={picked.has(r.keyword)}
                        onChange={() => toggle(r.keyword)}
                      />
                    </TableCell>
                    <TableCell>
                      <Highlight text={r.keyword} query={filter.query} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(r.pc)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(r.mobile)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatNumber(r.total)}</TableCell>
                    <TableCell>{r.comp || "-"}</TableCell>
                    <TableCell>
                      {r.brand && (
                        <Badge variant="outline" className="border-warning-border bg-warning-bg text-warning">
                          {BRAND_LABEL[r.brand]}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {r.fit !== "적합" && (
                        <Badge variant="outline" className="text-muted-foreground">
                          {r.fit === "부적합" ? "관련 없음" : "미확인"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell title={r.path}>{r.path.split(">").pop() || "-"}</TableCell>
                    <TableCell>
                      {isShopping(r) ? (
                        <Badge variant="outline" className="border-primary bg-accent text-accent-foreground">
                          {r.type}
                        </Badge>
                      ) : (
                        r.type || (isUnlisted(r) ? "사전에 없음" : "-")
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="text-xs text-muted-foreground">
            검색·숫자 필터는 보기만 줄여요. 검색량 필터는 위에서 고른 기준(합계·PC·모바일)에 적용돼요. 숨겨진 키워드도
            고른 상태는 그대로예요. 검색량 10 미만은 5로 계산해요. 쇼핑 분류와 브랜드 의심은 불사자 자료라 틀릴 수
            있어요. 사전에 없음은 분류 사전에 아직 없는 키워드, 유형의 미확인은 사전에는 있지만 쇼핑형인지 모르는
            키워드예요. 가져올 때 쇼핑형만 자동으로 골라요. 정한 개수보다 적으면 나머지는 직접 골라 주세요.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>바로 복사</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <CopyButtons
            keywords={pickedKeywords}
            title={title}
            onTitleChange={setTitleEdit}
            onTitleReset={titleEdit === null ? undefined : () => setTitleEdit(null)}
          />
          {over && (
            <p className="text-sm text-warning">
              정한 개수({target}개)보다 {picked.size - target}개 더 골랐어요.
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button variant="outline" disabled={save.isPending} onClick={submit}>
              {save.isPending ? "저장 중" : "저장"}
            </Button>
            <span className="text-xs text-muted-foreground">저장하면 결과·복사 화면에 남아요.</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

/** 검색어와 같은 부분을 강조한다(공백 무시는 표시에선 생략: 연속 일치만 강조). */
const Highlight = ({ text, query }: { text: string; query: string }) => {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-accent text-accent-foreground">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
};
