import { type FormEvent, type ReactNode, useState } from "react";

import { useQueryClient } from "@tanstack/react-query";

import { ApiError, callApi, hasPasscode, isMockMode, setPasscode } from "@/shared/api";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import type { Status } from "@/shared/types";

/** 접속 비밀번호를 받아 서버에서 확인한다. 비밀번호는 메모리에만 있어 새로고침하면 다시 묻는다. */
export const AccessGate = ({ children }: { children: (status: Status, lock: () => void) => ReactNode }) => {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setPasscode(value);
    try {
      setStatus(await callApi<Status>("status"));
    } catch (err: unknown) {
      setPasscode("");
      setError(err instanceof ApiError ? err.message : "확인하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const lock = () => {
    setPasscode("");
    setValue("");
    setStatus(null);
    queryClient.clear();
  };

  if (status && hasPasscode()) return children(status, lock);

  return (
    <main className="grid min-h-full place-items-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">키워드 사전</CardTitle>
          <CardDescription>
            {isMockMode ? "가짜 데이터 모드예요. 아무 글자나 넣으면 열려요." : "접속 비밀번호를 넣어 주세요."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
            <Label htmlFor="pass">접속 비밀번호</Label>
            <Input
              id="pass"
              type="password"
              autoComplete="current-password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || !value}>
              {busy ? "확인 중" : "열기"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
};
