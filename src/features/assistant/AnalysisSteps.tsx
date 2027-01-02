import type { ReactNode } from "react";

import type { AiKeyword, ProductInfo } from "@/shared/types";

import type { Steps } from "./answer-question";
import { scoreLine } from "./evidence";

interface Props {
  steps: Steps;
  rows: AiKeyword[];
  read?: ProductInfo;
}

/** 답 하나가 나온 순서와 키워드별 점수 계산. AI가 한 일과 네이버에서 조회한 값을 나눠 적는다. */
export const AnalysisSteps = ({ steps, rows, read }: Props) => {
  const count = (source: AiKeyword["source"]) => rows.filter((r) => r.source === source).length;
  const min = rows.find((r) => r.source)?.min;
  const parts: [string, string, ReactNode][] = [
    ["찾을 말 정하기", "GPT", steps.seeds.join(", ")],
    ["검색량 조회", "네이버 검색광고", `연관 키워드 ${steps.found}개를 찾았어요.`],
    [
      "상품에 맞는 것 고르기",
      "GPT",
      `${steps.found}개 중 ${rows.length}개를 골랐어요. 다른 상품이나 다른 회사의 브랜드 이름은 빼게 했어요.`,
    ],
    [
      "유형 확인",
      "네이버 API HUB",
      `방금 확인 ${count("now")}개, 전에 확인한 값 ${count("saved")}개, 확인 못 함 ${count("")}개`,
    ],
  ];
  if (read)
    parts.unshift(["상품 읽기", "GPT", `상세페이지의 글과 이미지 ${read.image_count}장에서 상품의 특징을 정리했어요.`]);

  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer py-1 font-medium text-muted-foreground">분석 과정과 점수 계산</summary>
      <div className="mt-1 flex max-w-[80ch] flex-col gap-4">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          {parts.map(([title, who, text]) => (
            <li key={title}>
              <b className="font-semibold">{title}</b> <span className="text-muted-foreground">({who})</span>
              <div className="wrap-anywhere">{text}</div>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2">
          <h4 className="font-semibold">점수 계산</h4>
          <p>
            최근 30일 쇼핑 클릭을 월 검색량으로 나누고, 같은 분야 기준 키워드의 값으로 다시 나눠요. 기준 키워드가 1이고
            {min !== undefined && ` ${min} 이상이면 쇼핑형이에요.`} 쇼핑 클릭은 실제 횟수가 아니라 네이버가 주는
            상대값이에요. 판매량이나 경쟁 정도를 뜻하지 않고, 검색량이 아주 적으면 점수가 지나치게 높을 수 있어요.
          </p>
          <dl className="flex flex-col gap-2">
            {rows.map((r) => (
              <div key={r.keyword}>
                <dt className="font-medium wrap-anywhere">{r.keyword}</dt>
                <dd className="wrap-anywhere text-muted-foreground tabular-nums">{scoreLine(r)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </details>
  );
};
