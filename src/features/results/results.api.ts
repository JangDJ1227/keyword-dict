import { callApi } from "@/shared/api";
import type { KeywordResult } from "@/shared/types";

export const resultKeys = { all: ["results"] as const };

export const listResults = () => callApi<KeywordResult[]>("results");
