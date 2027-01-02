import type {
  Candidate,
  Category,
  DictionaryRow,
  KeywordResult,
  KeywordVerdict,
  MarketLink,
  WordLists,
} from "@/shared/types";

// 웹앱 주소(VITE_API_URL)가 없을 때 쓰는 브라우저 안 가짜 서버. 실제 서버(apps-script/Code.js)와 같은 action 이름·응답 모양.
// shortcut: 어린이 단어·브랜드 판정은 서버 로직의 단순판이다. 실제 판정은 apps-script/logic.js가 기준.

type Body = { action: string; idToken: string } & Record<string, unknown>;
type Env = { ok: boolean; error?: string; code?: string; data?: unknown };

const now = () => new Date().toISOString();

const state = {
  categories: [
    {
      name: "캠핑의자",
      seeds: ["캠핑의자", "릴렉스체어"],
      count: 10,
      extraExclude: [],
      updatedAt: now(),
      status: "정상",
    },
    { name: "텀블러", seeds: ["텀블러", "보온병"], count: 20, extraExclude: ["스타벅스"], updatedAt: null, status: "" },
  ] as Category[],
  candidates: {} as Record<string, Candidate[]>,
  results: [] as KeywordResult[],
  lists: {
    child: [
      "어린이",
      "아동",
      "아기",
      "초등학생",
      "초등",
      "남아",
      "여아",
      "유아",
      "영아",
      "신생아",
      "키즈",
      "베이비",
      "주니어",
      "유치원",
      "아이용",
      "kids",
      "baby",
      "junior",
    ],
    brand: [
      { word: "헬리녹스", kind: "브랜드명" },
      { word: "스탠리", kind: "브랜드명" },
      { word: "체어원", kind: "브랜드상품" },
    ],
  } as WordLists,
};

const SUFFIX = [
  "",
  "추천",
  "경량",
  "접이식",
  "대형",
  "1인용",
  "아이용",
  "휴대용",
  "세트",
  "NB530",
  "500ml",
  "키즈",
  "헬리녹스",
  "가성비",
];

function hash(s: string) {
  let h = 7;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 100_003;
  return h;
}

function makeCandidates(cat: Category): { rows: Candidate[]; removedChild: number } {
  const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
  const exclude = [...state.lists.child, ...cat.extraExclude].map(norm);
  const seen = new Set<string>();
  const rows: Candidate[] = [];
  let removedChild = 0;
  for (const seed of cat.seeds)
    for (const suf of SUFFIX) {
      const keyword = suf.length > 2 && /^[A-Z0-9]/.test(suf) ? `${seed} ${suf}` : `${suf}${seed}`;
      if (seen.has(keyword)) continue;
      seen.add(keyword);
      if (exclude.some((w) => norm(keyword).includes(w))) {
        removedChild++;
        continue;
      }
      const h = hash(keyword);
      const pc = suf === "" ? 18_200 : (h % 60) * 90 + 5;
      const mobile = suf === "" ? 96_400 : (h % 97) * 410 + 5;
      const fit = /500ml/i.test(keyword) ? "부적합" : "적합"; // 서버는 분류 사전의 쇼핑 분류로 판별한다
      const brandHit = state.lists.brand.find((b) => norm(keyword).includes(norm(b.word)));
      const brand = brandHit
        ? brandHit.kind
        : /[a-z]+\d+|\d+[a-z]+/i.test(keyword) && !/\d+ml/i.test(keyword)
          ? "품번"
          : "";
      rows.push({
        keyword,
        pc,
        mobile,
        total: pc + mobile,
        comp: (["낮음", "중간", "높음"] as const)[h % 3],
        brand,
        fit,
        path: fit === "적합" ? `예시>${cat.name}` : "예시>다른 분류",
        type: (["쇼핑형", "검색형", "미확인"] as const)[h % 3],
        selected: false,
      });
    }
  rows.sort((a, b) => b.total - a.total);
  rows
    .filter((r) => r.brand === "" && r.fit === "적합" && r.type === "쇼핑형")
    .slice(0, cat.count)
    .forEach((r) => (r.selected = true));
  return { rows, removedChild };
}

/** 긴 목록과 나눠 받는 화면을 볼 수 있게 대분류마다 중분류 3개, 15,000줄씩 만든다. */
const MOCK_MIDS = ["예시 중분류 1", "예시 중분류 2", "예시 중분류 3"];
const MOCK_ROWS = 15_000;

function makeDictionary(top: string, mids: string[]) {
  const paths = mids.flatMap((mid) => ["과일>귤", "과일>사과", "과일", "채소>감자"].map((p) => `${top}>${mid}>${p}`));
  const rows = Array.from({ length: MOCK_ROWS * mids.length }, (_, i): DictionaryRow => [
    `${mids[Math.floor((i % paths.length) / 4)]} 키워드${i + 1}`,
    i % paths.length,
    400_000 - i * 10,
    i % 3 ? "쇼핑형" : "검색형",
    i % 5 ? 0 : 1,
    i % 7 ? 1 : 0,
  ]);
  const markets = ["쿠팡", "11번가", "톡스토어", "롯데온", "G마켓", "옥션"].map((name) => ({
    name,
    links: mids.flatMap((): MarketLink[] => [
      ["1001", "예시>과일>귤", "이름 같음"],
      ["1002", "예시>과일>사과", "비슷함"],
      null,
      null,
    ]),
  }));
  return { paths, codes: mids.flatMap(() => ["50000001", "50000002", "", "50000004"]), markets, rows };
}

