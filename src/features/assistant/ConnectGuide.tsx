import { type ReactNode, useEffect } from "react";

import { useMutation } from "@tanstack/react-query";

import { ApiError } from "@/shared/api";
import { Button } from "@/shared/components/ui/button";

import { startLogin } from "./assistant.api";
import { errorText, type useHelperStatus } from "./useAssistant";

const LOGIN_LIMIT_MS = 180_000;

export const ConnectNotice = () => (
  <p className="max-w-[65ch] text-sm text-muted-foreground">
    이 PC에서 도우미가 켜져 있는 동안만 쓸 수 있고, 내 ChatGPT 요금제의 사용량을 써요. 질문에 적은 상품 내용과 키워드
    자료는 OpenAI로 보내져요.
  </p>
);

interface Props {
  helper: ReturnType<typeof useHelperStatus>;
  waiting: boolean; // 로그인 창을 열고 끝나기를 기다리는 중
  setWaiting: (waiting: boolean) => void;
}

/** GPT가 연결되기 전까지 지금 할 일 하나만 보여 준다. 연결 방식이 바뀌면 이 파일만 바꾼다. */
export const ConnectGuide = ({ helper, waiting, setWaiting }: Props) => {
  const { data, error, isFetching, refetch } = helper;
  const login = useMutation({ mutationFn: startLogin, onSuccess: () => setWaiting(true) });

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), LOGIN_LIMIT_MS);
    return () => {
      clearTimeout(timer);
      setWaiting(false);
    };
  }, [waiting, setWaiting]);

  const recheck = (
    <Button disabled={isFetching} onClick={() => void refetch()}>
      {isFetching ? "확인하는 중" : "다시 확인"}
    </Button>
  );

  if (error instanceof ApiError && error.code === "HELPER_OFF")
    return (
      <Guide title="이 PC의 도우미가 꺼져 있어요" action={recheck}>
        <ol className="list-decimal space-y-1 pl-5">
          <li>바탕 화면의 &quot;키워드 상담 도우미&quot;를 두 번 눌러 켜 주세요.</li>
          <li>아래 [다시 확인]을 눌러 주세요.</li>
          <li>브라우저가 이 기기의 앱에 접근해도 되는지 물으면 [허용]을 눌러 주세요.</li>
        </ol>
      </Guide>
    );
  if (error || !data)
    return (
      <Guide title="도우미 상태를 확인하지 못했어요" action={recheck}>
        <p>{errorText(error)}</p>
      </Guide>
    );
  if (!data.installed)
    return (
      <Guide title="이 PC에 codex 프로그램이 없어요" action={recheck}>
        <p>
          codex는 ChatGPT 로그인을 맡는 OpenAI 공식 프로그램이에요. 설치한 뒤 도우미를 껐다가 다시 켜고 [다시 확인]을
          눌러 주세요.
        </p>
      </Guide>
    );
  return (
    <Guide
      title="ChatGPT에 로그인해 주세요"
      action={
        <Button disabled={login.isPending || waiting} onClick={() => login.mutate()}>
          {waiting ? "로그인 기다리는 중" : "ChatGPT 로그인"}
        </Button>
      }
    >
      <p role="status">
        {waiting
          ? "열린 OpenAI 창에서 로그인을 마치면 이 화면이 저절로 바뀌어요."
          : login.isSuccess
            ? "3분 동안 로그인이 확인되지 않았어요. 다시 눌러 주세요."
            : "누르면 OpenAI 로그인 창이 열려요. 비밀번호는 이 화면을 지나가지 않아요."}
      </p>
      {login.isError && (
        <p role="alert" className="text-destructive">
          {errorText(login.error)}
        </p>
      )}
    </Guide>
  );
};

const Guide = ({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) => (
  <section aria-label="GPT 연결 안내" className="flex flex-col items-start gap-4 rounded-lg border bg-card p-5">
    <h2 className="font-semibold">{title}</h2>
    <div className="flex max-w-[65ch] flex-col gap-2">{children}</div>
    {action}
    <ConnectNotice />
  </section>
);
