import { useEffect, useRef, useState } from "react";

import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import type { AiKeyword, AiModel } from "@/shared/types";

import { Composer } from "./Composer";
import { ConnectGuide, ConnectNotice } from "./ConnectGuide";
import { ConnectionBar } from "./ConnectionBar";
import { KeywordTable } from "./KeywordTable";
import { PickedPanel } from "./PickedPanel";
import type { Stage } from "./answer-question";
import { type Turn, errorText, isNotReady, useConversation, useHelperStatus, useHub } from "./useAssistant";

const STAGE_LABEL: Record<Stage, string> = {
  seeds: "찾을 말 정하는 중",
  volumes: "검색량 찾는 중",
  picks: "고르는 중",
  details: "유형 확인하는 중",
};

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
  const { turns, picked, send, stop, toggle } = useConversation();
  const [modelId, setModelId] = useState("");
  const model = models.find((m) => m.id === modelId) ?? models[0];
  const panelRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLLIElement>(null);
  const last = turns.at(-1);
  const waiting = !!last && !last.answer && !last.problem;

  // 질문을 보내거나 답이 오면 그 질문 줄부터 보이게 한다
  useEffect(() => {
    if (last?.id) lastRef.current?.scrollIntoView();
  }, [last?.id, waiting]);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section
        aria-label="상담"
        className="flex min-h-[calc(100dvh-20rem)] min-w-0 flex-col rounded-lg border bg-card md:min-h-[calc(100dvh-16rem)]"
      >
        {turns.length === 0 ? (
          <div className="flex flex-col gap-3 p-5">
            <p className="max-w-[60ch]">
              어떤 상품인지 아래에 적어 주세요. 크기, 재료, 쓰는 사람, 빼고 싶은 단어까지 적으면 그에 맞는 키워드를
              네이버에서 조회해 표로 보여 줘요.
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
                  onToggle={toggle}
                  onStop={() => stop(turn.id)}
                  onRetry={waiting ? undefined : () => void send(turn.question, model, turn.id)}
                />
              </li>
            ))}
          </ol>
        )}
        <div className="sticky bottom-0 z-20 mt-auto flex flex-col gap-2 rounded-b-lg border-t bg-card p-3 sm:p-4">
          <p role="status" className="sr-only">
            {waiting ? STAGE_LABEL[last.stage] : last?.answer ? "답이 왔어요." : ""}
          </p>
          {picked.length > 0 && (
            <Button
              variant="link"
              className="h-8 self-start px-0 xl:hidden"
              onClick={() => panelRef.current?.scrollIntoView()}
            >
              고른 키워드 {picked.length}개 보기
            </Button>
          )}
          <Composer
            models={models}
            model={model}
            onModelChange={setModelId}
            waiting={waiting}
            onSend={(text) => void send(text, model)}
          />
        </div>
      </section>
      <div ref={panelRef} className="min-w-0 scroll-mt-4 xl:sticky xl:top-4">
        <PickedPanel picked={picked} onRemove={toggle} />
      </div>
    </div>
  );
};

interface TurnProps {
  turn: Turn;
  picked: AiKeyword[];
  onToggle: (row: AiKeyword) => void;
  onStop: () => void;
  onRetry?: () => void; // 다른 답을 기다리는 동안에는 없다
}

/** 장부 한 칸: 질문이 제목이고 그 아래에 답과 키워드 표가 온다. AI 글은 글자로만 그린다. */
const TurnEntry = ({ turn, picked, onToggle, onStop, onRetry }: TurnProps) => {
  const { question, modelLabel, answer, problem } = turn;
  return (
    <article className="flex flex-col gap-4 p-4 sm:p-5">
      <h2 className="max-w-[70ch] font-semibold wrap-anywhere whitespace-pre-wrap">{question}</h2>
      {answer ? (
        <>
          {answer.text && <p className="max-w-[70ch] wrap-anywhere whitespace-pre-wrap">{answer.text}</p>}
          {answer.keywords.length > 0 && (
            <KeywordTable rows={answer.keywords} notice={answer.notice} picked={picked} onToggle={onToggle} />
          )}
          <p className="text-xs text-muted-foreground">{modelLabel}의 답</p>
        </>
      ) : problem ? (
        <StateBox tone={problem.stopped ? "muted" : "error"}>
          {problem.message}{" "}
          <Button variant="link" disabled={!onRetry} onClick={onRetry}>
            다시 보내기
          </Button>
        </StateBox>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>
            <b className="font-semibold text-foreground">{STAGE_LABEL[turn.stage]}</b> · {modelLabel}, 길면 몇 분
            걸려요.
          </span>
          <Button size="sm" variant="outline" onClick={onStop}>
            멈추기
          </Button>
        </div>
      )}
    </article>
  );
};
