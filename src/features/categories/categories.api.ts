import { callApi } from "@/shared/api";
import type { Category, FetchSummary } from "@/shared/types";

export const categoryKeys = { all: ["categories"] as const };

export const listCategories = () => callApi<Category[]>("categories");

export const saveCategory = (category: Category, prevName?: string) =>
  callApi<null>("saveCategory", { category, prevName });

export const deleteCategory = (name: string) => callApi<null>("deleteCategory", { name });

/** 네이버에서 가져오기. name이 "all"이면 전체 카테고리. */
export const fetchKeywords = (name: string) => callApi<FetchSummary>("fetch", { name });
