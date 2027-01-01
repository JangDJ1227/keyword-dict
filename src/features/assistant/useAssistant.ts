import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/shared/api";
import type { AiKeyword, AiModel } from "@/shared/types";

import { type Answer, type Stage, answerQuestion } from "./answer-question";
import { assistantKeys, backends, getHelperStatus, getHub } from "./assistant.api";

/** 질문 하나와 그 답. answer도 problem도 없으면 기다리는 중이다. */
export interface Turn {
  id: string;
  question: string;
  modelLabel: string;
  stage: Stage;
  answer?: Answer;
  problem?: { stopped: boolean; message: string };
}

interface Conversation {
  turns: Turn[];
  picked: AiKeyword[];
}

const EMPTY: Conversation = { turns: [], picked: [] };

export const isNotReady = (err: unknown) => err instanceof ApiError && err.code === "ACTION";

export const errorText = (err: unknown) => {
  if (isNotReady(err)) return "아직 서버에 연결되지 않았습니다. 서버에 상담 기능이 들어가면 다시 시도해 주세요.";
  return err instanceof ApiError ? err.message : "답을 받지 못했습니다.";
};

/** poll이면 3초마다 다시 묻는다(로그인 창이 앞에 떠 있는 동안에도). */
export const useHelperStatus = (poll: boolean) =>
  useQuery({
    queryKey: assistantKeys.helper,
    queryFn: getHelperStatus,
    retry: false, // 꺼져 있으면 바로 안내를 보여 준다
    refetchInterval: poll && 3_000,
    refetchIntervalInBackground: true,
  });

export const useHub = () => useQuery({ queryKey: assistantKeys.hub, queryFn: getHub });

/** 대화와 고른 키워드. 쿼리 캐시(메모리)에만 두어 다른 메뉴에 다녀와도 남고, 로그아웃·새로고침하면 지워진다. */
export const useConversation = () => {
  const queryClient = useQueryClient();
  const { data = EMPTY } = useQuery<Conversation>({
    queryKey: assistantKeys.conversation,
    initialData: EMPTY,
    queryFn: skipToken,
    gcTime: Infinity,
  });

  const read = () => queryClient.getQueryData<Conversation>(assistantKeys.conversation) ?? EMPTY;
  // 로그아웃으로 캐시가 비워졌으면 늦게 온 답을 되살리지 않는다
  const update = (change: (prev: Conversation) => Conversation) =>
    queryClient.setQueryData<Conversation>(assistantKeys.conversation, (prev) => prev && change(prev));
  const isWaiting = (id: string) => read().turns.some((t) => t.id === id && !t.answer && !t.problem);
  // 멈춘 질문에 늦게 온 답은 버린다
  const patch = (id: string, change: Partial<Turn>) => {
    if (!isWaiting(id)) return;
    update((prev) => ({ ...prev, turns: prev.turns.map((t) => (t.id === id ? { ...t, ...change } : t)) }));
  };

  /** 질문을 보낸다. retryOf를 주면 실패한 그 질문을 지우고 다시 보낸다. */
  const send = async (question: string, model: AiModel, retryOf?: string) => {
    const before = read().turns.filter((t) => t.id !== retryOf);
    const id = crypto.randomUUID();
    update((prev) => ({ ...prev, turns: [...before, { id, question, modelLabel: model.label, stage: "seeds" }] }));
    try {
      const answer = await answerQuestion(
        {
          model: model.id,
          question,
          history: before.flatMap((t) => (t.answer ? [{ question: t.question, answer: t.answer }] : [])),
          picked: read().picked,
        },
        backends,
        (stage) => {
          if (!isWaiting(id)) throw new Error("멈춤");
          patch(id, { stage });
        },
      );
      patch(id, { answer });
    } catch (err: unknown) {
      patch(id, { problem: { stopped: false, message: errorText(err) } });
      void queryClient.invalidateQueries({ queryKey: assistantKeys.helper });
    }
    // 멈췄거나 실패해도 조회는 썼을 수 있다
    void queryClient.invalidateQueries({ queryKey: assistantKeys.hub });
  };

  const stop = (id: string) =>
    patch(id, {
      problem: {
        stopped: true,
        message: "멈췄어요. GPT가 앞 답을 마저 끝낼 때까지 최대 2분쯤은 새 질문을 받지 못할 수 있어요.",
      },
    });

  const toggle = (row: AiKeyword) =>
    update((prev) => ({
      ...prev,
      picked: prev.picked.some((p) => p.keyword === row.keyword)
        ? prev.picked.filter((p) => p.keyword !== row.keyword)
        : [...prev.picked, row],
    }));

  return { ...data, send, stop, toggle };
};
