import { callApi } from "@/shared/api";
import type { WordLists } from "@/shared/types";

export const wordListKeys = { all: ["word-lists"] as const };

export const getWordLists = () => callApi<WordLists>("lists");

export const saveWordLists = (lists: WordLists) => callApi<null>("saveLists", { lists });
