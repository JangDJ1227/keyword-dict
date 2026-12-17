import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist", "apps-script"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      eslintConfigPrettier,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // TS-02
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // FB-06 / DQ-02: axios는 src/shared/api 안에서만
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/shared/api/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "axios",
              message: "axios는 src/shared/api에서만 사용합니다. `@/shared/api`의 apiClient를 쓰세요.",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    // FB-08: shadcn/ui 생성 파일
    files: ["src/shared/components/ui/**"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
]);
