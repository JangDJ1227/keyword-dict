import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { AccessGate } from "./AccessGate";

describe("AccessGate (가짜 데이터 모드)", () => {
  it("열기 → 내용, 로그아웃 → 다시 로그인 화면", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AccessGate>{(_status, logout) => <button onClick={logout}>안쪽</button>}</AccessGate>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "가짜 데이터로 열기" }));
    await userEvent.click(await screen.findByRole("button", { name: "안쪽" }));
    expect(screen.getByRole("button", { name: "가짜 데이터로 열기" })).toBeInTheDocument();
  });
});
