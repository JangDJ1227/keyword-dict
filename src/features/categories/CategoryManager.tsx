import { type FormEvent, useState } from "react";

import { toast } from "sonner";

import { ApiError } from "@/shared/api";
import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/components/ui/native-select";
import type { Category, Count, FetchSummary } from "@/shared/types";

import { type CategoryDraft, toCategory, toDraft } from "./category-form";
import { useCategories, useDeleteCategory, useFetchKeywords, useSaveCategory } from "./useCategories";

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : "요청에 실패했습니다.");

const reportFetch = (s: FetchSummary) => {
  if (s.count > 0)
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

interface Props {
  selected?: Category;
  onSelect: (name: string) => void;
  confirmLeave: () => boolean; // 저장 안 한 체크를 버려도 되는지 묻는다
}

/** 키워드를 넣어 가져오고, 저장해 둔 카테고리를 고른다. */
export const CategoryManager = ({ selected, onSelect, confirmLeave }: Props) => {
  const { data, isPending, isError, error, refetch } = useCategories();
  const save = useSaveCategory();
  const remove = useDeleteCategory();
  const fetchKw = useFetchKeywords();
  const [editing, setEditing] = useState<string | null>(null); // 수정 중인 원래 이름
  const [draft, setDraft] = useState<CategoryDraft>(toDraft());
  const [detailOpen, setDetailOpen] = useState(false);
  const [formError, setFormError] = useState("");

  const categories = data ?? [];
  const busy = save.isPending || fetchKw.isPending || remove.isPending;
  const fetching = fetchKw.isPending ? fetchKw.variables : null;

  const openForm = (c?: Category) => {
    setEditing(c?.name ?? null);
    setDraft(toDraft(c));
    setDetailOpen(c !== undefined);
    setFormError("");
  };

  const runFetch = async (name: string) => {
    try {
      reportFetch(await fetchKw.mutateAsync(name));
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const submit = async (thenFetch: boolean) => {
    const others = categories.map((c) => c.name).filter((n) => n !== editing);
    const category = toCategory(draft, others);
    if (typeof category === "string") return setFormError(category);
    if (!confirmLeave()) return;
    setFormError("");
    try {
      await save.mutateAsync({ category, prevName: editing ?? undefined });
    } catch (err) {
      return setFormError(errorText(err));
    }
    onSelect(category.name);
    openForm();
    if (thenFetch) await runFetch(category.name);
    else toast.success(`${category.name} 저장됨`);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(true);
  };

  const runDelete = (name: string) => {
    if (!window.confirm(`${name} 카테고리와 그 후보·결과를 지울까요?`)) return;
    remove.mutate(name, {
      onSuccess: () => {
        if (editing === name) openForm();
      },
      onError: (err) => toast.error(errorText(err)),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? `${editing} 수정` : "키워드 넣고 가져오기"}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-60 flex-1 flex-col gap-1.5">
              <Label htmlFor="cat-seeds">시작 키워드 (쉼표로, 최대 5개)</Label>
              <Input
                id="cat-seeds"
                placeholder="캠핑의자, 릴렉스체어"
                value={draft.seeds}
                onChange={(e) => setDraft({ ...draft, seeds: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-count">고를 개수</Label>
              <NativeSelect
                id="cat-count"
                value={draft.count}
                onChange={(e) => setDraft({ ...draft, count: Number(e.target.value) as Count })}
              >
                <NativeSelectOption value={10}>10개</NativeSelectOption>
                <NativeSelectOption value={20}>20개</NativeSelectOption>
              </NativeSelect>
            </div>
            <Button type="submit" disabled={busy || isPending || isError}>
              {save.isPending ? "저장 중" : fetchKw.isPending ? "가져오는 중" : "가져오기"}
            </Button>
            {editing && (
              <>
                <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(false)}>
                  저장만
                </Button>
                <Button type="button" variant="ghost" onClick={() => openForm()}>
                  취소
                </Button>
              </>
            )}
          </div>
          <details open={detailOpen} onToggle={(e) => setDetailOpen(e.currentTarget.open)}>
            <summary className="w-fit cursor-pointer text-sm text-muted-foreground">이름·추가 제외어</summary>
            <div className="grid gap-3 pt-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cat-name">카테고리 이름 (비우면 첫 키워드)</Label>
                <Input
                  id="cat-name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cat-exclude">추가 제외어 (쉼표로, 이 카테고리만)</Label>
                <Input
                  id="cat-exclude"
                  value={draft.extraExclude}
                  onChange={(e) => setDraft({ ...draft, extraExclude: e.target.value })}
                />
              </div>
            </div>
          </details>
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
        </form>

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
          <StateBox>아직 카테고리가 없어요. 위에 시작 키워드를 넣고 [가져오기]를 눌러 주세요.</StateBox>
        ) : (
          <div className="flex flex-col gap-3 border-t pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="카테고리" className="flex flex-wrap gap-2">
                {categories.map((c) => {
                  const active = c.name === selected?.name;
                  return (
                    <Button
                      key={c.name}
                      size="sm"
                      variant="outline"
                      aria-pressed={active}
                      disabled={busy}
                      className={active ? "border-primary bg-accent font-semibold text-accent-foreground" : ""}
                      onClick={() => {
                        if (!active && confirmLeave()) onSelect(c.name);
                      }}
                    >
                      {c.name}
                    </Button>
                  );
                })}
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                disabled={busy}
                onClick={() => {
                  if (confirmLeave()) void runFetch("all");
                }}
              >
                {fetching === "all" ? "가져오는 중" : "모두 가져오기"}
              </Button>
            </div>
            {selected && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span>시작 키워드 {selected.seeds.join(", ")}</span>
                <span className="tabular-nums">마지막 갱신 {formatTime(selected.updatedAt)}</span>
                {selected.status && selected.status !== "정상" && (
                  <span className="text-destructive">{selected.status}</span>
                )}
                <span className="flex gap-1">
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (confirmLeave()) void runFetch(selected.name);
                    }}
                  >
                    {fetching === selected.name ? "가져오는 중" : "다시 가져오기"}
                  </Button>
                  <Button size="xs" variant="ghost" disabled={busy} onClick={() => openForm(selected)}>
                    수정
                  </Button>
                  <Button size="xs" variant="ghost" disabled={busy} onClick={() => runDelete(selected.name)}>
                    삭제
                  </Button>
                </span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
