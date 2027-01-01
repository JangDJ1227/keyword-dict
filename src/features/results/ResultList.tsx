import { useQuery } from "@tanstack/react-query";

import { ApiError } from "@/shared/api";
import { CopyButtons } from "@/shared/components/CopyButtons";
import { StateBox } from "@/shared/components/StateBox";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/components/ui/card";

import { listResults, resultKeys } from "./results.api";

/** 카테고리별로 저장한 키워드를 바로 복사한다. */
export const ResultList = () => {
  const { data, isPending, isError, error, refetch } = useQuery({ queryKey: resultKeys.all, queryFn: listResults });

  if (isPending) return <StateBox>저장한 결과를 불러오는 중이에요.</StateBox>;
  if (isError)
    return (
      <StateBox tone="error">
        {error instanceof ApiError ? error.message : "결과를 불러오지 못했습니다."}{" "}
        <Button variant="link" onClick={() => void refetch()}>
          다시 시도
        </Button>
      </StateBox>
    );
  if (data.length === 0)
    return <StateBox>아직 저장한 결과가 없어요. 키워드 고르기 화면에서 키워드를 고르고 [저장]을 눌러 주세요.</StateBox>;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {data.map((r) => (
        <Card key={r.name}>
          <CardHeader>
            <CardTitle>{r.name}</CardTitle>
            <CardDescription className="tabular-nums">
              {r.count}개 · {new Date(r.createdAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* 태그용은 쉼표로만 나뉘어 있어 키워드 안의 띄어쓰기를 지킨다 */}
            <CopyButtons keywords={r.tags ? r.tags.split(",") : []} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
