/** 상품명용: 띄어쓰기로 잇는다. */
export const toTitleText = (keywords: string[]) => keywords.join(" ");

/** 태그용: 쉼표로 잇는다(공백 없음). */
export const toTagText = (keywords: string[]) => keywords.join(",");

/** 숫자는 k·M 축약 없이 쉼표로(DESIGN.md §5). */
export const formatNumber = (n: number) => n.toLocaleString("ko-KR");
