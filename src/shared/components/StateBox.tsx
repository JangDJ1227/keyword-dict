import type { ReactNode } from "react";

/** 데이터 화면의 Empty·Loading·Error 상태(DESIGN.md §6). */
export const StateBox = ({ tone = "muted", children }: { tone?: "muted" | "error"; children: ReactNode }) => (
  <div
    role={tone === "error" ? "alert" : "status"}
    className={
      tone === "error"
        ? "rounded-md border border-destructive/30 bg-card p-4 text-sm text-destructive"
        : "rounded-md border border-dashed bg-card p-4 text-sm text-muted-foreground"
    }
  >
    {children}
  </div>
);
