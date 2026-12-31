export type Category = "의류" | "신발" | "잡화";
export type GradeName = "일반" | "실버" | "골드";

export type ProductOption = {
  id: string;
  name: string;
  /** 판매가에 더하는 금액 */
  extraPrice: number;
  stock: number;
};

export type Product = {
  id: string;
  name: string;
  category: Category;
  price: number;
  /** 쿠폰 제외 상품 */
  couponExcluded: boolean;
  options: ProductOption[];
};

export type Coupon = {
  id: number;
  name: string;
  kind: "product" | "cart" | "shipping";
  discount:
    { type: "rate"; rate: number; max?: number } | { type: "amount"; amount: number };
  minAmount: number;
  /** 있으면 이 분류의 상품에만 써요. */
  category?: Category;
  /** 단독: 다른 장바구니 쿠폰과 함께 고를 수 없어요. */
  alone?: boolean;
  /** 중복 불가: 이 상품 쿠폰이 적용된 줄은 장바구니 쿠폰 대상에서 빠져요. */
  blocksCartCoupons?: boolean;
  /** 같은 행사에서 받은 쿠폰은 한 장만 써요. */
  event?: string;
  /** 이 날 밤 11시 59분 59초까지 쓸 수 있어요. (YYYY-MM-DD) */
  expiresOn: string;
};

export type CouponStatus = "usable" | "paying" | "used" | "expired";

export type MyCoupon = Coupon & {
  status: CouponStatus;
  /** 사용한 쿠폰이면 주문한 날짜 */
  usedOn?: string;
};

export type Grade = {
  name: GradeName;
  minSpending: number;
  maxCartCoupons: number;
  freeShippingFrom: number;
};

export type Address = { id: string; name: string; text: string; island: boolean };

export type CartLine = {
  id: string;
  productId: string;
  optionId: string;
  name: string;
  optionName: string;
  category: Category;
  couponExcluded: boolean;
  unitPrice: number;
  /** 담을 때의 가격 */
  addedPrice: number;
  /** 지금 살 수 있는 수량. 결제 중인 다른 주문이 잡아 둔 재고는 빠져요. */
  available: number;
  quantity: number;
  checked: boolean;
  /** 고른 상품 쿠폰 */
  couponId?: number;
};

export type Cart = {
  /** 담은 순서 */
  lines: CartLine[];
  /** 고른 장바구니 쿠폰과 배송비 쿠폰, 고른 순서 */
  couponIds: number[];
};

export type ShippingFees = { base: number; island: number };

export type QuoteLine = {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  amount: number;
  productDiscount: number;
  cartDiscount: number;
  total: number;
  /** 중복 불가 상품 쿠폰 때문에 장바구니 쿠폰 대상에서 빠진 줄 */
  cartCouponsBlocked: boolean;
};

export type QuoteCoupon = {
  id: number;
  name: string;
  kind: Coupon["kind"];
  discount: number;
  /** 줄마다 나눈 할인액. 배송비 쿠폰은 비어 있어요. */
  discountByLine: Record<string, number>;
  /** 적용되지 않은 이유. 적용됐으면 없어요. */
  reason?: string;
};

export type Quote = {
  grade: GradeName;
  lines: QuoteLine[];
  coupons: QuoteCoupon[];
  /** 할인 전 상품 금액 */
  amount: number;
  /** 상품 쿠폰과 장바구니 쿠폰을 뺀 상품 금액 */
  goodsTotal: number;
  shippingFee: number;
  shippingDiscount: number;
  total: number;
};

/** 장바구니에서 살 상품만 계산한 결과 */
export type CartQuote = Quote & {
  /** 만료나 등급 때문에 고른 목록에서 빠진 쿠폰 */
  removedCoupons: { id: number; name: string; reason: string }[];
  soldOutLines: { id: string; name: string }[];
};

export type OrderLine = {
  id: string;
  productId: string;
  optionId: string;
  name: string;
  category: Category;
  couponExcluded: boolean;
  unitPrice: number;
  /** 주문한 수량 */
  quantity: number;
  /** 고객이 취소하고 남은 수량 */
  remaining: number;
  canceledBySeller: boolean;
  coupon?: Coupon;
  cartCouponsBlocked: boolean;
};

export type Refund = {
  at: number;
  by: "customer" | "seller";
  items: { name: string; quantity: number }[];
  amount: number;
  coupons: CouponReturn[];
};

export type CouponReturn = {
  id: number;
  name: string;
  /** 만료일이 이미 지나서 돌아오지 않으면 false */
  returned: boolean;
  expiresOn: string;
};

export type Order = {
  id: string;
  paidAt: number;
  status: "paid" | "shipping" | "delivered";
  lines: OrderLine[];
  /** 주문에 쓴 장바구니 쿠폰과 배송비 쿠폰 */
  coupons: Coupon[];
  grade: Grade;
  shipping: ShippingFees;
  address: Address;
  /** 주문 당시 계산 */
  quote: Quote;
  paid: number;
  refunds: Refund[];
  /** 취소하면서 빠져서 다시 계산에 넣지 않는 쿠폰 */
  removedCouponIds: number[];
  /** 이 주문에서 이미 돌려준 쿠폰 */
  returnedCouponIds: number[];
};

export type Payment = {
  id: string;
  startedAt: number;
  status: "pending" | "done" | "failed";
  /** 결제가 끝나면 이대로 주문이 돼요. */
  order: Omit<Order, "id" | "paidAt">;
};
