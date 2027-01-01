import axios, { isAxiosError } from "axios";

import { ApiError, isMockMode } from "./api-client";
import { mockHelper } from "./mock-helper";

// 이 PC에서 도는 도우미(tools/ai-helper.py). apiClient와 나눠 구글 토큰이 섞여 나가지 않게 한다.
const helperClient = axios.create({
  baseURL: "http://127.0.0.1:8765",
  headers: { "Content-Type": "application/json" }, // 도우미는 정확히 이 값만 받는다
  timeout: 240_000, // 상세페이지 내려받기 + 도우미의 답 제한(120초)보다 길게
});

type HelperReply = { ok: true; data: unknown } | { ok: false; error: string };

export async function callHelper<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  let reply: HelperReply;
  if (isMockMode) {
    reply = await mockHelper(path, body);
  } else {
    try {
      reply = (await helperClient.post<HelperReply>(path, JSON.stringify(body))).data;
    } catch (error: unknown) {
      if (isAxiosError(error) && error.code === "ECONNABORTED")
        throw new ApiError("TIMEOUT", "GPT 답이 너무 늦습니다. 잠시 뒤 다시 보내 주세요.");
      if (isAxiosError(error) && error.response)
        throw new ApiError("HELPER", "도우미가 이 화면의 요청을 받지 않습니다. 도우미가 최신인지 확인해 주세요.");
      throw new ApiError(
        "HELPER_OFF",
        "이 PC의 키워드 상담 도우미에 연결하지 못했습니다. 도우미를 켠 뒤 다시 해 주세요.",
      );
    }
  }
  if (!reply.ok) throw new ApiError("HELPER", reply.error);
  return reply.data as T;
}
