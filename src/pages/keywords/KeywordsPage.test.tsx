import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { callApi } from "@/shared/api";
import { mockServer } from "@/shared/api/mock-server";

import KeywordsPage from "./KeywordsPage";

vi.mock("@/shared/api", async (original) => ({ ...(await original<object>()), callApi: vi.fn() }));

beforeEach(() => {
  vi.mocked(callApi).mockImplementation(async (action, payload) => {
    const res = await mockServer({ action, idToken: "t", ...payload });
    return structuredClone(res.data);
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <KeywordsPage />
    </QueryClientProvider>,
  );
});
afterEach(() => vi.restoreAllMocks());

it("키워드만 넣고 가져오면 그 후보가 바로 나오고, 저장 안 한 체크는 옮기기 전에 묻는다", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  await screen.findByRole("button", { name: "텀블러" });
  await userEvent.type(screen.getByLabelText(/시작 키워드/), "도마, 캠핑도마");
  await userEvent.click(screen.getByRole("button", { name: "가져오기" }));

  const box = await screen.findByRole("checkbox", { name: "도마 선택" }, { timeout: 4000 });
  await waitFor(() => expect(screen.getByRole("button", { name: "도마" })).toBeEnabled());
  expect(screen.getByRole("button", { name: "도마" })).toHaveAttribute("aria-pressed", "true");
  expect(confirm).not.toHaveBeenCalled();

  await userEvent.click(box);
  await userEvent.click(screen.getByRole("button", { name: "텀블러" }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "도마" })).toHaveAttribute("aria-pressed", "true");

  confirm.mockReturnValue(true);
  await userEvent.click(screen.getByRole("button", { name: "텀블러" }));
  expect(screen.getByRole("button", { name: "텀블러" })).toHaveAttribute("aria-pressed", "true");
});
