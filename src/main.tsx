import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/design-system/tokens.css";
import { LoanPage } from "@/ui/loan";
import "./main.css";

// 예시 데이터의 날짜가 고정이라 오늘도 고정했어요.
const TODAY = "2027-01-05";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <LoanPage today={TODAY} />
    </QueryClientProvider>
  </StrictMode>,
);
