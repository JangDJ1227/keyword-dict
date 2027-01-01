import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { cn, formatNumber } from "@/shared/lib";
import type { AiKeyword } from "@/shared/types";

import { evidenceLines } from "./evidence";

const TYPE_STYLE: Record<string, string> = {
  쇼핑형: "border-primary bg-accent text-accent-foreground",
  미확인: "border-dashed border-muted-foreground/50 text-muted-foreground",
};

interface Props {
  name: string; // 상품 이름. 상품 1개 상담이면 빈 값
  rows: AiKeyword[];
  picked: AiKeyword[];
  onPick: (rows: AiKeyword[], on: boolean) => void;
}

/** 답에 딸린 키워드 표. 체크한 줄은 그 상품의 고른 키워드로 모인다. */
export const KeywordTable = ({ name, rows, picked, onPick }: Props) => {
  const names = new Set(picked.map((p) => p.keyword));
  const shopping = rows.filter((r) => r.type === "쇼핑형");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
        <span>
          키워드 {rows.length}개, 쇼핑형 {shopping.length}개
        </span>
        <Button
          size="sm"
          variant="outline"
          aria-label={`${name} 쇼핑형 모두 선택`.trim()}
          disabled={shopping.every((r) => names.has(r.keyword))}
          onClick={() => onPick(shopping, true)}
        >
          쇼핑형 모두 선택
        </Button>
      </div>
      <div
        role="region"
        aria-label={`${name} 키워드 표`.trim()}
        tabIndex={0}
        className="overflow-x-auto rounded-md border"
      >
        <table className="w-full text-sm">
          <TableHeader>
            <TableRow className="bg-card">
              <TableHead className="sticky left-0 z-10 bg-inherit pl-3">키워드와 카테고리</TableHead>
              <TableHead>유형과 근거</TableHead>
              <TableHead className="text-right">PC</TableHead>
              <TableHead className="text-right">모바일</TableHead>
              <TableHead className="text-right">월 합계</TableHead>
              <TableHead className="pr-3">경쟁</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow
                key={r.keyword}
                data-state={names.has(r.keyword) ? "selected" : undefined}
                className="bg-card align-top hover:bg-muted"
              >
                <TableCell className="sticky left-0 z-10 bg-inherit p-0 align-top">
                  <label className="flex w-max max-w-40 min-w-full items-start gap-2 py-2 pr-2 pl-3 wrap-anywhere whitespace-normal sm:max-w-64">
                    <input
                      type="checkbox"
                      className="mt-1 shrink-0 accent-primary"
                      aria-label={`${r.keyword} 선택`}
                      checked={names.has(r.keyword)}
                      onChange={(e) => onPick([r], e.target.checked)}
                    />
                    <span>
                      <span className={cn(!r.source && "text-muted-foreground")}>{r.keyword}</span>
                      <span className="block text-xs text-muted-foreground" title={r.category.split(">").join(" > ")}>
                        {r.category.split(">").slice(-2).join(" > ") || "사전에 카테고리 없음"}
                      </span>
                    </span>
                  </label>
                </TableCell>
                <TableCell className="min-w-32 align-top whitespace-normal sm:whitespace-nowrap">
                  <Badge variant="outline" className={TYPE_STYLE[r.type]}>
                    {r.type}
                  </Badge>
                  {evidenceLines(r).map((line) => (
                    <div key={line} className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {line}
                    </div>
                  ))}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">{formatNumber(r.pc)}</TableCell>
                <TableCell className="text-right align-top tabular-nums">{formatNumber(r.mobile)}</TableCell>
                <TableCell className="text-right align-top font-semibold tabular-nums">
                  {formatNumber(r.pc + r.mobile)}
                </TableCell>
                <TableCell className="pr-3 align-top">{r.competition || "-"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </table>
      </div>
    </div>
  );
};

/** 표의 숫자 읽는 법. 답 하나에 한 번만 나온다. */
export const TableGuide = () => (
  <p className="max-w-[80ch] text-xs text-muted-foreground">
    쇼핑 클릭은 네이버 API HUB에서 확인한 숫자예요. 한 번 검색할 때 쇼핑 상품을 얼마나 누르는지를 그 분야의 기준
    키워드(1)와 견줬고, 기준 점수 이상이면 쇼핑형이에요. 미확인은 쇼핑형이라는 근거가 없는 키워드예요. 검색량은 한 달
    기준이고 10보다 적으면 5로 적어요.
  </p>
);
