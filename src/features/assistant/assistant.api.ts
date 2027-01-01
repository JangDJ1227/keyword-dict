import { callApi, callHelper } from "@/shared/api";
import type { HelperStatus, HubUsage, KeywordDetails, ProductInfo, VolumeRow } from "@/shared/types";

import type { Backends } from "./answer-question";

export const assistantKeys = {
  helper: ["assistant", "helper"] as const,
  hub: ["assistant", "hub"] as const,
  conversation: ["assistant", "conversation"] as const,
};

export const getHelperStatus = () => callHelper<HelperStatus>("/status");

/** OpenAI 로그인 창을 연다. 끝났는지는 getHelperStatus로 다시 묻는다. */
export const startLogin = () => callHelper<{ started: boolean }>("/login");

export const getHub = () => callApi<HubUsage>("aiHub");

export const backends: Backends = {
  product: (model, source) => callHelper<ProductInfo>("/product", { model, ...source }),
  complete: (model, prompt, schema) => callHelper("/complete", { model, prompt, schema }),
  volumes: async (seeds) => (await callApi<{ rows: VolumeRow[] }>("aiVolumes", { seeds })).rows,
  details: (groups) =>
    callApi<KeywordDetails>("aiDetails", {
      groups: groups.map((rows) => rows.map(({ keyword, pc, mobile }) => ({ keyword, pc, mobile }))),
    }),
};
