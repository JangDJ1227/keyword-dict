import { type FormEvent, useState } from "react";

import { toast } from "sonner";

import { ApiError } from "@/shared/api";
import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import type { Category, Count, FetchSummary } from "@/shared/types";

import { type CategoryDraft, toCategory, toDraft } from "./category-form";
import { useCategories, useDeleteCategory, useFetchKeywords, useSaveCategory } from "./useCategories";

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : "요청에 실패했습니다.");

const reportFetch = (s: FetchSummary) => {
  toast.success(`후보 ${s.count.toLocaleString("ko-KR")}개를 가져왔어요. 어린이 대상 단어 ${s.removedChild}개 제외.`);
  s.noBase.forEach((name) =>
    toast.warning(
      `${name}: 시작 키워드가 분류 사전에 없어 자동으로 고르지 못했어요. 시작 키워드를 바꾸거나 직접 골라 주세요.`,
    ),
  );
  if (s.unchecked > 0) toast.info(`관련 여부를 알 수 없는 키워드 ${s.unchecked}개는 자동으로 고르지 않았어요.`);
  s.failed.forEach((f) => toast.error(`${f.name}: ${f.reason}`));
};

const formatTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }) : "아직 안 가져옴";

export const CategoryManager = () => {
  const { data, isPending, isError, error, refetch } = useCategories();
  const save = useSaveCategory();
  const remove = useDeleteCategory();
  const fetchKw = useFetchKeywords();
  const [editing, setEditing] = useState<string | null>(null); // 수정 중인 원래 이름
  const [draft, setDraft] = useState<CategoryDraft>(toDraft());
  const [formError, setFormError] = useState("");

  const categories = data ?? [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const others = categories.map((c) => c.name).filter((n) => n !== editing);
    const result = toCategory(draft, others);
    if (typeof result === "string") return setFormError(result);
    setFormError("");
    save.mutate(
      { category: result, prevName: editing ?? undefined },
      {
        onSuccess: () => {
          toast.success(`${result.name} 저장됨`);
          setEditing(null);
          setDraft(toDraft());
        },
        onError: (err) => setFormError(errorText(err)),
      },
    );
  };

  const startEdit = (c: Category) => {
    setEditing(c.name);
    setDraft(toDraft(c));
    setFormError("");
  };

  const runFetch = (name: string) =>
    fetchKw.mutate(name, { onSuccess: reportFetch, onError: (err) => toast.error(errorText(err)) });

  const runDelete = (name: string) => {
    if (!window.confirm(`${name} 카테고리와 그 후보·결과를 지울까요?`)) return;
    remove.mutate(name, { onError: (err) => toast.error(errorText(err)) });
  };

  const fetching = fetchKw.isPending ? fetchKw.variables : null;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[22rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>{editing ? `${editing} 수정` : "카테고리 추가"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <Label htmlFor="cat-name">이름</Label>
            <Input id="cat-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <Label htmlFor="cat-seeds">시작 키워드 (쉼표로, 최대 5개)</Label>
            <Input
              id="cat-seeds"
              placeholder="캠핑의자, 릴렉스체어"
              value={draft.seeds}
              onChange={(e) => setDraft({ ...draft, seeds: e.target.value })}
            />
            <Label htmlFor="cat-count">고를 개수</Label>
            <NativeSelect
              id="cat-count"
              value={draft.count}
              onChange={(e) => setDraft({ ...draft, count: Number(e.target.value) as Count })}
            >
              <NativeSelectOption value={10}>10개</NativeSelectOption>
              <NativeSelectOption value={20}>20개</NativeSelectOption>
            </NativeSelect>
            <Label htmlFor="cat-exclude">추가 제외어 (쉼표로, 이 카테고리만)</Label>
            <Input
              id="cat-exclude"
              value={draft.extraExclude}
              onChange={(e) => setDraft({ ...draft, extraExclude: e.target.value })}
            />
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" variant="outline" disabled={save.isPending}>
                {save.isPending ? "저장 중" : "저장"}
              </Button>
              {editing && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditing(null);
                    setDraft(toDraft());
                  }}
                >
                  취소
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>카테고리 목록</CardTitle>
          <Button disabled={categories.length === 0 || fetchKw.isPending} onClick={() => runFetch("all")}>
            {fetching === "all" ? "가져오는 중" : "모두 가져오기"}
          </Button>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <StateBox>카테고리 목록을 불러오는 중이에요.</StateBox>
          ) : isError ? (
            <StateBox tone="error">
              {errorText(error)}{" "}
              <Button variant="link" onClick={() => void refetch()}>
                다시 시도
              </Button>
            </StateBox>
          ) : categories.length === 0 ? (
            <StateBox>아직 카테고리가 없어요. 왼쪽에서 이름과 시작 키워드를 넣어 추가해 주세요.</StateBox>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>이름</TableHead>
                  <TableHead>시작 키워드</TableHead>
                  <TableHead className="text-right">개수</TableHead>
                  <TableHead>마지막 갱신</TableHead>
                  <TableHead>상태</TableHead>
                  <TableHead className="text-right">작업</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.name}>
                    <TableCell className="font-semibold">{c.name}</TableCell>
                    <TableCell className="max-w-64 truncate">{c.seeds.join(", ")}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.count}</TableCell>
                    <TableCell className="tabular-nums">{formatTime(c.updatedAt)}</TableCell>
                    <TableCell className={c.status && c.status !== "정상" ? "text-destructive" : ""}>
                      {c.status || "-"}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button size="xs" variant="outline" disabled={fetchKw.isPending} onClick={() => runFetch(c.name)}>
                        {fetching === c.name ? "가져오는 중" : "가져오기"}
                      </Button>{" "}
                      <Button size="xs" variant="ghost" onClick={() => startEdit(c)}>
                        수정
                      </Button>{" "}
                      <Button size="xs" variant="ghost" onClick={() => runDelete(c.name)}>
                        삭제
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
