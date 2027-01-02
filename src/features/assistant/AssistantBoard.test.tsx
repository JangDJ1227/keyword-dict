import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import { ApiError, callApi, callHelper } from "@/shared/api";

import { AssistantBoard } from "./AssistantBoard";
import { product, unverified, verdict } from "./test-data";

vi.mock("@/shared/api", async (original) => ({
  ...(await original<object>()),
  callApi: vi.fn(),
  callHelper: vi.fn(),
}));

const connected = { installed: true, connected: true, models: [{ id: "g", label: "예시 G" }] };
const helper = vi.fn<(path: string) => Promise<unknown>>();
const complete = vi.fn<(body: { model: string; prompt: string; schema: object }) => Promise<unknown>>();
const server = vi.fn<(action: string, payload?: Record<string, unknown>) => Promise<unknown>>();

const readProduct = vi.fn<(body: unknown) => Promise<unknown>>();

const picksOrSeeds = async ({ schema }: { schema: object }) => {
  const text = JSON.stringify(schema);
  const names = /"enum":(\[.*?\])/.exec(text);
  const one = text.includes('"picks"') ? { reply: "<b>굵게</b>", picks: ["컵", "잔"] } : { reply: "", seeds: ["컵"] };
  return names ? { products: (JSON.parse(names[1]) as string[]).map((name) => ({ name, ...one })) } : one;
};

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  helper.mockReset().mockResolvedValue(connected);
  complete.mockReset().mockImplementation(picksOrSeeds);
  readProduct.mockReset().mockResolvedValue(product);
  server.mockReset().mockImplementation(async (action, payload) => {
    if (action === "aiHub") return { used: 100, limit: 500 };
    if (action === "aiVolumes")
      return {
        rows: [
          { keyword: "컵", pc: 10, mobile: 20, competition: "낮음" },
          { keyword: "잔", pc: 1, mobile: 2, competition: "" },
        ],
      };
    const groups = (payload as { groups: { keyword: string }[][] }).groups;
    return {
      groups: groups.map((g) => g.map((r) => verdict(r.keyword, r.keyword === "잔" ? unverified : {}))),
      hub: { used: 101, limit: 500 },
      notice: "",
    };
  });
  vi.mocked(callApi).mockImplementation((action, payload) => server(action, payload));
  vi.mocked(callHelper).mockImplementation((path, body) =>
    path === "/complete"
      ? complete(body as Parameters<typeof complete>[0])
      : path === "/product"
        ? readProduct(body)
        : helper(path),
  );
});

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AssistantBoard />
    </QueryClientProvider>,
  );
const field = () => screen.findByRole("textbox", { name: "상담할 내용" });

it("한글 조합 중 Enter와 Shift+Enter는 보내지 않고, Enter만 보낸다", async () => {
  open();
  const box = await field();
  await userEvent.type(box, "컵{Shift>}{Enter}{/Shift}팔아요");
  fireEvent.keyDown(box, { key: "Enter", isComposing: true });
  fireEvent.keyDown(box, { key: "Enter", keyCode: 229 });
  expect(complete).not.toHaveBeenCalled();
  await userEvent.type(box, "{Enter}");
  expect(complete.mock.calls[0][0].model).toBe("g");
  expect(complete.mock.calls[0][0].prompt).toContain(JSON.stringify("컵\n팔아요"));
});

