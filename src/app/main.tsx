import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

import { QueryClientProvider } from "@tanstack/react-query";

import { StateBox } from "@/shared/components/StateBox";
import { Toaster } from "@/shared/components/ui/sonner";
import { applyThemeClass, readStoredTheme } from "@/shared/config/theme";

import { queryClient } from "./providers/query-client";
import { reloadOnStale } from "./reload-on-stale";
import { AppRouter } from "./router";
import "./styles/index.css";

applyThemeClass(readStoredTheme());
window.addEventListener("vite:preloadError", (event) => reloadOnStale(event));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<StateBox>화면을 불러오는 중이에요.</StateBox>}>
        <AppRouter />
      </Suspense>
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  </StrictMode>,
);
