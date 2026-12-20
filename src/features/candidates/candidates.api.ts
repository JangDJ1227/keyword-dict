import { callApi } from "@/shared/api";
import type { Candidate, KeywordResult } from "@/shared/types";

export const candidateKeys = { byCategory: (name: string) => ["candidates", name] as const };

export const listCandidates = (name: string) => callApi<Candidate[]>("candidates", { name });

export const saveSelection = (name: string, keywords: string[], title?: string) =>
  callApi<KeywordResult>("saveSelection", { name, keywords, title });
