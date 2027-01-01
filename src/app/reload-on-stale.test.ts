import { expect, it, vi } from "vitest";

import { reloadOnStale } from "./reload-on-stale";

it("옛 파일을 못 찾으면 한 번만 새로고침한다", () => {
  sessionStorage.clear();
  const reload = vi.fn();
  const first = new Event("vite:preloadError", { cancelable: true });
  const second = new Event("vite:preloadError", { cancelable: true });
  reloadOnStale(first, reload);
  reloadOnStale(second, reload);
  expect(reload).toHaveBeenCalledTimes(1);
  expect([first.defaultPrevented, second.defaultPrevented]).toEqual([true, false]);
});
