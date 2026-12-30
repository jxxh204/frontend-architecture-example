// @vitest-environment node
import { ESLint } from "eslint";
import { expect, it } from "vitest";

const eslint = new ESLint();

/** 그 자리에 이 코드가 있다고 치고 린트를 돌려서, import 규칙 위반만 세요. */
async function countViolations(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result!.messages.filter((m) => m.ruleId === "no-restricted-imports").length;
}

const LIST = "src/ui/loan/components/LoanList";

it.each([
  ["도메인 → API", "src/domain/loan.ts", "@/api/loan"],
  ["도메인 → API (상대 경로)", "src/domain/loan.ts", "../api/loan"],
  ["도메인 → 리액트", "src/domain/loan.ts", "react"],
  ["API → UI", "src/api/loan.ts", "@/ui/loan"],
  ["디자인 시스템 → 도메인", "src/design-system/Badge.tsx", "@/domain/loan"],
  ["2뎁스 → API", `${LIST}/index.tsx`, "@/api/loan"],
  ["2뎁스 → Jotai", `${LIST}/index.tsx`, "jotai"],
  ["3뎁스 → 도메인", `${LIST}/components/LoanCard.tsx`, "@/domain/loan"],
  ["3뎁스 → 훅", `${LIST}/components/LoanCard.tsx`, "../../../hooks/useLoans"],
  ["3뎁스 → Context", `${LIST}/components/LoanCard.tsx`, "../OpenLoanContext"],
])("%s import는 막힌다", async (_, filePath, source) => {
  expect(await countViolations(filePath, `import "${source}";`)).toBe(1);
});

it.each([
  ["API → 도메인", "src/api/loan.ts", "@/domain/loan"],
  ["훅 → API", "src/ui/loan/hooks/useLoans.ts", "@/api/loan"],
  ["2뎁스 → 도메인", `${LIST}/LoanItem.tsx`, "@/domain/loan"],
  ["3뎁스 → 디자인 시스템", `${LIST}/components/LoanCard.tsx`, "@/design-system"],
])("%s import는 된다", async (_, filePath, source) => {
  expect(await countViolations(filePath, `import "${source}";`)).toBe(0);
});
