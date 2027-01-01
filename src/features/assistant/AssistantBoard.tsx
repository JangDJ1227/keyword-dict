import { useEffect, useRef, useState } from "react";

import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib";
import type { AiModel } from "@/shared/types";

import { Composer } from "./Composer";
import { ConnectGuide, ConnectNotice } from "./ConnectGuide";
import { ConnectionBar } from "./ConnectionBar";
import { PickedPanel } from "./PickedPanel";
import { TurnEntry } from "./TurnEntry";
import { type Mode, errorText, isNotReady, isPending, useConversation, useHelperStatus, useHub } from "./useAssistant";

const MODES: { mode: Mode; label: string; hint: string }[] = [
  { mode: "single", label: "상품 1개", hint: "링크나 설명을 넣고 이어서 물어봐요" },
  { mode: "multi", label: "여러 상품", hint: "이름을 5개까지 적어 한 번에 찾아요" },
];

/** AI와 상담하며 키워드를 고른다. */
export const AssistantBoard = () => {
  const [loggingIn, setLoggingIn] = useState(false);
  const helper = useHelperStatus(loggingIn);
  const hub = useHub();
  const hasTurns = useConversation().turns.length > 0;
  const connected = !helper.error && !!helper.data?.connected;

  if (isNotReady(hub.error))
    return (
      <StateBox>
        {errorText(hub.error)}{" "}
        <Button variant="link" disabled={hub.isFetching} onClick={() => void hub.refetch()}>
          다시 시도
        </Button>
      </StateBox>
    );

  return (
    <div className="flex flex-col gap-5">
      <ConnectionBar connected={connected} checking={helper.isPending} />
      {helper.isPending ? (
        <StateBox>이 PC의 도우미를 확인하는 중이에요. 브라우저가 접근을 물으면 [허용]을 눌러 주세요.</StateBox>
      ) : (
        !connected && <ConnectGuide helper={helper} waiting={loggingIn} setWaiting={setLoggingIn} />
      )}
      {/* 쓰다가 연결이 끊겨도 나눈 대화와 고른 키워드는 그대로 보인다 */}
      {helper.data && (connected || hasTurns) && <Conversation models={helper.data.models} />}
    </div>
  );
};

const Conversation = ({ models }: { models: AiModel[] }) => {
  const { turns: allTurns, picked: allPicked, send, stop, pick } = useConversation();
  const [mode, setMode] = useState<Mode>(allTurns.at(-1)?.mode ?? "single");
  const [modelId, setModelId] = useState("");
  const model = models.find((m) => m.id === modelId) ?? models[0];
  const panelRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLLIElement>(null);
  const turns = allTurns.filter((t) => t.mode === mode);
  const picked = allPicked.filter((p) => p.mode === mode);
  const pickedCount = picked.reduce((sum, p) => sum + p.rows.length, 0);
  const last = turns.at(-1);
  const pending = allTurns.find(isPending); // 도우미는 한 번에 하나만 답한다

  // 질문을 보내거나 답이 오면 그 질문 줄부터 보이게 한다
  const lastPending = !!last && isPending(last);
  useEffect(() => {
    if (last?.id) lastRef.current?.scrollIntoView();
  }, [last?.id, lastPending]);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section
        aria-label="상담"
        className="flex min-h-[calc(100dvh-20rem)] min-w-0 flex-col rounded-lg border bg-card md:min-h-[calc(100dvh-16rem)]"
      >
        <div role="group" aria-label="입력 방식" className="grid grid-cols-2 gap-2 border-b p-3 sm:px-4">
          {MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              aria-pressed={m.mode === mode}
              onClick={() => setMode(m.mode)}
              className={cn(
                "flex flex-col items-start rounded-md border px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                m.mode === mode ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted",
              )}
            >
              <span className="font-semibold">{m.label}</span>
              <span className={cn("text-xs", m.mode !== mode && "text-muted-foreground")}>{m.hint}</span>
            </button>
          ))}
        </div>
        {turns.length === 0 ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            <p className="max-w-[60ch]">
              {mode === "single"
                ? "상품 링크를 넣으면 상세페이지를 읽고 그 상품에 맞는 키워드를 찾아요. 링크가 없으면 크기, 재료, 쓰는 사람, 빼고 싶은 단어를 글로 적어 주세요."
                : "상품 이름을 쉼표나 줄바꿈으로 나눠 적으면 상품마다 키워드 표가 따로 나와요. 고르고 복사하는 것도 상품마다 따로 해요."}
            </p>
            <ConnectNotice />
          </div>
        ) : (
          <ol className="divide-y">
            {turns.map((turn) => (
              <li key={turn.id} ref={turn === last ? lastRef : undefined} className="scroll-mt-2">
                <TurnEntry
                  turn={turn}
                  picked={picked}
                  busy={!!pending}
                  onPick={(product, rows, on) => pick(mode, product, rows, on)}
                  onStop={() => stop(turn.id)}
                  onRetry={(paste) => void send({ mode, question: turn.question, model, paste, retryOf: turn.id })}
                  onSearchAgain={(product) => void send({ mode, question: product, model })}
                />
              </li>
            ))}
          </ol>
        )}
        <div className="sticky bottom-0 z-20 mt-auto flex flex-col gap-2 rounded-b-lg border-t bg-card p-3 sm:p-4">
          <p role="status" className="sr-only">
            {pending ? pending.stage : last?.answer ? "답이 왔어요." : ""}
          </p>
          {pickedCount > 0 && (
            <Button
              variant="link"
              className="h-8 self-start px-0 xl:hidden"
              onClick={() => panelRef.current?.scrollIntoView()}
            >
              고른 키워드 {pickedCount}개 보기
            </Button>
          )}
          {pending && pending.mode !== mode && (
            <p className="text-sm text-muted-foreground">
              다른 입력 방식의 답을 기다리는 중이에요. 끝나면 보낼 수 있어요.
            </p>
          )}
          <Composer
            mode={mode}
            models={models}
            model={model}
            onModelChange={setModelId}
            waiting={!!pending}
            onSend={(question) => void send({ mode, question, model })}
          />
        </div>
      </section>
      <div
        ref={panelRef}
        className="min-w-0 scroll-mt-4 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto"
      >
        <PickedPanel groups={picked} onRemove={(product, row) => pick(mode, product, [row], false)} />
      </div>
    </div>
  );
};
