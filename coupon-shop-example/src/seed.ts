import type { Address, Coupon, Product } from "./types";

// 상품, 쿠폰, 주소는 모두 연습용으로 지어낸 값이에요.

export const START_TIME = "2027-01-05T10:00";

export const PRODUCTS: Product[] = [
  {
    id: "hoodie",
    name: "후드티",
    category: "의류",
    price: 39000,
    couponExcluded: false,
    options: [
      { id: "black-m", name: "검정 M", extraPrice: 0, stock: 10 },
      { id: "black-xl", name: "검정 XL", extraPrice: 2000, stock: 5 },
      { id: "gray-m", name: "회색 M", extraPrice: 0, stock: 0 },
    ],
  },
  {
    id: "socks",
    name: "양말",
    category: "의류",
    price: 6900,
    couponExcluded: false,
    options: [
      { id: "white", name: "흰색", extraPrice: 0, stock: 30 },
      { id: "wool", name: "겨울용", extraPrice: 1000, stock: 20 },
    ],
  },
  {
    id: "tumbler",
    name: "텀블러",
    category: "잡화",
    price: 18000,
    couponExcluded: false,
    options: [
      { id: "350", name: "350ml", extraPrice: 0, stock: 10 },
      { id: "500", name: "500ml", extraPrice: 3000, stock: 3 },
    ],
  },
  {
    id: "shoes",
    name: "러닝화",
    category: "신발",
    price: 89000,
    couponExcluded: false,
    options: [
      { id: "250", name: "250mm", extraPrice: 0, stock: 4 },
      { id: "270", name: "270mm", extraPrice: 0, stock: 4 },
    ],
  },
  {
    id: "bag",
    name: "한정판 가방",
    category: "잡화",
    price: 129000,
    couponExcluded: true,
    options: [{ id: "one", name: "한 가지", extraPrice: 0, stock: 2 }],
  },
];

export const COUPONS: Coupon[] = [
  {
    id: 1,
    name: "의류 20%",
    kind: "product",
    discount: { type: "rate", rate: 20, max: 10000 },
    minAmount: 30000,
    category: "의류",
    event: "연말 행사",
    expiresOn: "2027-01-31",
  },
  {
    id: 2,
    name: "신발 15,000원",
    kind: "product",
    discount: { type: "amount", amount: 15000 },
    minAmount: 80000,
    category: "신발",
    blocksCartCoupons: true,
    expiresOn: "2027-01-31",
  },
  {
    id: 3,
    name: "장바구니 10%",
    kind: "cart",
    discount: { type: "rate", rate: 10, max: 8000 },
    minAmount: 50000,
    expiresOn: "2027-01-10",
  },
  {
    id: 4,
    name: "장바구니 5,000원",
    kind: "cart",
    discount: { type: "amount", amount: 5000 },
    minAmount: 40000,
    expiresOn: "2027-01-31",
  },
  {
    id: 5,
    name: "장바구니 2,000원",
    kind: "cart",
    discount: { type: "amount", amount: 2000 },
    minAmount: 30000,
    expiresOn: "2027-02-28",
  },
  {
    id: 6,
    name: "단독 15%",
    kind: "cart",
    discount: { type: "rate", rate: 15, max: 20000 },
    minAmount: 70000,
    alone: true,
    event: "연말 행사",
    expiresOn: "2027-01-20",
  },
  {
    id: 7,
    name: "배송비 3,000원",
    kind: "shipping",
    discount: { type: "amount", amount: 3000 },
    minAmount: 20000,
    expiresOn: "2027-01-31",
  },
];

export const ADDRESSES: Address[] = [
  { id: "home", name: "집", text: "서울시 연습구 예시로 1", island: false },
  { id: "office", name: "회사", text: "성남시 연습구 예시로 2", island: false },
  { id: "island", name: "섬 집", text: "제주시 연습동 예시로 3", island: true },
];

/** 처음 등급이 실버가 되게 하는 지난 주문이에요. */
export const PAST_ORDERS = [
  { paidAt: "2026-10-20T15:30", productId: "shoes", optionId: "270", quantity: 1 },
  { paidAt: "2026-12-12T20:10", productId: "socks", optionId: "white", quantity: 6 },
];
