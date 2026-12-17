import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Category } from "@/shared/types";

import { categoryKeys, deleteCategory, fetchKeywords, listCategories, saveCategory } from "./categories.api";

export const useCategories = () => useQuery({ queryKey: categoryKeys.all, queryFn: listCategories });

// 쓰기 뒤에는 후보·결과도 바뀌므로 전체를 다시 읽는다.
const useInvalidateAll = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
};

export const useSaveCategory = () =>
  useMutation({
    mutationFn: ({ category, prevName }: { category: Category; prevName?: string }) => saveCategory(category, prevName),
    onSuccess: useInvalidateAll(),
  });

export const useDeleteCategory = () => useMutation({ mutationFn: deleteCategory, onSuccess: useInvalidateAll() });

export const useFetchKeywords = () => useMutation({ mutationFn: fetchKeywords, onSuccess: useInvalidateAll() });
