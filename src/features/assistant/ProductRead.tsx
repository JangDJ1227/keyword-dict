import type { ProductInfo } from "@/shared/types";

const PARTS = [
  ["구조와 기능", "features"],
  ["소재", "materials"],
  ["크기·무게·용량", "sizes"],
  ["쓰는 곳", "uses"],
  ["쓰는 사람", "audience"],
  ["상세페이지 순서", "sections"],
  ["적혀 있지 않거나 어긋나는 것", "unclear"],
] as const;

/** 상세페이지에서 읽은 내용. 잘못 읽었는지 사용자가 확인할 수 있게 한다. */
export const ProductRead = ({ product }: { product: ProductInfo }) => (
  <section aria-label="읽은 내용" className="flex max-w-[70ch] flex-col gap-1 rounded-md border bg-background p-3">
    <h3 className="font-semibold wrap-anywhere">{product.name || product.kind || "상품 이름을 찾지 못했어요"}</h3>
    <p className="text-sm wrap-anywhere">{product.summary}</p>
    <details className="text-sm">
      <summary className="w-fit py-1 font-medium text-muted-foreground">
        읽은 내용 모두 보기 (상세 이미지 {product.image_count}장)
      </summary>
      <dl className="mt-1 flex flex-col gap-2">
        {PARTS.filter(([, key]) => product[key].length > 0).map(([label, key]) => (
          <div key={key} className="grid gap-x-3 sm:grid-cols-[9rem_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>
              <ul className="wrap-anywhere">
                {product[key].map((text, i) => (
                  <li key={i}>{text}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  </section>
);
