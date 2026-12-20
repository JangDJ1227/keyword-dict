import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { candidateKeys, listCandidates, saveSelection } from "./candidates.api";

export const useCandidates = (name: string) =>
  useQuery({ queryKey: candidateKeys.byCategory(name), queryFn: () => listCandidates(name), enabled: name !== "" });

export const useSaveSelection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, keywords, title }: { name: string; keywords: string[]; title?: string }) =>
      saveSelection(name, keywords, title),
    onSuccess: () => queryClient.invalidateQueries(),
  });
};
