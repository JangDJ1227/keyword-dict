import { useState } from "react";

import { toast } from "sonner";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { toTagText, toTitleText } from "@/shared/lib";

interface Props {
  keywords: string[];
  /** 주면 상품명용이 고칠 수 있는 입력칸이 된다. 값은 호출하는 쪽이 들고 있다. */
  title?: string;
  onTitleChange?: (title: string) => void;
  /** 직접 고친 상태일 때만 주면 [다시 채우기]가 보인다. */
  onTitleReset?: () => void;
}

/** 상품명용·태그용 복사. 클립보드가 막히면 글자를 선택된 상태로 보여 줘 Ctrl+C로 복사하게 한다. */
export const CopyButtons = ({ keywords, title, onTitleChange, onTitleReset }: Props) => {
  const [fallback, setFallback] = useState("");
  const titleText = title ?? toTitleText(keywords);
  const rows = [
    { label: "상품명용", text: titleText, primary: true, empty: titleText.trim() === "" },
    { label: "태그용", text: toTagText(keywords), primary: false, empty: keywords.length === 0 },
  ];

  const copy = async (label: string, text: string, edited: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
      setFallback("");
      toast.success(edited ? `${label} 복사됨` : `${label} ${keywords.length}개 복사됨`);
    } catch {
      setFallback(text);
      toast.warning("자동 복사가 막혔습니다. 선택된 글자를 Ctrl+C로 복사해 주세요.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => {
        const editable = row.label === "상품명용" && onTitleChange !== undefined;
        return (
          <div key={row.label} className="grid grid-cols-[5rem_1fr_auto] items-center gap-2">
            <span className="text-sm font-semibold">{row.label}</span>
            {editable ? (
              <Input
                aria-label="상품명 (직접 고칠 수 있어요)"
                value={row.text}
                placeholder="고른 키워드가 없습니다"
                onChange={(e) => onTitleChange(e.target.value)}
              />
            ) : (
              <span className="truncate rounded-md border bg-background px-2.5 py-1.5 text-sm text-muted-foreground">
                {row.text || "고른 키워드가 없습니다"}
              </span>
            )}
            <Button
              size="sm"
              variant={row.primary ? "default" : "outline"}
              disabled={row.empty}
              onClick={() => void copy(row.label, row.text, editable && onTitleReset !== undefined)}
            >
              복사
            </Button>
          </div>
        );
      })}
      {onTitleReset && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>상품명을 직접 고쳤어요. 키워드를 더 골라도 그대로 둬요.</span>
          <Button size="sm" variant="outline" onClick={onTitleReset}>
            다시 채우기
          </Button>
        </div>
      )}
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
