import { createContext, useContext, useEffect, useState } from "react";
import { useBlock } from "wagmi";
import type { Address } from "viem";
import type { Deployment } from "../contracts";
import type { ChainId } from "../config";

export type AppState = { address: Address; chainId: ChainId; dep: Deployment };

export const AppContext = createContext<AppState | null>(null);

/** Wallet address, chain and contract addresses. Only usable inside <WalletGuard>. */
export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <WalletGuard>");
  return ctx;
}

/**
 * The current time *on the blockchain*, in seconds, updated every second.
 * It is the latest block's timestamp plus the time since we received that block.
 * We don't use the computer clock, because on Anvil `npm run warp` moves chain time forward.
 */
export function useChainNow(chainId: ChainId): number {
  const { data: block, dataUpdatedAt } = useBlock({ chainId, watch: true });
  const [wallNow, setWallNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setWallNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!block) return Math.floor(wallNow / 1000);
  return Number(block.timestamp) + Math.max(0, Math.floor((wallNow - dataUpdatedAt) / 1000));
}
