import { useState } from "react";

import { CandidatePicker } from "@/features/candidates";
import { CategoryManager, useCategories } from "@/features/categories";

export default function KeywordsPage() {
  const { data = [] } = useCategories();
  const [name, setName] = useState("");
  const [dirty, setDirty] = useState(false); // 저장 안 한 체크가 있는지

  // 고른 것이 없거나 지워졌으면 가장 최근에 가져온 카테고리를 연다
  const selected =
    data.find((c) => c.name === name) ??
    [...data].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0];

  const confirmLeave = () => !dirty || window.confirm("저장하지 않은 선택이 있어요. 계속하면 사라져요. 계속할까요?");

  return (
    <>
      <h1>키워드 고르기</h1>
      <div className="flex flex-col gap-5">
        <CategoryManager selected={selected} onSelect={setName} confirmLeave={confirmLeave} />
        {selected && (
          <CandidatePicker key={selected.name} name={selected.name} target={selected.count} onDirtyChange={setDirty} />
        )}
      </div>
    </>
  );
}
