import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import { ApiError, callApi } from "@/shared/api";

import { DictionaryBrowser } from "./DictionaryBrowser";

vi.mock("@/shared/api", async (original) => ({ ...(await original<object>()), callApi: vi.fn() }));

const calls: string[][] = [];
let failOnce = "";

beforeEach(() => {
  calls.length = 0;
  failOnce = "";
  vi.mocked(callApi).mockImplementation((action, payload) => {
    if (action === "dictionaryIndex")
      return Promise.resolve(["공구", "욕실"].map((name) => ({ top: "생활/건강", name, count: 15_000 })));
    const [mid] = payload?.mids as string[];
    calls.push(payload?.mids as string[]);
    if (mid === failOnce) {
      failOnce = "";
      return Promise.reject(new ApiError("SERVER", "잠깐 실패"));
    }
    return Promise.resolve({
      paths: [`생활/건강>${mid}`],
      codes: [""],
      markets: [],
      rows: [[`${mid} 키워드`, 0, 10, "쇼핑형", 0, 1]],
    });
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DictionaryBrowser />
    </QueryClientProvider>,
  );
});

it("중분류를 고르면 그것만 받는다", async () => {
  await userEvent.click(screen.getByRole("button", { name: "생활/건강" }));
  await userEvent.selectOptions(await screen.findByLabelText("중분류"), "욕실");
  expect(await screen.findByText("욕실 키워드")).toBeInTheDocument();
  expect(calls).toEqual([["욕실"]]);
});

it("전체는 차례대로 받고, 중간에 실패하면 받은 것을 남기고 거기서 이어 받는다", async () => {
  failOnce = "욕실";
  await userEvent.click(screen.getByRole("button", { name: "생활/건강" }));
  await userEvent.click(await screen.findByRole("button", { name: /전체 불러오기/ }));
  const retry = await screen.findByRole("button", { name: "다시 시도" });
  expect(screen.getByText("공구 키워드")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "모두 복사" })).toBeDisabled();
  await userEvent.click(retry);
  expect(await screen.findByText("욕실 키워드")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "모두 복사" })).toBeEnabled();
  expect(calls).toEqual([["공구"], ["욕실"], ["욕실"]]);
});
