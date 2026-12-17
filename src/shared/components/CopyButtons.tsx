import { useState } from "react";

import { toast } from "sonner";

import { Button } from "@/shared/components/ui/button";
import { toTagText, toTitleText } from "@/shared/lib";

interface Props {
  keywords: string[];
}

/** 상품명용·태그용 복사. 클립보드가 막히면 글자를 선택된 상태로 보여 줘 Ctrl+C로 복사하게 한다. */
export const CopyButtons = ({ keywords }: Props) => {
  const [fallback, setFallback] = useState("");
  const rows = [
    { label: "상품명용", text: toTitleText(keywords), primary: true },
    { label: "태그용", text: toTagText(keywords), primary: false },
  ];

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFallback("");
      toast.success(`${label} ${keywords.length}개 복사됨`);
    } catch {
      setFallback(text);
      toast.warning("자동 복사가 막혔습니다. 선택된 글자를 Ctrl+C로 복사해 주세요.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[5rem_1fr_auto] items-center gap-2">
          <span className="text-sm font-semibold">{row.label}</span>
          <span className="truncate rounded-md border bg-background px-2.5 py-1.5 text-sm text-muted-foreground">
            {row.text || "고른 키워드가 없습니다"}
          </span>
          <Button
            size="sm"
            variant={row.primary ? "default" : "outline"}
            disabled={keywords.length === 0}
            onClick={() => void copy(row.label, row.text)}
          >
            복사
          </Button>
        </div>
      ))}
      {fallback && (
        <textarea
          aria-label="복사할 글자"
          readOnly
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-16 rounded-md border bg-card p-2 text-sm"
          value={fallback}
        />
      )}
    </div>
  );
};
