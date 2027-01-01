import { lazy } from "react";
import { Navigate, createHashRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AppLayout } from "./layouts/AppLayout";

const KeywordsPage = lazy(() => import("@/pages/keywords/KeywordsPage"));
const DictionaryPage = lazy(() => import("@/pages/dictionary/DictionaryPage"));
const ChatPage = lazy(() => import("@/pages/chat/ChatPage"));
const ResultsPage = lazy(() => import("@/pages/results/ResultsPage"));
const SettingsPage = lazy(() => import("@/pages/settings/SettingsPage"));

// GitHub Pages는 새로고침 시 하위 주소를 못 찾으므로 # 주소를 쓴다.
const router = createHashRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <KeywordsPage /> },
      { path: "/dictionary", element: <DictionaryPage /> },
      { path: "/candidates", element: <Navigate to="/" replace /> },
      { path: "/chat", element: <ChatPage /> },
      { path: "/results", element: <ResultsPage /> },
      { path: "/settings", element: <SettingsPage /> },
    ],
  },
]);

export const AppRouter = () => <RouterProvider router={router} />;
