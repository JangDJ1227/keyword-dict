import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { candidateKeys, listCandidates, saveSelection } from "./candidates.api";

export const useCandidates = (name: string) =>
  useQuery({ queryKey: candidateKeys.byCategory(name), queryFn: () => listCandidates(name), enabled: name !== "" });

export const useSaveSelection = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, keywords }: { name: string; keywords: string[] }) => saveSelection(name, keywords),
    onSuccess: () => queryClient.invalidateQueries(),
  });
};
