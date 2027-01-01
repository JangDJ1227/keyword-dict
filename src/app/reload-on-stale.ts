const KEY = "reloaded-at";

/** 배포로 옛 화면 파일이 지워졌으면 새로고침해 새 화면을 받는다. 1분 안에 또 실패하면 오류를 그대로 보여 준다(무한 새로고침 방지). */
export const reloadOnStale = (event: Event, reload = () => window.location.reload()) => {
  if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return;
  sessionStorage.setItem(KEY, String(Date.now()));
  event.preventDefault();
  reload();
};
