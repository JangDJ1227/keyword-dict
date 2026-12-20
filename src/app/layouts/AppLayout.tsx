import { NavLink, Outlet } from "react-router";

import {
  ClipboardTextIcon,
  GearSixIcon,
  ListChecksIcon,
  MoonIcon,
  SignOutIcon,
  SunIcon,
  TagIcon,
} from "@phosphor-icons/react";

import { AccessGate } from "@/features/access";
import { isMockMode } from "@/shared/api";
import { Button } from "@/shared/components/ui/button";
import { useTheme } from "@/shared/config/theme";
import { cn } from "@/shared/lib";
import type { Status } from "@/shared/types";

const MENU = [
  { to: "/", label: "카테고리", icon: TagIcon },
  { to: "/candidates", label: "후보 고르기", icon: ListChecksIcon },
  { to: "/results", label: "결과·복사", icon: ClipboardTextIcon },
  { to: "/settings", label: "설정", icon: GearSixIcon },
];

function notice(status: Status) {
  if (isMockMode) return "가짜 데이터 모드예요(브라우저 안). 웹앱 주소(VITE_API_URL)를 넣으면 실제 시트와 연결돼요.";
  if (status.mock)
    return "서버가 샘플 응답(MOCK=1)으로 동작 중이에요. 네이버 키를 넣고 MOCK을 지우면 실제 데이터를 가져와요.";
  if (!status.hasKeys) return "네이버 API 키가 아직 없어요. [가져오기]가 실패해요.";
  if (!status.hasShopKeys) return "네이버 검색(쇼핑) 키가 없어요. 관련 없는 키워드와 브랜드를 자동으로 거르지 못해요.";
  return "";
}

export const AppLayout = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <AccessGate>
      {(status, lock) => (
        <div className="min-h-full md:grid md:grid-cols-[13.5rem_1fr]">
          <aside className="flex flex-col gap-1 border-b bg-card p-3 md:min-h-screen md:border-r md:border-b-0">
            <div className="px-3 pt-1 pb-3 text-lg font-bold">키워드 사전</div>
            <nav aria-label="메뉴" className="flex gap-1 overflow-x-auto md:flex-col">
              {MENU.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2 rounded-md border-l-3 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground hover:bg-muted",
                      isActive && "border-primary bg-accent font-semibold text-accent-foreground",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon aria-hidden="true" weight={isActive ? "fill" : "regular"} className="size-5" />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
            <div className="mt-auto flex items-center gap-1 border-t pt-3">
              <Button variant="ghost" size="icon" aria-label="화면 밝기 바꾸기" onClick={toggleTheme}>
                {theme === "dark" ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
              </Button>
              <Button variant="ghost" size="sm" onClick={lock}>
                <SignOutIcon aria-hidden="true" />
                로그아웃
              </Button>
            </div>
          </aside>
          <main className="flex min-w-0 flex-col gap-4 p-5 md:p-8">
            {notice(status) && (
              <p className="rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning">
                {notice(status)}
              </p>
            )}
            <div>
              <Outlet />
            </div>
          </main>
        </div>
      )}
    </AccessGate>
  );
};
