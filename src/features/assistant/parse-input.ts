export const MAX_PRODUCTS = 5;

/** 글에 든 첫 상품 주소와 주소 개수. */
export function findLink(text: string) {
  const links = (text.match(/https?:\/\/[^\s<>"']+/gi) ?? []).map((url) => url.replace(/[),.]+$/, ""));
  return { link: links[0] as string | undefined, count: links.length };
}

/** 쉼표나 줄바꿈으로 나눈 상품 이름. 띄어쓰기만 다른 이름은 하나로 본다. */
export function parseProducts(text: string) {
  const names = text
    .split(/[,，、\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
  return names.filter((name, i) => names.findIndex((n) => normalize(n) === normalize(name)) === i);
}

export const normalize = (s: string) => s.replace(/\s/g, "").toLowerCase();
