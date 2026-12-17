import { QueryClient } from "@tanstack/react-query";

// 읽기만 1회 재시도, 쓰기는 재시도하지 않는다(FEAT-003).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
    mutations: { retry: false },
  },
});
