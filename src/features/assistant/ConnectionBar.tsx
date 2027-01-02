import { CheckCircleIcon } from "@phosphor-icons/react";

import { Button } from "@/shared/components/ui/button";
import { formatNumber } from "@/shared/lib";

import { useHub } from "./useAssistant";

/** AI별 연결 상태와 이번 달 남은 상담 조회 수. */
export const ConnectionBar = ({ connected, checking }: { connected: boolean; checking: boolean }) => {
  const { data: hub, isError, refetch } = useHub();
  const left = hub && Math.max(0, hub.limit - hub.used);

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-3 text-sm">
      <ul aria-label="AI 연결" className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <li className="flex items-center gap-2">
          <span className="font-semibold">GPT</span>
          {connected ? (
            <span className="flex items-center gap-1 text-success">
              <CheckCircleIcon aria-hidden="true" className="size-4" />
              연결됨
            </span>
          ) : (
            <span className="text-muted-foreground">{checking ? "확인하는 중" : "연결 안 됨"}</span>
          )}
        </li>
        {["Claude", "Gemini"].map((name) => (
          <li key={name} className="text-muted-foreground">
            {name} 나중에 연결
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground tabular-nums sm:ml-auto">
        {hub && left !== undefined ? (
          <>
            이번 달 상담 조회{" "}
            <b className={left === 0 ? "text-warning" : "font-semibold text-foreground"}>{formatNumber(left)}회 남음</b>{" "}
            / {formatNumber(hub.limit)}회
          </>
        ) : isError ? (
          <>
            남은 조회 수를 확인하지 못했어요.
            <Button variant="link" size="sm" onClick={() => void refetch()}>
              다시 시도
            </Button>
          </>
        ) : (
          "남은 조회 수를 확인하는 중이에요."
        )}
      </p>
    </div>
  );
};
