import type { VolumeRow } from "@/shared/types";

import {
  type Answer,
  type Backends,
  type OnStage,
  PICK_RULES,
  RULES,
  type Section,
  TEXT,
  TEXTS,
  choose,
  cleanSeeds,
  nothingFound,
  objectOf,
  verify,
  volumeData,
} from "./answer-question";
import { normalize } from "./parse-input";

const MAX_PICKS_EACH = 12;

const productsOf = (names: string[], fields: Record<string, object>) =>
  objectOf({ products: { type: "array", items: objectOf({ name: { type: "string", enum: names }, ...fields }) } });

/** AI가 빠뜨리거나 순서를 바꿔도 다른 상품 것을 받지 않게 이름으로만 찾는다. */
const byName = <T extends { name: string }>(products: T[], name: string) =>
  products.find((p) => normalize(p.name) === normalize(name));

const seedsPrompt = (names: string[]) => `${RULES}

할 일: 상품마다 네이버에서 검색량을 찾아볼 시작 키워드를 정한다.
- products에 모든 상품을 하나씩 넣고 name은 [지금 질문]의 글자 그대로 쓴다.
- seeds: 그 상품을 사려는 사람이 네이버에 실제로 칠 만한 짧은 한국어 말 1~5개. 띄어쓰기 없이 쓴다.

[지금 질문]
${JSON.stringify(names)}`;

const picksPrompt = (found: { name: string; rows: VolumeRow[] }[]) => `${RULES}

할 일: 상품마다 그 상품의 찾은 키워드 중에서 쓸 키워드를 picks에 최대 ${MAX_PICKS_EACH}개 고른다.
- products에 모든 상품을 하나씩 넣고 name은 [자료]의 글자 그대로 쓴다. 다른 상품의 키워드를 섞지 않는다.
${PICK_RULES}

[자료]
찾은 키워드(키워드, PC 월 검색량, 모바일 월 검색량, 경쟁):
${found.map((f) => `${JSON.stringify(f.name)}: ${volumeData(f.rows)}`).join("\n")}`;

/** 여러 상품을 한 번에 찾는다. 한 상품이 실패해도 나머지는 그대로 보여 준다. */
export async function searchProducts(
  model: string,
  names: string[],
  backends: Backends,
  onStage: OnStage,
): Promise<Answer> {
  onStage("상품마다 찾을 말 정하는 중");
  const first = await backends.complete<{ products: { name: string; seeds: string[] }[] }>(
    model,
    seedsPrompt(names),
    productsOf(names, { seeds: TEXTS }),
  );

  const sections = names.map((name): Section => ({ name, text: "", keywords: [] }));
  const found: { section: Section; name: string; rows: VolumeRow[] }[] = [];
  let failure: unknown;
  for (const [i, section] of sections.entries()) {
    onStage(`${section.name} 검색량 찾는 중 (${i + 1}/${names.length})`);
    let seeds = cleanSeeds(byName(first.products, section.name)?.seeds ?? []);
    if (seeds.length === 0) seeds = [section.name];
    try {
      const rows = await backends.volumes(seeds);
      if (rows.length > 0) {
        found.push({ section, name: section.name, rows });
        section.steps = { seeds, found: rows.length };
      } else section.text = nothingFound(seeds);
    } catch (err: unknown) {
      failure = err;
      section.error = err instanceof Error ? err.message : "검색량을 찾지 못했습니다.";
    }
  }
  if (sections.every((s) => s.error)) throw failure;
  if (found.length === 0) return { sections, notice: "" };

  onStage("상품마다 고르는 중");
  const second = await backends.complete<{ products: { name: string; reply: string; picks: string[] }[] }>(
    model,
    picksPrompt(found),
    productsOf(
      found.map((f) => f.name),
      { reply: TEXT, picks: TEXTS },
    ),
  );
  const chosen = found.map(({ section, rows }) => {
    const answer = byName(second.products, section.name);
    if (answer) section.text = answer.reply;
    else section.error = "GPT가 이 상품의 답을 빠뜨렸어요.";
    return choose(answer?.picks ?? [], rows, MAX_PICKS_EACH);
  });
  if (chosen.every((rows) => rows.length === 0)) return { sections, notice: "" };

  onStage("API HUB로 유형 확인하는 중");
  const { keywords, notice } = await verify(chosen, backends);
  found.forEach(({ section }, i) => (section.keywords = keywords[i]));
  return { sections, notice };
}
