import axios, { isAxiosError } from "axios";

import { mockServer } from "./mock-server";

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const API_URL = import.meta.env.VITE_API_URL as string | undefined;

/** 웹앱 주소가 없으면 브라우저 안의 가짜 서버를 쓴다(디자인·개발 단계). */
export const isMockMode = !API_URL;

// [Conflict] DQ-04 ↔ Apps Script 백엔드: 쿠키·CSRF를 쓸 수 없어 구글 ID 토큰을 요청 본문에 싣는다.
// 토큰은 메모리에만 둔다(Web Storage 저장 금지). 새로고침하거나 만료되면 다시 로그인한다.
let idToken = "";
let onAuthExpired = () => {};
export const setIdToken = (value: string) => {
  idToken = value;
};
export const hasIdToken = () => idToken !== "";
export const setAuthExpiredHandler = (handler: () => void) => {
  onAuthExpired = handler;
};

// [Conflict] FB-06 ↔ text/plain POST: Apps Script는 CORS 사전 요청(OPTIONS)을 못 받아서 text/plain으로 보낸다.
export const apiClient = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "text/plain;charset=utf-8" },
  timeout: 330_000, // Apps Script 실행 한도(6분) 안쪽
});

interface Envelope {
  ok: boolean;
  error?: string;
  code?: string;
  data?: unknown;
}

/** 서버 action 하나를 부른다. 서버는 오류도 200 + {ok:false}로 돌려주므로 여기서 오류로 바꾼다. */
export async function callApi<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const body = { action, idToken, ...payload };
  let env: Envelope;
  if (isMockMode) {
    env = await mockServer(body);
  } else {
    try {
      const res = await apiClient.post<unknown>("", JSON.stringify(body));
      env = toEnvelope(res.data);
    } catch (error: unknown) {
      if (isAxiosError(error) && error.code === "ECONNABORTED")
        throw new ApiError("TIMEOUT", "서버 응답이 너무 늦습니다. 잠시 뒤 다시 해 주세요.");
      throw new ApiError("NETWORK", "서버에 연결하지 못했습니다. 인터넷 연결이나 웹앱 주소를 확인해 주세요.");
    }
  }
  if (!env.ok && env.code === "AUTH" && idToken) {
    idToken = "";
    onAuthExpired();
  }
  if (!env.ok) throw new ApiError(env.code ?? "SERVER", env.error ?? "요청에 실패했습니다.");
  return env.data as T;
}

function toEnvelope(data: unknown): Envelope {
  if (data && typeof data === "object" && "ok" in data) return data as Envelope;
  // JSON이 아닌 응답 = Apps Script 오류 화면이나 로그인 화면
  return {
    ok: false,
    code: "BAD_RESPONSE",
    error: "서버가 이상한 응답을 보냈습니다. 웹앱 배포 설정(액세스: 모든 사용자)을 확인해 주세요.",
  };
}
