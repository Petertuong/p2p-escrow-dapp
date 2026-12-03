import type { ReactNode } from "react";
import { useConnection } from "wagmi";
import { deployments } from "../contracts";
import type { ChainId } from "../config";
import { AppContext } from "../hooks/useApp";

/** Renders its children only when a wallet is connected to a chain where our contracts are deployed. */
export function WalletGuard({ children }: { children: ReactNode }) {
  const { address, chainId, isConnected } = useConnection();
  if (!isConnected || !address || !chainId) {
    return <div className="card center">Connect your wallet (top right) to use the escrow.</div>;
  }
  const dep = deployments[chainId];
  if (!dep) {
    return <div className="card center">The escrow is not deployed on this network. Use the switch button at the top.</div>;
  }
  return <AppContext.Provider value={{ address, chainId: chainId as ChainId, dep }}>{children}</AppContext.Provider>;
}
