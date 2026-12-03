import { Route, Routes } from "react-router-dom";
import { Header } from "./components/Header";
import { WalletGuard } from "./components/WalletGuard";
import { MyDeals } from "./pages/MyDeals";
import { CreateDeal } from "./pages/CreateDeal";
import { DealDetail } from "./pages/DealDetail";
import { Faucet } from "./pages/Faucet";

export default function App() {
  return (
    <>
      <Header />
      <main>
        <WalletGuard>
          <Routes>
            <Route path="/" element={<MyDeals />} />
            <Route path="/create" element={<CreateDeal />} />
            <Route path="/deal/:id" element={<DealDetail />} />
            <Route path="/faucet" element={<Faucet />} />
            <Route path="*" element={<div className="card">Page not found.</div>} />
          </Routes>
        </WalletGuard>
      </main>
    </>
  );
}
