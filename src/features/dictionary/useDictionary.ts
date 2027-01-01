import { useEffect, useMemo } from "react";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { callApi } from "@/shared/api";
import type { DictionaryData, DictionaryGroup } from "@/shared/types";

import { mergeData, toBatches } from "./browse-dictionary";

/** 대분류·중분류 이름과 키워드 수. */
export const useDictionaryIndex = () =>
  useQuery({
    queryKey: ["dictionary-index"],
    queryFn: () => callApi<DictionaryGroup[]>("dictionaryIndex"),
    staleTime: Infinity,
    gcTime: Infinity,
  });

/** 고른 중분류들의 키워드를 묶음으로 나눠 차례대로 받는다. 받은 것은 새로고침 전까지 다시 받지 않는다. */
export function useDictionary(top: string, groups: DictionaryGroup[]) {
  const batches = useMemo(() => toBatches(groups), [groups]);
  const query = useInfiniteQuery({
    queryKey: ["dictionary", top, batches],
    queryFn: ({ pageParam }) => callApi<DictionaryData>("dictionary", { top, mids: batches[pageParam] }),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => (pages.length < batches.length ? pages.length : undefined),
    enabled: batches.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const { data, hasNextPage, isFetching, isError, error, fetchNextPage, refetch } = query;

  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);

  return {
    data: useMemo(() => data && mergeData(data.pages), [data]),
    isPartial: hasNextPage,
    isError,
    error,
    /** 실패한 묶음부터 이어서 받는다. */
    retry: () => void (data ? fetchNextPage() : refetch()),
  };
}
