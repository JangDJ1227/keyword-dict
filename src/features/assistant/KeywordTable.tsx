import { Badge } from "@/shared/components/ui/badge";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatNumber } from "@/shared/lib";
import type { AiKeyword } from "@/shared/types";

const KeywordType = ({ type }: { type: string }) => {
  if (type.startsWith("쇼핑형"))
    return (
      <Badge variant="outline" className="border-primary bg-accent text-accent-foreground">
        {type}
      </Badge>
    );
  if (type.startsWith("미확인"))
    return (
      <Badge variant="outline" className="border-dashed border-muted-foreground/50 text-muted-foreground">
        {type}
      </Badge>
    );
  if (type.startsWith("검색형")) return type;
  return <span className="text-muted-foreground">{type}</span>;
};

interface Props {
  rows: AiKeyword[];
  notice: string;
  picked: AiKeyword[];
  onToggle: (row: AiKeyword) => void;
}

/** 답에 딸린 키워드 표. 체크한 줄은 고른 키워드로 모인다. */
export const KeywordTable = ({ rows, notice, picked, onToggle }: Props) => {
  const names = new Set(picked.map((p) => p.keyword));
  return (
    <div className="flex flex-col gap-2">
      <div role="region" aria-label="키워드 표" tabIndex={0} className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <TableHeader>
            <TableRow className="bg-card">
              <TableHead className="sticky left-0 z-10 bg-inherit pl-3">키워드</TableHead>
              <TableHead>유형</TableHead>
              <TableHead className="text-right">PC</TableHead>
              <TableHead className="text-right">모바일</TableHead>
              <TableHead className="text-right">월 합계</TableHead>
              <TableHead>경쟁</TableHead>
              <TableHead className="pr-3">카테고리</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow
                key={`${i}-${r.keyword}`}
                data-state={names.has(r.keyword) ? "selected" : undefined}
                className="bg-card hover:bg-muted"
              >
                <TableCell className="sticky left-0 z-10 bg-inherit p-0">
                  <label className="flex w-max max-w-44 min-w-full items-start gap-2 py-2 pr-2 pl-3 wrap-anywhere whitespace-normal lg:max-w-56">
                    <input
                      type="checkbox"
                      className="mt-1 shrink-0 accent-primary"
                      aria-label={`${r.keyword} 선택`}
                      checked={names.has(r.keyword)}
                      onChange={() => onToggle(r)}
                    />
                    {r.keyword}
                  </label>
                </TableCell>
                <TableCell>
                  <KeywordType type={r.type} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.pc)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.mobile)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatNumber(r.pc + r.mobile)}</TableCell>
                <TableCell>{r.competition || "-"}</TableCell>
                <TableCell className="pr-3" title={r.category.split(">").join(" > ")}>
                  {r.category.split(">").slice(-2).join(" > ") || "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </table>
      </div>
      {notice && <p className="text-sm text-warning">{notice}</p>}
      <p className="text-xs text-muted-foreground">
        숫자는 한 달 검색량이에요. 10보다 적으면 5로 적어요.
        {rows.some((r) => r.type.includes("불사자")) && " (불사자)는 네이버로 확인하지 않은 불사자 자료예요."}
        {rows.some((r) => r.type.startsWith("미확인")) &&
          " 미확인은 쇼핑형인지 검색형인지 아직 판단하지 못한 키워드예요. 써도 되지만 직접 한 번 검색해 보세요."}
      </p>
    </div>
  );
};