/** 가짜 상담 표. 방금 확인·전에 확인·클릭 적음·확인 못 함과 아주 긴 키워드를 한 번에 볼 수 있다. {}에는 찾은 말이 들어간다. */
const MIN = 0.27;
const AI_ROWS: [string, number, number, string, string, Omit<KeywordVerdict, "keyword" | "category" | "min">][] = [
  ["{}", 11_110, 55_550, "높음", "예시 분류>예시 {}", ok("now", 1.62)],
  ["예시 대용량{}", 980, 7_650, "낮음", "예시 분류>예시 {}", ok("saved", 0.84)],
  ["예시 새로나온{}", 700, 6_000, "중간", "", no("", null, "API HUB로 확인하지 못함")],
  ["예시 손잡이{}", 1_230, 4_560, "중간", "예시 분류>예시 {}", ok("now", 0.31)],
  ["예시 {}세척법", 320, 2_220, "낮음", "예시 분류>예시 세척용품", no("now", 0.05, "쇼핑 클릭이 적음")],
  ["예시로만든아주아주긴손잡이달린대용량스테인리스보온보냉{}세트", 5, 5, "", "", no("", null, "검색량이 너무 적음")],
];

function ok(source: "now" | "saved", score: number) {
  return { type: "쇼핑형", source, score, reason: "", checkedAt: source === "saved" ? "2026-12-20T00:00:00.000Z" : "" };
}
function no(source: "now" | "", score: number | null, reason: string) {
  return { type: "미확인", source, score, reason, checkedAt: "" };
}

/** 가짜 도우미도 같은 키워드를 고르도록 함께 쓴다. */
export const mockKeywords = (base: string) => AI_ROWS.map(([name]) => name.replace("{}", base));

let hubUsed = 14;
const hub = () => ({ used: hubUsed, limit: 500 });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mockServer(body: Body): Promise<Env> {
  await wait(200);
  if (!body.idToken) return { ok: false, code: "AUTH", error: "로그인해 주세요." };
  const name = String(body.name ?? "");
  switch (body.action) {
    case "status":
      return { ok: true, data: { mock: true, hasKeys: false } };
    case "categories":
      return { ok: true, data: state.categories };
    case "saveCategory": {
      const cat = body.category as Category;
      const prev = String(body.prevName ?? cat.name);
      const i = state.categories.findIndex((c) => c.name === prev);
      if (i >= 0) state.categories[i] = { ...state.categories[i], ...cat };
      else state.categories.push({ ...cat, updatedAt: null, status: "" });
      return { ok: true, data: null };
    }
    case "deleteCategory":
      state.categories = state.categories.filter((c) => c.name !== name);
      delete state.candidates[name];
      state.results = state.results.filter((r) => r.name !== name);
      return { ok: true, data: null };
    case "fetch": {
      const targets = name === "all" ? state.categories : state.categories.filter((c) => c.name === name);
      let count = 0;
      let removedChild = 0;
      for (const cat of targets) {
        const made = makeCandidates(cat);
        state.candidates[cat.name] = made.rows;
        count += made.rows.length;
        removedChild += made.removedChild;
        cat.updatedAt = now();
        cat.status = "정상";
      }
      return { ok: true, data: { count, removedChild, unchecked: 0, noBase: [], failed: [] } };
    }
    case "dictionaryIndex":
      return {
        ok: true,
        data: ["식품", "생활/건강"].flatMap((top) => MOCK_MIDS.map((mid) => ({ top, name: mid, count: MOCK_ROWS }))),
      };
    case "dictionary":
      await wait(800);
      return { ok: true, data: makeDictionary(String(body.top), body.mids as string[]) };
    case "candidates":
      return { ok: true, data: state.candidates[name] ?? [] };
    case "saveSelection": {
      const keywords = body.keywords as string[];
      const rows = state.candidates[name] ?? [];
      rows.forEach((r) => (r.selected = keywords.includes(r.keyword)));
      const picked = rows.filter((r) => r.selected).map((r) => r.keyword);
      const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : picked.join(" ");
      const result = { name, title, tags: picked.join(","), count: picked.length, createdAt: now() };
      state.results = [...state.results.filter((r) => r.name !== name), result];
      return { ok: true, data: result };
    }
    case "results":
      return { ok: true, data: state.results };
    case "lists":
      return { ok: true, data: state.lists };
    case "saveLists":
      state.lists = body.lists as WordLists;
      return { ok: true, data: null };
    case "aiHub":
      return { ok: true, data: hub() };
    case "aiVolumes": {
      await wait(800);
      const base = (body.seeds as string[])[0];
      // 상품 이름에 "오류"를 넣으면 그 상품만 실패한 모습을 볼 수 있다
      if (base.includes("오류")) return { ok: false, code: "NAVER", error: "예시 오류: 네이버가 응답하지 않았습니다." };
      const names = mockKeywords(base);
      return {
        ok: true,
        data: {
          rows: AI_ROWS.map(([, pc, mobile, competition], i) => ({ keyword: names[i], pc, mobile, competition })),
        },
      };
    }
    case "aiDetails": {
      await wait(1200);
      const groups = body.groups as { keyword: string }[][];
      hubUsed += groups.length * 3;
      const verdicts = groups.map((g) =>
        g.map(({ keyword }, i): KeywordVerdict => {
          const [, pc, mobile, , category, verdict] = AI_ROWS[i % AI_ROWS.length];
          const calc = {
            now: {
              ref: "예시기준",
              clicks: (pc + mobile) * (verdict.score ?? 0) * 0.05,
              refClicks: 1_000,
              refTotal: 20_000,
            },
            saved: { ref: "예시기준" },
            "": null,
          }[verdict.source];
          return { keyword, category: category.replace("{}", g[0].keyword), min: MIN, ...verdict, calc };
        }),
      );
      return { ok: true, data: { groups: verdicts, hub: hub(), notice: "" } };
    }
    default:
      return { ok: false, code: "ACTION", error: `알 수 없는 요청: ${body.action}` };
  }
}
