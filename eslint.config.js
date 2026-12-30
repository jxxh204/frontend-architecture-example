import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

// 의존성 규칙이에요. files에 있는 코드는 forbid에 적은 것을 import할 수 없어요.
// 같은 파일에 여러 규칙이 걸리면 아래쪽 규칙이 이겨요.
const LAYERS = {
  "design-system": "**/design-system",
  domain: "**/domain",
  api: "**/api",
  ui: "**/ui",
};
const STATE_LIBS = ["jotai", "jotai/*", "@tanstack/*"];
const REACT = ["react", "react/*", "react-dom", "react-dom/*"];

const boundary = (files, forbid, message) => ({
  files,
  ignores: ["**/*.test.{ts,tsx}"],
  rules: {
    "no-restricted-imports": ["error", { patterns: [{ group: forbid, message }] }],
  },
});

export default defineConfig(
  globalIgnores(["dist"]),
  tseslint.configs.recommended,

  boundary(
    ["src/domain/**"],
    [LAYERS.api, LAYERS.ui, LAYERS["design-system"], ...REACT, ...STATE_LIBS],
    "도메인은 아무 계층도 모르고, 리액트도 몰라야 해요.",
  ),
  boundary(
    ["src/design-system/**"],
    [LAYERS.api, LAYERS.ui, LAYERS.domain, ...STATE_LIBS],
    "디자인 시스템은 서비스 내용을 몰라야 해요.",
  ),
  boundary(
    ["src/api/**"],
    [LAYERS.ui, LAYERS["design-system"], ...REACT, ...STATE_LIBS],
    "API는 도메인만 알아야 해요.",
  ),
  boundary(
    ["src/ui/*/components/**"],
    [LAYERS.api, "**/state", ...STATE_LIBS],
    "컴포넌트는 서버와 상태를 훅으로만 만나야 해요.",
  ),
  boundary(
    ["src/ui/*/components/*/components/**"],
    [LAYERS.api, LAYERS.domain, "**/state", "**/hooks", "**/*Context", ...STATE_LIBS],
    "3뎁스는 props와 디자인 시스템만 알아야 해요.",
  ),
);
