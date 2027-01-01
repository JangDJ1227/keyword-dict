import { XIcon } from "@phosphor-icons/react";

import { CopyButtons } from "@/shared/components/CopyButtons";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import type { AiKeyword } from "@/shared/types";

import type { Picked } from "./useAssistant";

interface Props {
  groups: Picked[];
  onRemove: (product: string, row: AiKeyword) => void;
}

/** 체크한 키워드를 상품마다 따로, 고른 순서대로 모아 복사한다. */
export const PickedPanel = ({ groups, onRemove }: Props) => (
  <Card className="gap-4 py-5">
    <CardHeader className="px-5">
      <CardTitle>
        고른 키워드 <span className="tabular-nums">{groups.reduce((sum, g) => sum + g.rows.length, 0)}개</span>
      </CardTitle>
    </CardHeader>
    <CardContent className="flex flex-col gap-6 px-5">
      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">
          표에서 체크한 키워드가 고른 순서대로 여기에 모여요. 상품이 여럿이면 상품마다 따로 복사할 수 있어요.
        </p>
      )}
      {groups.map(({ product, rows }) => (
        <section key={product} aria-label={`${product} 고른 키워드`.trim()} className="flex flex-col gap-3">
          {product && (
            <h3 className="text-sm font-semibold wrap-anywhere">
              {product} <span className="font-normal text-muted-foreground tabular-nums">{rows.length}개</span>
            </h3>
          )}
          <ul className="divide-y border-y">
            {rows.map((row) => (
              <li key={row.keyword} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 py-1.5 wrap-anywhere">{row.keyword}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${row.keyword} 빼기`}
                  onClick={() => onRemove(product, row)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <CopyButtons keywords={rows.map((r) => r.keyword)} />
        </section>
      ))}
    </CardContent>
  </Card>
);
