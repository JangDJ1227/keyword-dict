import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError } from "@/shared/api";
import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/components/ui/card";
import type { WordLists } from "@/shared/types";

import { getWordLists, saveWordLists, wordListKeys } from "./word-lists.api";

const lines = (text: string) => [
  ...new Set(
    text
      .split("\n")
      .map((w) => w.trim())
      .filter(Boolean),
  ),
];

/** 어린이 제외어·브랜드 목록 편집. 한 줄에 한 단어. */
export const WordListEditor = () => {
  const { data, isPending, isError, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: wordListKeys.all,
    queryFn: getWordLists,
  });
  if (isPending) return <StateBox>제외어·브랜드 목록을 불러오는 중이에요.</StateBox>;
  if (isError)
    return (
      <StateBox tone="error">
        {error instanceof ApiError ? error.message : "목록을 불러오지 못했습니다."}{" "}
        <Button variant="link" onClick={() => void refetch()}>
          다시 시도
        </Button>
      </StateBox>
    );
  return <Editor key={dataUpdatedAt} lists={data} />;
};

const Editor = ({ lists }: { lists: WordLists }) => {
  const queryClient = useQueryClient();
  const [child, setChild] = useState(lists.child.join("\n"));
  const [brandName, setBrandName] = useState(
    lists.brand
      .filter((b) => b.kind === "브랜드명")
      .map((b) => b.word)
      .join("\n"),
  );
  const [brandProduct, setBrandProduct] = useState(
    lists.brand
      .filter((b) => b.kind === "브랜드상품")
      .map((b) => b.word)
      .join("\n"),
  );
  const save = useMutation({
    mutationFn: saveWordLists,
    onSuccess: () => {
      toast.success("저장됨. 다음 [가져오기]부터 적용돼요.");
      void queryClient.invalidateQueries({ queryKey: wordListKeys.all });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "저장하지 못했습니다."),
  });

  const submit = () =>
    save.mutate({
      child: lines(child),
      brand: [
        ...lines(brandName).map((word) => ({ word, kind: "브랜드명" as const })),
        ...lines(brandProduct).map((word) => ({ word, kind: "브랜드상품" as const })),
      ],
    });

  const fields = [
    {
      id: "child",
      title: "어린이 대상 제외어",
      desc: "들어 있으면 후보에서 아예 빠져요.",
      value: child,
      set: setChild,
    },
    { id: "brand-name", title: "브랜드명", desc: "예: 헬리녹스, 스탠리", value: brandName, set: setBrandName },
    {
      id: "brand-product",
      title: "브랜드 상품",
      desc: "예: 체어원, 에어맥스",
      value: brandProduct,
      set: setBrandProduct,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {fields.map((f) => (
          <Card key={f.id}>
            <CardHeader>
              <CardTitle>
                <label htmlFor={f.id}>{f.title}</label>
              </CardTitle>
              <CardDescription>{f.desc} 한 줄에 하나씩.</CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                id={f.id}
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
                className="min-h-64 w-full rounded-md border bg-card p-2 text-sm"
              />
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        품번(영문과 숫자가 섞인 3자 이상, 예: DQ4542)은 목록 없이 자동으로 찾아요.
      </p>
      <div>
        <Button disabled={save.isPending} onClick={submit}>
          {save.isPending ? "저장 중" : "목록 저장"}
        </Button>
      </div>
    </div>
  );
};
