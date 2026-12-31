import { Suspense } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { DevTools } from "./components/DevTools";
import { CartPage } from "./pages/CartPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { MyPage } from "./pages/MyPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProductPage } from "./pages/ProductPage";

export function App() {
  return (
    <>
      <header className="header">
        <strong>연습 가게</strong>
        <nav>
          <NavLink to="/products">상품</NavLink>
          <NavLink to="/cart">장바구니</NavLink>
          <NavLink to="/orders">주문 내역</NavLink>
          <NavLink to="/me">내 정보</NavLink>
        </nav>
      </header>
      <main>
        <Suspense fallback={<p>불러오는 중이에요.</p>}>
          <Routes>
            <Route path="/products/:productId" element={<ProductPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/me" element={<MyPage />} />
            <Route path="*" element={<Navigate to="/products/hoodie" replace />} />
          </Routes>
        </Suspense>
      </main>
      <DevTools />
    </>
  );
}
