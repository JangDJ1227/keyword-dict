import { lazy } from "react";
import { createHashRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AppLayout } from "./layouts/AppLayout";

const CategoriesPage = lazy(() => import("@/pages/categories/CategoriesPage"));
const CandidatesPage = lazy(() => import("@/pages/candidates/CandidatesPage"));
const DictionaryPage = lazy(() => import("@/pages/dictionary/DictionaryPage"));
const ResultsPage = lazy(() => import("@/pages/results/ResultsPage"));
const SettingsPage = lazy(() => import("@/pages/settings/SettingsPage"));

// GitHub Pages는 새로고침 시 하위 주소를 못 찾으므로 # 주소를 쓴다.
const router = createHashRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: <CategoriesPage /> },
      { path: "/dictionary", element: <DictionaryPage /> },
      { path: "/candidates", element: <CandidatesPage /> },
      { path: "/results", element: <ResultsPage /> },
      { path: "/settings", element: <SettingsPage /> },
    ],
  },
]);

export const AppRouter = () => <RouterProvider router={router} />;
