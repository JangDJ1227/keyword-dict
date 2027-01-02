import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import type { AiKeyword } from "@/shared/types";

import { AnalysisSteps } from "./AnalysisSteps";
import { KeywordTable, TableGuide } from "./KeywordTable";
import { PasteForm } from "./PasteForm";
import { ProductRead } from "./ProductRead";
import type { Paste } from "./answer-question";
import { findLink } from "./parse-input";
import { type Picked, type Turn, isPending } from "./useAssistant";

interface Props {
  turn: Turn;
  picked: Picked[];
  busy: boolean; // 다른 답을 기다리는 중
  onPick: (product: string, rows: AiKeyword[], on: boolean) => void;
  onStop: () => void;
  onRetry: (paste?: Paste) => void;
  onSearchAgain: (product: string) => void;
}

/** 장부 한 칸: 질문이 제목이고 그 아래에 읽은 내용, 상품별 답과 키워드 표가 온다. AI 글은 글자로만 그린다. */
export const TurnEntry = ({ turn, picked, busy, onPick, onStop, onRetry, onSearchAgain }: Props) => {
  const { question, modelLabel, read, answer, problem } = turn;
  const firstTable = answer?.sections.find((s) => s.keywords.length > 0);
  const manyLinks = turn.mode === "single" && findLink(question).count > 1;

  return (
    <article className="flex flex-col gap-4 p-4 sm:p-5">
      <h2 className="max-w-[70ch] font-semibold wrap-anywhere whitespace-pre-wrap">{question}</h2>
      {manyLinks && <p className="text-sm text-warning">주소가 여러 개라 첫 번째 주소만 읽어요.</p>}
      {read && <ProductRead product={read} />}
      {answer?.notice && <p className="text-sm text-warning">{answer.notice}</p>}
      {answer?.sections.map((section) => (
        <section
          key={section.name}
          aria-label={section.name || undefined}
          className="flex flex-col gap-3 not-first-of-type:border-t not-first-of-type:pt-4"
        >
          {section.name && <h3 className="text-lg font-semibold wrap-anywhere">{section.name}</h3>}
          {section.text && <p className="max-w-[70ch] wrap-anywhere whitespace-pre-wrap">{section.text}</p>}
          {section.error && (
            <StateBox tone="error">
              {section.error}{" "}
              <Button variant="link" disabled={busy} onClick={() => onSearchAgain(section.name)}>
                이 상품만 다시 찾기
              </Button>
            </StateBox>
          )}
          {section.keywords.length > 0 && (
            <KeywordTable
              name={section.name}
              rows={section.keywords}
              picked={picked.find((p) => p.product === section.name)?.rows ?? []}
              onPick={(rows, on) => onPick(section.name, rows, on)}
            />
          )}
          {section === firstTable && <TableGuide />}
          {section.steps && section.keywords.length > 0 && (
            <AnalysisSteps steps={section.steps} rows={section.keywords} read={read} />
          )}
        </section>
      ))}
      {answer && <p className="text-xs text-muted-foreground">{modelLabel}의 답</p>}
      {problem && (
        <StateBox tone={problem.stopped ? "muted" : "error"}>
          {problem.message}{" "}
          <Button variant="link" disabled={busy} onClick={() => onRetry()}>
            다시 보내기
          </Button>
        </StateBox>
      )}
      {problem?.canPaste && <PasteForm initial={turn.paste} disabled={busy} onSubmit={onRetry} />}
      {isPending(turn) && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>
            <b className="font-semibold text-foreground">{turn.stage}</b> · {modelLabel}, 길면 몇 분 걸려요.
          </span>
          <Button size="sm" variant="outline" onClick={onStop}>
            멈추기
          </Button>
        </div>
      )}
    </article>
  );
};
