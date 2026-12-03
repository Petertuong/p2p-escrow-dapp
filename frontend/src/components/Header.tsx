import { NavLink } from "react-router-dom";
import { useConnection } from "wagmi";
import { deployments } from "../contracts";
import { ConnectButton } from "./ConnectButton";
import { NetworkBadge } from "./NetworkBadge";
import { Balances } from "./Balances";
import { WalletGuard } from "./WalletGuard";

export function Header() {
  const { chainId, isConnected } = useConnection();
  const ready = isConnected && !!chainId && !!deployments[chainId];
  return (
    <header>
      <div className="header-top">
        <NavLink to="/" className="brand">
          🔒 P2P Escrow
        </NavLink>
        <nav>
          <NavLink to="/" end>
            My deals
          </NavLink>
          <NavLink to="/create">Create deal</NavLink>
          <NavLink to="/faucet">Faucet</NavLink>
        </nav>
        <div className="row">
          <NetworkBadge />
          <ConnectButton />
        </div>
      </div>
      {ready && (
        <WalletGuard>
          <Balances />
        </WalletGuard>
      )}
    </header>
  );
}
