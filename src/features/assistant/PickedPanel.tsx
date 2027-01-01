import { XIcon } from "@phosphor-icons/react";

import { CopyButtons } from "@/shared/components/CopyButtons";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import type { AiKeyword } from "@/shared/types";

/** 여러 답에서 체크한 키워드를 고른 순서대로 모아 복사한다. */
export const PickedPanel = ({ picked, onRemove }: { picked: AiKeyword[]; onRemove: (row: AiKeyword) => void }) => (
  <Card className="gap-4 py-5">
    <CardHeader className="px-5">
      <CardTitle>
        고른 키워드 <span className="tabular-nums">{picked.length}개</span>
      </CardTitle>
    </CardHeader>
    <CardContent className="flex flex-col gap-4 px-5">
      {picked.length === 0 ? (
        <p className="text-sm text-muted-foreground">표에서 체크한 키워드가 고른 순서대로 여기에 모여요.</p>
      ) : (
        <ul className="divide-y border-y xl:max-h-[45vh] xl:overflow-y-auto">
          {picked.map((row) => (
            <li key={row.keyword} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 py-1.5 wrap-anywhere">{row.keyword}</span>
              <Button variant="ghost" size="icon-sm" aria-label={`${row.keyword} 빼기`} onClick={() => onRemove(row)}>
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <CopyButtons keywords={picked.map((p) => p.keyword)} />
    </CardContent>
  </Card>
);
