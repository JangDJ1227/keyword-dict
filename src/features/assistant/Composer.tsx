import { type KeyboardEvent, useState } from "react";

import { Button } from "@/shared/components/ui/button";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/shared/components/ui/native-select";
import type { AiModel } from "@/shared/types";

interface Props {
  models: AiModel[];
  model: AiModel;
  onModelChange: (id: string) => void;
  waiting: boolean;
  onSend: (text: string) => void;
}

export const Composer = ({ models, model, onModelChange, waiting, onSend }: Props) => {
  const [text, setText] = useState("");
  const canSend = !waiting && text.trim() !== "";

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
        aria-label="상담할 내용"
        aria-describedby="composer-hint"
        placeholder="예: 손잡이 달린 1리터 텀블러. 사무실에서 쓰는 사람에게 팔 거예요."
        rows={2}
        maxLength={10_000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-48 min-h-16 w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
      />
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
