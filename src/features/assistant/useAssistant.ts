import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/shared/api";
import type { AiKeyword, AiModel, ProductInfo } from "@/shared/types";

import { type Answer, type Paste, answerQuestion } from "./answer-question";
import { assistantKeys, backends, getHelperStatus, getHub } from "./assistant.api";
import { findLink, parseProducts } from "./parse-input";
import { searchProducts } from "./search-products";

/** 상품 1개 상담, 여러 상품 한 번에 찾기. */
export type Mode = "single" | "multi";

/** 질문 하나와 그 답. answer도 problem도 없으면 기다리는 중이다. */
export interface Turn {
  id: string;
  mode: Mode;
  question: string;
  modelLabel: string;
  stage: string;
  read?: ProductInfo; // 링크에서 읽은 내용. 다시 보낼 때 또 읽지 않는다
  paste?: Paste; // 사이트가 막아 붙여 넣은 글과 캡처. 실패해도 남긴다
  answer?: Answer;
  problem?: { message: string; stopped?: boolean; canPaste?: boolean };
}

/** 상품마다 따로 모은 고른 키워드. 상품 1개 상담은 product가 빈 값이다. */
export interface Picked {
  mode: Mode;
  product: string;
  rows: AiKeyword[];
}

interface Conversation {
  turns: Turn[];
  picked: Picked[];
}

interface Send {
  mode: Mode;
  question: string;
  model: AiModel;
  paste?: Paste;
  retryOf?: string; // 실패한 그 질문을 지우고 다시 보낸다
}

export const isPending = (t: Turn) => !t.answer && !t.problem;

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
  const isWaiting = (id: string) => read().turns.some((t) => t.id === id && isPending(t));
  // 멈춘 질문에 늦게 온 답은 버린다
  const patch = (id: string, change: Partial<Turn>) => {
    if (!isWaiting(id)) return;
    update((prev) => ({ ...prev, turns: prev.turns.map((t) => (t.id === id ? { ...t, ...change } : t)) }));
  };

  const send = async ({ mode, question, model, paste: pasted, retryOf }: Send) => {
    const prior = read().turns.find((t) => t.id === retryOf);
    const before = read().turns.filter((t) => t.id !== retryOf);
    const paste = pasted ?? prior?.paste;
    const known = pasted ? undefined : prior?.read;
    const { link } = mode === "single" ? findLink(question) : {};
    const id = crypto.randomUUID();
    const turn: Turn = { id, mode, question, modelLabel: model.label, stage: "준비하는 중", read: known, paste };
    update((prev) => ({ ...prev, turns: [...before, turn] }));
    const onStage = (stage: string) => {
      if (!isWaiting(id)) throw new Error("멈춤");
      patch(id, { stage });
    };
    try {
      const same = before.filter((t) => t.mode === "single");
      const answer =
        mode === "multi"
          ? await searchProducts(model.id, parseProducts(question), backends, onStage)
          : await answerQuestion(
              {
                model: model.id,
                question,
                history: same.flatMap((t) => (t.answer ? [{ question: t.question, answer: t.answer }] : [])),
                picked: read().picked.find((p) => p.mode === "single")?.rows ?? [],
                source: known ? undefined : (paste ?? (link ? { url: link } : undefined)),
                product: known ?? same.findLast((t) => t.read)?.read,
              },
              backends,
              onStage,
              (product) => patch(id, { read: product }),
            );
      patch(id, { answer, paste: undefined });
    } catch (err: unknown) {
      const unread = !!link && !read().turns.find((t) => t.id === id)?.read;
      const canPaste = unread && err instanceof ApiError && err.code !== "HELPER_OFF";
      patch(id, { problem: { message: errorText(err), canPaste } });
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

  /** 한 상품의 키워드를 고르거나 뺀다. 고른 순서를 지킨다. */
  const pick = (mode: Mode, product: string, rows: AiKeyword[], on: boolean) =>
    update((prev) => {
      const isGroup = (p: Picked) => p.mode === mode && p.product === product;
      const old = prev.picked.find(isGroup)?.rows ?? [];
      const names = new Set(rows.map((r) => r.keyword));
      const rest = old.filter((r) => !names.has(r.keyword));
      const next = on ? [...old, ...rows.filter((r) => !old.some((o) => o.keyword === r.keyword))] : rest;
      const group = { mode, product, rows: next };
      const picked = prev.picked.some(isGroup)
        ? prev.picked.map((p) => (isGroup(p) ? group : p))
        : [...prev.picked, group];
      return { ...prev, picked: picked.filter((p) => p.rows.length > 0) };
    });

  return { ...data, send, stop, pick };
};
