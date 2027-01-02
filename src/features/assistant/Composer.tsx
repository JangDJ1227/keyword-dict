import { type KeyboardEvent, useState } from "react";

import { Button } from "@/shared/components/ui/button";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/shared/components/ui/native-select";
import type { AiModel } from "@/shared/types";

import { MAX_PRODUCTS, findLink, parseProducts } from "./parse-input";
import type { Mode } from "./useAssistant";

const COPY: Record<Mode, { label: string; placeholder: string }> = {
  single: { label: "상담할 내용", placeholder: "예: 상품 링크, 또는 손잡이 달린 1리터 텀블러. 사무실에서 써요." },
  multi: { label: "찾을 상품 이름", placeholder: "예: 캠핑가방, 빨래건조대" },
};

/** 보낼 수 없는 까닭. 보낼 수 있으면 빈 글. */
function inputProblem(mode: Mode, text: string) {
  if (mode === "single") return "";
  if (findLink(text).link) return "링크는 위에서 [상품 1개]를 고르면 읽을 수 있어요.";
  const count = parseProducts(text).length;
  return count > MAX_PRODUCTS ? `상품은 한 번에 ${MAX_PRODUCTS}개까지예요. 지금 ${count}개를 적었어요.` : "";
}

interface Props {
  mode: Mode;
  models: AiModel[];
  model: AiModel;
  onModelChange: (id: string) => void;
  waiting: boolean;
  onSend: (text: string) => void;
}

export const Composer = ({ mode, models, model, onModelChange, waiting, onSend }: Props) => {
  const [drafts, setDrafts] = useState<Record<Mode, string>>({ single: "", multi: "" });
  const text = drafts[mode];
  const setText = (value: string) => setDrafts({ ...drafts, [mode]: value });
  const problem = inputProblem(mode, text);
  const isEmpty = mode === "single" ? text.trim() === "" : parseProducts(text).length === 0;
  const canSend = !waiting && !isEmpty && !problem;

  const submit = () => {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // 한글 조합을 끝내는 Enter는 보내지 않는다(Safari는 isComposing 대신 keyCode 229로 온다)
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    submit();
  };

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        aria-label={COPY[mode].label}
        aria-describedby="composer-hint composer-problem"
        aria-invalid={problem !== ""}
        placeholder={COPY[mode].placeholder}
        rows={2}
        maxLength={10_000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-48 min-h-16 w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
      />
      {problem && (
        <p id="composer-problem" role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className="flex items-center gap-3">
        <NativeSelect
          aria-label="AI 모델"
          className="h-11 lg:h-9"
          value={model.id}
          onChange={(e) => onModelChange(e.target.value)}
        >
          <NativeSelectOptGroup label="GPT">
            {models.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.label}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
        </NativeSelect>
        <span id="composer-hint" className="hidden text-xs text-muted-foreground lg:inline">
          Enter로 보내고, Shift+Enter로 줄을 바꿔요.
        </span>
        <Button type="submit" className="ml-auto" disabled={!canSend}>
          보내기
        </Button>
      </div>
    </form>
  );
};
