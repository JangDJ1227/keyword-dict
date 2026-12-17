import { CandidatePicker } from "@/features/candidates";
import { useCategories } from "@/features/categories";
import { StateBox } from "@/shared/components/StateBox";

export default function CandidatesPage() {
  const { data, isPending, isError } = useCategories();
  return (
    <>
      <h1>후보 고르기</h1>
      {isPending ? (
        <StateBox>카테고리 목록을 불러오는 중이에요.</StateBox>
      ) : isError ? (
        <StateBox tone="error">카테고리 목록을 불러오지 못했습니다. 카테고리 화면에서 다시 시도해 주세요.</StateBox>
      ) : (
        <CandidatePicker categories={data.map((c) => ({ name: c.name, count: c.count }))} />
      )}
    </>
  );
}
