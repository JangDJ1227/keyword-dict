import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { useQueryClient } from "@tanstack/react-query";

import { ApiError, callApi, hasIdToken, isMockMode, setAuthExpiredHandler, setIdToken } from "@/shared/api";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/components/ui/card";
import type { Status } from "@/shared/types";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

let gsiScript: Promise<void> | null = null;
function loadGsi() {
  gsiScript ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScript = null;
      reject(new Error("gsi"));
    };
    document.head.appendChild(script);
  });
  return gsiScript;
}

/** 구글로 로그인하고 서버에서 허용 메일인지 확인한다. 토큰은 메모리에만 있어 새로고침하면 다시 로그인한다. */
export const AccessGate = ({ children }: { children: (status: Status, logout: () => void) => ReactNode }) => {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);

  const login = useCallback(async (token: string) => {
    setBusy(true);
    setError("");
    setIdToken(token);
    try {
      setStatus(await callApi<Status>("status"));
    } catch (err: unknown) {
      setIdToken("");
      setError(err instanceof ApiError ? err.message : "확인하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }, []);

  const logout = useCallback(() => {
    setIdToken("");
    setStatus(null);
    queryClient.clear();
    window.google?.accounts.id.disableAutoSelect(); // 바로 자동 로그인되지 않게
  }, [queryClient]);

  useEffect(
    () =>
      setAuthExpiredHandler(() => {
        setStatus(null);
        queryClient.clear();
        setError("로그인이 만료됐어요. 다시 로그인해 주세요.");
      }),
    [queryClient],
  );

  const showGoogle = !status && !isMockMode && !!CLIENT_ID;
  useEffect(() => {
    if (!showGoogle || !CLIENT_ID) return;
    let cancelled = false;
    loadGsi()
      .then(() => {
        const gsi = window.google?.accounts.id;
        if (cancelled || !gsi || !buttonRef.current) return;
        gsi.initialize({ client_id: CLIENT_ID, callback: (r) => void login(r.credential), auto_select: true });
        gsi.renderButton(buttonRef.current, { theme: "outline", size: "large", text: "signin_with", locale: "ko" });
        gsi.prompt();
      })
      .catch(() => setError("구글 로그인을 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
    return () => {
      cancelled = true;
    };
  }, [showGoogle, login]);

  if (status && hasIdToken()) return children(status, logout);

  return (
    <main className="grid min-h-full place-items-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">키워드 사전</CardTitle>
          <CardDescription>
            {isMockMode ? "가짜 데이터 모드예요. 로그인 없이 열려요." : "허용된 구글 계정으로 로그인해 주세요."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {isMockMode ? (
            <Button disabled={busy} onClick={() => void login("mock")}>
              {busy ? "여는 중" : "가짜 데이터로 열기"}
            </Button>
          ) : CLIENT_ID ? (
            <div ref={buttonRef} className="min-h-11" aria-busy={busy} />
          ) : (
            <p className="text-sm text-destructive">
              빌드 변수 VITE_GOOGLE_CLIENT_ID가 없어요. README의 설정을 확인해 주세요.
            </p>
          )}
          {busy && !isMockMode && <p className="text-sm text-muted-foreground">확인 중</p>}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
};
