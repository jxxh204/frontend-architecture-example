import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import * as server from "./server";

export function useProducts() {
  return useSuspenseQuery({ queryKey: ["products"], queryFn: server.getProducts }).data;
}

export function useCart() {
  return useSuspenseQuery({ queryKey: ["cart"], queryFn: server.getCart }).data;
}

export function useMe() {
  return useSuspenseQuery({ queryKey: ["me"], queryFn: server.getMe }).data;
}

export function useOrders() {
  return useSuspenseQuery({ queryKey: ["orders"], queryFn: server.getOrders }).data;
}

export function usePendingPayments() {
  return useSuspenseQuery({ queryKey: ["payments"], queryFn: server.getPendingPayments })
    .data;
}

/**
 * 서버 값을 바꾸고 나면 모든 조회를 새로 불러와요. 새 값이 올 때까지 isPending이에요.
 * 지금 안 보이는 페이지의 값도 같이 불러와서, 옮겨 갔을 때 옛날 값이 잠깐 보이지 않아요.
 */
export function useAction<Request, Result>(
  action: (request: Request) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSettled: () => queryClient.invalidateQueries({ refetchType: "all" }),
  });
}