it("실패해도 쓴 말이 남고, 다시 보내면 답이 온다. AI 글은 HTML로 바꾸지 않는다", async () => {
  complete.mockRejectedValueOnce(new ApiError("HELPER", "일부러 낸 오류"));
  open();
  await userEvent.type(await field(), "컵 팔아요{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent("일부러 낸 오류");
  expect(screen.getByRole("heading", { name: "컵 팔아요" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "다시 보내기" }));
  expect(await screen.findByText("<b>굵게</b>")).toBeInTheDocument();
  expect(screen.getAllByRole("heading", { name: "컵 팔아요" })).toHaveLength(1);
});

it("멈춘 뒤 늦게 온 답은 버리고 네이버도 부르지 않는다", async () => {
  let finish: (value: unknown) => void = () => {};
  complete.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  open();
  await userEvent.type(await field(), "컵{Enter}");
  await userEvent.click(await screen.findByRole("button", { name: "멈추기" }));
  finish({ reply: "늦은 답", seeds: ["컵"] });
  await waitFor(() => expect(server.mock.calls.filter(([a]) => a === "aiHub")).toHaveLength(2)); // 끝까지 처리된 뒤
  expect(screen.getByText(/멈췄어요/)).toBeInTheDocument();
  expect(server.mock.calls.some(([a]) => a === "aiVolumes")).toBe(false);
});

it("고른 키워드가 모이고, 빼고, 복사된다. 쇼핑형 모두 선택은 확인된 것만 고른다", async () => {
  const user = userEvent.setup();
  open();
  await user.type(await field(), "컵{Enter}");
  const cup = await screen.findByRole("checkbox", { name: "컵 선택" });
  const glass = screen.getByRole("checkbox", { name: "잔 선택" });
  expect(cup).not.toBeChecked();
  expect(screen.getByRole("row", { name: /잔/ })).toHaveTextContent("API HUB로 확인하지 못함");
  await user.click(screen.getByRole("button", { name: "쇼핑형 모두 선택" }));
  await waitFor(() => expect(cup).toBeChecked());
  expect(glass).not.toBeChecked();
  await user.click(glass);
  await screen.findByRole("button", { name: "잔 빼기" });
  await user.click(screen.getAllByRole("button", { name: "복사" })[1]);
  expect(await navigator.clipboard.readText()).toBe("컵,잔");
  await user.click(screen.getByRole("button", { name: "컵 빼기" }));
  await waitFor(() => expect(cup).not.toBeChecked());
});

it("여러 상품은 5개까지 받고, 고르고 복사하는 것이 상품마다 따로다", async () => {
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole("button", { name: /여러 상품/ }));
  const box = screen.getByRole("textbox", { name: "찾을 상품 이름" });
  await user.type(box, "가,나,다,라,마,바{Enter}");
  expect(screen.getByRole("alert")).toHaveTextContent("5개까지예요. 지금 6개");
  expect(complete).not.toHaveBeenCalled();
  await user.clear(box);
  await user.type(box, "가방, 건조대{Enter}");

  const bag = within(await screen.findByRole("region", { name: "가방" }));
  const rack = within(screen.getByRole("region", { name: "건조대" }));
  await user.click(bag.getByRole("checkbox", { name: "컵 선택" }));
  await user.click(rack.getByRole("checkbox", { name: "잔 선택" }));
  const picked = within(await screen.findByRole("region", { name: "건조대 고른 키워드" }));
  await user.click(picked.getAllByRole("button", { name: "복사" })[0]);
  expect(await navigator.clipboard.readText()).toBe("잔");
  expect(rack.getByRole("checkbox", { name: "컵 선택" })).not.toBeChecked();
});

it("링크가 막히면 캡처를 붙여 넣어 이어 가고, 다음 질문에도 읽은 내용이 들어간다", async () => {
  const user = userEvent.setup();
  readProduct.mockRejectedValueOnce(new ApiError("HELPER", "이 사이트가 막았습니다"));
  open();
  await user.type(await field(), "https://shop.example/1{Enter}");
  const form = await screen.findByRole("form", { name: "상세페이지 붙여 넣기" });
  expect(readProduct).toHaveBeenCalledWith({ model: "g", url: "https://shop.example/1" });
  fireEvent.paste(form, { clipboardData: { files: [new File(["abc"], "a.png", { type: "image/png" })] } });
  await screen.findByRole("img", { name: "캡처 1" });
  await user.click(screen.getByRole("button", { name: "이 내용으로 계속" }));
  expect(await screen.findByRole("region", { name: "읽은 내용" })).toHaveTextContent("읽은 텀블러");
  expect(readProduct).toHaveBeenLastCalledWith({ model: "g", text: "", images: [btoa("abc")] });
  expect(screen.getByRole("heading", { name: "https://shop.example/1" })).toBeInTheDocument();

  await screen.findByRole("checkbox", { name: "컵 선택" });
  complete.mockClear();
  await user.type(await field(), "더 찾아 줘{Enter}");
  await waitFor(() => expect(complete).toHaveBeenCalled());
  expect(complete.mock.calls[0][0].prompt).toContain("읽은 텀블러");
  expect(readProduct).toHaveBeenCalledTimes(2);
});

it("도우미가 꺼져 있으면 켜는 법이, 로그인 전이면 로그인 버튼이 나온다", async () => {
  helper.mockRejectedValueOnce(new ApiError("HELPER_OFF", "꺼짐"));
  helper.mockResolvedValue({ ...connected, connected: false });
  open();
  expect(await screen.findByText(/도우미가 꺼져 있어요/)).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "다시 확인" }));
  await userEvent.click(await screen.findByRole("button", { name: "ChatGPT 로그인" }));
  expect(helper).toHaveBeenCalledWith("/login");
  expect(await screen.findByText(/저절로 바뀌어요/)).toBeInTheDocument();
});

it("서버에 상담 기능이 없으면 준비 안내가 나온다", async () => {
  server.mockRejectedValue(new ApiError("ACTION", "알 수 없는 요청: aiHub"));
  open();
  expect(await screen.findByText(/아직 서버에 연결되지 않았습니다/)).toBeInTheDocument();
});
