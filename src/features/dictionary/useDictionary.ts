import { useQuery } from "@tanstack/react-query";

import { callApi } from "@/shared/api";
import type { DictionaryData } from "@/shared/types";

/** 대분류 하나를 통째로 받는다. 서버가 시트를 읽는 데 13초쯤 걸려, 한 번 받으면 새로고침 전까지 다시 받지 않는다. */
export const useDictionary = (top: string) =>
  useQuery({
    queryKey: ["dictionary", top],
    queryFn: () => callApi<DictionaryData>("dictionary", { top }),
    enabled: top !== "",
    staleTime: Infinity,
    gcTime: Infinity,
  });
